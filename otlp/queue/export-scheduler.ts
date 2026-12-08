import type { ResolvedQueueConf } from "./queue-types.ts";
import { systemClock, type TimerHandle } from "../../primitives/clock.ts";

const RETRY_DELAY_MAX_MS = 30000;

const isUnrefTimer = (value: unknown): value is (id: number) => void => typeof value === "function";

// Deno's unref for a numeric timer id, or undefined elsewhere.
function denoUnrefTimer(): ((id: number) => void) | undefined {
	const deno: unknown = Reflect.get(globalThis, "Deno");
	const unrefTimer: unknown = typeof deno === "object" && deno !== null ? Reflect.get(deno, "unrefTimer") : undefined;

	return isUnrefTimer(unrefTimer) ? unrefTimer : undefined;
}

// A pending batch or retry must not keep a finished Node or Deno process alive.
export function unref(timer: TimerHandle, unrefNumericTimer: ((id: number) => void) | undefined): void {
	if (typeof timer === "number") {
		unrefNumericTimer?.(timer);
	// The object check is for a clock that hands back no handle at all: outside the type, but 2.6.0 accepted it.
	} else if (typeof timer === "object" && timer !== null && typeof timer.unref === "function") {
		timer.unref();
	}
}

type SchedulerConf = Pick<ResolvedQueueConf, "batchDelayMs" | "clock" | "retryDelayMs">;

type SchedulerDelays = Pick<SchedulerConf, "batchDelayMs" | "retryDelayMs">;

// `failures` counts consecutive failed sends, and sets the next retry delay. It outlives rounds, so every state carries it.
type SchedulerState = { failures: number } & (
	// Nothing is pending.
	| { name: "idle" }
	// A batch timer will start a round; a flush() starts the round now.
	| { name: "waiting" }
	// A round waits for `ready`, and will send what is scheduled meanwhile.
	| { name: "loading" }
	// The round sends. `batchDue`: a payload was scheduled meanwhile, so a batch timer follows the round.
	// `retryInMs`: a send failed, so a retry timer follows instead.
	| { batchDue: boolean, name: "running", retryInMs?: number }
	// A retry timer will start a round, and a flush() doesn't start one early.
	| { name: "backingOff" }
);

// An event is a public call (`flush` or `schedule`; `backoff` and `resetBackoff` arrive as `sendFailed` and
// `sendSucceeded`), a step of a round or of the timer, or an effect that threw, such as a clock's `setTimeout`.
type SchedulerEvent =
	| { error: unknown, type: "effectFailed" }
	| { type: "flush" }
	| { type: "loaded" }
	| { type: "roundDone" }
	| { type: "schedule" }
	// `retryInMs`: how long the retry that follows waits, as `ExportScheduler.backoff` worked it out.
	| { retryInMs: number, type: "sendFailed" }
	| { type: "sendSucceeded" }
	| { type: "timerFired" };

// What the scheduler does after a transition, in the order of the `effects` array.
type SchedulerEffect =
	// Arm the one timer, whose firing is the timerFired event.
	| { delayMs: number, type: "armTimer" }
	// The flush() caller waits for the round after the one in flight.
	| { type: "joinNextRound" }
	// The flush() callers that joined reject with the error.
	| { error: unknown, type: "rejectJoiners" }
	// No round follows for the flush() callers that joined, so they stop waiting.
	| { type: "releaseJoiners" }
	// Clear the timer and start a round, which the flush() caller and those that joined wait for.
	| { type: "startRound" };

type Transition = { effects: SchedulerEffect[], state: SchedulerState };

// The OpenTelemetry Collector's exporters work out a retry's delay the same way.
function retryDelay(failures: number, delays: SchedulerDelays, retryAfterMs = 0): number {
	const backoff = delays.retryDelayMs * (2 ** (failures - 1));

	return Math.min(Math.max(backoff, retryAfterMs), RETRY_DELAY_MAX_MS);
}

const stay = (state: SchedulerState): Transition => ({ effects: [], state });

function startRound(failures: number): Transition {
	return { effects: [{ type: "startRound" }], state: { failures, name: "loading" } };
}

