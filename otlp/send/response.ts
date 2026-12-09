import { stringField } from "../../primitives/field-reads.ts";

// Why a batch was not delivered: whether to retry it, how long the collector asked the retry to wait, and what to report.
export type SendFailure = { message: string, reportAs?: string, retry: boolean, retryAfterMs?: number, status?: number };

// What a response status means for its batch: undefined when delivered, else whether to retry and what to report.
export function statusFailure(status: number): SendFailure | undefined {
	if (status >= 200 && status < 300) {
		return undefined;
	}

	return {
		message: "Non-ok return status",
		...status === 401 || status === 403 ? { reportAs: "OTLP export unauthorized, batch dropped" } : {},
		retry: status === 408 || status === 429 || status >= 500,
		status,
	};
}

// OTLP/HTTP asks a client to wait as long as a 429's or 503's Retry-After says, so the header is read on those two alone.
//
// Retry-After holds delay-seconds or an HTTP-date. Of the dates, only the IMF-fixdate is read: it is what
// toUTCString() writes, so every runtime parses it alike, where the two obsolete forms parse differently or
// not at all. For a value read neither way, the queue's own backoff sets the wait.
export function retryAfter(res: { headers: Headers, status: number }, nowMs: number): { retryAfterMs?: number } {
	const value = res.status === 429 || res.status === 503 ? res.headers.get("Retry-After") : null;

	if (value === null) return {};
	if (/^\d+$/.test(value)) return { retryAfterMs: Number(value) * 1000 };

	const dueMs = Date.parse(value);

	// The round trip also refuses a date that doesn't exist, such as 31 Feb, which some runtimes roll over.
	return new Date(dueMs).toUTCString() === value ? { retryAfterMs: Math.max(dueMs - nowMs, 0) } : {};
}

// OTLP partialSuccess: proto3 JSON writes the int64 count as a string, some collectors as a number.
export function partialRejection(body: unknown): { message?: string, rejected: number } | undefined {
	const partial: unknown = typeof body === "object" && body !== null ? Reflect.get(body, "partialSuccess") : undefined;

	if (typeof partial !== "object" || partial === null) return undefined;

	const count: unknown = Reflect.get(partial, "rejectedLogRecords") ?? Reflect.get(partial, "rejectedSpans");
	const rejected = typeof count === "number" ? count : typeof count === "string" ? Number(count) : 0;

	return rejected > 0 ? { message: stringField(partial, "errorMessage"), rejected } : undefined;
}

// A protobuf message's fields by number: a varint's value or a length-delimited field's bytes, the last of a repeated
// field winning. A field of another wire type is skipped, and a message that ends short or isn't one reads as far as it goes.
function protobufFields(bytes: Uint8Array): Map<number, number | Uint8Array> {
	const fields = new Map<number, number | Uint8Array>();
	let pos = 0;
	const varint = (): number => {
		let value = 0;
		let scale = 1;
		let byte: number;

		do {
			byte = bytes[pos++];
			value += (byte & 0x7f) * scale;
			scale *= 128;
		} while (byte & 0x80);

		return value;
	};

	while (pos < bytes.length) {
		const tag = varint();
		const wireType = tag & 7;
		const fieldNo = tag >> 3;

		if (wireType === 0) {
			fields.set(fieldNo, varint());
		} else if (wireType === 2) {
			const length = varint();

			fields.set(fieldNo, bytes.subarray(pos, pos + length));
			pos += length;
		} else if (wireType === 1) {
			pos += 8;
		} else if (wireType === 5) {
			pos += 4;
		} else {
			break;
		}
	}

	return fields;
}

// OTLP partialSuccess in a protobuf response, `body` the bytes of an ExportLogsServiceResponse or an
// ExportTraceServiceResponse. Both put the partial success in field 1, its rejected count in field 1 and its
// message in field 2. The message is decoded without TextDecoder, which React Native's Hermes lacks.
export function protobufPartialRejection(body: unknown): { message?: string, rejected: number } | undefined {
	const partial = protobufFields(new Uint8Array(body as ArrayBuffer)).get(1);

	if (typeof partial !== "object") return undefined;

	const fields = protobufFields(partial);
	const rejected = fields.get(1);
	const text = fields.get(2);
	let message: string | undefined;

	try {
		message = typeof text === "object" ? decodeURIComponent(Array.from(text, byte => `%${(byte + 256).toString(16).slice(1)}`).join("")) : undefined;
	} catch {
		// A message that isn't UTF-8 is left out; the count is still reported.
	}

	return typeof rejected === "number" && rejected > 0 ? { message, rejected } : undefined;
}
