import { attributesOf, getNsTimestamp, type OtlpSpan, SPAN_KIND_INTERNAL, STATUS_CODE_ERROR, STATUS_CODE_UNSET, transportSpanOf } from "../otlp/payloads.ts";
import type { Clock } from "../primitives/clock.ts";
import { failureMessage } from "../credentials/span-values.ts";
import type { Metadata } from "../primitives/metadata.ts";
import { numberFieldAsString, stringField } from "../primitives/field-reads.ts";
import { parseTraceparent, parseTracestate, spanIdFrom, traceIdFrom } from "./traceparent.ts";
import type { TransportSpan } from "../primitives/transport-span.ts";

// A span just opened: it starts and ends at `startedAt`, in nanoseconds, and doesn't carry any attributes, events or links yet.
export function newSpan(fields: Pick<OtlpSpan, "kind" | "name" | "parentSpanId" | "spanId" | "traceId">, startedAt: string): OtlpSpan {

	return {
		attributes: [],
		droppedAttributesCount: 0,
		droppedEventsCount: 0,
		droppedLinksCount: 0,
		endTimeUnixNano: startedAt,
		events: [],
		links: [],
		startTimeUnixNano: startedAt,
		status: { code: STATUS_CODE_UNSET },
		...fields,
	};
}

// What openSpan reads of a Log's settings.
export type SpanOrigin = {
	clock: Clock,
	parentLog?: { sampled?: boolean, span: OtlpSpan, traceHeaders?: () => { tracestate?: string } },
	randomBytes: (size: number) => Uint8Array,
	spanName?: string,
	traceparent?: string,
	traceSampleRatio?: number,
	tracestate?: string,
};

// What childSpan, spanEnd and exportSpan read of a Log: the Log's clock, randomness, transports, sampled flag and own span.
// Of each transport, only its `span` method: the Transport contract sits in log/transport.ts, and
// imports point from log/ to tracing/.
export type SpanHost = Pick<SpanOrigin, "clock" | "randomBytes"> & { sampled: boolean, span: OtlpSpan, transports: readonly { span?: (span: TransportSpan) => void }[] };

// Reads the decision as OpenTelemetry's consistent probability sampling does: the trace id's last
// seven bytes are its randomness, and the trace is sampled where they reach the rejection threshold,
// (1 - ratio) × 2^56. BigInt, since 56 bits don't fit a number.
function sampledAtRatio(traceId: string, ratio: number | undefined): boolean {
	if (ratio === undefined) {
		return true;
	} else if (typeof ratio !== "number" || !(ratio >= 0 && ratio <= 1)) {
		throw new Error(`Invalid conf.traceSampleRatio: ${typeof ratio} ${String(ratio)}. The option takes a number from 0 to 1`);
	}

	return BigInt(`0x${traceId.slice(-14)}`) >= BigInt(Math.round((1 - ratio) * (2 ** 56)));
}

// The ratio is read for every Log, though it decides only a new trace, so an invalid one throws
// wherever it is set. The check sits in sampledAtRatio, beside the one rule that reads the value.
export function openSpan(conf: SpanOrigin): { sampled: boolean, span: OtlpSpan, tracestate: string } {
	const incoming = !conf.parentLog && conf.traceparent ? parseTraceparent(conf.traceparent) : null;
	// Read once: Stryker's instrumenting of a longer chain, `parentLog?.span.traceId`, throws without a parent.
	const parentSpan = conf.parentLog?.span;
	// The span id is drawn before the trace id, an order a consumer's `randomBytes` may rely on.
	const spanId = spanIdFrom(conf.randomBytes);
	const traceId = parentSpan?.traceId || incoming?.traceId || traceIdFrom(conf.randomBytes);
	const sampledByRatio = sampledAtRatio(traceId, conf.traceSampleRatio);
	// Read once, as parentSpan is. A parent without `traceHeaders`, as a Log before v2.7.0 is, has no tracestate.
	const parentHeaders = conf.parentLog?.traceHeaders?.();

	return {
		// A parent without `sampled`, as a Log of v2.3.0 is, counts as sampled.
		sampled: conf.parentLog ? conf.parentLog.sampled ?? true : incoming?.sampled ?? sampledByRatio,
		span: newSpan({
			kind: SPAN_KIND_INTERNAL,
			name: conf.spanName || "unnamed-span",
			parentSpanId: parentSpan?.spanId ?? incoming?.spanId,
			spanId,
			traceId,
		}, getNsTimestamp(conf.clock.now())),
		// The trace's own: a parent's, or else what came in beside the traceparent this Log joins.
		tracestate: (conf.parentLog ? parentHeaders?.tracestate : incoming && conf.tracestate && parseTracestate(conf.tracestate)) || "",
	};
}

export function childSpan(host: Pick<SpanHost, "clock" | "randomBytes" | "span">, name: string, kind: OtlpSpan["kind"]): OtlpSpan {
	return newSpan({
		kind,
		name,
		parentSpanId: host.span.spanId,
		spanId: spanIdFrom(host.randomBytes),
		traceId: host.span.traceId,
	}, getNsTimestamp(host.clock.now()));
}

// What a span failed with. `errorType`, the span's `error.type`, comes from one of the two functions
// below; `url` is the one a fetch handed the runtime, which may quote it back in the error's message.
export interface SpanFailure { error: unknown, errorType: string, url?: URL }

// A failed span's `error.type`: two published rules (README → "`log.fetch` in depth", → "Group logs into a
// trace"), so they stay apart until a major version. `_OTHER` is the fallback of OpenTelemetry's semantic conventions.
export function fetchErrorType(err: unknown): string {
	return stringField(err, "code") ?? numberFieldAsString(err, "code") ?? stringField(err, "name") ?? "fetch_error";
}

export function endErrorType(err: unknown): string {
	return stringField(err, "code") ?? stringField(err, "name") ?? "_OTHER";
}

// How a span ends. `attributes`: the metadata it is exported with. `fields`: what end() sets on the span. Its
// `attributes` key, the wire-form list, is set only where the span is sampled and has any, since README → Audience
// promises each documented span attribute on `log.span` as on the wire.
export interface SpanEnd {
	attributes: Metadata,
	fields: Pick<OtlpSpan, "endTimeUnixNano"> & Partial<Pick<OtlpSpan, "attributes" | "status">>,
}

export function spanEnd(host: Pick<SpanHost, "clock" | "sampled">, attributes: Metadata, failure?: SpanFailure): SpanEnd {
	const endTimeUnixNano = getNsTimestamp(host.clock.now());
	const status = failure ? { status: { code: STATUS_CODE_ERROR, message: failureMessage(failure.error, failure.url) } } : {};
	const ended = failure ? { ...attributes, "error.type": failure.errorType } : attributes;
	const spanAttributes = host.sampled ? attributesOf(ended) : [];

	return { attributes: ended, fields: { endTimeUnixNano, ...status, ...spanAttributes.length ? { attributes: spanAttributes } : {} } };
}

// Hands an ended span to each transport that takes spans, where its trace is sampled.
export function exportSpan(host: Pick<SpanHost, "sampled" | "transports">, span: OtlpSpan, attributes: Metadata): void {
	if (host.sampled) {
		for (const transport of host.transports) {
			transport.span?.(transportSpanOf(span, attributes));
		}
	}
}
