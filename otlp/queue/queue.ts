import { DEFAULT_OTLP_PROTOCOL, type OtlpQueue, type QueueConf, type ResolvedQueueConf } from "./queue-types.ts";
import { ExportScheduler } from "./export-scheduler.ts";
import { isOtlpPayload } from "../payload-shape.ts";
import { KEEPALIVE_MAX_BYTES, type QueuedItem, withBytes } from "../send/batch.ts";
import { type Metadata, withoutUndefined } from "../../primitives/metadata.ts";
import { type OtlpPayload, payloadKind } from "../payloads.ts";
import { OtlpSender } from "../send/sender.ts";
import { StoredQueue } from "./queue-storage.ts";
import { stringField } from "../../primitives/field-reads.ts";
import { systemClock } from "../../primitives/clock.ts";
import { writeOnce } from "../../primitives/once-per-sink.ts";

function sumBytes(items: readonly QueuedItem[]): number {
	let sum = 0;

	for (const item of items) {
		sum += item.bytes;
	}

	return sum;
}

// The queued items and their byte total. Only these methods change either, so the total, which the
// size-triggered flush trusts, cannot drift from the items.
class ItemBuffer {
	private list: QueuedItem[] = [];
	private total = 0;

	get bytes(): number {
		return this.total;
	}

	get items(): readonly QueuedItem[] {
		return this.list;
	}

	append(item: QueuedItem): void {
		this.list.push(item);
		this.total += item.bytes;
	}

	// Not unshift(...items): a long stored list would overflow the call stack.
	prepend(items: QueuedItem[]): void {
		this.list = [...items, ...this.list];
		this.total += sumBytes(items);
	}

	remove(gone: ReadonlySet<QueuedItem>): void {
		this.list = this.list.filter(item => !gone.has(item));
		this.total = sumBytes(this.list);
	}
}

// The numeric options, with the default each falls to when it is unset, NaN, zero or negative.
const NUMERIC_KEYS = ["batchDelayMs", "maxBatchBytes", "maxItems", "retryDelayMs"] as const;
const NUMERIC_DEFAULTS: Record<(typeof NUMERIC_KEYS)[number], number> = { batchDelayMs: 1000, maxBatchBytes: KEEPALIVE_MAX_BYTES, maxItems: 1000, retryDelayMs: 1000 };

export class Queue implements OtlpQueue {
	readonly conf: ResolvedQueueConf;

	private readonly scheduler: ExportScheduler;
	private readonly sender: OtlpSender;
	private readonly stored: StoredQueue;
	private readonly warn: ((msg: string) => void) | undefined;

	private readonly buffer = new ItemBuffer();
	private dropped = 0;
	// Out of the buffer, but kept in storage until its send settles.
	private batchBeingSent: QueuedItem[] = [];
	// A failed batch whose retry its report promised, so the trim spares it. Only `round` sets it.
	private retrying: ReadonlySet<QueuedItem> = new Set();

	/**
	 * @param warn Not part of the API: a `Log` passes the queue it builds the function that writes its
	 * warnings through its own `stderr`, at warn. Set `report` instead.
	 */
	constructor(conf: QueueConf, warn?: (msg: string) => void) {
		this.warn = warn;
		this.conf = {
			...conf,
			acceptPlainHttpCredentials: conf.acceptPlainHttpCredentials === true,
			batchDelayMs: conf.batchDelayMs ?? NUMERIC_DEFAULTS.batchDelayMs,
			clock: conf.clock ?? systemClock,
			key: conf.key ?? "@larvit/log:otlp-queue",
			maxBatchBytes: conf.maxBatchBytes ?? NUMERIC_DEFAULTS.maxBatchBytes,
			maxItems: conf.maxItems ?? NUMERIC_DEFAULTS.maxItems,
			otlpProtocol: conf.otlpProtocol ?? DEFAULT_OTLP_PROTOCOL,
			report: conf.report ?? console.error,
			retryDelayMs: conf.retryDelayMs ?? NUMERIC_DEFAULTS.retryDelayMs,
		};

		// A browser's localStorage holds the origin's session tokens, so no stringify or spread may carry it.
		Object.defineProperty(this.conf, "storage", { enumerable: false, value: conf.storage, writable: false });

		// The sender reads these once, and the store is loaded once, so a write would split conf from what the queue
		// sends to or loads from. So each key is read-only, and a write throws instead.
		for (const key of ["acceptPlainHttpCredentials", "key", "otlpHttpBaseURI", "otlpProtocol"]) {
			Object.defineProperty(this.conf, key, { writable: false });
		}

		// An option that is no number above zero (a given 0, a negative or NaN) would retry at once, drop everything or
		// never flush on size. Zero is rejected too, though a batchDelayMs of 0 once meant the next tick: a delay that
		// short sends every item alone, which defeats batching.
		for (const key of NUMERIC_KEYS) {
			const given = this.conf[key];

			if (!(given > 0)) {
				this.warnOnceToSink(`@larvit/log: ${key} ${given} is not above zero, using ${NUMERIC_DEFAULTS[key]}`);
				this.conf[key] = NUMERIC_DEFAULTS[key];
			}
		}

		// Validate eagerly: a malformed endpoint or clock fails here, not as an unhandled rejection mid-log.
		const { clock } = this.conf;

		if (typeof clock.clearTimeout !== "function" || typeof clock.now !== "function" || typeof clock.setTimeout !== "function") {
			throw new Error("clock must be { now, setTimeout, clearTimeout }");
		}

		const report = (msg: string, metadata: Metadata) => this.report(msg, metadata);

		this.sender = new OtlpSender(this.conf, report, msg => this.warnOnceToSink(msg));
		// A batch being sent is out of the buffer, but stays in storage until its send settles.
		this.stored = new StoredQueue(this.conf, report, () => [...this.batchBeingSent, ...this.buffer.items], items => this.restore(items));
		// Leftovers load before the first round.
		this.scheduler = new ExportScheduler(this.conf, this.stored.loaded, () => this.round(), err => this.clockThrew(err));
	}

