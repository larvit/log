import { type LogLevel, LogLevels } from "../primitives/levels.ts";
import type { Metadata } from "../primitives/metadata.ts";
import { sdkLanguage } from "../primitives/process-env.ts";
import type { TransportSpan } from "../primitives/transport-span.ts";

export type OtlpAttribute = {
	key: string,
	value: {
		stringValue: string
	}
};

export type OtlpScope = { name: string, version?: string };

export type OtlpLogPayload = {
	resourceLogs: {
		resource: {
			attributes: OtlpAttribute[],
		},
		scopeLogs: {
			logRecords: {
				attributes?: OtlpAttribute[],
				body: {
					stringValue: string,
				},
				// The W3C trace flags in the low 8 bits: 1 where the trace is sampled. Optional, so a payload
				// persisted by an earlier version still sends.
				flags?: number,
				severityNumber: number,
				severityText: string,
				spanId?: string,
				timeUnixNano: string,
				traceId?: string,
			}[],
			scope?: OtlpScope,
		}[],
	}[],
};

export type OtlpSpan = {
	attributes: OtlpAttribute[],
	droppedAttributesCount: number,
	droppedEventsCount: number,
	droppedLinksCount: number,
	endTimeUnixNano: string,
	events: [],
	kind: 0 | 1 | 2 | 3 | 4 | 5,
	links: [],
	name: string,
	parentSpanId?: string,
	spanId: string,
	startTimeUnixNano: string,
	status: { code: number, message?: string },
	traceId: string,
};

export type OtlpSpanPayload = {
	resourceSpans: {
		resource: {
			attributes: OtlpAttribute[],
			droppedAttributesCount: number,
		},
		scopeSpans: {
			scope: OtlpScope,
			spans: OtlpSpan[],
		}[],
	}[],
};

type PayloadByKind = { logs: OtlpLogPayload, traces: OtlpSpanPayload };

type OtlpKind = keyof PayloadByKind;

export type OtlpPayload = PayloadByKind[OtlpKind];

export const PAYLOAD_KEYS: { [K in OtlpKind]: keyof PayloadByKind[K] } = { logs: "resourceLogs", traces: "resourceSpans" };

const SCOPE = { name: "@larvit/log", version: "__version__" } as const satisfies OtlpScope;

const SDK_LANGUAGE = sdkLanguage();

// OTLP's Span.SpanKind and Status.StatusCode enum values.
export const SPAN_KIND_INTERNAL = 1;
export const SPAN_KIND_CLIENT = 3;
export const STATUS_CODE_UNSET = 0;
export const STATUS_CODE_OK = 1;
export const STATUS_CODE_ERROR = 2;

// The one branch on a payload's kind, so a new kind fails to compile at every caller.
export function byKind<R>(payload: OtlpPayload, handlers: { [K in OtlpKind]: (payload: PayloadByKind[K]) => R }): R {
	if (PAYLOAD_KEYS.logs in payload) {
		return handlers.logs(payload);
	}

	if (PAYLOAD_KEYS.traces in payload) {
		return handlers.traces(payload);
	}

	return payload satisfies never;
}

export function payloadKind(payload: OtlpPayload): OtlpKind {
	return byKind<OtlpKind>(payload, { logs: () => "logs", traces: () => "traces" });
}

export function getNsTimestamp(msTimestamp: number): string {
	const seconds = Math.floor(msTimestamp / 1000);
	// A performance.now()-based clock hands back fractions finer than a nanosecond.
	const nanos = Math.round((msTimestamp % 1000) * 1000000);

	const totalNanos = (BigInt(seconds) * BigInt(1000000000)) + BigInt(nanos);

	return totalNanos.toString();
}

// The resource keys besides service.name that this library takes from an entry: the service's version, namespace
// and instance (https://opentelemetry.io/docs/specs/semconv/registry/attributes/service/), and its environment under
// both its names (https://opentelemetry.io/docs/specs/semconv/registry/attributes/deployment/).
// In a fixed order, so entries whose keys and values match share one resource in a batch.
const RESOURCE_KEYS = ["deployment.environment", "deployment.environment.name", "service.instance.id", "service.namespace", "service.version"];

function buildResourceAttributes(attributes: Metadata): OtlpAttribute[] {
	return [
		{ key: "service.name", value: { stringValue: String(attributes["service.name"] || "unnamed-service") } },
		...RESOURCE_KEYS.filter(key => key in attributes).map(key => ({ key, value: { stringValue: String(attributes[key]) } })),
		{ key: "telemetry.sdk.language", value: { stringValue: SDK_LANGUAGE } },
		{ key: "telemetry.sdk.name", value: { stringValue: SCOPE.name } },
		{ key: "telemetry.sdk.version", value: { stringValue: SCOPE.version } },
	];
}

