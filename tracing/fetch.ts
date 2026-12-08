import { buildUrlFull, parseHttpUrl } from "../credentials/url-full.ts";
import { childSpan, exportSpan, fetchErrorType, spanEnd, type SpanFailure, type SpanHost } from "./spans.ts";
import { formatTraceparent } from "./traceparent.ts";
import type { Metadata } from "../primitives/metadata.ts";
import { type OtlpSpan, SPAN_KIND_CLIENT, STATUS_CODE_ERROR, STATUS_CODE_UNSET } from "../otlp/payloads.ts";
import { redactHeaderCredential } from "../credentials/span-values.ts";

// What log.fetch reads of its Log, as plain values a test can hand it.
export type FetchTrace = SpanHost & {
	captureQuery?: boolean,
	captureRequestHeaders?: string[],
	captureResponseHeaders?: string[],
	context: Metadata,
	// The platform's fetch, which every request goes through, traced or not.
	fetch: (input: Request | URL | string, init?: RequestInit) => Promise<Response>,
	// The trace's W3C `tracestate`, "" where it has none.
	tracestate: string,
	warn: (msg: string) => void,
};

// An invalid name makes headers.get throw, which must never cost the platform's result.
export function capturedHeaders(trace: FetchTrace, option: "captureRequestHeaders" | "captureResponseHeaders", headers: Headers): Metadata {
	const prefix = option === "captureRequestHeaders" ? "http.request.header." : "http.response.header.";
	const captured: Metadata = {};

	for (const [index, name] of (trace[option] ?? []).entries()) {
		let key: string;
		let value: string | null;

		try {
			key = name.toLowerCase();
			value = headers.get(name);
		} catch {
			// The index, never the name: an invalid one may be a whole header line, value and all.
			try {
				trace.warn(`@larvit/log: ${option}[${index}] is not a valid header name, so log.fetch skips it`);
			} catch {
				// A formatter that throws costs the warning.
			}

			continue;
		}

		if (value !== null) {
			captured[prefix + key] = redactHeaderCredential(key, value);
		}
	}

	return captured;
}

// Every attribute known from the url alone, so a request whose method can't be read, or that fails to build, still records them.
export function requestAttributes(trace: FetchTrace, url: URL): Metadata {
	return {
		"server.address": url.hostname,
		...url.port ? { "server.port": Number(url.port) } : {},
		"url.full": buildUrlFull(url, trace.captureQuery === true),
		"url.scheme": url.protocol.replace(/:$/, ""),
	};
}

export function responseAttributes(trace: FetchTrace, res: Pick<Response, "headers" | "status">): Metadata {
	return { "http.response.status_code": res.status, ...capturedHeaders(trace, "captureResponseHeaders", res.headers) };
}

export const spanStatusCode = (status: number) => status >= 400 ? STATUS_CODE_ERROR : STATUS_CODE_UNSET;

export function fetchFailure(err: unknown, url: URL): SpanFailure {
	return { error: err, errorType: fetchErrorType(err), url };
}

// What goes to the platform's fetch, carrying `traceparent` unless the caller set one, and beside
// it the trace's `tracestate`, unless the caller set either header.
// A spread drops a Request's method, body, signal and other settings, which are prototype getters.
// So the platform builds the request from it, as fetch(url, init) would, and both headers go on that.
function outgoing(url: URL, init: RequestInit | undefined, traceparent: string, tracestate: string): { headers: Headers, request?: Request } {
	const request = typeof Request === "function" && init instanceof Request ? new Request(url, init) : undefined;
	const headers = request?.headers ?? new Headers(init?.headers);

	if (!headers.has("traceparent")) {
		headers.set("traceparent", traceparent);

		if (tracestate && !headers.has("tracestate")) {
			headers.set("tracestate", tracestate);
		}
	}

	return { headers, request };
}

// Semconv's name for a client span whose method it doesn't know; log.fetch has no url template, so a span is named by its method alone.
const UNKNOWN_METHOD_SPAN_NAME = "HTTP";

// What the span says of a request so far, and at the end beside the response or the error thrown.
type SpanSoFar = { attributes: Metadata, name: string, statusCode: number };
type FetchOutcome = SpanSoFar & ({ failure: SpanFailure, res?: undefined } | { failure?: undefined, res: Response });