function afterRound(state: Extract<SchedulerState, { name: "loading" | "running" }>, delays: SchedulerDelays, joined: boolean): Transition {
	const { failures } = state;

	// The backoff holds even against a flush() that joined. The name check only satisfies the type: a loading state has no
	// `retryInMs`.
	if (state.name === "running" && state.retryInMs !== undefined) {
		return { effects: [{ type: "releaseJoiners" }, { delayMs: state.retryInMs, type: "armTimer" }], state: { failures, name: "backingOff" } };
	}

	// On a round that rejected too, so a flush() that joined it still gets a round of its own.
	if (joined) {
		return startRound(failures);
	}

	// The name check only satisfies the type: a loading state has no `batchDue`.
	if (state.name === "running" && state.batchDue) {
		return { effects: [{ delayMs: delays.batchDelayMs, type: "armTimer" }], state: { failures, name: "waiting" } };
	}

	return stay({ failures, name: "idle" });
}

// The whole state machine: what each event does in each state. An event a state has no use for leaves it as it is.
// `joined`: a flush() waits for the round after the one in flight. The shell holds the promise those callers
// wait on, so it owns that fact and hands it in.
export function transition(state: SchedulerState, event: SchedulerEvent, delays: SchedulerDelays, joined: boolean): Transition {
	const round = state.name === "loading" || state.name === "running";

	switch (event.type) {
		// No round stays marked as running, no timer as armed and no flush() waiting.
		case "effectFailed":
			// Only where a flush() joined, since nobody would handle the rejection otherwise.
			return { effects: joined ? [{ error: event.error, type: "rejectJoiners" }] : [], state: { failures: state.failures, name: "idle" } };
		case "flush":
			if (round) {
				return { effects: [{ type: "joinNextRound" }], state };
			}

			return state.name === "backingOff" ? stay(state) : startRound(state.failures);
		case "schedule":
			if (state.name === "idle") {
				return { effects: [{ delayMs: delays.batchDelayMs, type: "armTimer" }], state: { failures: state.failures, name: "waiting" } };
			}

			// While loading, the round will send the payload anyway.
			return stay(state.name === "running" ? { ...state, batchDue: true } : state);
		case "timerFired":
			return state.name === "waiting" || state.name === "backingOff" ? startRound(state.failures) : stay(state);
		case "loaded":
			return stay(state.name === "loading" ? { batchDue: false, failures: state.failures, name: "running" } : state);
		case "roundDone":
			return round ? afterRound(state, delays, joined) : stay(state);
		case "sendFailed": {
			const failures = state.failures + 1;

			// The retry timer starts once the round whose send failed ends.
			return stay(state.name === "running" ? { ...state, failures, retryInMs: event.retryInMs } : { ...state, failures });
		}
		case "sendSucceeded":
			return stay({ ...state, failures: 0 });
	}
}

// One round runs at a time, and one timer at most starts the next. `transition` decides; this class
// holds the state and carries out the effects.
export class ExportScheduler {
	private readonly conf: SchedulerConf;
	private readonly failed: (err: unknown) => void;
	// The flush() callers waiting for the round after the one in flight share this promise.
	private joiners?: { promise: Promise<void>, settle: (outcome?: Promise<void>) => void };
	private readonly ready: Promise<void>;
	private readonly round: () => Promise<void>;
	private state: SchedulerState = { failures: 0, name: "idle" };
	private timer?: TimerHandle;

	// No round starts before ready settles. `failed` gets what an effect threw where no flush() waits for it.
	constructor(conf: SchedulerConf, ready: Promise<void>, round: () => Promise<void>, failed: (err: unknown) => void) {
		this.conf = conf;
		this.failed = failed;
		this.ready = ready;
		this.round = round;
	}

	flush(): Promise<void> {
		return this.dispatch({ type: "flush" }) ?? Promise.resolve();
	}

	schedule(): void {
		void this.dispatch({ type: "schedule" });
	}

	resetBackoff(): void {
		void this.dispatch({ type: "sendSucceeded" });
	}