// service.name is carried on the resource only. A key of RESOURCE_KEYS stays on each record and span too, as it did
// before it went on the resource: moving it off them in a minor would break a query that reads it there
// (README → Audience).
export function attributesOf(attributes: Metadata): OtlpAttribute[] {
	return Object.entries(attributes)
		.filter(([key]) => key !== "service.name")
		.map(([key, value]) => ({ key, value: { stringValue: String(value) } }));
}

// Unredacted, per README → Credentials in a captured value: the message, metadata and context are
// the caller's own text.
export function buildLogPayload(opts: {
	attributes: Metadata,
	logLevel: LogLevel,
	msg: string,
	msTimestamp: number,
	sampled: boolean,
	span: Pick<OtlpSpan, "spanId" | "traceId">,
}): OtlpLogPayload {
	const { attributes, logLevel, msTimestamp, msg, sampled, span } = opts;

	const recordAttributes = attributesOf(attributes);

	return {
		resourceLogs: [{
			resource: { attributes: buildResourceAttributes(attributes) },
			scopeLogs: [{
				logRecords: [{
					...recordAttributes.length ? { attributes: recordAttributes } : {},
					body: { stringValue: msg },
					flags: sampled ? 1 : 0,
					severityNumber: LogLevels[logLevel].severityNumber,
					severityText: LogLevels[logLevel].severityText,
					spanId: span.spanId,
					timeUnixNano: getNsTimestamp(msTimestamp),
					traceId: span.traceId,
				}],
				scope: { ...SCOPE },
			}],
		}],
	};
}

// OTLP's numbers for a span's kind and status code, each name at its number: a kind's one above its index, since
// OTLP's 0 is "unspecified".
const KINDS = ["internal", "server", "client", "producer", "consumer"] as const;
const KIND_NUMBERS = { client: 3, consumer: 5, internal: 1, producer: 4, server: 2 } as const;
const STATUS_CODES = ["unset", "ok", "error"] as const;

// A double holds epoch milliseconds to about a quarter of a microsecond, so a time read off a clock in
// milliseconds comes back as it was, and one recorded finer, as an OpenTelemetry HrTime can be, is rounded.
function msTimestampOf(nsTimestamp: string): number {
	const nanos = BigInt(nsTimestamp);

	return Number(nanos / BigInt(1000000)) + (Number(nanos % BigInt(1000000)) / 1000000);
}

// A span as a transport is handed it: a new object on each call, so no transport sees what another wrote.
// `attributes` is the metadata that `span.attributes` was made from.
export function transportSpanOf(span: OtlpSpan, attributes: Metadata): TransportSpan {
	return {
		attributes: { ...attributes },
		dropped: { attributes: span.droppedAttributesCount, events: span.droppedEventsCount, links: span.droppedLinksCount },
		endMsTimestamp: msTimestampOf(span.endTimeUnixNano),
		kind: KINDS[span.kind - 1] ?? "internal",
		name: span.name,
		...span.parentSpanId === undefined ? {} : { parentSpanId: span.parentSpanId },
		spanId: span.spanId,
		startMsTimestamp: msTimestampOf(span.startTimeUnixNano),
		status: { code: STATUS_CODES[span.status.code] ?? "unset", ...span.status.message === undefined ? {} : { message: span.status.message } },
		traceId: span.traceId,
	};
}

// Unredacted: callers redact what they capture into `attributes`, and per README → Credentials in a
// captured value, the context and span name go as written. `service.name` goes on the resource only.
export function buildSpanPayload(span: TransportSpan): OtlpSpanPayload {
	return {
		resourceSpans: [{
			resource: {
				attributes: buildResourceAttributes(span.attributes),
				droppedAttributesCount: 0,
			},
			scopeSpans: [{
				scope: { ...SCOPE },
				spans: [{
					attributes: attributesOf(span.attributes),
					droppedAttributesCount: span.dropped.attributes,
					droppedEventsCount: span.dropped.events,
					droppedLinksCount: span.dropped.links,
					endTimeUnixNano: getNsTimestamp(span.endMsTimestamp),
					events: [],
					kind: KIND_NUMBERS[span.kind],
					links: [],
					name: span.name,
					...span.parentSpanId === undefined ? {} : { parentSpanId: span.parentSpanId },
					spanId: span.spanId,
					startTimeUnixNano: getNsTimestamp(span.startMsTimestamp),
					status: { code: STATUS_CODES.indexOf(span.status.code), ...span.status.message === undefined ? {} : { message: span.status.message } },
					traceId: span.traceId,
				}],
			}],
		}],
	};
}

export function isOtlpPayload(value: unknown): value is OtlpPayload {
	return typeof value === "object" && value !== null
		&& Object.values(PAYLOAD_KEYS).some(key => Array.isArray(Reflect.get(value, key)));
}