// Sends the request. A thrown error comes back as `failure`, beside what was known of the request
// when it was thrown, so the caller exports the span either way.
async function sendTraced(trace: FetchTrace, url: URL, init: RequestInit | undefined, started: OtlpSpan): Promise<FetchOutcome> {
	let known: SpanSoFar = { attributes: { ...trace.context }, name: UNKNOWN_METHOD_SPAN_NAME, statusCode: STATUS_CODE_UNSET };

	try {
		known = { ...known, attributes: { ...known.attributes, ...requestAttributes(trace, url) } };

		const method = (init?.method ?? "GET").toUpperCase();

		known = { ...known, attributes: { ...known.attributes, "http.request.method": method }, name: method || UNKNOWN_METHOD_SPAN_NAME };

		const { headers, request } = outgoing(url, init, formatTraceparent(started.traceId, started.spanId, trace.sampled), trace.tracestate);

		known = { ...known, attributes: { ...known.attributes, ...capturedHeaders(trace, "captureRequestHeaders", headers) } };

		const res = await (request ? trace.fetch(request) : trace.fetch(url, { ...init, headers }));

		known = { ...known, statusCode: spanStatusCode(res.status) };

		return { ...known, attributes: { ...known.attributes, ...responseAttributes(trace, res) }, res };
	} catch (err) {
		return { ...known, failure: fetchFailure(err, url) };
	}
}

// A throwing clock or queue costs the span, never the platform's result.
async function tracedFetch(trace: FetchTrace, url: URL, init: RequestInit | undefined): Promise<Response> {
	let started: OtlpSpan;

	try {
		started = childSpan(trace, UNKNOWN_METHOD_SPAN_NAME, SPAN_KIND_CLIENT);
	} catch {
		return trace.fetch(url, init);
	}

	const sent = await sendTraced(trace, url, init, started);

	try {
		const end = spanEnd(trace, sent.attributes, sent.failure);

		exportSpan(trace, { ...started, name: sent.name, status: { code: sent.statusCode }, ...end.fields }, end.attributes);
	} catch {
		// The span is dropped.
	}

	if (sent.failure) {
		throw sent.failure.error;
	}

	return sent.res;
}

// The page's address, which a relative url resolves against; undefined outside a browser, where the getter throws,
// or where href is not a string. `scope` is the global object, which a test passes a stand-in for.
export function pageHref(scope: object = globalThis): string | undefined {
	let href: unknown;

	try {
		const location: unknown = Reflect.get(scope, "location");

		// The guard only satisfies the type: `Reflect.get` throws on a non-object, and the catch turns that into undefined too.
		href = typeof location === "object" && location !== null ? Reflect.get(location, "href") : undefined;
	} catch {
		// The address stays undefined.
	}

	return typeof href === "string" ? href : undefined;
}

// The signature takes a string or a URL, but a JS caller can pass a Request. A Request has no href, and String() of it
// is "[object Request]", which a browser resolves against the page into a url the caller never meant.
export function isStringOrUrl(input: unknown): input is string | URL {
	return typeof input === "string" || (typeof input === "object" && input !== null && typeof Reflect.get(input, "href") === "string");
}

// log.fetch as a whole. Two kinds of input go to the platform untraced: one that is no string or URL, such as a Request,
// and a url `parseHttpUrl` rejects (unparsable, or not `http:` or `https:`). Any other is traced. `track` gets a
// promise that settles once the traced request settles, with its span queued or dropped. `track` isn't called for an
// untraced input.
export function traceFetch(trace: FetchTrace, input: string | URL, init: RequestInit | undefined, track: (spanQueued: Promise<void>) => void): Promise<Response> {
	const url = isStringOrUrl(input) ? parseHttpUrl(input, pageHref()) : undefined;

	if (!url) {
		return trace.fetch(input, init);
	}

	// Registered synchronously, so a later await log.flush() delivers a fire-and-forget log.fetch().
	// Settled on the caller's promise, never tracked from it: a handler there would mark its rejection handled.
	let settle: () => void = () => {};

	track(new Promise<void>(resolve => { settle = resolve; }));

	return tracedFetch(trace, url, init).finally(() => { settle(); });
}