	// Called by the round whose send failed, with how long the collector asked the retry to wait.
	// Returns the delay of the retry that follows that round.
	backoff(retryAfterMs?: number): number {
		const retryInMs = retryDelay(this.state.failures + 1, this.conf, retryAfterMs);

		void this.dispatch({ retryInMs, type: "sendFailed" });

		return retryInMs;
	}

	// Runs one event through `transition`, then carries out its effects in order. Returns what a
	// flush() caller waits for, where the event gave it something to wait for.
	//
	// What an effect throws, such as a clock's setTimeout, goes to whoever waits for it: the flush() that
	// dispatched the event, as a rejection, or the flush() callers that joined, which `effectFailed` rejects.
	// With neither, `failed` gets it, so it never escapes a level method, a timer or a round.
	//
	// Only one dispatch runs inside another: when an effect throws, the catch below dispatches
	// `effectFailed` at once. That inner call reads the state this call set, and the joiners as the
	// effects before the throw left them. Every other dispatch starts after the one that led to it
	// has returned:
	// - A round, which startRound starts, dispatches `loaded` and `roundDone` after an await, and
	//   `sendFailed` or `sendSucceeded` through backoff or resetBackoff after each send.
	// - The timer dispatches `timerFired` when it fires.
	private dispatch(event: SchedulerEvent): Promise<void> | undefined {
		// Read before the effects run, since joinNextRound and settleJoiners change this.joiners.
		const joined = this.joiners !== undefined;
		const { effects, state } = transition(this.state, event, this.conf, joined);
		let awaited: Promise<void> | undefined;

		this.state = state;

		try {
			for (const effect of effects) {
				awaited = this.carryOut(effect) ?? awaited;
			}
		} catch (err) {
			if (event.type === "flush") {
				void this.dispatch({ error: err, type: "effectFailed" });

				return Promise.reject(err);
			}

			// Read before `effectFailed` rejects and drops the joiners.
			const joinersWait = this.joiners !== undefined;

			void this.dispatch({ error: err, type: "effectFailed" });

			if (!joinersWait) {
				this.failed(err);
			}

			return undefined;
		}

		return awaited;
	}

	private carryOut(effect: SchedulerEffect): Promise<void> | undefined {
		switch (effect.type) {
			case "armTimer":
				this.timer = this.startTimer(effect.delayMs);

				return undefined;
			case "joinNextRound":
				return this.joinNextRound();
			case "rejectJoiners":
				this.settleJoiners(Promise.reject(effect.error));

				return undefined;
			case "releaseJoiners":
				this.settleJoiners();

				return undefined;
			case "startRound":
				return this.startRound();
			// Unreachable: it only makes tsc reject an effect left unhandled.
			default:
				return effect satisfies never;
		}
	}

	private joinNextRound(): Promise<void> {
		if (!this.joiners) {
			let settle: (outcome?: Promise<void>) => void = () => {};
			const promise = new Promise<void>(resolve => { settle = resolve; });

			this.joiners = { promise, settle };
		}

		return this.joiners.promise;
	}

	private settleJoiners(outcome?: Promise<void>): void {
		const joiners = this.joiners;

		this.joiners = undefined;
		joiners?.settle(outcome);
	}

	// The round sends what a pending timer was waiting for, so it clears that timer.
	private startRound(): Promise<void> {
		this.conf.clock.clearTimeout(this.timer);
		this.timer = undefined;

		const round = (async () => {
			try {
				await this.ready;
				void this.dispatch({ type: "loaded" });
				await this.round();
			} finally {
				void this.dispatch({ type: "roundDone" });
			}
		})();

		this.settleJoiners(round);

		return round;
	}

	private startTimer(delayMs: number): TimerHandle {
		const handle = this.conf.clock.setTimeout(() => { void this.dispatch({ type: "timerFired" }); }, delayMs);

		// An injected clock's number may not be a Deno timer id, and unrefing a stranger's timer could stop an unrelated one.
		unref(handle, this.conf.clock === systemClock ? denoUnrefTimer() : undefined);

		return handle;
	}
}
