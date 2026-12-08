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
