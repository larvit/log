import type { Attributes, AttributeValue, Span, SpanContext, SpanOptions, SpanStatus, TimeInput } from "@opentelemetry/api";
import { attributesOf, getNsTimestamp, type OtlpSpan, STATUS_CODE_ERROR, STATUS_CODE_OK, STATUS_CODE_UNSET } from "../otlp/payloads.ts";
import { exportSpan, newSpan } from "../tracing/spans.ts";
import type { Log } from "../log/log.ts";
import type { Metadata } from "../primitives/metadata.ts";
import { redactedRecordedAttribute, redactedRecordedValue } from "../credentials/span-values.ts";
import { spanIdFrom, traceIdFrom } from "../tracing/traceparent.ts";
import { transportsOf } from "../log/transport.ts";

// A number below the process's start counts from it, as performance.now() does: the rule of
// `timeInputToHrTime` in @opentelemetry/core, which instrumentation written against the SDK relies on.
function epochMs(time: Date | number): number {
	if (time instanceof Date) return time.getTime();

	const processStart = globalThis.performance?.timeOrigin;

	return processStart !== undefined && time < processStart ? processStart + time : time;
}

// A time that is no time, such as NaN or an HrTime with a fraction, reads as now: a throw here
// would surface inside the instrumented library's own call.
function nsTimestamp(time: TimeInput | undefined, log: Log): string {
	if (Array.isArray(time)) {
		if (time.length === 2 && time.every(Number.isSafeInteger)) return String((BigInt(time[0]) * BigInt(1000000000)) + BigInt(time[1]));
	} else if (time !== undefined && Number.isFinite(epochMs(time))) {
		return getNsTimestamp(epochMs(time));
	}

	return getNsTimestamp(log.conf.clock.now());
}

// OTLP numbers the kinds one above OpenTelemetry's API, whose 0 is INTERNAL.
const OTLP_KINDS = [1, 2, 3, 4, 5] as const;

// Exported once, as a copy, when it ends: whatever is set on it later is never exported.
export class RecordedSpan implements Span {
	private readonly attributes: Metadata;
	private ended = false;
	private readonly log: Log;
	private readonly span: OtlpSpan;
	// The parent's, so a propagator hands on the trace's `tracestate` from this span too.
	private readonly traceState: SpanContext["traceState"];

	constructor(log: Log, scope: Metadata, name: string, options: SpanOptions, parent: SpanContext | undefined) {
		this.log = log;
		this.attributes = { ...scope };
		this.traceState = parent?.traceState;
		this.span = newSpan({
			kind: OTLP_KINDS[options.kind ?? 0] ?? 1,
			name,
			parentSpanId: parent?.spanId,
			spanId: spanIdFrom(log.conf.randomBytes),
			traceId: parent?.traceId ?? traceIdFrom(log.conf.randomBytes),
		}, nsTimestamp(options.startTime, log));
		this.span.droppedLinksCount = options.links?.length ?? 0;
		this.setAttributes(options.attributes ?? {});
	}

	addEvent(): this {
		this.span.droppedEventsCount++;

		return this;
	}

	addLink(): this {
		return this.addLinks([undefined]);
	}

	addLinks(links: unknown[]): this {
		this.span.droppedLinksCount += links.length;

		return this;
	}

	end(endTime?: TimeInput): void {
		if (this.ended) return;

		this.ended = true;

		// The span's own attribute wins over the Log's context, as a log.fetch span's does.
		const attributes: Metadata = { ...this.log.context };

		for (const [key, value] of Object.entries(this.attributes)) {
			attributes[key] = typeof value === "string" ? redactedRecordedAttribute(key, value) : value;
		}

		const status = this.span.status.message === undefined ? this.span.status : { ...this.span.status, message: redactedRecordedValue(this.span.status.message) };
		const span = { ...this.span, attributes: attributesOf(attributes), endTimeUnixNano: nsTimestamp(endTime, this.log), name: redactedRecordedValue(this.span.name), status };

		// Over the Log's documented fields, so the hand-off adds no member to Log.
		exportSpan({ sampled: this.log.sampled, transports: transportsOf(this.log.conf) }, span, attributes);
	}

	isRecording(): boolean {
		return !this.ended;
	}

	// OpenTelemetry records an exception as an event.
	recordException(): void {
		this.addEvent();
	}

	// OpenTelemetry's API ignores a null or undefined value.
	setAttribute(key: string, value: AttributeValue | null | undefined): this {
		if (value === undefined || value === null) return this;

		if (typeof value === "boolean" || typeof value === "number" || typeof value === "string") {
			this.attributes[key] = value;
		} else {
			this.span.droppedAttributesCount++;
		}

		return this;
	}

	setAttributes(attributes: Attributes): this {
		for (const key of Object.keys(attributes)) {
			this.setAttribute(key, attributes[key]);
		}

		return this;
	}

	// OpenTelemetry's API: OK is final, UNSET is ignored, and only ERROR carries a message.
	setStatus({ code, message }: SpanStatus): this {
		if (this.span.status.code === STATUS_CODE_OK || code === STATUS_CODE_UNSET) return this;

		// OTLP numbers the status codes as OpenTelemetry's API does.
		this.span.status = code === STATUS_CODE_ERROR && message ? { code, message } : { code };

		return this;
	}

	spanContext(): SpanContext {
		return { spanId: this.span.spanId, traceFlags: 1, traceId: this.span.traceId, ...this.traceState ? { traceState: this.traceState } : {} };
	}

	updateName(name: string): this {
		this.span.name = name;

		return this;
	}
}
