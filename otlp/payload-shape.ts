import { type OtlpPayload, PAYLOAD_KEYS } from "./payloads.ts";

// What a field must hold: a value the function accepts, an array each of whose items has the one shape listed, or an
// object with these fields, where a name ending in "?" may be undefined.
type Shape = ((value: unknown) => boolean) | [Shape] | { [field: string]: Shape };

const string = (value: unknown) => typeof value === "string";
// The protobuf encoder writes these as varints, which loop forever on Infinity.
const uint = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0;
// The protobuf encoder reads a time with BigInt, which throws on a string such as "soon" or "1.5".
const nanos = (value: unknown) => typeof value === "string" && /^\d+$/.test(value);
// This library sends no span events or links.
const empty = (value: unknown) => Array.isArray(value) && value.length === 0;
// An id is hex, two characters per byte of its OTLP length; a receiver rejects the whole request over one that isn't.
const id = (bytes: number) => (value: unknown) => typeof value === "string" && new RegExp(`^[0-9a-f]{${bytes * 2}}$`, "i").test(value);
// Where an id may be left out, it may also be empty: the protobuf encoder leaves it out, and a receiver reads JSON's "" as
// no id.
const idOrEmpty = (bytes: number) => (value: unknown) => value === "" || id(bytes)(value);
const attributes: Shape = [{ key: string, value: { stringValue: string } }];
const scope: Shape = { name: string, "version?": string };

const logPayload: Shape = {
	resourceLogs: [{
		resource: { attributes },
		scopeLogs: [{
			logRecords: [{
				"attributes?": attributes,
				body: { stringValue: string },
				"flags?": uint,
				severityNumber: uint,
				severityText: string,
				"spanId?": idOrEmpty(8),
				timeUnixNano: nanos,
				"traceId?": idOrEmpty(16),
			}],
			"scope?": scope,
		}],
	}],
};

const spanPayload: Shape = {
	resourceSpans: [{
		resource: { attributes, droppedAttributesCount: uint },
		scopeSpans: [{
			scope,
			spans: [{
				attributes,
				droppedAttributesCount: uint,
				droppedEventsCount: uint,
				droppedLinksCount: uint,
				endTimeUnixNano: nanos,
				events: empty,
				kind: uint,
				links: empty,
				name: string,
				"parentSpanId?": idOrEmpty(8),
				spanId: id(8),
				startTimeUnixNano: nanos,
				status: { code: uint, "message?": string },
				traceId: id(16),
			}],
		}],
	}],
};

function matches(value: unknown, shape: Shape): boolean {
	if (typeof shape === "function") {
		return shape(value);
	}

	if (Array.isArray(shape)) {
		return Array.isArray(value) && value.every(item => matches(item, shape[0]));
	}

	return typeof value === "object" && value !== null && Object.entries(shape).every(([name, fieldShape]) => {
		const field: unknown = Reflect.get(value, name.replace("?", ""));

		return (name.endsWith("?") && field === undefined) || matches(field, fieldShape);
	});
}

// A payload of this shape encodes in any batch, so the queue drops one that isn't before it can fail the payloads
// batched with it. Every version since stored queues began, 2.4.0, builds payloads of this shape.
export function isOtlpPayload(value: unknown): value is OtlpPayload {
	// Its kind is decided as byKind decides it, so the payload is checked as what it will be encoded as.
	return typeof value === "object" && value !== null && matches(value, PAYLOAD_KEYS.logs in value ? logPayload : spanPayload);
}
