import type { Metadata } from "./metadata.ts";

// An ended span of a sampled trace, as a transport is handed it: README → Transports → Write your own.
export type TransportSpan = {
	// What the span is exported with: the context of the Log that ended it, with `error.type` and, on
	// a log.fetch span, its HTTP attributes.
	attributes: Metadata;
	// How many of each the span could not record.
	dropped: { attributes: number, events: number, links: number };
	// Epoch milliseconds, with a fraction where the clock gave one, as `startMsTimestamp` is.
	endMsTimestamp: number;
	kind: "client" | "consumer" | "internal" | "producer" | "server";
	name: string;
	parentSpanId?: string;
	spanId: string;
	startMsTimestamp: number;
	status: { code: "error" | "ok" | "unset", message?: string };
	traceId: string;
};
