import type { Clock, TimerHandle } from "../../primitives/clock.ts";
import { encodeBatch, KEEPALIVE_MAX_BYTES, type QueuedItem, utf8Length } from "./batch.ts";
import { type EndpointConf, otlpPath, plainHttpWarnings, requestHeaders, resolveEndpoint } from "./endpoint.ts";
import { type Metadata, withoutUndefined } from "../../primitives/metadata.ts";
import { partialRejection, protobufPartialRejection, retryAfter, type SendFailure, statusFailure } from "./response.ts";
import { stringField } from "../../primitives/field-reads.ts";

const OTLP_EXPORT_TIMEOUT_MS = 3000;

// Read live, so a rotated otlpAdditionalHeaders reaches the next send.
type SenderConf = EndpointConf & { clock: Clock, fetch?: typeof fetch, otlpProtocol: "http/json" | "http/protobuf" };

type Report = (msg: string, metadata: Metadata) => void;

// The HTTP send of one batch: the endpoint's headers, the encoded body, a timeout, and what the response means.
export class OtlpSender {
	private readonly conf: SenderConf;
	private readonly headers: Headers;
	private readonly plainHttpHost?: string;
	private readonly protobuf: boolean;
	private readonly report: Report;
	private readonly url: string;
	private readonly warn: (msg: string) => void;

	// `report` is the caller's guarded one.
	constructor(conf: SenderConf, report: Report, warn: (msg: string) => void) {
		const { authorization, plainHttpHost, url } = resolveEndpoint(conf, warn);

		this.conf = conf;
		this.plainHttpHost = plainHttpHost;
		this.protobuf = conf.otlpProtocol === "http/protobuf";
		this.report = report;
		this.warn = warn;
		this.url = url;
		this.headers = new Headers({ "Content-Type": this.protobuf ? "application/x-protobuf" : "application/json" });

		if (authorization) {
			this.headers.set("Authorization", authorization);
		}
	}

	async send(batch: QueuedItem[]): Promise<SendFailure | undefined> {
		const { failure, headers } = requestHeaders(this.headers, this.conf.otlpAdditionalHeaders);

		if (failure) {
			return { message: failure, reportAs: "OTLP export headers invalid, batch dropped", retry: false };
		}

		if (this.plainHttpHost !== undefined) {
			for (const msg of plainHttpWarnings(headers, this.plainHttpHost, this.conf.otlpAdditionalHeaders)) {
				this.warn(msg);
			}
		}

		const encoded = encodeBatch(batch, this.protobuf);

		if ("failure" in encoded) {
			return encoded.failure;
		}

		const { body } = encoded;
		const bytes = typeof body === "string" ? utf8Length(body) : body.length;

		// AbortController + cleared timer works in browsers and Node, and never leaves a dangling timer.
		const controller = new AbortController();
		let abortTimer: TimerHandle | undefined;

		// Called bare: a browser's fetch throws when its `this` is the conf.
		const send = this.conf.fetch ?? fetch;

		const post = (keepalive: boolean) => send(this.url + otlpPath(batch[0].payload), { body, headers, keepalive, method: "POST", signal: controller.signal });

		try {
			// Inside the try, so a clock whose setTimeout throws fails this send, kept for retry, never the round.
			abortTimer = this.conf.clock.setTimeout(() => controller.abort(), OTLP_EXPORT_TIMEOUT_MS);

			const keepalive = bytes <= KEEPALIVE_MAX_BYTES;
			// A browser refuses a keepalive request, throwing as on a network error, when the keepalive requests in
			// flight on its page, the app's own included, would then hold over 64 KiB together. So a keepalive send
			// that throws goes again at once without keepalive. If the page unloads before that send ends, the browser
			// cancels it. On a real network error, the second send fails too.
			const res = await post(keepalive).catch(async (err: unknown) => {
				if (!keepalive || controller.signal.aborted) throw err;

				return await post(false);
			});
			// Chromium counts a keepalive request against its page's 64 KiB until its response's body is read, so the
			// body is read even where nothing uses it: a protobuf one, or a failed status's.
			const answer: unknown = await (this.protobuf ? res.arrayBuffer() : res.json()).catch(() => undefined);
			const rejected = statusFailure(res.status);

			if (rejected) {
				return { ...rejected, ...retryAfter(res, this.conf.clock.now()) };
			}

			const rejection = (this.protobuf ? protobufPartialRejection : partialRejection)(answer);

			if (rejection) {
				this.report("OTLP export partially rejected", { ...this.describe(batch, { message: rejection.message, status: res.status }), rejected: rejection.rejected });
			}

			return undefined;
		} catch (err) {
			return { message: stringField(err, "message") ?? "Unknown error sending to OTLP", retry: true };
		} finally {
			try {
				this.conf.clock.clearTimeout(abortTimer);
			} catch {
				// The timer left armed only aborts a request that has settled.
			}
		}
	}

	describe(batch: QueuedItem[], outcome: { message?: string, status?: number }): Metadata {
		const path = otlpPath(batch[0].payload);

		return withoutUndefined({ error: outcome.message, items: batch.length, path, status: outcome.status, url: this.url + path });
	}
}
