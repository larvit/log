import { isOtlpPayload } from "../payload-shape.ts";
import { type Metadata, withoutUndefined } from "../../primitives/metadata.ts";
import type { OtlpPayload } from "../payloads.ts";
import { type QueuedItem, withBytes } from "../send/batch.ts";
import type { QueueStorage, ResolvedQueueConf } from "./queue-types.ts";
import { stringField } from "../../primitives/field-reads.ts";

// What a queue's storage holds: the payloads it saved and how many malformed ones it dropped, or why it can't be read.
function parseStoredPayloads(raw: string): { dropped: number, payloads: OtlpPayload[] } | { error: string | undefined } {
	let parsed: unknown;

	try {
		parsed = JSON.parse(raw);
	} catch (err) {
		return { error: stringField(err, "message") };
	}

	if (!Array.isArray(parsed)) {
		return { error: "not a list of OTLP payloads" };
	}

	const payloads = parsed.filter(isOtlpPayload);

	return { dropped: parsed.length - payloads.length, payloads };
}

// What storage holds now, for a write or a check: nothing where it holds no list. Unlike the read at the start it
// checks no payload's shape, since it runs with every save and only the claims are read.
function storedList(raw: string | null | undefined): unknown[] {
	try {
		const parsed: unknown = raw ? JSON.parse(raw) : [];

		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
}

// What a queue adds to a payload it stores, under the payload's `claim` key. On an item: the queue that sends it, and
// `seq`, which counts that queue's items in the order it first stored them. On the one note a queue stores beside its
// items, a payload of no log records: `took`, the highest `seq` it took over from each other queue.
// A version before 2.7.0 stores a payload without a claim, loads one that has it, and writes it back unchanged. No
// version sends a claim, since a batch is built from the keys OTLP names.
type Claim = { owner: string, seq: number | undefined, took: Record<string, unknown> | undefined };

const fields = (value: unknown): Record<string, unknown> | undefined =>
	typeof value === "object" && value !== null ? Object.fromEntries(Object.entries(value)) : undefined;

function claimOf(stored: unknown): Claim | undefined {
	const claim = fields(fields(stored)?.claim);
	const owner = claim?.owner;

	return typeof owner === "string" ? { owner, seq: typeof claim?.seq === "number" ? claim.seq : undefined, took: fields(claim?.took) } : undefined;
}

// `writing`: one write runs. `rewriteDue`: one more write follows this one. `unreadable`: a getItem threw, and what storage holds stays untouched, since a
// later read may return it.
type SaveState = "idle" | "rewriteDue" | "unreadable" | "writing";

// `save`: the queue changed. `unreadable`: a write found that the read failed. `writeStarted`: a write
// began. `writeDone`: a write ended, stored or failed.
type SaveEvent = "save" | "unreadable" | "writeDone" | "writeStarted";

// The whole save machine. `startWrite`: a write starts next, from save() or as one more pass of the running write.
export function saveTransition(state: SaveState, event: SaveEvent): { startWrite: boolean, state: SaveState } {
	switch (event) {
		case "save":
			if (state === "idle") {
				return { startWrite: true, state: "writing" };
			}

			return { startWrite: false, state: state === "writing" ? "rewriteDue" : state };
		case "unreadable":
			return { startWrite: false, state: "unreadable" };
		case "writeStarted":
			return { startWrite: false, state: "writing" };
		case "writeDone":
			return state === "rewriteDue" ? { startWrite: true, state: "writing" } : { startWrite: false, state: "idle" };
	}
}

// A queue's copy in `conf.storage`, which it may share with other queues on the same key, such as a web app's tabs.
// Storage has no lock and no change event, so the stored claims say which queue sends what:
// - A queue that starts takes over everything stored, since it cannot tell a stopped queue's items from a running one's,
//   and stores a note of how far it took each queue's items.
// - A running queue writes only its own items and note, beside what the others stored, by one writer at a time.
// - A running queue that finds such a note about itself leaves the items it covers to the queue that took them:
//   `release` is handed the items to forget. It looks before each batch, and in each write. An item of its own that is
//   merely missing it keeps, since a version before 2.7.0 overwrites the key with its own items alone.
// An item stays stored while it is sent, so a queue that starts meanwhile sends it too, as a restart does.
export class StoredQueue {
	// The one read, restore included.
	readonly loaded: Promise<void>;
	// The same read: whether it reached storage. Every write waits for it.
	private readonly readable: Promise<boolean>;
	private state: SaveState = "idle";
	private readonly conf: ResolvedQueueConf;
	private readonly report: (msg: string, metadata: Metadata) => void;
	// What a write persists. It is read as the write starts, so one write covers every change made
	// before it.
	private readonly items: () => readonly QueuedItem[];
	private readonly release: (taken: ReadonlySet<QueuedItem>) => void;
	// Tells this queue's claims from another's. It guards no secret, so `Math.random` is random enough.
	private readonly owner = Math.random().toString(36).slice(2, 10);
	// Each item's `seq`, given as it is first stored.
	private readonly numbers = new WeakMap<QueuedItem, number>();
	private numbered = 0;
	// The note: the highest `seq` this queue took over from each other queue as it started.
	private readonly took = new Map<string, number>();
	// The highest `seq` of this queue's that another has taken over.
	private releasedUpTo = -1;
	// What the last write stored, and the other queues' part of it. A stored value that still equals it is not parsed
	// again, at the price of holding the text, about 1 MiB for a full queue.
	private written: { others: unknown[], value: string } | undefined;

	// `restore` is handed the items storage holds, if it holds any that can be read. Storage is read
	// asynchronously, so `restore` runs only after this constructor returns.
	constructor(
		conf: ResolvedQueueConf,
		report: (msg: string, metadata: Metadata) => void,
		items: () => readonly QueuedItem[],
		restore: (items: QueuedItem[]) => void,
		release: (taken: ReadonlySet<QueuedItem>) => void,
	) {
		this.conf = conf;
		this.report = report;
		this.items = items;
		this.release = release;
		// Without storage nothing writes, so nothing reads the `true`.
		this.readable = conf.storage ? this.read(conf.storage, restore) : Promise.resolve(true);
		this.loaded = this.readable.then(() => undefined);
	}

	// Saves coalesce: a change made while a write runs is covered by one more write after it.
	save(): void {
		if (!this.conf.storage) {
			return;
		}

		if (this.dispatch("save")) {
			void this.write(this.conf.storage);
		}
	}

	// Leaves to another queue each item it has taken over. A read that fails shows no takeover, so the queue keeps
	// what it holds.
	async releaseTakenOver(): Promise<void> {
		const { storage } = this.conf;

		if (!storage) {
			return;
		}

		try {
			await this.othersStored(storage);
			this.ownItems();
		} catch {
			// The read that failed at the start, or the write that fails next, reports it.
		}
	}

	// What other queues hold in storage now, after reading their notes of what they took over from this queue.
	private async othersStored(storage: QueueStorage): Promise<unknown[]> {
		const raw = await storage.getItem(this.conf.key);

		// Parsing a full queue costs more than writing it, and with no other queue on the key every save would pay it.
		if (this.written && raw === this.written.value) {
			return this.written.others;
		}

		const stored = storedList(raw);

		for (const claim of stored.map(claimOf)) {
			const upTo = claim?.took?.[this.owner];

			// Only an item this queue has stored can be taken, whatever a note says.
			if (typeof upTo === "number" && claim?.owner !== this.owner) {
				this.releasedUpTo = Math.max(this.releasedUpTo, Math.min(upTo, this.numbered - 1));
			}
		}

		// Kept: a payload with no claim, which a version before 2.7.0 stored, and another queue's items and note.
		return stored.filter(payload => claimOf(payload)?.owner !== this.owner);
	}

	// The queue's items that no other queue has taken over, after releasing the ones another has.
	private ownItems(): QueuedItem[] {
		const items = this.items();
		// An item not yet numbered is newer than any note.
		const taken = new Set(items.filter(item => (this.numbers.get(item) ?? Infinity) <= this.releasedUpTo));

		if (taken.size) {
			this.release(taken);
		}

		return items.filter(item => !taken.has(item));
	}

	// Takes over what another queue stored: its items become this queue's, and the note says how far.
	private takeOver(stored: OtlpPayload[]): QueuedItem[] {
		const items: QueuedItem[] = [];

		for (const payload of stored) {
			const claim = claimOf(payload);

			// Another queue's note holds no log record, and its owner writes it again while it runs.
			if (claim?.took) {
				continue;
			}

			if (claim?.seq !== undefined) {
				this.took.set(claim.owner, Math.max(claim.seq, this.took.get(claim.owner) ?? 0));
			}

			const item = { ...payload };

			Reflect.deleteProperty(item, "claim");
			items.push(withBytes(item));
		}

		return items;
	}

	// Stores this queue's items and its note, under its claim, after what `others` stored.
	private async put(storage: QueueStorage, others: unknown[], own: readonly QueuedItem[]): Promise<void> {
		const { owner } = this;
		const persisted = [...others];

		for (const item of own) {
			const seq = this.numbers.get(item) ?? this.numbered++;

			this.numbers.set(item, seq);
			persisted.push({ ...item.payload, claim: { owner, seq } });
		}

		if (this.took.size) {
			persisted.push({ claim: { owner, took: Object.fromEntries(this.took) }, resourceLogs: [] });
		}

		this.written = undefined;

		if (persisted.length) {
			const value = JSON.stringify(persisted);

			await storage.setItem(this.conf.key, value);
			this.written = { others, value };
		} else {
			await storage.removeItem(this.conf.key);
		}
	}

	// `saveTransition` decides; this returns whether a write starts next.
	private dispatch(event: SaveEvent): boolean {
		const { startWrite, state } = saveTransition(this.state, event);

		this.state = state;

		return startWrite;
	}

	private async read(storage: QueueStorage, restore: (items: QueuedItem[]) => void): Promise<boolean> {
		const { key } = this.conf;
		let raw: string | null | undefined;

		try {
			raw = await storage.getItem(key);
		} catch (err) {
			this.report("OTLP queue storage unreadable, stored queue kept and not written to", withoutUndefined({ error: stringField(err, "message"), key }));

			return false;
		}

		if (!raw) {
			return true;
		}

		const stored = parseStoredPayloads(raw);

		if ("payloads" in stored) {
			if (stored.dropped > 0) {
				this.report("OTLP queue storage held malformed payloads, dropped", { dropped: stored.dropped, key });
			}
			restore(this.takeOver(stored.payloads));

			// Everything stored is replaced by what the queue kept of it, under its own claim, before its first send. So the
			// malformed and the trimmed are gone, and so is a stopped queue's note.
			try {
				await this.put(storage, [], this.items());
			} catch (err) {
				this.reportWriteFailed(err);
			}

			return true;
		}

		this.report("OTLP queue storage unreadable, discarded", withoutUndefined({ error: stored.error, key }));

		try {
			await storage.removeItem(key);
		} catch {
			// The next save overwrites it.
		}

		return true;
	}

	private async write(storage: QueueStorage): Promise<void> {
		if (!await this.readable) {
			this.dispatch("unreadable");

			return;
		}

		do {
			this.dispatch("writeStarted");

			try {
				const others = await this.othersStored(storage);

				// The items are read after the stored value, so the write covers every change made until it starts.
				await this.put(storage, others, this.ownItems());
			} catch (err) {
				this.reportWriteFailed(err);
			}
		} while (this.dispatch("writeDone"));
	}

	private reportWriteFailed(err: unknown): void {
		this.report("OTLP queue storage write failed", withoutUndefined({ error: stringField(err, "message"), key: this.conf.key }));
	}
}