	enqueue(payload: OtlpPayload): void {
		if (!isOtlpPayload(payload)) {
			this.report("OTLP payload malformed, dropped", {});

			return;
		}

		this.buffer.append(withBytes(payload));
		this.trim();
		this.stored.save();

		if (this.buffer.bytes >= this.conf.maxBatchBytes) {
			// Only a clock that throws rejects it, and no caller waits to hear of it.
			this.flush().catch(err => this.clockThrew(err));
		} else {
			this.scheduler.schedule();
		}
	}

	flush(): Promise<void> {
		return this.scheduler.flush();
	}

	// A pending timer is a circular Timeout on Node, so stringifying working state would throw.
	toJSON(): object {
		return this.conf;
	}

	private async round(): Promise<void> {
		await this.dropTakenOver();

		while (this.buffer.items.length) {
			const batch = this.takeBatch();

			this.batchBeingSent = batch;

			const failure = await this.sender.send(batch);

			this.batchBeingSent = [];
			this.retrying = failure?.retry ? new Set(batch) : new Set();

			if (failure?.retry) {
				this.prepend(batch);
				this.stored.save();

				const retryInMs = this.scheduler.backoff(failure.retryAfterMs);

				this.report("OTLP export failed, will retry", { ...this.sender.describe(batch, failure), retryInMs });
				break;
			}

			this.scheduler.resetBackoff();
			this.stored.save();

			if (failure) {
				this.report(failure.reportAs ?? "OTLP export rejected, batch dropped", this.sender.describe(batch, failure));
			}

			await this.dropTakenOver();
		}

		this.reportDrops();
	}

	// Another queue on the same storage key may have taken items over since the last batch, and sends them itself.
	private async dropTakenOver(): Promise<void> {
		this.buffer.remove(await this.stored.takenOver());
	}

	// The oldest item's kind, plus every later item of the same, up to maxBatchBytes.
	private takeBatch(): QueuedItem[] {
		const kind = payloadKind(this.buffer.items[0].payload);
		const batch: QueuedItem[] = [];
		let bytes = 0;

		for (const item of this.buffer.items) {
			if (payloadKind(item.payload) !== kind) {
				continue;
			}

			if (batch.length && bytes + item.bytes > this.conf.maxBatchBytes) {
				break;
			}

			batch.push(item);
			bytes += item.bytes;
		}

		this.buffer.remove(new Set(batch));

		return batch;
	}

	private warnOnceToSink(msg: string): void {
		const { report } = this.conf;

		try {
			// Once per message for each warning sink: the `warn` a Log passed, else `report`.
			writeOnce(this.warn ?? report, msg, () => this.warn ? this.warn(msg) : report(msg, {}));
		} catch {
			// A sink that throws must not break the export loop.
		}
	}

	private clockThrew(err: unknown): void {
		this.report("OTLP queue clock threw, queued items are kept", withoutUndefined({ error: stringField(err, "message") }));
	}

	private report(msg: string, metadata: Metadata): void {
		try {
			this.conf.report(msg, metadata);
		} catch {
			// A sink that throws must not break the export loop.
		}
	}

	private reportDrops(): void {
		if (this.dropped) {
			this.report("OTLP queue full, oldest items dropped", { dropped: this.dropped });
			this.dropped = 0;
		}
	}

	private restore(items: QueuedItem[]): void {
		this.prepend(items);

		if (this.buffer.items.length) {
			this.scheduler.schedule();
		}
	}

	// A failed or persisted batch is older than anything queued since, so it goes in front.
	private prepend(items: QueuedItem[]): void {
		this.buffer.prepend(items);
		this.trim();
	}

	// Drops the oldest over maxItems, sparing the batch being retried. That batch holds at most
	// maxItems, so enough other items remain to drop.
	private trim(): void {
		const excess = this.buffer.items.length - this.conf.maxItems;

		// At 0 the body wouldn't drop anything; `> 0` skips the filter on each enqueue under the cap.
		if (excess > 0) {
			this.buffer.remove(new Set(this.buffer.items.filter(item => !this.retrying.has(item)).slice(0, excess)));
			this.dropped += excess;
		}
	}
}
