import type { OtlpPayload } from "./payloads.ts";

// What a field must hold: a value the function accepts, an array each of whose items has the one shape listed, or an
// object with these fields, where a name ending in "?" may be undefined.
type Shape = ((value: unknown) => boolean) | [Shape] | { [field: string]: Shape };

const string = (value: unknown) => typeof value === "string";
// The protobuf encoder writes these as varints, which loop forever on Infinity.
const uint = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
// The protobuf encoder reads a time with BigInt, which throws on anything but digits.
const nanos = (value: unknown) => typeof value === "string" && /^\d+$/.test(value);
// This library sends no span events or links.
const empty = (value: unknown) => Array.isArray(value) && value.length === 0;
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
				"spanId?": string,
				timeUnixNano: nanos,
				"traceId?": string,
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
				"parentSpanId?": string,
				spanId: string,
				startTimeUnixNano: nanos,
				status: { code: uint, "message?": string },
				traceId: string,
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

// A payload of this shape encodes in any batch, so one stored or enqueued item that is not never costs the others theirs.
// Every version since stored queues began, 2.4.0, builds payloads of this shape.
export function isOtlpPayload(value: unknown): value is OtlpPayload {
	return matches(value, logPayload) || matches(value, spanPayload);
}
