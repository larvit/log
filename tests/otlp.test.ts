import { callHeader, exportedRecords, exportedSpans, fakeClock, fakeStorage, fetchRecorder, nanos, nextTurn, reportSink, response, storedRecords, thrown, waitFor, withGlobals } from "./test-doubles.ts";
import { type Clock, Log, type Metadata, type OtlpPayload, type OtlpQueue, otlpTransport, Queue, type QueueStorage, type TimerHandle } from "../index.ts";
import { encodeBatch } from "../otlp/send/batch.ts";
import { ExportScheduler, transition, unref } from "../otlp/queue/export-scheduler.ts";
import { isOtlpPayload } from "../otlp/payload-shape.ts";
import { partialRejection, protobufPartialRejection, retryAfter, statusFailure } from "../otlp/send/response.ts";
import { pbDecode, pbDecodeLogs, pbDecodeSpans, pbLogBodies, pbMsg } from "./protobuf-decode.ts";
import { plainHttpWarnings } from "../otlp/send/endpoint.ts";
import { saveTransition } from "../otlp/queue/queue-storage.ts";
import { sdkLanguage } from "../primitives/process-env.ts";
import { systemClock } from "../primitives/clock.ts";
import test from "./tap.ts";

// The failure sink of a scheduler whose test expects no effect to throw.
const throwFailure = (err: unknown) => { throw err; };

test("a transient export failure keeps the batch queued, reports one line and the retry delivers it", async t => {
	const refused = fetchRecorder(() => { throw new Error("connection refused"); });
	const delivering = fetchRecorder();
	let send = refused.fetch;
	const clock = fakeClock();
	const stderr: string[] = [];
	const log = new Log({ otlpQueue: new Queue({ clock, fetch: (...args) => send(...args), otlpHttpBaseURI: "http://127.0.0.1:1", report: (msg, metadata) => stderr.push(`${msg} ${JSON.stringify(metadata)}`), retryDelayMs: 20 }), stderr: () => {} });

	log.info("will fail to export");
	log.info("so will this");
	const ret = log.end();

	t.ok(ret && typeof ret.then === "function", "end() returns a thenable");
	await ret;
	t.strictEqual(stderr.length, 1, "one line for the failed batch, not one per record; the span batch is not attempted");
	t.ok(stderr[0].includes("127.0.0.1:1"), "the line names the endpoint url");
	t.ok(stderr[0].includes("connection refused"), "the line carries the error message");

	const { calls } = delivering;

	send = delivering.fetch;
	await log.flush();
	t.strictEqual(calls.length, 0, "flush() while a retry is pending attempts nothing; the backoff holds");
	await clock.advance(20);
	t.deepEqual(calls.map(call => call.path), ["/v1/logs", "/v1/traces"], "the retry delivers the kept records, then the span");
	t.deepEqual(exportedRecords(calls), ["will fail to export", "so will this"], "both records survived the failure in order");
	t.end();
});

test("the Log-built queue reports through the instance's stderr and formatter", async t => {
	const { fetch } = fetchRecorder(() => response({ status: 400 }));
	const stderr: string[] = [];
	const log = new Log({ fetch, format: "json", otlpHttpBaseURI: "http://127.0.0.1:4318", stderr: line => stderr.push(line) });

	log.info("x");
	await log.flush();
	t.strictEqual(stderr.length, 1, "one formatted line");

	const parsed = JSON.parse(stderr[0]);

	t.strictEqual(parsed.msg, "OTLP export rejected, batch dropped", "the message is the static report text");
	t.strictEqual(parsed.status, 400, "the report metadata are fields of the entry");
	t.strictEqual(parsed.logLevel, "error", "reported at level error");
	t.end();
});

for (const status of [401, 403]) {
	test(`a ${status} export reports unauthorized once and drops the batch without a retry`, async t => {
		const { calls, fetch } = fetchRecorder(() => response({ status }));
		const sink = reportSink();
		const log = new Log({ otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: sink.report }), stderr: () => {} });

		log.info("x");
		await log.flush();
		await log.flush();
		t.deepEqual(sink.lines.map(line => [line.msg, line.status]), [["OTLP export unauthorized, batch dropped", status]], "reported once, as unauthorized");
		t.strictEqual(calls.length, 1, "never retried");
		t.end();
	});
}

test("a rejected export (4xx) drops the batch, reports one line per batch and does not retry", async t => {
	const { calls, fetch } = fetchRecorder(() => response({ status: 400 }));
	const stderr: string[] = [];
	const log = new Log({ colors: false, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", stderr: line => stderr.push(line) });

	log.info("x");
	log.info("y");
	await log.end();

	t.deepEqual(calls.map(call => call.path), ["/v1/logs", "/v1/traces"], "each batch is attempted once");
	t.strictEqual(stderr.length, 2, "one line per rejected batch");
	t.ok(stderr[0].includes("400"), "the line carries the status");

	calls.length = 0;
	await log.flush();
	t.strictEqual(calls.length, 0, "nothing is left to send");
	t.end();
});

test("endpoint userinfo authenticates through an Authorization header, never through the url", async t => {
	const { calls, fetch } = fetchRecorder(() => response({ status: 400 }));
	const stderr: string[] = [];
	const endpoint = "http://collector:s3cr%40t%C3%A5@127.0.0.1:4318";
	const log = new Log({ colors: false, fetch, otlpHttpBaseURI: endpoint, stderr: line => stderr.push(line) });

	log.info("x");
	await log.flush();

	t.strictEqual(calls[0].url, "http://127.0.0.1:4318/v1/logs", "the request url holds no credentials");
	t.strictEqual(callHeader(calls[0], "Authorization"), "Basic Y29sbGVjdG9yOnMzY3JAdMOl", "they are sent as percent-decoded Basic credentials, UTF-8 before base64");
	t.strictEqual(stderr.length, 1, "the rejected batch is reported");
	t.notOk(stderr.join("").includes("s3cr"), "no reported line carries the password");

	const explicit = new Log({ fetch, otlpAdditionalHeaders: { authorization: "Bearer token" }, otlpHttpBaseURI: endpoint, stderr: () => {} });

	explicit.info("y");
	await explicit.flush();
	t.strictEqual(callHeader(calls[1], "Authorization"), "Bearer token", "an explicit Authorization header wins over the userinfo, whatever its casing");

	const passwordOnly = new Log({ fetch, otlpHttpBaseURI: "http://:t0ken@127.0.0.1:4318", stderr: () => {} });

	passwordOnly.info("z");
	await passwordOnly.flush();
	t.strictEqual(callHeader(calls[2], "Authorization"), "Basic OnQwa2Vu", "an empty user-id still authenticates, as RFC 7617 allows");

	const plain = new Log({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", stderr: () => {} });

	plain.info("w");
	await plain.flush();
	t.strictEqual(callHeader(calls[3], "Authorization"), null, "an endpoint without userinfo sends no Authorization header");
	t.end();
});

test("user:pass@ in otlpHttpBaseURI beside an Authorization in otlpAdditionalHeaders warns once per report sink, and the header goes", async t => {
	const { calls, fetch } = fetchRecorder();
	const warning = "@larvit/log: otlpHttpBaseURI carries user:pass@ and otlpAdditionalHeaders sets Authorization, so the otlpAdditionalHeaders one is sent and the userinfo is not; set one of them, as 3.0.0 throws on both";
	const sink = reportSink();
	const both = { fetch, otlpAdditionalHeaders: { authorization: "Bearer t0ken" }, otlpHttpBaseURI: "https://collector:s3cret@collector.test", report: sink.report };

	new Queue(both);

	const queue = new Queue(both);
	const log = new Log({ otlpQueue: queue, stderr: () => {} });

	log.info("x");
	await log.flush();
	t.deepEqual(sink.lines, [{ msg: warning }], "warns once per sink, never naming a credential");
	t.strictEqual(callHeader(calls[0], "Authorization"), "Bearer t0ken", "the header wins, as in v2.4.0");

	const single = reportSink();

	new Queue({ otlpHttpBaseURI: "https://collector:s3cret@collector.test", report: single.report });
	new Queue({ otlpAdditionalHeaders: { Authorization: "Bearer t0ken" }, otlpHttpBaseURI: "https://collector.test", report: single.report });
	t.deepEqual(single.lines, [], "either spelling alone is silent");

	const stderr: string[] = [];
	const toStderr = (line: string) => { stderr.push(line); };

	const bothToStderr = { format: "json", otlpAdditionalHeaders: { Authorization: "Bearer t0ken" }, otlpHttpBaseURI: "https://collector:s3cret@collector.test", stderr: toStderr } as const;

	new Log(bothToStderr);
	new Log(bothToStderr);

	t.deepEqual(stderr.map(line => [JSON.parse(line).logLevel, JSON.parse(line).msg]), [["warn", warning]], "a Log-built queue warns once per stderr, at warn");
	t.end();
});

for (const conf of [
	{ otlpHttpBaseURI: "https://u:p@collector.test" },
	{ otlpHttpBaseURI: "http://u:p@localhost:4318" },
	{ otlpHttpBaseURI: "http://u:p@127.8.9.10" },
	{ otlpHttpBaseURI: "http://u:p@[::1]:4318" },
	{ acceptPlainHttpCredentials: true, otlpHttpBaseURI: "http://u:p@collector.test:4318" },
]) {
	test(`credentials sent to ${JSON.stringify(conf)} raise no plain-http warning`, async t => {
		const { fetch } = fetchRecorder();
		const quiet = reportSink();
		const log = new Log({ otlpQueue: new Queue({ ...conf, fetch, report: quiet.report }), stderr: () => {} });

		log.info("x");
		await log.flush();
		t.deepEqual(quiet.lines, [], "no warning is reported");
		t.end();
	});
}

test("an Authorization sent over plain http: to a non-loopback host warns once per report sink, and still goes", async t => {
	const { calls, fetch } = fetchRecorder();
	const warning = (source: string, header = "authorization") => `@larvit/log: the ${header} header from ${source} goes over plain http: to collector.test:4318, readable by anything on the network path; use an https: endpoint, or on a network you trust set acceptPlainHttpCredentials: true on the Queue`;
	const send = async (queue: Queue) => {
		const log = new Log({ otlpQueue: queue, stderr: () => {} });

		log.info("x");
		await log.flush();
	};
	const sink = reportSink();
	const header = reportSink();
	const headers: Record<string, string> = {};
	const queue = new Queue({ fetch, otlpAdditionalHeaders: headers, otlpHttpBaseURI: "http://collector.test:4318", report: header.report });

	await send(new Queue({ fetch, otlpHttpBaseURI: "http://collector:s3cret@collector.test:4318", report: sink.report }));
	await send(new Queue({ fetch, otlpHttpBaseURI: "http://collector:s3cret@collector.test:4318", report: sink.report }));
	t.deepEqual(sink.lines, [{ msg: warning("user:pass@ in otlpHttpBaseURI") }], "userinfo warns once per sink, naming the host and never the credential");

	await send(queue);
	t.deepEqual(header.lines, [], "no Authorization, no warning");
	headers.authorization = "Bearer t0ken";
	await send(queue);
	t.deepEqual(header.lines, [{ msg: warning("otlpAdditionalHeaders") }], "an Authorization header set after construction warns, whatever its casing");

	const lookalike = reportSink();

	await send(new Queue({ fetch, otlpHttpBaseURI: "http://u:p@127.evil.test", report: lookalike.report }));
	t.strictEqual(lookalike.lines.length, 1, "a name starting 127. is no loopback address");

	const stringly = reportSink();
	const unset = new Queue({ fetch, otlpHttpBaseURI: "http://u:p@other.test", report: stringly.report });

	await send(Reflect.construct(Queue, [{ acceptPlainHttpCredentials: "false", fetch, otlpHttpBaseURI: "http://u:p@other.test", report: stringly.report }]));
	t.strictEqual(stringly.lines.length, 1, "only true accepts, never a truthy string");
	t.strictEqual(unset.conf.acceptPlainHttpCredentials, false, "it reads back false when unset");

	let unwarned = "";

	try {
		await send(Reflect.construct(Queue, [{ fetch, otlpHttpBaseURI: "http://u:p@collector.test:4318", report: "not a function" }]));
	} catch (err) {
		unwarned = String(err);
	}

	t.strictEqual(unwarned, "", "a report that is no function never throws");

	const stderr: string[] = [];
	const toStderr = (line: string) => { stderr.push(line); };

	const first = new Log({ fetch, format: "json", otlpHttpBaseURI: "http://collector:s3cret@collector.test:4318", stderr: toStderr });
	const second = new Log({ fetch, format: "json", otlpHttpBaseURI: "http://collector:s3cret@collector.test:4318", stderr: toStderr });

	first.info("x");
	await first.flush();
	second.info("y");
	await second.flush();

	const { logLevel, msg } = JSON.parse(stderr[0]);

	t.deepEqual({ lines: stderr.length, logLevel, msg }, { lines: 1, logLevel: "warn", msg: warning("user:pass@ in otlpHttpBaseURI") }, "a Log-built queue warns once per stderr, at warn");

	const broken = new Log({ fetch, otlpHttpBaseURI: "http://collector:s3cret@collector.test:4318", stderr: () => { throw new Error("stderr closed"); } });

	broken.info("z");
	t.strictEqual(await broken.flush().then(() => "", err => String(err)), "", "a stderr that throws on the warning never rejects flush()");
	t.strictEqual(calls.length, 10, "every request still goes, through the one fetch each queue and Log was handed");
	t.end();
});

test("every credential header over plain http: warns once, and acceptPlainHttpCredentials silences them all", async t => {
	const { calls, fetch } = fetchRecorder();
	const warning = (header: string) => `@larvit/log: the ${header} header from otlpAdditionalHeaders goes over plain http: to collector.test:4318, readable by anything on the network path; use an https: endpoint, or on a network you trust set acceptPlainHttpCredentials: true on the Queue`;
	const send = async (queue: Queue) => {
		const log = new Log({ otlpQueue: queue, stderr: () => {} });

		log.info("x");
		log.info("y");
		await log.flush();
	};
	const otlpHttpBaseURI = "http://collector.test:4318";
	const loud = reportSink();

	await send(new Queue({ fetch, otlpAdditionalHeaders: { "Api-Key": "k", "X-Auth-Token": "t", "X-Trace": "harmless" }, otlpHttpBaseURI, report: loud.report }));
	t.deepEqual(loud.lines.map(line => line.msg).sort(), [warning("api-key"), warning("x-auth-token")], "one line per credential header, by its name and never its value, none for a plain one");

	const quiet = reportSink();

	await send(new Queue({ acceptPlainHttpCredentials: true, fetch, otlpAdditionalHeaders: { "api-key": "k" }, otlpHttpBaseURI, report: quiet.report }));
	t.deepEqual(quiet.lines, [], "acceptPlainHttpCredentials silences a header other than Authorization");

	const loopback = reportSink();

	await send(new Queue({ fetch, otlpAdditionalHeaders: { "api-key": "k" }, otlpHttpBaseURI: "http://localhost:4318", report: loopback.report }));
	await send(new Queue({ fetch, otlpAdditionalHeaders: { "api-key": "k" }, otlpHttpBaseURI: "https://collector.test", report: loopback.report }));
	t.deepEqual(loopback.lines, [], "a loopback host and https: stay silent");

	t.strictEqual(calls.length, 4, "every request still goes");
	t.end();
});

test("otlpAdditionalHeaders is read per send, and an invalid one fails the export, not the Log", async t => {
	const { calls, fetch } = fetchRecorder();
	const rotating = { Authorization: "Bearer first" };
	const log = new Log({ fetch, otlpAdditionalHeaders: rotating, otlpHttpBaseURI: "http://127.0.0.1:4318", stderr: () => {} });

	log.info("x");
	await log.flush();
	rotating.Authorization = "Bearer second";
	log.info("y");
	await log.flush();
	t.deepEqual(calls.map(call => callHeader(call, "Authorization")), ["Bearer first", "Bearer second"], "a rotated token reaches the next send without a new queue");

	const unsent = fetchRecorder();
	const reports = reportSink();
	const invalid = new Log({ otlpQueue: new Queue({ fetch: unsent.fetch, otlpAdditionalHeaders: { "X-Bad": "s3\ncr3t" }, otlpHttpBaseURI: "http://127.0.0.1:4318", report: reports.report }), stderr: () => {} });

	invalid.info("z");
	await invalid.flush();
	t.deepEqual([calls.length, unsent.calls.length], [2, 0], "nothing is sent with a header the runtime rejects");
	t.deepEqual(reports.lines, [{ error: "otlpAdditionalHeaders carries an invalid X-Bad header", items: 1, msg: "OTLP export headers invalid, batch dropped", path: "/v1/logs", url: "http://127.0.0.1:4318/v1/logs" }], "the batch is dropped under its own message, naming the header but never its value");
	t.notOk(JSON.stringify(reports.lines).includes("s3cr3t"), "the rejected header value is not reported");

	// A whole header line pasted as a name holds the token, so only its position is reported.
	const pastedReports = reportSink();
	const pasted = new Log({ otlpQueue: new Queue({ fetch: unsent.fetch, otlpAdditionalHeaders: { "Authorization: Bearer s3cr3t": "", "X-Ok": "a" }, otlpHttpBaseURI: "http://127.0.0.1:4318", report: pastedReports.report }), stderr: () => {} });

	pasted.info("z");
	await pasted.flush();
	t.deepEqual(pastedReports.lines.map(line => line.error), ["otlpAdditionalHeaders carries an invalid header name at position 1 (counting from 1)"], "a name that is no RFC 9110 token is reported by its position");
	t.notOk(JSON.stringify(pastedReports.lines).includes("s3cr3t"), "the pasted token stays out of the report");
	t.strictEqual(unsent.calls.length, 0, "and nothing is sent");
	t.end();
});

test("any 2xx is JSON export success; a partialSuccess rejected count is reported once and never retried", async t => {
	let second = false;
	const { calls, fetch } = fetchRecorder(path => {
		if (second) return response({ json: { partialSuccess: path === "/v1/logs" ? { rejectedLogRecords: 2 } : { rejectedSpans: "1" } } });
		if (path === "/v1/logs") return response({ json: { partialSuccess: { errorMessage: "too old", rejectedLogRecords: "1" } } });

		return { ...response({ status: 202 }), json: () => Promise.reject(new SyntaxError("Unexpected end of JSON input")) };
	});
	const reports = reportSink();
	const queue = new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: reports.report });
	const log = new Log({ otlpQueue: queue, stderr: () => {} });

	log.info("x");
	log.info("y");
	await log.end();

	t.deepEqual(calls.map(call => call.path), ["/v1/logs", "/v1/traces"], "both batches are sent");
	t.deepEqual(reports.lines, [{ error: "too old", items: 2, msg: "OTLP export partially rejected", path: "/v1/logs", rejected: 1, status: 200, url: "http://127.0.0.1:4318/v1/logs" }], "the rejection is one line with the count; the 202 with no body is plain success");

	calls.length = 0;
	await log.flush();
	t.strictEqual(calls.length, 0, "neither batch is retried");

	second = true;
	const later = new Log({ otlpQueue: queue, stderr: () => {} });

	later.info("z");
	await later.end();
	t.deepEqual(reports.lines.slice(1), [
		{ items: 1, msg: "OTLP export partially rejected", path: "/v1/logs", rejected: 2, status: 200, url: "http://127.0.0.1:4318/v1/logs" },
		{ items: 1, msg: "OTLP export partially rejected", path: "/v1/traces", rejected: 1, status: 200, url: "http://127.0.0.1:4318/v1/traces" },
	], "a number count and rejectedSpans are read the same way");
	t.end();
});

test("Queue retries a failed batch with doubling backoff, capped at 30 s, until it is accepted", async t => {
	const clock = fakeClock();
	const delays = [1000, 2000, 4000, 8000, 16000, 30000, 30000];
	let attempts = 0;
	const { calls, fetch } = fetchRecorder(() => {
		attempts++;

		return attempts <= delays.length ? response({ status: 503 }) : undefined;
	});
	const reports = reportSink();
	const log = new Log({ clock, otlpQueue: new Queue({ clock, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: reports.report }), stderr: () => {} });

	log.warn("keep me");
	await log.flush();
	t.strictEqual(attempts, 1, "flush() attempts once and returns");

	for (const [index, delay] of delays.entries()) {
		await clock.advance(delay - 1);
		t.strictEqual(attempts, index + 1, `no retry before ${delay} ms have passed`);
		await clock.advance(1);
	}

	t.strictEqual(attempts, delays.length + 1, "the accepted attempt is the last one");
	t.deepEqual(exportedRecords(calls), Array(delays.length + 1).fill("keep me"), "the same batch is retried until accepted");
	t.deepEqual(reports.lines.map(line => line.msg), Array(delays.length).fill("OTLP export failed, will retry"), "one line per failed attempt");
	t.deepEqual(reports.lines.map(line => line.retryInMs), delays, "the delay doubles from retryDelayMs and stops at the 30 s cap");
	t.strictEqual(reports.lines[0].status, 503, "the status is in the metadata");
	t.strictEqual(reports.lines[0].items, 1, "the batch size is in the metadata");
	t.strictEqual(clock.pending.size, 0, "no timer is left pending once the batch is delivered");
	t.end();
});

test("Queue waits as long as a 429's or 503's Retry-After asks before a retry, or its own backoff where that is longer", async t => {
	const clock = fakeClock();
	const retryAfters = ["5", new Date(clock.now() + 5000 + 3000).toUTCString(), "0"];
	let attempts = 0;
	const { fetch } = fetchRecorder(() => {
		attempts++;

		return attempts <= retryAfters.length ? response({ headers: new Headers({ "Retry-After": retryAfters[attempts - 1] }), status: attempts === 1 ? 429 : 503 }) : undefined;
	});
	const reports = reportSink();
	const log = new Log({ clock, otlpQueue: new Queue({ clock, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: reports.report }), stderr: () => {} });

	log.warn("keep me");
	await log.flush();

	for (const [index, delay] of [5000, 3000, 4000].entries()) {
		await clock.advance(delay - 1);
		t.strictEqual(attempts, index + 1, `no retry before ${delay} ms have passed`);
		await clock.advance(1);
	}

	t.strictEqual(attempts, 4, "the retry after the last wait is accepted");
	t.deepEqual(reports.lines.map(line => line.retryInMs), [5000, 3000, 4000], "seconds, a date 3 s ahead, and the doubled 4 s backoff over a Retry-After of 0");
	t.end();
});

test("Queue batches by time and by size, with keepalive under the browser cap", async t => {
	const { calls, fetch } = fetchRecorder();
	const clock = fakeClock();
	const log = new Log({ clock, otlpQueue: new Queue({ clock, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318" }), stderr: () => {} });

	log.info("one");
	log.info("two");
	t.strictEqual(calls.length, 0, "nothing is sent synchronously");
	await clock.advance(999);
	t.strictEqual(calls.length, 0, "nothing is sent before batchDelayMs has passed");
	await clock.advance(1);
	t.strictEqual(calls.length, 1, "the timer sends both records in one POST");
	t.deepEqual(exportedRecords(calls), ["one", "two"], "both records, in order");
	t.strictEqual(calls[0].keepalive, true, "a batch under 64 KiB is sent with keepalive");

	calls.length = 0;
	// No console line for the 70 KB entry below: in Push run 48144787264 the Node 26 job's log ends at that line, and the step ran 19 s longer.
	const sized = new Log({ clock, otlpQueue: new Queue({ batchDelayMs: 10000, clock, fetch, maxBatchBytes: 3000, otlpHttpBaseURI: "http://127.0.0.1:4318" }), stderr: () => {}, stdout: () => {} });

	sized.info("a".repeat(700));
	sized.info("b".repeat(700));
	t.strictEqual(calls.length, 0, "two records under maxBatchBytes wait for the timer");
	sized.info("c".repeat(700));
	await clock.settle();
	t.deepEqual(calls.map(call => call.body.resourceLogs[0].scopeLogs[0].logRecords.length), [2, 1], "reaching maxBatchBytes sends now, split into batches that fit");

	calls.length = 0;
	sized.info("d".repeat(70000));
	await clock.settle();
	t.strictEqual(calls[0].keepalive, false, "a body over 64 KiB is sent without keepalive rather than rejected by the browser");
	t.end();
});

// The payload a record of this text makes, as the queue is handed it, and the bytes it counts for.
function recordPayload(text: string): { bytes: number, payload: OtlpPayload } {
	let payload: OtlpPayload | undefined;
	// No console line, for the reason at `sized` above: a caller's text runs to 80 KB.
	const log = new Log({ clock: fakeClock(), otlpQueue: { enqueue: handed => { payload = handed; }, flush: async () => {} }, stderr: () => {}, stdout: () => {} });

	log.info(text);

	return { bytes: new TextEncoder().encode(JSON.stringify(payload)).length, payload: payload as OtlpPayload };
}

test("Queue sends at once when its bytes reach maxBatchBytes, whatever batches and loads came before", async t => {
	const { calls, fetch } = fetchRecorder();
	const clock = fakeClock();
	const { bytes, payload } = recordPayload("abc");
	const queueFor = (storage?: QueueStorage) => new Queue({ batchDelayMs: 10000, clock, fetch, maxBatchBytes: 2 * bytes, otlpHttpBaseURI: "http://127.0.0.1:4318", storage });
	const logTo = (queue: Queue) => new Log({ clock, otlpQueue: queue, stderr: () => {} });

	const exact = logTo(queueFor());

	exact.info("abc");
	await clock.settle();
	t.strictEqual(calls.length, 0, "one record under maxBatchBytes waits for the timer");
	exact.info("abc");
	await clock.settle();
	t.strictEqual(calls.length, 1, "bytes exactly at maxBatchBytes send now");

	calls.length = 0;

	const batched = logTo(queueFor());

	batched.info("abc");
	batched.info("abc");
	batched.info("abc");

	await clock.settle();
	t.deepEqual(calls.map(call => call.body.resourceLogs[0].scopeLogs[0].logRecords.length), [2, 1], "three records go out as a batch that fits and the one left behind");

	calls.length = 0;
	batched.info("abc");
	await clock.settle();
	t.strictEqual(calls.length, 0, "what the batches took no longer counts, so one record waits for the timer");

	const storage = fakeStorage(true);

	storage.data.set("@larvit/log:otlp-queue", JSON.stringify([payload]));

	const loaded = logTo(queueFor(storage));

	await clock.settle();
	calls.length = 0;
	loaded.info("abc");
	await clock.settle();
	t.strictEqual(calls.length, 1, "a record loaded from storage counts toward maxBatchBytes");
	t.end();
});

test("Queue hands its warnings to the warn function it is given, once per message", async t => {
	const { fetch } = fetchRecorder();

	const reports = reportSink();
	const warned: string[] = [];
	const queue = new Queue({ fetch, otlpHttpBaseURI: "http://u:p@collector.test:4318", report: reports.report }, msg => { warned.push(msg); });
	const log = new Log({ otlpQueue: queue, stderr: () => {} });

	log.info("x");
	await log.flush();
	log.info("y");
	await log.flush();

	t.strictEqual(warned.length, 1, "the credential warning goes to warn, once");
	t.deepEqual(reports.lines, [], "and not to report");
	t.end();
});

test("Queue is bounded: drops the oldest when full and reports the count once", async t => {
	const { calls, fetch } = fetchRecorder();
	const reports = reportSink();
	const throwingReport = (msg: string, metadata: Metadata) => {
		reports.report(msg, metadata);
		throw new Error("sink broke");
	};
	const log = new Log({ otlpQueue: new Queue({ batchDelayMs: 10000, fetch, maxItems: 2, otlpHttpBaseURI: "http://127.0.0.1:4318", report: throwingReport }), stderr: () => {} });

	log.info("1");
	log.info("2");
	log.info("3");
	log.info("4");
	await log.flush();

	t.deepEqual(exportedRecords(calls), ["3", "4"], "the two newest records are kept");
	t.deepEqual(reports.lines, [{ dropped: 2, msg: "OTLP queue full, oldest items dropped" }], "one line with the count, and a throwing sink did not break the round");
	t.end();
});

test("Queue keeps a batch it reported a retry for through the maxItems trim", async t => {
	const clock = fakeClock();
	const reports = reportSink();
	let attempts = 0;
	let released = false;
	let retryReleased = false;
	const { calls, fetch } = fetchRecorder(async () => {
		attempts++;

		if (attempts === 1) {
			await waitFor(() => released);

			return response({ status: 503 });
		}

		if (attempts === 2) {
			await waitFor(() => retryReleased);
		}

		return undefined;
	});
	const log = new Log({ clock, otlpQueue: new Queue({ batchDelayMs: 600000, clock, fetch, maxItems: 3, otlpHttpBaseURI: "http://127.0.0.1:4318", report: reports.report, retryDelayMs: 1000 }), stderr: () => {} });

	log.info("a");
	log.info("b");
	const flushed = log.flush();

	await waitFor(() => calls.length === 1);
	log.info("c");
	log.info("d");
	log.info("e");
	released = true;
	await flushed;
	log.info("f");
	await clock.advance(1000);
	await waitFor(() => calls.length === 2);

	// The retry is in flight, so the failed batch is no longer spared: the oldest of these goes.
	log.info("g");
	log.info("h");
	log.info("i");
	log.info("j");
	retryReleased = true;
	await log.flush();

	t.deepEqual(exportedRecords(calls.slice(1)), ["a", "b", "f", "h", "i", "j"], "the retry sends the failed batch and the newest record, whether the queue overflowed before the retry wait or during it, and a later overflow drops the oldest");
	t.deepEqual(reports.lines.filter(line => line.msg === "OTLP queue full, oldest items dropped").map(line => line.dropped), [2, 2], "each round reports its drops with their count");
	t.end();
});

test("Queue keeps a batch in storage when a round takes it before the first save runs", async t => {
	const storage = fakeStorage(true);
	let loaded = false;
	let released = false;
	const { getItem } = storage;

	storage.getItem = async key => {
		await waitFor(() => loaded);

		return getItem(key);
	};

	const { calls, fetch } = fetchRecorder(async () => {
		await waitFor(() => released);

		return undefined;
	});
	const queue = new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {}, storage });
	const log = new Log({ otlpQueue: queue, stderr: () => {} });
	const flushed = queue.flush();

	log.info("only");
	loaded = true;
	await waitFor(() => calls.length === 1);
	await waitFor(() => storage.data.size === 1);
	t.deepEqual(storedRecords(storage), ["only"], "the save that finds no item waiting still writes the batch in flight");
	released = true;
	await flushed;
	await waitFor(() => storage.data.size === 0);
	t.end();
});

test("Queue drops the oldest leftovers over maxItems when it loads them", async t => {
	const storage = fakeStorage(false);
	const reports = reportSink();

	const offline = fetchRecorder(() => { throw new Error("offline"); });
	const before = new Log({ otlpQueue: new Queue({ fetch: offline.fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {}, retryDelayMs: 3600000, storage }), stderr: () => {} });

	before.info("old");
	before.info("middle");
	before.info("new");
	await before.flush();
	await waitFor(() => storedRecords(storage).length === 3);

	const { calls, fetch } = fetchRecorder();
	const after = new Log({ otlpQueue: new Queue({ fetch, maxItems: 2, otlpHttpBaseURI: "http://127.0.0.1:4318", report: reports.report, storage }), stderr: () => {} });

	await after.flush();
	t.deepEqual(exportedRecords(calls), ["middle", "new"], "the oldest leftover is dropped");
	t.strictEqual(reports.lines.find(line => line.msg === "OTLP queue full, oldest items dropped")?.dropped, 1, "and counted");
	t.end();
});

test("Queue keeps a batch in storage while it is sent, so a record logged meanwhile is saved behind it", async t => {
	const storage = fakeStorage(false);
	let released = false;
	const { calls, fetch } = fetchRecorder(async () => {
		await waitFor(() => released);

		return undefined;
	});
	const log = new Log({ otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {}, storage }), stderr: () => {} });

	log.info("sending");
	const flushed = log.flush();

	await waitFor(() => calls.length === 1);
	log.info("logged during the send");
	await waitFor(() => (storage.data.get("@larvit/log:otlp-queue") ?? "").includes("logged during the send"));
	t.deepEqual(storedRecords(storage), ["sending", "logged during the send"], "the batch in flight is still persisted, in front of the newer record");
	released = true;
	await flushed;
	await waitFor(() => storage.data.size === 0);
	t.strictEqual(storage.data.size, 0, "storage is cleared once the send settles");
	t.end();
});

// A tab of a web app: a Queue and a Log on the storage the tabs share. While `tab.online` is false its sends fail,
// and `delivered` collects what any tab's collector call accepted. `tab.retry()` runs the retry a failed send set up,
// which a flush() doesn't start early.
function tabOn(storage: ReturnType<typeof fakeStorage>, delivered: { body: any, path: string }[], conf: { maxItems?: number, report?: (msg: string) => void } = {}) {
	const tab = { online: false };
	const { fetch } = fetchRecorder(async (path, body) => {
		if (!tab.online) {
			throw new Error("offline");
		}

		delivered.push({ body, path });

		return undefined;
	});
	const clock = fakeClock();
	const queue = new Queue({ clock, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {}, ...conf, storage });

	return Object.assign(tab, { log: new Log({ clock, otlpQueue: queue, stderr: () => {}, stdout: () => {} }), queue, retry: () => clock.advance(60_000) });
}

for (const async of [false, true]) {
	for (const firstOnline of ["the older tab", "the newer tab"]) {
		test(`Two tabs sharing ${async ? "an async" : "a sync"} storage key send an offline record once, ${firstOnline} sending first`, async t => {
			const storage = fakeStorage(async);
			const delivered: { body: any, path: string }[] = [];
			const older = tabOn(storage, delivered);

			older.log.info("logged offline");
			await older.queue.flush();

			const newer = tabOn(storage, delivered);

			await newer.queue.flush();
			older.online = true;
			newer.online = true;

			for (const tab of firstOnline === "the older tab" ? [older, newer] : [newer, older]) {
				await tab.retry();
			}

			t.deepEqual(exportedRecords(delivered), ["logged offline"], "the record the newer tab loaded reaches the collector once");
			await nextTurn();
			t.deepEqual(storedRecords(storage), [], "and leaves storage once sent");
			t.end();
		});
	}

	test(`A tab that drains first leaves another tab's backlog in ${async ? "an async" : "a sync"} storage`, async t => {
		const storage = fakeStorage(async);
		const delivered: { body: any, path: string }[] = [];
		const first = tabOn(storage, delivered);
		const second = tabOn(storage, delivered);

		first.log.info("first tab's");
		await first.queue.flush();
		second.log.info("second tab's");
		await second.queue.flush();
		await waitFor(() => storedRecords(storage).length === 2);
		t.deepEqual(storedRecords(storage).sort(), ["first tab's", "second tab's"], "each tab's write keeps the other's record");

		first.online = true;
		await first.retry();
		await waitFor(() => storedRecords(storage).length === 1);
		t.deepEqual(storedRecords(storage), ["second tab's"], "the tab that drained removed only its own record");

		// The second tab closes before it gets online, and the app's next start finds its backlog.
		const restarted = tabOn(storage, delivered);

		restarted.online = true;
		await restarted.queue.flush();
		t.deepEqual(exportedRecords(delivered), ["first tab's", "second tab's"], "each record reaches the collector once");
		t.end();
	});
}

for (const firstOnline of ["the older tab", "the newer tab"]) {
	test(`Two tabs sharing a storage key send each of two offline batches once, ${firstOnline} sending first`, async t => {
		const storage = fakeStorage(false);
		const delivered: { body: any, path: string }[] = [];
		const older = tabOn(storage, delivered);

		older.log.info("first batch");
		await older.queue.flush();
		older.log.info("second batch");
		await older.queue.flush();
		t.strictEqual(JSON.parse(storage.data.get("@larvit/log:otlp-queue") ?? "[]").length, 2, "the older tab stored two payloads");

		const newer = tabOn(storage, delivered);

		await newer.queue.flush();
		older.online = true;
		newer.online = true;

		for (const tab of firstOnline === "the older tab" ? [older, newer] : [newer, older]) {
			await tab.retry();
		}

		t.deepEqual(exportedRecords(delivered).sort(), ["first batch", "second batch"], "each record reaches the collector once");
		t.end();
	});
}

test("Two tabs on a storage that reads an absent key as undefined send a record once after the tab that sent it emptied the key", async t => {
	const backing = fakeStorage(false);
	// As a storage built on a Map reads an absent key.
	const storage = { ...backing, getItem: (key: string) => backing.data.get(key) };
	const delivered: { body: any, path: string }[] = [];
	const reader = tabOn(storage, delivered);
	const sender = tabOn(storage, delivered);

	sender.log.info("sender's");
	await sender.queue.flush();
	await waitFor(() => storedRecords(storage).length === 1);
	// The reader holds nothing, so its round reads the key and writes nothing.
	await reader.queue.flush();
	sender.online = true;
	await sender.retry();
	await waitFor(() => storage.data.size === 0);
	reader.log.info("reader's");
	await waitFor(() => storedRecords(storage).includes("reader's"));

	const later = tabOn(storage, delivered);

	later.online = true;
	await later.queue.flush();
	t.deepEqual(exportedRecords(delivered), ["sender's", "reader's"], "each record reaches the collector once");
	t.end();
});

test("A tab that read another tab's record before that tab sent it doesn't store it again when the key comes back to its own last write", async t => {
	const storage = fakeStorage(false);
	const delivered: { body: any, path: string }[] = [];
	const holder = tabOn(storage, delivered);
	const reader = tabOn(storage, delivered);
	const sender = tabOn(storage, delivered);

	holder.log.info("holder's");
	await holder.queue.flush();
	reader.log.info("reader's first");
	reader.online = true;
	await reader.queue.flush();
	await nextTurn();

	// The sender's write adds its record after the holder's, and once sent leaves the text the reader last wrote.
	sender.log.info("sender's");
	await sender.queue.flush();
	await waitFor(() => storedRecords(storage).length === 2);
	// The reader holds nothing, so its round reads the key and writes nothing.
	await reader.queue.flush();
	sender.online = true;
	await sender.retry();
	await waitFor(() => storedRecords(storage).join() === "holder's");
	reader.log.info("reader's second");
	await waitFor(() => storedRecords(storage).includes("reader's second"));

	const later = tabOn(storage, delivered);

	later.online = true;
	await later.queue.flush();
	t.deepEqual(exportedRecords(delivered).sort(), ["holder's", "reader's first", "reader's second", "sender's"], "each record reaches the collector once");
	t.end();
});

test("Queue reports a storage that refuses the write at its start, and still sends what it loaded", async t => {
	const storage = fakeStorage(false);
	const delivered: { body: any, path: string }[] = [];
	const closed = tabOn(storage, delivered);

	closed.log.info("stored by a closed tab");
	await closed.queue.flush();

	const reports: string[] = [];
	// At its quota: it takes no value longer than the one it holds.
	const full = {
		...storage,
		setItem: (key: string, value: string) => {
			if (value.length > (storage.data.get(key) ?? "").length) {
				throw new Error("quota exceeded");
			}

			return storage.setItem(key, value);
		},
	};
	const tab = tabOn(full, delivered, { report: msg => reports.push(msg) });

	await tab.queue.flush();
	t.deepEqual(reports.filter(msg => msg.includes("storage")), ["OTLP queue storage write failed"], "the refused write is reported once");
	tab.online = true;
	await tab.retry();
	t.deepEqual(exportedRecords(delivered), ["stored by a closed tab"], "and the loaded record is sent");
	await nextTurn();
	t.deepEqual(JSON.parse(storage.data.get("@larvit/log:otlp-queue") ?? "[]").map((stored: any) => Object.keys(stored.claim)), [["owner", "took"]], "the next write that fits replaces what was stored with the queue's note alone");

	const later = tabOn(storage, delivered);

	later.online = true;
	await later.queue.flush();
	await later.retry();
	t.deepEqual(exportedRecords(delivered), ["stored by a closed tab"], "and a queue that starts later sends nothing more");
	t.end();
});

for (const [held, kept] of [["not json", []], ["{\"some\":\"object\"}", []], ["[null,5,{\"claim\":null},{\"claim\":{\"owner\":7,\"seq\":1}}]", [null, 5, { claim: null }, { claim: { owner: 7, seq: 1 } }]]] as const) {
	test(`Queue saves its own items beside a storage key that comes to hold ${held}`, async t => {
		const key = "@larvit/log:otlp-queue";
		const storage = fakeStorage(false);
		const reports: string[] = [];
		const tab = tabOn(storage, [], { report: msg => reports.push(msg) });

		await tab.queue.flush();
		storage.data.set(key, held);
		tab.log.info("its own");
		await tab.queue.flush();
		await nextTurn();

		const stored: any[] = JSON.parse(storage.data.get(key) ?? "[]");

		t.deepEqual(stored.filter(payload => !payload?.resourceLogs), kept, "what was not a list is replaced, and a list's other elements stay");
		t.strictEqual(JSON.stringify(stored).includes("\"its own\""), true, "its own record is stored");
		t.deepEqual(reports.filter(msg => msg.includes("storage")), [], "no save fails");
		t.end();
	});
}

test("Queue started on stored payloads whose claim names no owner or no number leaves no note of a takeover", async t => {
	const key = "@larvit/log:otlp-queue";
	const storage = fakeStorage(false);
	const closed = tabOn(storage, []);

	closed.log.info("stored");
	await closed.queue.flush();

	const [payload] = JSON.parse(storage.data.get(key) ?? "[]");

	storage.data.set(key, JSON.stringify([{ ...payload, claim: { owner: 7, seq: 1 } }, { ...payload, claim: { owner: "other", seq: "x" } }]));
	await tabOn(storage, []).queue.flush();

	const stored: any[] = JSON.parse(storage.data.get(key) ?? "[]");

	t.strictEqual(stored.length, 2, "both payloads are stored again, with no note beside them");
	t.strictEqual(stored.some(payload => "took" in payload.claim), false, "and no claim names a takeover");
	t.end();
});

test("A tab whose backlog a newer tab took over still sends what it logs afterwards", async t => {
	const storage = fakeStorage(false);
	const delivered: { body: any, path: string }[] = [];
	const older = tabOn(storage, delivered);

	older.log.info("before the newer tab");
	await older.queue.flush();

	const newer = tabOn(storage, delivered);

	await newer.queue.flush();
	older.log.info("after the newer tab");
	await waitFor(() => storedRecords(storage).length === 2);
	t.deepEqual(storedRecords(storage), ["before the newer tab", "after the newer tab"], "storage holds each record once");

	older.online = true;
	await older.retry();
	t.deepEqual(exportedRecords(delivered), ["after the newer tab"], "the older tab sends only the record the newer tab didn't take");

	newer.online = true;
	await newer.retry();
	t.deepEqual(exportedRecords(delivered), ["after the newer tab", "before the newer tab"], "and the newer tab sends the one it took");
	t.strictEqual(JSON.stringify(delivered).includes("claim"), false, "no export carries what a queue adds to a stored payload");
	t.end();
});

test("A tab sharing a storage key with a tab on an older version keeps that tab's backlog, and sends its own though the older tab overwrote it", async t => {
	const storage = fakeStorage(false);
	const delivered: { body: any, path: string }[] = [];
	const key = "@larvit/log:otlp-queue";

	// What an older version stores: a list of the payloads alone.
	const olderTab = tabOn(fakeStorage(false), []);
	const olderPayloads = (olderTab.queue.conf.storage as ReturnType<typeof fakeStorage>).data;

	olderTab.log.info("older tab's");
	await olderTab.queue.flush();

	const olderValue = JSON.stringify(JSON.parse(olderPayloads.get(key) ?? "[]").map((payload: any) => ({ resourceLogs: payload.resourceLogs })));
	const tab = tabOn(storage, delivered);

	tab.log.info("first");
	await tab.queue.flush();
	await waitFor(() => storedRecords(storage).length === 1);
	storage.data.set(key, olderValue);
	tab.log.info("second");
	await waitFor(() => storedRecords(storage).length === 3);
	t.deepEqual(storedRecords(storage), ["older tab's", "first", "second"], "the write keeps the older tab's payload, ahead of its own");

	const stored: any[] = JSON.parse(storage.data.get(key) ?? "");

	t.ok(stored.every(payload => Array.isArray(payload.resourceLogs)), "and every stored element is still a payload an older version loads");

	storage.data.set(key, olderValue);
	tab.online = true;
	await tab.retry();
	t.deepEqual(exportedRecords(delivered), ["first", "second"], "the tab sends what the older tab's overwrite removed from storage");
	await nextTurn();
	t.deepEqual(storedRecords(storage), ["older tab's"], "and leaves the older tab's payload stored");
	t.end();
});

test("Queue started on a full stored queue doesn't let storage grow past maxItems", async t => {
	const storage = fakeStorage(false);
	const stopped = tabOn(storage, [], { maxItems: 2 });

	stopped.log.info("a");
	stopped.log.info("b");
	await stopped.queue.flush();

	const started = tabOn(storage, [], { maxItems: 2 });

	started.log.info("c");
	await started.queue.flush();
	await waitFor(() => storedRecords(storage).join() === "b,c");
	t.deepEqual(storedRecords(storage), ["b", "c"], "the oldest loaded item is dropped from storage too");
	t.end();
});

for (const async of [false, true]) {
	test(`Queue leaves what storage holds alone when its ${async ? "async" : "sync"} getItem throws, and stops writing to it`, async t => {
		const storage = fakeStorage(async);
		const reports = reportSink();
		const held = "a queue a flaky read could not return";

		storage.data.set("@larvit/log:otlp-queue", held);
		storage.getItem = () => {
			if (async) {
				return Promise.reject(new Error("flaky"));
			}

			throw new Error("flaky");
		};

		const { calls, fetch } = fetchRecorder();
		const log = new Log({ otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: reports.report, storage }), stderr: () => {} });

		log.info("new");
		await log.flush();
		await log.end();
		t.deepEqual(exportedRecords(calls), ["new"], "new records are still delivered");
		t.strictEqual(storage.data.get("@larvit/log:otlp-queue"), held, "the stored queue is neither removed nor overwritten");
		t.deepEqual(reports.lines, [{ error: "flaky", key: "@larvit/log:otlp-queue", msg: "OTLP queue storage unreadable, stored queue kept and not written to" }], "the failed read is reported once");
		t.end();
	});
}

test("Queue restoring under a clock whose setTimeout throws keeps what it restored and reports the clock once", async t => {
	const storage = fakeStorage(true);
	const reports = reportSink();
	const { payload } = recordPayload("held");
	const stored = JSON.stringify([payload]);

	storage.data.set("@larvit/log:otlp-queue", stored);

	const unhandled: unknown[] = [];
	const onNode = (reason: unknown) => { unhandled.push(reason); };
	const onBrowser = (event: PromiseRejectionEvent) => { event.preventDefault(); unhandled.push(event.reason); };
	const nodeProcess = typeof process === "undefined" ? undefined : process;

	nodeProcess?.on("unhandledRejection", onNode);
	globalThis.addEventListener?.("unhandledrejection", onBrowser);

	const clock = { ...fakeClock(), setTimeout: (): never => { throw new Error("no timers here"); } };

	new Queue({ clock, fetch: fetchRecorder().fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: reports.report, storage });

	await waitFor(() => reports.lines.length > 0 || unhandled.length > 0);
	await nextTurn();
	nodeProcess?.off("unhandledRejection", onNode);
	globalThis.removeEventListener?.("unhandledrejection", onBrowser);

	t.deepEqual(storedRecords(storage), ["held"], "storage still holds the payloads");
	t.deepEqual(unhandled, [], "no rejection reaches the runtime");
	t.deepEqual(reports.lines, [{ error: "no timers here", msg: "OTLP queue clock threw, queued items are kept" }], "the failure is reported once");
	t.end();
});

test("Queue's byte count follows its items, so a delivered or dropped record stops filling the next batch", async t => {
	const clock = fakeClock();
	const big = "a".repeat(5000);
	let attempts = 0;
	const { calls, fetch } = fetchRecorder(() => {
		attempts++;

		return attempts === 1 ? response({ status: 503 }) : undefined;
	});
	const log = new Log({ clock, otlpQueue: new Queue({ batchDelayMs: 600000, clock, fetch, maxBatchBytes: 8000, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {}, retryDelayMs: 1000 }), stderr: () => {}, stdout: () => {} });

	log.info(big);
	log.info(big);
	await clock.settle();
	t.strictEqual(calls.length, 1, "the second record takes the queue over maxBatchBytes and sends what fits");
	await clock.advance(1000);
	t.strictEqual(calls.length, 3, "the retry delivers the failed batch, then the record that waited behind it");

	log.info("small");
	await clock.settle();
	t.strictEqual(calls.length, 3, "a delivered record no longer counts toward maxBatchBytes");
	await clock.advance(600000);
	t.deepEqual(calls.map(call => call.body.resourceLogs[0].scopeLogs[0].logRecords.length), [1, 1, 1, 1], "one record per POST throughout");

	const bounded = new Log({ clock, otlpQueue: new Queue({ batchDelayMs: 600000, clock, fetch, maxBatchBytes: 8000, maxItems: 1, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {} }), stderr: () => {}, stdout: () => {} });

	calls.length = 0;
	bounded.info(big);
	bounded.info(big);
	await clock.settle();
	t.strictEqual(calls.length, 0, "a dropped record stops counting too: the one kept is still under maxBatchBytes");
	t.end();
});

test("Queue runs one round at a time, and a flush() arriving mid-round waits for a round of its own", async t => {
	const clock = fakeClock();
	let released = false;
	const { calls, fetch } = fetchRecorder(async () => {
		await waitFor(() => released);

		return response();
	});
	const log = new Log({ clock, otlpQueue: new Queue({ clock, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {} }), stderr: () => {} });

	log.info("first");
	const first = log.flush();

	await waitFor(() => calls.length === 1);
	log.info("second");
	let joined = false;
	const second = log.flush().then(() => { joined = true; });

	await clock.settle();
	t.strictEqual(calls.length, 1, "no second POST opens beside the round already in flight");
	t.strictEqual(joined, false, "and the caller that arrived mid-round does not resolve on it");

	released = true;
	await first;
	await second;
	t.deepEqual(exportedRecords(calls), ["first", "second"], "both records are delivered, the mid-round one after");
	t.strictEqual(clock.pending.size, 0, "and the rounds cleared every timer they scheduled");
	t.end();
});

test("Queue keeps one timer: a record arriving during a retry backoff never jumps it", async t => {
	const clock = fakeClock();
	let attempts = 0;
	const { calls, fetch } = fetchRecorder(() => {
		attempts++;

		return attempts === 1 ? response({ status: 503 }) : undefined;
	});
	const log = new Log({ clock, otlpQueue: new Queue({ batchDelayMs: 100, clock, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {}, retryDelayMs: 5000 }), stderr: () => {} });

	log.info("first");
	t.strictEqual(clock.pending.size, 1, "one timer waits for the batch to fill");
	await clock.advance(100);
	t.strictEqual(attempts, 1, "which sends it once batchDelayMs is up");
	t.strictEqual(clock.pending.size, 1, "and the failed attempt leaves the retry backoff as the only timer");

	log.info("second");
	t.strictEqual(clock.pending.size, 1, "a record arriving during the backoff schedules nothing beside it");
	await clock.advance(4999);
	t.strictEqual(attempts, 1, "so nothing is attempted before the backoff is up");
	await clock.advance(1);
	t.strictEqual(attempts, 2, "the retry is the next attempt");
	t.deepEqual(exportedRecords(calls), ["first", "first", "second"], "carrying the kept record and the one that waited with it");
	t.strictEqual(clock.pending.size, 0, "nothing is left scheduled");
	t.end();
});

test("Queue keeps one timer: a retry takes over the batch timer a mid-round record scheduled", async t => {
	const clock = fakeClock();
	let released = false;
	let attempts = 0;
	const { calls, fetch } = fetchRecorder(async () => {
		attempts++;

		if (attempts > 1) {
			return undefined;
		}

		await waitFor(() => released);

		return response({ status: 503 });
	});
	const log = new Log({ clock, otlpQueue: new Queue({ batchDelayMs: 100, clock, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {}, retryDelayMs: 5000 }), stderr: () => {} });

	log.info("first");
	const flushed = log.flush();

	await waitFor(() => attempts === 1);
	log.info("second");
	released = true;
	await flushed;
	t.strictEqual(clock.pending.size, 1, "the backoff replaces the batch timer the mid-round record scheduled");
	await clock.advance(100);
	t.strictEqual(attempts, 1, "so none survives to send inside the backoff");
	await clock.advance(4900);
	t.strictEqual(attempts, 2, "the retry is still the next attempt");
	t.deepEqual(exportedRecords(calls), ["first", "first", "second"], "carrying the record it kept and the one enqueued mid-round");
	t.strictEqual(clock.pending.size, 0, "nothing is left scheduled");
	t.end();
});

test("Queue with storage writes through one writer, so changes made during a write coalesce into the next", async t => {
	const clock = fakeClock();
	const storage = fakeStorage(true);
	const setItem = storage.setItem;
	let inFlight = 0;
	let concurrent = 0;
	let writes = 0;

	let released = false;

	storage.setItem = async (key, value) => {
		writes++;
		inFlight++;
		concurrent = Math.max(concurrent, inFlight);
		await waitFor(() => released);
		await setItem(key, value);
		inFlight--;
	};
	const { fetch } = fetchRecorder();
	const log = new Log({ clock, otlpQueue: new Queue({ batchDelayMs: 600000, clock, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {}, storage }), stderr: () => {} });

	log.info("1");
	await waitFor(() => writes === 1);
	log.info("2");
	log.info("3");
	released = true;
	// Quiescence, not the wanted outcome: a second writer must fail the assertion below, not block this wait.
	await waitFor(() => inFlight === 0 && writes >= 2);
	t.strictEqual(concurrent, 1, "no second writer starts beside the one already writing");
	t.strictEqual(writes, 2, "both records that arrived during that write go out in the one write after it");
	t.strictEqual(JSON.parse(storage.data.get("@larvit/log:otlp-queue") ?? "[]").length, 3, "and that write holds all three");
	t.end();
});

test("Queue schedules the leftovers it loads, with nothing new enqueued", async t => {
	const clock = fakeClock();
	const storage = fakeStorage(true);

	storage.data.set("@larvit/log:otlp-queue", JSON.stringify([{ resourceLogs: [{ resource: { attributes: [] }, scopeLogs: [{ logRecords: [{ body: { stringValue: "leftover" }, severityNumber: 9, severityText: "INFO", timeUnixNano: nanos(clock.now()) }] }] }] }]));

	const { calls, fetch } = fetchRecorder();

	new Queue({ clock, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {}, storage });
	await waitFor(() => clock.pending.size === 1);
	await clock.advance(60000);
	t.deepEqual(exportedRecords(calls), ["leftover"], "the batch timer the load set sends them");
	t.end();
});

test("Queue flushed while storage loads sends the leftovers and leaves no batch timer behind", async t => {
	const clock = fakeClock();
	const storage = fakeStorage(true);
	const getItem = storage.getItem;
	let released = false;

	storage.data.set("@larvit/log:otlp-queue", JSON.stringify([{ resourceLogs: [{ resource: { attributes: [] }, scopeLogs: [{ logRecords: [{ body: { stringValue: "leftover" }, severityNumber: 9, severityText: "INFO", timeUnixNano: nanos(clock.now()) }] }] }] }]));
	storage.getItem = async key => {
		await waitFor(() => released);

		return getItem(key);
	};

	const { calls, fetch } = fetchRecorder();
	const queue = new Queue({ clock, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {}, storage });
	const flushed = queue.flush();

	released = true;
	await flushed;
	t.deepEqual(exportedRecords(calls), ["leftover"], "the round waits for the load and sends what it held");
	t.strictEqual(clock.pending.size, 0, "the batch timer the load installed is cleared by that round");
	t.end();
});

for (const async of [false, true]) {
	test(`Queue with ${async ? "async" : "sync"} storage survives a restart: leftovers go first and storage empties on delivery`, async t => {
		const storage = fakeStorage(async);
		const otlpHttpBaseURI = "http://127.0.0.1:4318";

		const offline = fetchRecorder(() => { throw new Error("offline"); });
		const before = new Log({ otlpQueue: new Queue({ fetch: offline.fetch, otlpHttpBaseURI, report: () => {}, retryDelayMs: 3600000, storage }), stderr: () => {} });

		before.info("before restart");
		await before.end();
		await waitFor(() => (storage.data.get("@larvit/log:otlp-queue") ?? "").includes("before restart"));
		t.strictEqual(storage.data.size, 1, "the undelivered records and span are persisted under the default key");

		const { calls, fetch } = fetchRecorder();
		const afterReports = reportSink();
		const after = new Log({ otlpQueue: new Queue({ fetch, otlpHttpBaseURI, report: afterReports.report, storage }), stderr: () => {} });

		after.info("after restart");
		await after.flush();
		t.deepEqual(exportedRecords(calls), ["before restart", "after restart"], "leftovers are sent before new records");
		t.strictEqual(exportedSpans(calls).length, 1, "the persisted span is delivered too");
		const held = () => storage.data.get("@larvit/log:otlp-queue") ?? "";

		await waitFor(() => !held().includes("restart"));
		t.strictEqual(/logRecords|spans/.test(held()), false, "storage holds no record or span once everything is delivered");
		t.deepEqual(afterReports.lines, [], "a readable store is reported nowhere");

		// What is left is the queue's note of the items it took over, for a queue that may still hold them.
		new Queue({ fetch, otlpHttpBaseURI, report: afterReports.report, storage });
		await waitFor(() => storage.data.size === 0);
		t.strictEqual(storage.data.size, 0, "and the next start clears storage");
		t.end();
	});
}

test("Queue reports corrupt stored data once, discards it from its custom key and still exports", async t => {
	const corrupt = fakeStorage(false);
	const reports = reportSink();

	corrupt.data.set("custom-key", "not json");
	const { calls, fetch } = fetchRecorder();
	const queue = new Queue({ fetch, key: "custom-key", otlpHttpBaseURI: "http://127.0.0.1:4318", report: reports.report, storage: corrupt });
	const log = new Log({ otlpQueue: queue, stderr: () => {} });

	log.info("still works");
	await log.flush();
	t.deepEqual(exportedRecords(calls), ["still works"], "corrupt stored data does not block new records");
	t.deepEqual(reports.lines.map(line => line.msg), ["OTLP queue storage unreadable, discarded"], "corrupt data is reported once");
	t.strictEqual(`SyntaxError: ${reports.lines[0]?.error}`, thrown(() => JSON.parse("not json")), "and says why in the parser's words");
	await waitFor(() => corrupt.data.size === 0);
	t.strictEqual(corrupt.data.size, 0, "the custom key is cleared");
	t.end();
});

// A log payload of one record whose body is "kept", with `fields` overriding the record's.
const logPayloadWith = (fields: object): unknown => ({
	resourceLogs: [{ resource: { attributes: [] }, scopeLogs: [{ logRecords: [{ body: { stringValue: "kept" }, severityNumber: 9, severityText: "INFO", timeUnixNano: "1", ...fields }] }] }],
});

for (const [malformed, name] of [
	[{ resourceMetrics: [] }, "of unknown kind"],
	[logPayloadWith({ body: undefined }), "whose log record has no body"],
	[logPayloadWith({ timeUnixNano: "soon" }), "whose time is no decimal number"],
	[logPayloadWith({ severityNumber: -1 }), "whose severity is negative"],
	[logPayloadWith({ attributes: [{ key: "a" }] }), "whose attribute has no value"],
	[{ resourceLogs: [{ resource: { attributes: [] }, scopeLogs: [{}] }] }, "whose scope holds no log records"],
	[{ resourceSpans: [{ resource: { attributes: [], droppedAttributesCount: 0 }, scopeSpans: [{ scope: { name: "s" }, spans: [{}] }] }] }, "whose span is empty"],
] as const) {
	for (const [otlpProtocol, sentRecords] of [
		["http/json", exportedRecords],
		["http/protobuf", (calls: { rawBody: Uint8Array }[]) => calls.flatMap(call => pbLogBodies(call.rawBody))],
	] as const) {
		test(`Queue drops an enqueued payload ${name} alone, and sends the payloads beside it, over ${otlpProtocol}`, async t => {
			const { calls, fetch } = fetchRecorder();
			const reports = reportSink();
			const queue = new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", otlpProtocol, report: reports.report, storage: fakeStorage(false) });

			for (const payload of [logPayloadWith({}), malformed, logPayloadWith({})]) {
				Reflect.apply(queue.enqueue, queue, [payload]);
			}
			await queue.flush();
			t.strictEqual(calls.length, 1, "one batch is sent");
			t.deepEqual(sentRecords(calls), ["kept", "kept"], "holding both payloads beside the malformed one");
			t.deepEqual(reports.lines, [{ msg: "OTLP payload malformed, dropped" }], "and the malformed one is reported");
			t.end();
		});
	}
}

// A log and a span payload holding every optional field, with `fields` overriding the record's or span's.
const fullLogPayload = (fields: object = {}) => ({
	resourceLogs: [{ resource: { attributes: [{ key: "k", value: { stringValue: "v" } }] }, scopeLogs: [{ logRecords: [{ attributes: [{ key: "k", value: { stringValue: "v" } }], body: { stringValue: "b" }, flags: 1, severityNumber: 9, severityText: "INFO", spanId: "00f067aa0ba902b7", timeUnixNano: "1", traceId: "4bf92f3577b34da6a3ce929d0e0e4736", ...fields }], scope: { name: "s", version: "1" } }] }],
});
const fullSpanPayload = (fields: object = {}) => ({
	resourceSpans: [{ resource: { attributes: [], droppedAttributesCount: 0 }, scopeSpans: [{ scope: { name: "s" }, spans: [{ attributes: [], droppedAttributesCount: 0, droppedEventsCount: 0, droppedLinksCount: 0, endTimeUnixNano: "2", events: [], kind: 1, links: [], name: "n", parentSpanId: "00f067aa0ba902b7", spanId: "00f067aa0ba902b7", startTimeUnixNano: "1", status: { code: 2, message: "m" }, traceId: "4bf92f3577b34da6a3ce929d0e0e4736", ...fields }] }] }],
});

test("isOtlpPayload accepts a log and a span payload holding every optional field", t => {
	t.deepEqual([isOtlpPayload(fullLogPayload()), isOtlpPayload(fullSpanPayload())], [true, true], "both");
	t.end();
});

test("isOtlpPayload rejects null and a string, without throwing", t => {
	t.deepEqual([isOtlpPayload(null), isOtlpPayload("resourceLogs")], [false, false], "both");
	t.end();
});

test("isOtlpPayload accepts upper-case hex ids, and empty ones where an id may be left out", t => {
	t.deepEqual([
		isOtlpPayload(fullLogPayload({ spanId: "", traceId: "" })),
		isOtlpPayload(fullSpanPayload({ parentSpanId: "", spanId: "00F067AA0BA902B7", traceId: "4BF92F3577B34DA6A3CE929D0E0E4736" })),
	], [true, true], "both");
	t.end();
});

for (const [payload, name] of [
	[fullLogPayload({ severityText: 1 }), "a number where a string goes"],
	[fullLogPayload({ severityNumber: "9" }), "a string where a number goes"],
	[fullLogPayload({ severityNumber: 1.5 }), "a fraction where a whole number goes"],
	[fullLogPayload({ timeUnixNano: 1 }), "a number where a time goes"],
	[fullLogPayload({ timeUnixNano: "x1" }), "a time that doesn't start with a digit"],
	[fullLogPayload({ timeUnixNano: "1x" }), "a time that doesn't end with a digit"],
	[fullLogPayload({ attributes: [{ key: "k", value: {} }] }), "an attribute with no string value"],
	[fullLogPayload({ body: {} }), "a body with no string"],
	[{ resourceLogs: [{ resource: {}, scopeLogs: [] }] }, "a resource with no attributes"],
	[{ resourceLogs: [{ resource: { attributes: [] }, scopeLogs: [{ logRecords: [], scope: {} }] }] }, "a scope with no name"],
	[{ resourceLogs: [{ resource: { attributes: [] }, scopeLogs: [{ logRecords: [null] }] }] }, "a null log record"],
	[{ resourceSpans: [{ resource: { attributes: [] }, scopeSpans: [] }] }, "a span resource with no dropped attributes count"],
	[fullSpanPayload({ events: [{}] }), "a span event"],
	[fullSpanPayload({ links: [{}] }), "a span link"],
	[fullSpanPayload({ status: {} }), "a span status with no code"],
	[fullLogPayload({ traceId: "4bf92f35-77b3-4da6-a3ce-929d0e0e4736" }), "a trace id that isn't hex"],
	[fullLogPayload({ spanId: "00f067aa0ba902" }), "a span id of the wrong length"],
	[fullSpanPayload({ traceId: "" }), "a span with an empty trace id"],
	[fullSpanPayload({ spanId: "" }), "a span with an empty span id"],
	[fullSpanPayload({ spanId: 1234567890123456 }), "a span id that is a number of 16 digits"],
	[fullSpanPayload({ parentSpanId: "4bf92f3577b34da6a3ce929d0e0e4736" }), "a parent span id of a trace id's length"],
	[{ ...fullSpanPayload(), resourceLogs: null }, "valid spans beside a resourceLogs key, which makes it a log payload to the encoder"],
] as const) {
	test(`isOtlpPayload rejects a payload holding ${name}`, t => {
		t.strictEqual(isOtlpPayload(payload), false, "rejected");
		t.end();
	});
}

test("Queue reports and discards stored JSON that is not a list", async t => {
	const notAList = fakeStorage(false);
	const notAListReports = reportSink();

	notAList.data.set("@larvit/log:otlp-queue", JSON.stringify({ not: "a list" }));
	new Queue({ otlpHttpBaseURI: "http://127.0.0.1:4318", report: notAListReports.report, storage: notAList });
	await waitFor(() => notAList.data.size === 0);
	t.deepEqual(notAListReports.lines, [{ error: "not a list of OTLP payloads", key: "@larvit/log:otlp-queue", msg: "OTLP queue storage unreadable, discarded" }], "reported and cleared");
	t.end();
});

test("Queue restores the stored payloads of a known shape, and drops and reports the rest", async t => {
	const { calls, fetch } = fetchRecorder();
	const storage = fakeStorage(false);
	const reports = reportSink();

	storage.data.set("@larvit/log:otlp-queue", JSON.stringify([logPayloadWith({}), { not: "a payload" }, logPayloadWith({ timeUnixNano: "soon" })]));
	await new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: reports.report, storage }).flush();
	t.deepEqual(exportedRecords(calls), ["kept"], "the stored payload of a known shape is sent");
	t.deepEqual(reports.lines, [{ dropped: 2, key: "@larvit/log:otlp-queue", msg: "OTLP queue storage held malformed payloads, dropped" }], "the two others are reported");
	t.end();
});

test("Queue clears a storage that held only malformed payloads", async t => {
	const storage = fakeStorage(false);

	storage.data.set("@larvit/log:otlp-queue", JSON.stringify([logPayloadWith({ timeUnixNano: "soon" })]));
	new Queue({ otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {}, storage });
	await waitFor(() => storage.data.size === 0);
	t.strictEqual(storage.data.size, 0, "so the next load doesn't report them again");
	t.end();
});

test("Queue loads a stored list too long to pass as call arguments without a report", async t => {
	const { fetch } = fetchRecorder();

	const long = fakeStorage(false);
	const longReports = reportSink();

	long.data.set("@larvit/log:otlp-queue", JSON.stringify(Array.from({ length: 150000 }, () => ({ resourceLogs: [] }))));
	await new Queue({ fetch, maxItems: 150000, otlpHttpBaseURI: "http://127.0.0.1:4318", report: longReports.report, storage: long }).flush();
	t.deepEqual(longReports.lines, [], "a stored list too long to pass as call arguments loads without a report");
	t.end();
});

test("Queue still exports to a storage that cannot be written, and reports the write failure", async t => {
	const { calls, fetch } = fetchRecorder();
	const broken = fakeStorage(false);
	const brokenReports = reportSink();

	broken.setItem = () => { throw new Error("quota exceeded"); };
	const unsaved = new Log({ otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: brokenReports.report, storage: broken }), stderr: () => {} });

	unsaved.info("delivered anyway");
	await unsaved.flush();
	t.deepEqual(exportedRecords(calls), ["delivered anyway"], "a storage that cannot be written still exports");
	await waitFor(() => brokenReports.lines.length > 0);
	t.deepEqual(brokenReports.lines.map(line => line.msg), ["OTLP queue storage write failed"], "the write failure is reported");
	t.end();
});

test("log.flush() delivers pending records without ending the span", async t => {
	const { calls, fetch } = fetchRecorder();
	const log = new Log({ otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318" }), stderr: () => {} });

	log.info("early");
	await log.flush();
	t.deepEqual(calls.map(call => call.path), ["/v1/logs"], "records are sent, the span is not");
	t.strictEqual(log.ended, false, "the instance is still usable");

	log.info("late");
	await log.end();
	t.deepEqual(calls.map(call => call.path), ["/v1/logs", "/v1/logs", "/v1/traces"], "end() sends what came after, then the span");
	t.end();
});

test("otlpQueue and the otlp* options are two spellings of one endpoint; inheritance never mixes them", t => {
	const queue = new Queue({ otlpHttpBaseURI: "http://127.0.0.1:4318" });

	t.ok(thrown(() => new Log({ otlpHttpBaseURI: "http://127.0.0.1:4319", otlpQueue: queue })).includes("otlpQueue"), "a queue plus a differing endpoint on Log is rejected, naming the option");
	t.ok(thrown(() => new Log({ otlpProtocol: "http/protobuf", otlpQueue: queue })).includes("otlpQueue"), "a queue plus a differing protocol on Log is rejected");
	t.ok(thrown(() => new Log({ otlpHttpBaseURI: "http://127.0.0.1:4318", otlpQueue: queue })).includes("otlpQueue"), "a queue plus the very endpoint it was built with is rejected too");

	const parent = new Log({ otlpHttpBaseURI: "http://127.0.0.1:4318", otlpProtocol: "http/protobuf" });

	t.ok(parent.conf.otlpQueue instanceof Queue, "otlpHttpBaseURI builds a Queue, read back as conf.otlpQueue");
	t.strictEqual(new Log({ parentLog: parent }).conf.otlpQueue, parent.conf.otlpQueue, "a child shares the parent's queue");
	t.strictEqual(parent.clone().conf.otlpQueue, parent.conf.otlpQueue, "a clone shares the queue");
	t.notStrictEqual(new Log({ otlpHttpBaseURI: "http://127.0.0.1:4319", parentLog: parent }).conf.otlpQueue, parent.conf.otlpQueue, "a child with its own endpoint gets its own queue");

	const proto = new Log({ otlpProtocol: "http/json", parentLog: parent });

	t.strictEqual(proto.conf.otlpHttpBaseURI, parent.conf.otlpHttpBaseURI, "overriding one endpoint option still inherits the others");
	t.notStrictEqual(proto.conf.otlpQueue, parent.conf.otlpQueue, "into a queue of its own");

	const custom = new Log({ otlpQueue: queue, parentLog: parent });

	t.strictEqual(custom.conf.otlpQueue, queue, "a child keeps the queue it was given");
	t.strictEqual(custom.conf.otlpHttpBaseURI, undefined, "and does not inherit the parent's endpoint beside it");
	t.doesNotThrow(() => new Log({ ...parent.conf, spanName: "sibling" }), "spreading a conf keeps its queue and endpoint together");
	t.ok(thrown(() => new Log({ ...parent.conf, otlpHttpBaseURI: "http://127.0.0.1:4319" })).includes("otlpQueue"), "a default queue beside an endpoint it was not built from is rejected");
	t.ok(thrown(() => new Log({ ...parent.conf, otlpProtocol: "http/json" })).includes("otlpQueue"), "and beside a protocol it was not built with");
	t.doesNotThrow(() => new Log({ ...parent.conf, otlpProtocol: "http/protobuf" }), "but beside the default protocol spelled out, which is what it sends");

	const rotated = new Log({ otlpAdditionalHeaders: { authorization: "Bearer old" }, otlpHttpBaseURI: "http://127.0.0.1:4318" });
	const rotatedHeaders = { authorization: "Bearer new" };

	rotated.conf.otlpAdditionalHeaders = rotatedHeaders;
	if (rotated.conf.otlpQueue instanceof Queue) {
		rotated.conf.otlpQueue.conf.otlpAdditionalHeaders = rotatedHeaders;
	}
	t.doesNotThrow(() => [new Log({ parentLog: rotated }), rotated.clone(), new Log({ ...rotated.conf })], "headers rotated on both the conf and its queue keep the pair for a child, a clone and a spread");
	rotated.conf.otlpAdditionalHeaders = { authorization: "Bearer newer" };
	t.ok(thrown(() => new Log({ ...rotated.conf })).includes("otlpQueue"), "headers rotated on the conf alone do not");

	const headered = new Log({ otlpAdditionalHeaders: { authorization: "Bearer t0k3n" }, otlpHttpBaseURI: "http://127.0.0.1:4318" });

	t.ok(thrown(() => new Log({ ...headered.conf, otlpAdditionalHeaders: { authorization: "Bearer t0k3n" } })).includes("otlpQueue"), "and beside an equal copy of its headers, which a rotation could make differ");
	t.deepEqual([new Log({ parentLog: headered }), headered.clone()].map(log => log.conf.otlpQueue === headered.conf.otlpQueue), [true, true], "a child or clone of a headered Log shares its queue, since inheritance hands the headers on by reference");

	const elsewhere = [new Log({ otlpHttpBaseURI: "https://other.test", parentLog: headered }), headered.clone({ otlpHttpBaseURI: "http://127.0.0.1:4319" })];

	t.deepEqual(elsewhere.map(log => log.conf.otlpAdditionalHeaders), [undefined, undefined], "a child or clone sending to another origin leaves the parent's headers behind");
	t.strictEqual(new Log({ otlpHttpBaseURI: "https://other.test", parentLog: new Log({ otlpAdditionalHeaders: { authorization: "Bearer t0k3n" }, otlpHttpBaseURI: "" }) }).conf.otlpAdditionalHeaders, undefined, "as does one whose parent's endpoint doesn't parse");
	t.strictEqual(new Log({ otlpHttpBaseURI: "http://127.0.0.1:4318/tenant", parentLog: headered }).conf.otlpAdditionalHeaders, headered.conf.otlpAdditionalHeaders, "one sending to the same origin keeps them");
	t.strictEqual(new Log({ otlpAdditionalHeaders: headered.conf.otlpAdditionalHeaders }).clone({ otlpHttpBaseURI: "https://other.test" }).conf.otlpAdditionalHeaders, headered.conf.otlpAdditionalHeaders, "so does one whose source names no endpoint the headers belong to");
	t.strictEqual(new Log({ otlpProtocol: "http/protobuf", parentLog: headered }).conf.otlpAdditionalHeaders, headered.conf.otlpAdditionalHeaders, "and one naming no endpoint of its own");
	t.end();
});

test("JSON.stringify of a conf holding a Queue carries the queue's conf, even with a batch pending", async t => {
	const { fetch } = fetchRecorder();
	const log = new Log({ otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318" }), stderr: () => {}, stdout: () => {} });

	log.info("pending");

	const stringified: unknown = JSON.parse(JSON.stringify(log.conf));

	t.deepEqual(stringified, JSON.parse(JSON.stringify({ ...log.conf, otlpQueue: log.conf.otlpQueue instanceof Queue ? log.conf.otlpQueue.conf : undefined })), "the queue stringifies as its conf, none of its working state");
	await log.end();

	const storage = Object.assign(fakeStorage(false), { sessionToken: "s3cr3t" });
	const stored = new Log({ otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", storage }), stderr: () => {}, stdout: () => {} });

	Object.assign(storage, { self: storage });
	t.notOk(JSON.stringify(stored.conf).includes("s3cr3t"), "what a storage holds stays out, and a circular one no longer throws");
	t.notOk(stored.conf.otlpQueue instanceof Queue && JSON.stringify(stored.conf.otlpQueue.conf).includes("s3cr3t"), "so does queue.conf's own stringify");
	t.ok(stored.conf.otlpQueue instanceof Queue && { ...stored.conf.otlpQueue.conf }.storage === undefined, "and a spread of it");
	t.ok(stored.conf.otlpQueue instanceof Queue && stored.conf.otlpQueue.conf.storage === storage, "the live conf keeps its storage");
	await stored.end();
	t.end();
});

test("a custom OtlpQueue receives every record and span, and end() flushes it", async t => {
	const payloads: OtlpPayload[] = [];
	let flushes = 0;
	const otlpQueue: OtlpQueue = {
		enqueue: payload => { payloads.push(payload); },
		flush: () => {
			flushes++;

			return Promise.resolve();
		},
	};

	const { fetch } = fetchRecorder();
	const log = new Log({ fetch, otlpQueue, stderr: () => {} });

	log.info("hi");
	await log.fetch("https://api.test/x");
	await log.end();

	t.deepEqual(payloads.map(payload => "resourceLogs" in payload ? "logs" : "spans"), ["logs", "spans", "spans"], "a record, the client span, then the instance span");
	t.strictEqual(flushes, 1, "end() flushed the queue");
	t.end();
});

test("OTLP preserves a base path from otlpHttpBaseURI", async t => {
	const { calls, fetch } = fetchRecorder();
	const log = new Log({ otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318/otel" }), stderr: () => {} });

	log.error("with base path");
	await log.end();

	t.deepEqual(calls.map(call => call.path).sort(), ["/otel/v1/logs", "/otel/v1/traces"], "base path /otel is kept on both endpoints");
	t.end();
});

test("OTLP/JSON batches the records into one POST and exports one span sharing trace/span ids", async t => {
	const { calls, fetch } = fetchRecorder();
	const clock = fakeClock();
	const startedAt = clock.now();
	const log = new Log({
		clock,
		context: { region: undefined, "service.name": "eva-bosse" },
		fetch,
		otlpHttpBaseURI: "http://127.0.0.1:4318",
		spanName: "lur-bert",
		stderr: () => {},
	});

	log.warn("FOo", { active: true, bar: "baz", "lökig knasnyckel | typ": 17, missing: undefined });
	await clock.advance(250);
	log.error("logged and recovered");
	await clock.advance(749);
	t.strictEqual(calls.length, 0, "the queue the Log built has not batched yet");
	await clock.advance(1);
	t.deepEqual(calls.map(call => call.path), ["/v1/logs"], "the queue the Log built batches on the instance's clock, without an end()");
	await log.end();

	t.ok(calls.every(call => call.contentType === "application/json"), "default protocol sends JSON");

	const logsBody: any = calls.find(call => call.path === "/v1/logs")!.body;
	const tracesBody: any = calls.find(call => call.path === "/v1/traces")!.body;
	const resourceAttr = (attrs: any[], key: string) => attrs.find(attr => attr.key === key)?.value.stringValue;

	// One POST per batch; records under one resource share one resourceLog and scopeLog.
	t.strictEqual(calls.filter(call => call.path === "/v1/logs").length, 1, "both records go in one POST");
	t.strictEqual(logsBody.resourceLogs.length, 1, "one resourceLog for both records");
	t.strictEqual(logsBody.resourceLogs[0].scopeLogs.length, 1, "one scopeLog");
	t.strictEqual(logsBody.resourceLogs[0].scopeLogs[0].logRecords.length, 2, "both logRecords under it");
	t.strictEqual(tracesBody.resourceSpans.length, 1, "one resourceSpan");
	t.strictEqual(tracesBody.resourceSpans[0].scopeSpans.length, 1, "one scopeSpan");
	t.strictEqual(tracesBody.resourceSpans[0].scopeSpans[0].spans.length, 1, "one span");

	const logRecord = logsBody.resourceLogs[0].scopeLogs[0].logRecords[0];

	t.strictEqual(logRecord.body.stringValue, "FOo", "log body");
	t.strictEqual(logRecord.severityNumber, 13, "severityNumber is WARN (13)");
	t.strictEqual(logRecord.severityText, "WARN", "severityText is WARN");
	t.strictEqual(logRecord.timeUnixNano, nanos(startedAt), "log timeUnixNano is the instant the entry was written");
	t.strictEqual(logsBody.resourceLogs[0].scopeLogs[0].logRecords[1].timeUnixNano, nanos(startedAt + 250), "the second record carries its own, later instant");
	t.deepEqual(
		logRecord.attributes,
		[
			{ key: "active", value: { stringValue: "true" } },
			{ key: "bar", value: { stringValue: "baz" } },
			{ key: "lökig knasnyckel | typ", value: { stringValue: "17" } },
		],
		"metadata attributes are coerced to strings, in insertion order; undefined keys are dropped",
	);

	// service.name lives on the resource (what Grafana/Loki reads), never duplicated on the record.
	t.strictEqual(resourceAttr(logsBody.resourceLogs[0].resource.attributes, "service.name"), "eva-bosse", "service.name on log resource");
	t.notOk(logRecord.attributes.find((attr: any) => attr.key === "service.name"), "service.name not duplicated on the record");

	const traceResource = tracesBody.resourceSpans[0];

	t.strictEqual(traceResource.resource.attributes.length, 4, "resource has 4 attributes");
	t.strictEqual(traceResource.resource.droppedAttributesCount, 0, "no dropped resource attributes");
	t.strictEqual(resourceAttr(traceResource.resource.attributes, "service.name"), "eva-bosse", "service.name on span resource");
	t.ok(["nodejs", "webjs"].includes(resourceAttr(traceResource.resource.attributes, "telemetry.sdk.language")), "telemetry.sdk.language is a semconv value");
	t.strictEqual(resourceAttr(traceResource.resource.attributes, "telemetry.sdk.name"), "@larvit/log", "telemetry.sdk.name");

	const span = traceResource.scopeSpans[0].spans[0];

	const sdkVersion = resourceAttr(traceResource.resource.attributes, "telemetry.sdk.version");

	// tests/bundle.test.ts checks that the build replaced the source's placeholder version.
	t.ok(typeof sdkVersion === "string" && sdkVersion !== "", "telemetry.sdk.version");

	t.deepEqual(traceResource.scopeSpans[0].scope, { name: "@larvit/log", version: sdkVersion }, "the span's scope is this library at its version");
	t.deepEqual(logsBody.resourceLogs[0].scopeLogs[0].scope, { name: "@larvit/log", version: sdkVersion }, "and so is the records'");
	t.strictEqual(span.name, "lur-bert", "span name");
	t.strictEqual(span.kind, 1, "span kind 1");
	t.deepEqual(span.status, { code: 0 }, "span status is ok: a logged error does not fail the span");
	t.strictEqual(span.attributes.length, 0, "no span attributes (context held only service.name and an undefined key)");
	t.strictEqual(span.links.length, 0, "span has no links");
	t.strictEqual(span.droppedLinksCount, 0, "span has no dropped links");
	t.strictEqual(span.traceId, logRecord.traceId, "span and log share the traceId");
	t.strictEqual(span.spanId, logRecord.spanId, "span and log share the spanId");
	t.strictEqual(span.startTimeUnixNano, nanos(startedAt), "span startTimeUnixNano is the construction instant");
	t.strictEqual(span.endTimeUnixNano, nanos(startedAt + 1000), "span endTimeUnixNano is the end() instant");
	t.end();
});

const encodeURIComponentTimes = (text: string, times: number): string => times === 0 ? text : encodeURIComponentTimes(encodeURIComponent(text), times - 1);

test("end({ error }) marks the span failed", async t => {
	const { calls, fetch } = fetchRecorder();
	const exportedSpan = (index: number) => exportedSpans(calls)[index];
	const attr = (span: any, key: string) => span.attributes.find((attribute: any) => attribute.key === key)?.value.stringValue;
	const conf = { context: { region: "eu" }, otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318" }), stderr: () => {} };

	await new Log(conf).end({ error: Object.assign(new TypeError("refused"), { code: "ECONNREFUSED" }) });
	await new Log(conf).end({ error: new RangeError("too big") });
	await new Log(conf).end({ error: "plain string" });
	await new Log(conf).end({ error: undefined });
	await new Log(conf).end({ error: null });
	await new Log(conf).end({ error: Object.create(null) });
	// The rejection a runtime hands back for a credentialed url, forwarded by the handler pattern
	// the README documents.
	await new Log(conf).end({ error: new TypeError("Request cannot be constructed from a URL that includes credentials: http://myuser:hunter2@api.test/x, retried against https://backup:s3cr3t@api.test/x") });
	await new Log(conf).end({ error: new Error("GET https://api.test/mail@example.com?to=a@b failed, //h.test?to=a@b //h.test#a@b \\\\h/a@b \\\\h?a@b \\\\h#a@b \\\\h x@b") });
	// Scheme-relative: Node cannot parse one without a base and quotes it back as given.
	await new Log(conf).end({ error: new TypeError("Failed to parse URL from //myuser:hunter2@api.test/x?access_token=s3cr3t") });
	await new Log(conf).end({ error: new DOMException("aborted", "AbortError") });
	await new Log(conf).end({ error: new Error("https://myuser:hunter2@api.test/x?page=2&Access_Token=s3cr3t&next=https%3A%2F%2Fu%3Ahunter2%40cb.test#top") });
	await new Log(conf).end({ error: new Error("https://a.test/?" + "u=https://a/?".repeat(5000) + "token=s3cr3t") });
	await new Log(conf).end({ error: new Error("http:myuser:hunter2@h.test/x") });
	await new Log(conf).end({ error: new Error("db postgres://u:p\\\\w@h and \\\\v:qw@h failed") });
	await new Log(conf).end({ error: new Error("db https:\\/u:pwmix6@h failed") });
	await new Log(conf).end({ error: new Error("request to https://api.test/x?page=2&token=s3cr3tA failed, retry /cb?Access_Token=s3cr3tB&code=s3cr3tC#top") });
	await new Log(conf).end({ error: new Error("request to https://api.test/x%3Fpage=2%26token%3Ds3cr3tD failed") });
	await new Log(conf).end({ error: new Error("lookup https://api.test/x?keyword=kept&q=a?b=c failed") });
	await new Log(conf).end({ error: new Error("request to https://h.test/x?next=https://i.test/y?token=s3cr3tE&sig=s3cr3tF?G failed") });
	await new Log(conf).end({ error: new Error("request to https://h.test/x?si\tg=s3cr3tH failed") });
	await new Log(conf).end({ error: new Error("request to https://h.test/x?my token=s3cr3tJ&a#token=s3cr3tK failed") });
	await new Log(conf).end({ error: new Error("request to " + encodeURIComponentTimes("h.test/x?token=s3cr3tI", 9) + " failed") });
	await new Log(conf).end({ error: new Error("request to https://h.test/x?iss&code=s3cr3tL&x?code=s3cr3tM failed") });
	await new Log(conf).end({ error: new Error("request to https://h.test/x?to\nken=s3cr3tN&si\rg=s3cr3tO failed") });
	await new Log(conf).end({ error: new Error("request to https://h.test/x?sig=a?code=s3cr3tP failed") });
	await new Log(conf).end({ error: new Error("redirect to https://h.test/cb#access_token=s3cr3tQ&token_type=bearer, then /cb?page=2#id_token=s3cr3tR failed") });
	await new Log(conf).end({ error: new Error("redirect to https://h.test/cb?#code=s3cr3tS&state=a, then /cb?x#code=s3cr3tT failed") });
	await new Log(conf).end({ error: new Error("request to https://h.test/x?token=ab\tcd&sig=ef\ngh&code=ij\rkl failed") });
	await new Log(conf).end({ error: new Error("request to https://h.test/x?token=abc\nWhy? api_key=s3cr3tU failed") });
	await new Log(conf).end({ error: new Error("request to https://h.test/x?token=abcd? token=s3cr3tV failed") });
	await new Log(conf).end({ error: new Error("request to https://h.test/x?token=a?sig= failed") });
	await new Log(conf).end({ error: new Error("retry https://admin:hun\tter2@db.test/x") });
	await new Log(conf).end({ error: new Error("retry https://ad\nmin:hunter2@db.test/x and //u:p\rw@h") });
	await new Log(conf).end({ error: new Error("db \\\\u:p\tw@h and https:\\/ad\nmin:pw@h and /\\u:p\rw@h failed") });

	t.deepEqual(exportedSpan(0).status, { code: 2, message: "refused" }, "status is ERROR with the error message");
	t.strictEqual(attr(exportedSpan(0), "error.type"), "ECONNREFUSED", "error.type is the error's code when it has one");
	t.strictEqual(attr(exportedSpan(0), "region"), "eu", "context attributes are kept beside error.type");
	t.deepEqual(exportedSpan(1).status, { code: 2, message: "too big" }, "status message from an error without a code");
	t.strictEqual(attr(exportedSpan(1), "error.type"), "RangeError", "error.type falls back to the error's name");
	t.deepEqual(exportedSpan(2).status, { code: 2, message: "plain string" }, "a non-Error value is stringified into the status message");
	t.strictEqual(attr(exportedSpan(2), "error.type"), "_OTHER", "error.type is the semconv fallback when there is neither code nor name");
	t.deepEqual(exportedSpan(3).status, { code: 0 }, "end({ error: undefined }) leaves the span ok");
	t.notOk(attr(exportedSpan(3), "error.type"), "no error.type without an error");
	t.deepEqual(exportedSpan(4).status, { code: 0 }, "end({ error: null }) leaves the span ok, for callback-style errors");
	t.deepEqual(exportedSpan(5).status, { code: 2, message: "_OTHER" }, "a value that cannot be stringified still ends and exports the span");
	t.deepEqual(exportedSpan(6).status, { code: 2, message: "Request cannot be constructed from a URL that includes credentials: http://REDACTED@api.test/x, retried against https://REDACTED@api.test/x" }, "a url in free text has its userinfo redacted in place");
	t.deepEqual(exportedSpan(7).status, { code: 2, message: "GET https://api.test/mail@example.com?to=a@b failed, //h.test?to=a@b //h.test#a@b \\\\h/a@b \\\\h?a@b \\\\h#a@b \\\\h x@b" }, "an @ outside the userinfo position is left alone");
	t.deepEqual(exportedSpan(8).status, { code: 2, message: "Failed to parse URL from //REDACTED@api.test/x?access_token=REDACTED" }, "a url the runtime cannot parse has its userinfo and its listed keys redacted");
	t.strictEqual(attr(exportedSpan(9), "error.type"), "AbortError", "a numeric code is skipped for the error name");
	t.deepEqual(exportedSpan(10).status, { code: 2, message: "https://REDACTED@api.test/x?page=2&Access_Token=REDACTED&next=REDACTED#top" }, "a message that is a url has its userinfo, listed keys and nested credentials redacted, its fragment kept");
	t.ok(!exportedSpan(11).status.message.includes("s3cr3t"), "a url nested thousands deep in query values ends the span and is redacted");
	t.deepEqual(exportedSpan(12).status, { code: 2, message: "http://REDACTED@h.test/x" }, "a slashless spelling the runtime's URL parses is a url too");
	t.deepEqual(exportedSpan(13).status, { code: 2, message: "db postgres://REDACTED@h and \\\\REDACTED@h failed" }, "userinfo after // is redacted with any backslash it holds, and so is userinfo after \\\\");
	t.deepEqual(exportedSpan(14).status, { code: 2, message: "db https:\\/REDACTED@h failed" }, "and userinfo after a mixed \\/");
	t.deepEqual(exportedSpan(15).status, { code: 2, message: "request to https://api.test/x?page=2&token=REDACTED failed, retry /cb?Access_Token=REDACTED&code=REDACTED#top" }, "a listed key in free text, a relative url included, has its value redacted in place");
	t.deepEqual(exportedSpan(16).status, { code: 2, message: "REDACTED" }, "a listed key percent-encoded in free text records REDACTED for the whole message");
	t.deepEqual(exportedSpan(17).status, { code: 2, message: "lookup https://api.test/x?keyword=kept&q=a?b=c failed" }, "a key that no listed name ends leaves the message alone");
	t.deepEqual(exportedSpan(18).status, { code: 2, message: "request to https://h.test/x?next=https://i.test/y?token=REDACTED&sig=REDACTED failed" }, "a listed key after a ? in another pair's value is redacted, and a ? in a listed value goes with it");
	t.deepEqual(exportedSpan(19).status, { code: 2, message: "request to https://h.test/x?si\tg=REDACTED failed" }, "a tab the parser drops from a key doesn't hide it");
	t.deepEqual(exportedSpan(20).status, { code: 2, message: "request to https://h.test/x?my token=REDACTED&a#token=REDACTED failed" }, "a key holding a space is read whole, and one after a # is read from it");
	t.deepEqual(exportedSpan(21).status, { code: 2, message: "REDACTED" }, "a key encoded nine times, past what is decoded, records REDACTED for the whole message");
	t.deepEqual(exportedSpan(22).status, { code: 2, message: "request to https://h.test/x?iss&code=REDACTED&x?code=REDACTED failed" }, "a key follows a bare key's &, and a ? after the last pair's name");
	t.deepEqual(exportedSpan(23).status, { code: 2, message: "request to https://h.test/x?to\nken=REDACTED&si\rg=REDACTED failed" }, "a newline or carriage return the parser drops from a key doesn't hide it");
	t.deepEqual(exportedSpan(24).status, { code: 2, message: "request to https://h.test/x?sig=REDACTED failed" }, "a listed key's value holding a ? and a listed name is redacted in place");
	t.deepEqual(exportedSpan(25).status, { code: 2, message: "redirect to https://h.test/cb#access_token=REDACTED&token_type=bearer, then /cb?page=2#id_token=REDACTED failed" }, "a listed key opening a fragment, as in an OAuth implicit-flow redirect, is redacted in place");
	t.deepEqual(exportedSpan(26).status, { code: 2, message: "redirect to https://h.test/cb?#code=REDACTED&state=a, then /cb?x#code=REDACTED failed" }, "`code`, which only an exact name lists, is redacted opening a fragment after a bare ? or a bare key");
	t.deepEqual(exportedSpan(27).status, { code: 2, message: "request to https://h.test/x?token=REDACTED&sig=REDACTED&code=REDACTED failed" }, "a tab, newline or carriage return the parser drops from a listed value doesn't end its redaction");
	t.deepEqual(exportedSpan(28).status, { code: 2, message: "request to https://h.test/x?token=REDACTED api_key=REDACTED failed" }, "a ? that a listed value swallows still opens the next key, a space included");
	t.deepEqual(exportedSpan(29).status, { code: 2, message: "request to https://h.test/x?token=REDACTED token=REDACTED failed" }, "and so does one with no tab or newline in the value");
	t.deepEqual(exportedSpan(30).status, { code: 2, message: "request to https://h.test/x?token=REDACTED failed" }, "a listed pair that ends where the redacted value ends is part of it, and is not redacted twice");
	t.deepEqual(exportedSpan(31).status, { code: 2, message: "retry https://REDACTED@db.test/x" }, "a tab the parser drops from a password doesn't hide the userinfo");
	t.deepEqual(exportedSpan(32).status, { code: 2, message: "retry https://REDACTED@db.test/x and //REDACTED@h" }, "nor does a newline in a user or a carriage return in a password");
	t.deepEqual(exportedSpan(33).status, { code: 2, message: "db \\\\REDACTED@h and https:\\/REDACTED@h and /\\REDACTED@h failed" }, "nor does one after a backslash opener");
	t.end();
});

test("OTLP protobuf encodes logs and spans on the wire", async t => {
	const { calls, fetch } = fetchRecorder();
	const clock = fakeClock();
	const startedAt = clock.now();
	const log = new Log({
		clock,
		context: { "service.name": "proto-svc" },
		otlpQueue: new Queue({ clock, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", otlpProtocol: "http/protobuf" }),
		spanName: "proto-span",
		stderr: () => {},
	});

	log.warn("protobuf works", { active: true, count: 17, foo: "bar" });
	log.warn("batched too");
	await clock.advance(400);
	await log.end({ error: new Error("proto failed") });

	const logsCall = calls.find(call => call.path === "/v1/logs")!;
	const tracesCall = calls.find(call => call.path === "/v1/traces")!;

	t.strictEqual(logsCall.contentType, "application/x-protobuf", "logs are sent as protobuf");
	t.strictEqual(tracesCall.contentType, "application/x-protobuf", "traces are sent as protobuf");
	t.strictEqual(pbMsg(pbMsg(pbDecode(logsCall.rawBody).get(1)![0]).get(2)![0]).get(2)!.length, 2, "both records under one resource_logs/scope_logs on the wire");

	const { logRecord, resourceAttrs: logResourceAttrs, scope: logScope } = pbDecodeLogs(logsCall.rawBody);
	const { resourceAttrs: spanResourceAttrs, scope: spanScope, span } = pbDecodeSpans(tracesCall.rawBody);

	t.strictEqual(logRecord.body, "protobuf works", "decoded log body matches");
	t.strictEqual(logRecord.severityNumber, 13, "decoded severityNumber is WARN (13)");
	t.strictEqual(logRecord.severityText, "WARN", "decoded severityText is WARN");
	t.strictEqual(logRecord.flags, 1, "decoded flags carry the sampled trace flag");
	t.deepEqual(
		logRecord.attributes,
		[
			{ key: "active", value: { stringValue: "true" } },
			{ key: "count", value: { stringValue: "17" } },
			{ key: "foo", value: { stringValue: "bar" } },
		],
		"decoded log attributes match, values stringified",
	);
	t.strictEqual(logResourceAttrs.find(attr => attr.key === "service.name")!.value.stringValue, "proto-svc", "service.name is on the log resource");
	t.notOk(logRecord.attributes.find(attr => attr.key === "service.name"), "service.name is not duplicated in record attributes");
	t.strictEqual(logRecord.timeUnixNano, nanos(startedAt), "decoded log timeUnixNano is the instant the entry was written");

	t.strictEqual(spanScope.name, "@larvit/log", "the span's scope is this library on the wire");
	t.ok(typeof spanScope.version === "string" && spanScope.version !== "", "at its version");
	t.deepEqual(logScope, spanScope, "and so is the records'");
	t.strictEqual(span.name, "proto-span", "decoded span name matches");
	t.strictEqual(span.kind, 1, "decoded span kind is 1");
	t.strictEqual(span.statusCode, 2, "decoded span status code is ERROR (2)");
	t.strictEqual(span.statusMessage, "proto failed", "decoded span status message is the error message");
	t.deepEqual(span.attributes, [{ key: "error.type", value: { stringValue: "Error" } }], "error.type is a span attribute on the wire");
	t.strictEqual(span.traceId, logRecord.traceId, "span and log share the traceId");
	t.strictEqual(span.spanId, logRecord.spanId, "span and log share the spanId");
	t.strictEqual(spanResourceAttrs.find(attr => attr.key === "service.name")!.value.stringValue, "proto-svc", "service.name is on the span resource");
	t.strictEqual(span.startTimeUnixNano, nanos(startedAt), "decoded span startTimeUnixNano is the construction instant");
	t.strictEqual(span.endTimeUnixNano, nanos(startedAt + 400), "decoded span endTimeUnixNano is the end() instant");
	t.end();
});

test("OTLP instances export independently, each with its own service.name", async t => {
	const { calls, fetch } = fetchRecorder();
	const otlp = { otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318" }), stderr: () => {} };

	const log1 = new Log({ context: { "service.name": "log1" }, ...otlp });

	log1.warn("rappakalja");
	await log1.end();

	const log2 = new Log({ context: { "service.name": "log2" }, ...otlp });

	log2.warn("bollhav");
	await log2.end();

	t.strictEqual(calls.length, 4, "two log exports + two trace exports");

	const serviceFor = (msg: string) => {
		const call = calls.find(call => call.path === "/v1/logs" && call.body.resourceLogs[0].scopeLogs[0].logRecords[0].body.stringValue === msg)!;

		return call.body.resourceLogs[0].resource.attributes.find((attr: any) => attr.key === "service.name").value.stringValue;
	};

	t.strictEqual(serviceFor("rappakalja"), "log1", "first instance keeps its service.name");
	t.strictEqual(serviceFor("bollhav"), "log2", "second instance keeps its service.name");
	t.end();
});

test("OTLP puts semconv's resource keys of the context on the resource, and keeps all but service.name on the record and span", async t => {
	const { calls, fetch } = fetchRecorder();
	const otlp = { otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318" }), stderr: () => {} };
	const described = {
		"deployment.environment": "production",
		"deployment.environment.name": "production",
		"service.instance.id": "pod-7",
		"service.namespace": "checkout",
		"service.version": "1.4.2",
	};
	const context = { ...described, "service.name": "shop", "service.peer.name": "payments" };

	const v142 = new Log({ context, ...otlp });

	v142.info("from 1.4.2");
	await v142.end();

	// The same keys in reverse order.
	const v143 = new Log({ context: Object.fromEntries(Object.entries({ ...context, "service.version": "1.4.3" }).reverse()), ...otlp });

	v143.info("from 1.4.3");
	await v143.end();

	const asMap = (attrs: { key: string, value: { stringValue: string } }[]) => Object.fromEntries(attrs.map(attr => [attr.key, attr.value.stringValue]));
	const logs = calls.filter(call => call.path === "/v1/logs").map(call => call.body.resourceLogs[0]);
	const spans = calls.filter(call => call.path === "/v1/traces").map(call => call.body.resourceSpans[0]);
	const language = asMap(logs[0].resource.attributes)["telemetry.sdk.language"];
	const sdk = { "telemetry.sdk.language": language, "telemetry.sdk.name": "@larvit/log", "telemetry.sdk.version": asMap(logs[0].resource.attributes)["telemetry.sdk.version"] };
	const resource = { ...sdk, ...described, "service.name": "shop" };
	const onRecords = { ...described, "service.peer.name": "payments" };

	t.ok(["nodejs", "webjs"].includes(language), "telemetry.sdk.language is a semconv value");
	t.deepEqual(asMap(logs[0].resource.attributes), resource, "the log resource carries the service and environment keys, and not service.peer.name");
	t.deepEqual(asMap(spans[0].resource.attributes), resource, "and so does the span resource");
	t.deepEqual(asMap(logs[1].resource.attributes), { ...resource, "service.version": "1.4.3" }, "each instance exports its own version");
	t.deepEqual(
		logs.map(log => log.resource.attributes.map((attr: { key: string }) => attr.key)),
		[logs[0].resource.attributes.map((attr: { key: string }) => attr.key), logs[0].resource.attributes.map((attr: { key: string }) => attr.key)],
		"both resources list their keys in one order, whatever order the context set them in",
	);
	t.deepEqual(asMap(logs[0].scopeLogs[0].logRecords[0].attributes), onRecords, "the record keeps every context key but service.name");
	t.deepEqual(asMap(spans[0].scopeSpans[0].spans[0].attributes), onRecords, "and so does the span");
	t.end();
});

test("OTLP exports a Log with no service.name under the service name unnamed-service", async t => {
	const { calls, fetch } = fetchRecorder();
	const log = new Log({ otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318" }), stderr: () => {} });

	log.info("anonymous");
	await log.end();

	const serviceName = calls.find(call => call.path === "/v1/logs")!.body.resourceLogs[0].resource.attributes[0];

	t.deepEqual(serviceName, { key: "service.name", value: { stringValue: "unnamed-service" } }, "the resource's service.name is the default");
	t.end();
});

for (const [scope, expected, name] of [
	[{ process: { versions: { node: "22.12.0" } } }, "nodejs", "a process naming a Node version, as Node, Bun and Deno 2 have"],
	[{ process: { env: {} } }, "webjs", "a process with only an env, as React Native has"],
	[{ process: { versions: {} } }, "webjs", "a process naming no Node version"],
	[{}, "webjs", "no process global, as in a browser"],
	[Object.defineProperty({}, "process", { get: () => { throw new Error("blocked"); } }), "webjs", "a process getter that throws"],
] as const) {
	test(`sdkLanguage is ${expected} under ${name}`, t => {
		t.strictEqual(sdkLanguage(scope), expected, name);
		t.end();
	});
}

test("Queue under a clock whose setTimeout throws keeps the batch it was sending, and a later round sends it", async t => {
	let broken = false;
	let released = false;
	const clock = {
		clearTimeout: (timer?: TimerHandle) => clearTimeout(timer),
		now: () => Date.now(),
		setTimeout: (callback: () => void, delayMs: number) => {
			if (broken) throw new Error("clock broke");

			return setTimeout(callback, delayMs);
		},
	};
	const { calls, fetch } = fetchRecorder(async () => {
		await waitFor(() => released);

		return response();
	});
	const log = new Log({ otlpQueue: new Queue({ batchDelayMs: 600000, clock, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {} }), stderr: () => {}, stdout: () => {} });

	log.info("lost");
	broken = true;

	const failed = log.flush().then(() => "resolved", () => "rejected");
	const joined = log.flush().then(() => "resolved", () => "rejected");

	t.strictEqual(await failed, "resolved", "the send the clock fails is reported, not thrown");
	t.strictEqual(await joined, "resolved", "so is the flush() that joined it");

	broken = false;
	log.info("second");
	const round = log.flush();

	await waitFor(() => calls.length === 1);
	log.info("third");
	const next = log.flush();

	released = true;
	await round;
	await next;
	t.deepEqual(exportedRecords(calls), ["lost", "second", "third"], "the kept batch goes with the next round, and a later mid-round flush() queues a round again");
	t.end();
});

test("a pending batch timer never holds the process, including one set by a record logged mid-export", async t => {
	const timers: { unrefs: number }[] = [];
	let released = false;
	const clock = {
		clearTimeout: () => {},
		now: () => Date.now(),
		// Collect only batch timers, known by their delay: the export's 3 s abort timer runs on this clock too.
		setTimeout: (_callback: () => void, delayMs: number) => {
			const timer = { unref() { this.unrefs++; }, unrefs: 0 };

			if (delayMs === 600000) timers.push(timer);

			return timer as unknown as TimerHandle;
		},
	};
	const { calls, fetch } = fetchRecorder(async () => {
		await waitFor(() => released);

		return response();
	});
	const log = new Log({ otlpQueue: new Queue({ batchDelayMs: 600000, clock, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {} }), stderr: () => {}, stdout: () => {} });

	log.info("first");
	t.strictEqual(timers.length, 1, "a record logged sets one batch timer");

	const round = log.flush();

	await waitFor(() => calls.length === 1);
	log.info("second");

	released = true;
	await round;
	t.strictEqual(timers.length, 2, "the record logged mid-export sets a second batch timer once the round ends");
	t.ok(timers.every(timer => timer.unrefs === 1), "every batch timer set is unref'd once");
	t.end();
});

test("a flush() joining a round that rejects still gets a round of its own", async t => {
	let rounds = 0;
	const scheduler = new ExportScheduler({ batchDelayMs: 600000, clock: fakeClock(), retryDelayMs: 600000 }, Promise.resolve(), async () => {
		rounds++;

		if (rounds === 1) throw new Error("round broke");
	}, throwFailure);
	const first = scheduler.flush();
	const joined = scheduler.flush();

	t.strictEqual(await first.then(() => "", err => String(err)), "Error: round broke", "the first flush() rejects with its round");
	await joined;
	t.strictEqual(rounds, 2, "the joined flush() ran a second round");
	t.end();
});

test("the scheduler's transition holds a backoff against a joined flush(), and else gives that flush() a round", t => {
	const delays = { batchDelayMs: 1000, retryDelayMs: 20 };
	const running = { batchDue: true, failures: 0, name: "running" } as const;

	t.deepEqual(transition(running, { type: "flush" }, delays, false), { effects: [{ type: "joinNextRound" }], state: running }, "a flush() mid-round joins the next round");
	t.deepEqual(transition(running, { type: "roundDone" }, delays, true), { effects: [{ type: "startRound" }], state: { failures: 0, name: "loading" } }, "and the round's end starts the next round, with no batch timer");

	const failed = transition(transition(running, { retryInMs: 20, type: "sendFailed" }, delays, true).state, { retryInMs: 40, type: "sendFailed" }, delays, true);

	t.deepEqual(failed.state, { batchDue: true, failures: 2, name: "running", retryInMs: 40 }, "each failed send counts in the state, which keeps the latest retry delay");
	t.deepEqual(transition(failed.state, { type: "roundDone" }, delays, true), { effects: [{ type: "releaseJoiners" }, { delayMs: 40, type: "armTimer" }], state: { failures: 2, name: "backingOff" } }, "a failed send ends the round in a backoff, which releases the joined flush() without a round");
	t.deepEqual(transition({ failures: 2, name: "backingOff" }, { type: "flush" }, delays, false), { effects: [], state: { failures: 2, name: "backingOff" } }, "a flush() doesn't start a round during a backoff");
	t.end();
});

for (const [joined, effects, name] of [
	[true, [{ error: "clock broke", type: "rejectJoiners" }], "goes idle and rejects the joined flush() callers"],
	[false, [], "goes idle and doesn't reject anything where no flush() joined"],
] as const) {
	test(`the scheduler's transition, on an effect that threw, ${name}`, t => {
		t.deepEqual(
			transition({ batchDue: true, failures: 3, name: "running" }, { error: "clock broke", type: "effectFailed" }, { batchDelayMs: 1000, retryDelayMs: 20 }, joined),
			{ effects, state: { failures: 3, name: "idle" } },
			"idle keeps the failure count",
		);
		t.end();
	});
}

for (const [state, event, expected, name] of [
	[{ batchDue: true, failures: 0, name: "running" }, { type: "roundDone" }, { effects: [{ delayMs: 1000, type: "armTimer" }], state: { failures: 0, name: "waiting" } }, "a round done with a payload scheduled meanwhile arms the batch timer"],
	[{ failures: 0, name: "loading" }, { type: "flush" }, { effects: [{ type: "joinNextRound" }], state: { failures: 0, name: "loading" } }, "a flush() while a round loads joins the next round"],
	[{ failures: 0, name: "waiting" }, { type: "schedule" }, { effects: [], state: { failures: 0, name: "waiting" } }, "a schedule while the batch timer waits doesn't change anything"],
	[{ failures: 0, name: "loading" }, { type: "schedule" }, { effects: [], state: { failures: 0, name: "loading" } }, "a schedule while a round loads doesn't change anything, since the round sends the payload"],
	[{ failures: 0, name: "idle" }, { type: "timerFired" }, { effects: [], state: { failures: 0, name: "idle" } }, "a timer firing while idle starts no round"],
	[{ failures: 0, name: "idle" }, { type: "loaded" }, { effects: [], state: { failures: 0, name: "idle" } }, "a round that loads after an effect failed leaves the scheduler idle"],
	[{ failures: 0, name: "idle" }, { retryInMs: 20, type: "sendFailed" }, { effects: [], state: { failures: 1, name: "idle" } }, "a send that fails after an effect failed counts the failure and books no retry"],
] as const) {
	test(`the scheduler's transition: ${name}`, t => {
		t.deepEqual(transition(state, event, { batchDelayMs: 1000, retryDelayMs: 20 }, false), expected, `${state.name} + ${event.type}`);
		t.end();
	});
}

test("backoff returns the wait a Retry-After asks for, up to 30 s, where that is longer than its own delay", t => {
	const retryIn = (retryAfterMs: number) => new ExportScheduler({ batchDelayMs: 600000, clock: fakeClock(), retryDelayMs: 20 }, Promise.resolve(), async () => {}, throwFailure).backoff(retryAfterMs);

	t.deepEqual(retryIn(10000), 10000, "a longer Retry-After sets the retry delay");
	t.deepEqual(retryIn(5), 20, "a shorter one keeps the backoff");
	t.deepEqual(retryIn(120000), 30000, "one past 30 s waits 30 s");
	t.end();
});

test("resetBackoff makes the next failed send's retry wait retryDelayMs again", t => {
	const scheduler = new ExportScheduler({ batchDelayMs: 600000, clock: fakeClock(), retryDelayMs: 20 }, Promise.resolve(), async () => {}, throwFailure);
	const delays = [scheduler.backoff(), scheduler.backoff()];

	scheduler.resetBackoff();
	t.deepEqual([...delays, scheduler.backoff()], [20, 40, 20], "the delay doubles, and starts over after a success");
	t.end();
});

test("schedule() hands what the clock's setTimeout threw to the scheduler's failure sink, and returns", t => {
	const clock = { ...fakeClock(), setTimeout: () => { throw new Error("clock broke"); } };
	const failures: unknown[] = [];
	const scheduler = new ExportScheduler({ batchDelayMs: 600000, clock, retryDelayMs: 600000 }, Promise.resolve(), async () => {}, err => failures.push(err));

	t.strictEqual(thrown(() => { scheduler.schedule(); }), "", "schedule() returns");
	t.deepEqual(failures.map(String), ["Error: clock broke"], "the clock's own error, once");
	t.end();
});

test("a flush() whose round the clock's clearTimeout stops rejects with that error, and the failure sink gets nothing", async t => {
	const clock = { ...fakeClock(), clearTimeout: () => { throw new Error("clock broke"); } };
	const failures: unknown[] = [];
	const scheduler = new ExportScheduler({ batchDelayMs: 600000, clock, retryDelayMs: 600000 }, Promise.resolve(), async () => {}, err => failures.push(err));
	let outcome = "";

	t.strictEqual(thrown(() => { void scheduler.flush().then(() => { outcome = "resolved"; }, err => { outcome = String(err); }); }), "", "flush() returns a promise");
	await waitFor(() => outcome !== "");
	t.strictEqual(outcome, "Error: clock broke", "the promise rejects with the clock's error");
	t.deepEqual(failures, [], "the caller holds the error");
	t.end();
});

test("a timer whose round the clock's clearTimeout stops hands the error to the failure sink", async t => {
	const clock = fakeClock();
	const failures: unknown[] = [];
	const scheduler = new ExportScheduler({ batchDelayMs: 1000, clock, retryDelayMs: 600000 }, Promise.resolve(), async () => {}, err => failures.push(err));

	scheduler.schedule();
	clock.clearTimeout = () => { throw new Error("clock broke"); };
	await clock.advance(1000);
	t.deepEqual(failures.map(String), ["Error: clock broke"], "the failure sink gets the clock's error");
	t.end();
});

test("a flush() that joined a round rejects with what the clock threw as the round ended, and the failure sink gets nothing", async t => {
	const clock = fakeClock();
	const failures: unknown[] = [];
	let endRound = () => {};
	const scheduler = new ExportScheduler({ batchDelayMs: 1000, clock, retryDelayMs: 600000 }, Promise.resolve(), () => new Promise(resolve => { endRound = resolve; }), err => failures.push(err));

	scheduler.schedule();
	await clock.advance(1000);

	const joined = scheduler.flush();

	clock.clearTimeout = () => { throw new Error("clock broke"); };
	clock.setTimeout = () => { throw new Error("clock broke"); };
	endRound();
	t.strictEqual(await joined.then(() => "resolved", (err: unknown) => String(err)), "Error: clock broke", "the joined flush() rejects");
	t.deepEqual(failures, [], "and the failure sink gets nothing");
	t.end();
});

for (const [broken, maxBatchBytes] of [["setTimeout", 65536], ["clearTimeout", 1]] as const) {
	test(`a Log's level method returns, and its queue reports once, where the queue's clock throws from ${broken}`, async t => {
		const unhandled: unknown[] = [];
		const onNode = (reason: unknown) => { unhandled.push(reason); };
		const onBrowser = (event: PromiseRejectionEvent) => { event.preventDefault(); unhandled.push(event.reason); };
		const nodeProcess = typeof process === "undefined" ? undefined : process;
		const reports = reportSink();
		const clock = { ...fakeClock(), [broken]: () => { throw new Error("clock broke"); } };
		const log = new Log({ spanName: "job", stderr: () => {}, transports: [otlpTransport({ baseUrl: "http://127.0.0.1:4318", clock, fetch: fetchRecorder().fetch, maxBatchBytes, report: reports.report })] });

		nodeProcess?.on("unhandledRejection", onNode);
		globalThis.addEventListener?.("unhandledrejection", onBrowser);
		t.strictEqual(thrown(() => { log.info("kept"); }), "", "log.info returns");
		await nextTurn();
		nodeProcess?.off("unhandledRejection", onNode);
		globalThis.removeEventListener?.("unhandledrejection", onBrowser);
		t.deepEqual(reports.lines, [{ error: "clock broke", msg: "OTLP queue clock threw, queued items are kept" }], "the error is reported once");
		t.deepEqual(unhandled, [], "no rejection reaches the runtime");
		t.end();
	});
}

const resourceLogsOf = (service: string): OtlpPayload => ({
	resourceLogs: [{ resource: { attributes: [{ key: "service.name", value: { stringValue: service } }] }, scopeLogs: [{ logRecords: [], scope: { name: "s" } }] }],
});

test("a send whose clock's setTimeout throws keeps its batch for retry, and one whose clearTimeout throws still counts as delivered", async t => {
	const clock = fakeClock();
	let sendTimer: TimerHandle | undefined;
	let broken: "clearTimeout" | "setTimeout" = "setTimeout";
	const sendClock: Clock = {
		clearTimeout: timer => {
			if (broken === "clearTimeout" && timer !== undefined && timer === sendTimer) throw new Error("clock broke");

			clock.clearTimeout(timer);
		},
		now: clock.now,
		setTimeout: (callback, delayMs) => {
			if (broken === "setTimeout" && delayMs === 3000) throw new Error("clock broke");

			const timer = clock.setTimeout(callback, delayMs);

			if (delayMs === 3000) sendTimer = timer;

			return timer;
		},
	};
	const reports = reportSink();
	const { calls, fetch } = fetchRecorder();
	const queue = new Queue({ clock: sendClock, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: reports.report });

	queue.enqueue(resourceLogsOf("a"));
	await queue.flush();
	t.deepEqual([calls.length, reports.lines.map(line => [line.msg, line.error])], [0, [["OTLP export failed, will retry", "clock broke"]]], "the throwing setTimeout fails the send before it goes out");

	broken = "clearTimeout";
	await clock.advance(1000);
	t.strictEqual(calls.length, 1, "the retry goes out");
	t.strictEqual(reports.lines.length, 1, "and is not reported, though clearTimeout threw on its timer");
	t.end();
});

test("a flush() that joined a round rejects with the error of an effect that threw", async t => {
	const clock: Clock = fakeClock();
	const scheduler = new ExportScheduler({ batchDelayMs: 600000, clock, retryDelayMs: 600000 }, Promise.resolve(), async () => {}, throwFailure);
	let outcome = "";

	void scheduler.flush().catch(() => {});
	// The round after the first starts by clearing the timer, which now throws.
	clock.clearTimeout = () => { throw new Error("clock broke"); };
	void scheduler.flush().then(() => { outcome = "resolved"; }, err => { outcome = String(err); });
	await waitFor(() => outcome !== "");
	t.strictEqual(outcome, "Error: clock broke", "the joined flush() gets the clock's error");
	t.end();
});

test("a flush() that joined a round whose send failed resolves without a round of its own", async t => {
	let rounds = 0;
	let released = false;
	const scheduler: ExportScheduler = new ExportScheduler({ batchDelayMs: 600000, clock: fakeClock(), retryDelayMs: 600000 }, Promise.resolve(), async () => {
		rounds++;
		scheduler.backoff();
	}, throwFailure);

	void scheduler.flush();
	void scheduler.flush().then(() => { released = true; });
	await waitFor(() => released);
	t.strictEqual(rounds, 1, "the backoff holds, so no second round ran");
	t.end();
});

test("every flush() that joins a round is released by the next round", async t => {
	let settled = 0;
	const scheduler = new ExportScheduler({ batchDelayMs: 600000, clock: fakeClock(), retryDelayMs: 600000 }, Promise.resolve(), async () => {}, throwFailure);

	void scheduler.flush();
	void scheduler.flush().then(() => { settled++; });
	void scheduler.flush().then(() => { settled++; });
	await waitFor(() => settled === 2);
	t.strictEqual(settled, 2, "both joined flush() calls resolved");
	t.end();
});

for (const [state, event, expected, name] of [
	["idle", "save", { startWrite: true, state: "writing" }, "a save while idle starts a write"],
	["writing", "save", { startWrite: false, state: "rewriteDue" }, "a save during a write books one more write"],
	["rewriteDue", "save", { startWrite: false, state: "rewriteDue" }, "a save with a rewrite booked doesn't add anything"],
	["unreadable", "save", { startWrite: false, state: "unreadable" }, "a save after an unreadable read doesn't write anything"],
	["writing", "unreadable", { startWrite: false, state: "unreadable" }, "a write that finds storage unreadable stops"],
	["rewriteDue", "unreadable", { startWrite: false, state: "unreadable" }, "a booked rewrite that finds storage unreadable stops"],
	["rewriteDue", "writeStarted", { startWrite: false, state: "writing" }, "a write that starts covers the rewrite booked before it"],
	["writing", "writeDone", { startWrite: false, state: "idle" }, "a write done with none booked goes idle"],
	["rewriteDue", "writeDone", { startWrite: true, state: "writing" }, "a write done with a rewrite booked starts it"],
] as const) {
	test(`saveTransition: ${name}`, t => {
		t.deepEqual(saveTransition(state, event), expected, `${state} + ${event}`);
		t.end();
	});
}

test("unref hands a numeric timer id to the runtime's unrefTimer", t => {
	const unrefed: unknown[] = [];

	unref(7, id => { unrefed.push(id); });
	t.deepEqual(unrefed, [7], "the id reaches unrefTimer");
	t.end();
});

test("unref leaves a numeric timer id alone where the runtime has no unrefTimer", t => {
	t.doesNotThrow(() => { unref(7, undefined); }, "nothing to call, and nothing thrown");
	t.end();
});

test("unref leaves an object timer without its own unref alone", t => {
	const unrefed: unknown[] = [];

	t.doesNotThrow(() => { unref({} as unknown as TimerHandle, id => { unrefed.push(id); }); }, "nothing to call, and nothing thrown");
	t.deepEqual(unrefed, [], "unrefTimer was not called");
	t.end();
});

for (const [handle, name] of [[undefined, "undefined"], [null, "null"]] as const) {
	test(`unref leaves a ${name} handle from a clock outside the type alone`, t => {
		t.doesNotThrow(() => { unref(handle as unknown as TimerHandle, undefined); }, "a clock that hands back no handle worked through 2.6.0");
		t.end();
	});
}

test("unref calls an object timer's own unref, and never the runtime's unrefTimer", t => {
	const unrefed: unknown[] = [];
	let unrefs = 0;

	unref({ unref: () => { unrefs++; } } as unknown as TimerHandle, id => { unrefed.push(id); });
	t.strictEqual(unrefs, 1, "the timer's unref ran once");
	t.deepEqual(unrefed, [], "unrefTimer was not called");
	t.end();
});

test("an injected clock's numeric timer id is never handed to Deno's unrefTimer", t => {
	const unrefed: unknown[] = [];
	const clock = { clearTimeout: () => {}, now: () => Date.now(), setTimeout: () => 7 };

	withGlobals({ Deno: { unrefTimer: (id: unknown) => { unrefed.push(id); } } }, () => {
		const log = new Log({ otlpQueue: new Queue({ batchDelayMs: 600000, clock, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {} }), stderr: () => {}, stdout: () => {} });

		log.info("first");
	});
	t.deepEqual(unrefed, [], "a stranger's timer id is left alone");
	t.end();
});

// Deno's setTimeout returns a number, which only Deno.unrefTimer can unref. A scheduler on the system clock stands in for
// one on Deno, with the `Deno` and `setTimeout` globals replaced.
const onDeno = (deno: unknown, body: (scheduler: ExportScheduler) => void) => {
	withGlobals({ Deno: deno, setTimeout: () => 7 }, () => {
		body(new ExportScheduler({ batchDelayMs: 600000, clock: systemClock, retryDelayMs: 600000 }, Promise.resolve(), async () => {}, throwFailure));
	});
};

test("the system clock's numeric timer id is handed to Deno's unrefTimer", t => {
	const unrefed: unknown[] = [];

	onDeno({ unrefTimer: (id: unknown) => { unrefed.push(id); } }, scheduler => { scheduler.schedule(); });
	t.deepEqual(unrefed, [7], "the batch timer's id reaches unrefTimer");
	t.end();
});

for (const [deno, name] of [
	[undefined, "no Deno global"],
	[null, "a null Deno global"],
	[{ unrefTimer: "not a function" }, "a Deno global whose unrefTimer is not a function"],
] as const) {
	test(`the system clock's numeric timer id is left alone under ${name}`, t => {
		onDeno(deno, scheduler => {
			t.doesNotThrow(() => { scheduler.schedule(); }, "the batch timer is armed without an unref");
		});
		t.end();
	});
}

test("statusFailure counts a 2xx status as delivered", t => {
	t.strictEqual(statusFailure(204), undefined, "no failure to act on");
	t.end();
});

for (const status of [408, 429, 500, 503]) {
	test(`statusFailure retries a ${status} status`, t => {
		t.strictEqual(statusFailure(status)?.retry, true, "the batch is retried");
		t.end();
	});
}

for (const status of [300, 400, 404, 413]) {
	test(`statusFailure drops the batch on a ${status} status`, t => {
		t.strictEqual(statusFailure(status)?.retry, false, "the batch is not retried");
		t.end();
	});
}

for (const status of [401, 403]) {
	test(`statusFailure reports a ${status} status as unauthorized and doesn't retry it`, t => {
		t.deepEqual(statusFailure(status), { message: "Non-ok return status", reportAs: "OTLP export unauthorized, batch dropped", retry: false, status }, "reported as unauthorized, and not retried");
		t.end();
	});
}

test("retryAfter reads how long a 429's or 503's Retry-After asks the retry to wait", t => {
	const nowMs = Date.UTC(2026, 11, 8, 12, 0, 0);
	const waitFor = (status: number, value: string) => retryAfter({ headers: new Headers({ "Retry-After": value }), status }, nowMs);

	t.deepEqual(waitFor(429, "120"), { retryAfterMs: 120000 }, "delay-seconds, in milliseconds");
	t.deepEqual(waitFor(503, "Tue, 08 Dec 2026 12:01:30 GMT"), { retryAfterMs: 90000 }, "an HTTP-date, counted from now");
	t.deepEqual(waitFor(503, "Tue, 08 Dec 2026 11:59:00 GMT"), { retryAfterMs: 0 }, "a date already past lets the retry come as soon as the backoff allows");
	t.end();
});

for (const [status, value, name] of [
	[500, "120", "a status other than 429 or 503"],
	[429, "soon", "a value that is neither seconds nor a date"],
	[429, "-5", "negative seconds"],
	[429, "1.5", "fractional seconds"],
	[503, "Tuesday, 08-Dec-26 12:01:30 GMT", "the obsolete RFC 850 date form"],
	[503, "Tue, 31 Feb 2026 12:01:30 GMT", "a date that doesn't exist"],
] as const) {
	test(`retryAfter ignores Retry-After on ${name}`, t => {
		t.deepEqual(retryAfter({ headers: new Headers({ "Retry-After": value }), status }, 0), {}, "the queue's own backoff applies");
		t.end();
	});
}

test("retryAfter leaves a 429 without Retry-After to the queue's own backoff", t => {
	t.deepEqual(retryAfter({ headers: new Headers(), status: 429 }, 0), {}, "the queue's own backoff applies");
	t.end();
});

test("plainHttpWarnings names each credential header and never its value", t => {
	const warnings = plainHttpWarnings(new Headers({ Authorization: "Basic c2VjcmV0", "Content-Type": "application/json", "X-Api-Key": "k-123" }), "collector.test", { "X-Api-Key": "k-123" });

	t.strictEqual(warnings.length, 2, "authorization and x-api-key, not content-type");
	t.ok(warnings.every(warning => warning.includes("collector.test")), "each names the host");
	t.notOk(warnings.some(warning => warning.includes("k-123") || warning.includes("c2VjcmV0")), "no value is quoted");
	t.end();
});

test("plainHttpWarnings blames the endpoint's userinfo for an Authorization header the additional headers don't set", t => {
	const [warning] = plainHttpWarnings(new Headers({ Authorization: "Basic c2VjcmV0" }), "collector.test", undefined);

	t.ok(warning.includes("user:pass@ in otlpHttpBaseURI"), "the source is the userinfo");
	t.end();
});

test("encodeBatch hands back a failure that is not retried when a payload cannot be encoded", t => {
	const unencodable = { payload: { resourceLogs: [{ resource: {}, scopeLogs: [{ logRecords: [{ get body(): never { throw new Error("corrupt"); } }] }] }] } } as unknown as Parameters<typeof encodeBatch>[0][number];

	t.deepEqual(encodeBatch([unencodable], false), { failure: { message: "corrupt", retry: false } }, "corrupt and dropped");
	t.end();
});

test("encodeBatch names a payload that throws something other than an Error as unencodable", t => {
	const unencodable = { payload: { resourceLogs: [{ get resource(): never { throw Object.freeze({ reason: "corrupt" }); } }] } } as unknown as Parameters<typeof encodeBatch>[0][number];

	t.deepEqual(encodeBatch([unencodable], false), { failure: { message: "Unencodable OTLP payload", retry: false } }, "the fallback message, and dropped");
	t.end();
});

const resourceSpansOf = (service: string): OtlpPayload => ({
	resourceSpans: [{ resource: { attributes: [{ key: "service.name", value: { stringValue: service } }], droppedAttributesCount: 0 }, scopeSpans: [{ scope: { name: "s" }, spans: [] }] }],
});
const encodedJson = (payloads: OtlpPayload[]): unknown => JSON.parse(String(Reflect.get(encodeBatch(payloads.map(payload => ({ bytes: 0, payload })), false), "body")));

test("encodeBatch keeps payloads of different resources apart", t => {
	t.deepEqual(encodedJson([resourceLogsOf("a"), resourceLogsOf("b")]), { resourceLogs: [...Reflect.get(resourceLogsOf("a"), "resourceLogs"), ...Reflect.get(resourceLogsOf("b"), "resourceLogs")] }, "one resourceLogs entry per resource");
	t.end();
});

for (const [payloads, expected, name] of [
	[[resourceLogsOf("a"), resourceSpansOf("b")], resourceLogsOf("a"), "logs"],
	[[resourceSpansOf("b"), resourceLogsOf("a")], resourceSpansOf("b"), "spans"],
] as const) {
	test(`encodeBatch encodes only the first payload's kind: ${name}`, t => {
		t.deepEqual(encodedJson([...payloads]), expected, "the other kind is left out");
		t.end();
	});
}

test("statusFailure doesn't count a status under 200 as delivered", t => {
	t.deepEqual(statusFailure(199), { message: "Non-ok return status", retry: false, status: 199 }, "dropped, not delivered");
	t.end();
});

for (const [body, name] of [
	[null, "a null body"],
	["text", "a body that is not an object"],
	[{}, "a body without partialSuccess"],
	[{ partialSuccess: null }, "a null partialSuccess"],
	[{ partialSuccess: "text" }, "a partialSuccess that is not an object"],
	[JSON.parse("{\"partialSuccess\":{\"rejectedLogRecords\":{\"valueOf\":1,\"toString\":2}}}") as unknown, "a count that cannot become a number"],
] as const) {
	test(`partialRejection finds no rejection in ${name}`, t => {
		t.strictEqual(partialRejection(body), undefined, "nothing rejected");
		t.end();
	});
}

for (const [otlpHttpBaseURI, expected] of [
	["http://u:s3/cret@collector.test", "Error: otlpHttpBaseURI is not a valid URI; it needs an http:// or https:// prefix, and any / ? # \\ in a password percent-encoded"],
	["ftp://u:s3cret@collector.test", "Error: otlpHttpBaseURI must be an http:// or https:// URI"],
] as const) {
	test(`the Queue constructor rejects ${otlpHttpBaseURI} with a message that leaves the URI out`, t => {
		t.strictEqual(thrown(() => new Queue({ otlpHttpBaseURI })), expected, "the documented message, without the password");
		t.end();
	});
}

test("user:pass@ in otlpHttpBaseURI beside a non-credential otlpAdditionalHeaders header raises no warning", t => {
	const sink = reportSink();

	new Queue({ otlpAdditionalHeaders: { "x-tenant": "acme" }, otlpHttpBaseURI: "https://collector:s3cret@collector.test", report: sink.report });
	t.deepEqual(sink.lines, [], "only an Authorization header competes with the userinfo");
	t.end();
});

for (const otlpHttpBaseURI of ["http://u:p@mylocalhost:4318", "http://u:p@localhost.evil.test"]) {
	test(`credentials sent to ${otlpHttpBaseURI}, a name that only contains localhost, raise the plain-http warning`, async t => {
		const { fetch } = fetchRecorder();
		const sink = reportSink();
		const queue = new Queue({ fetch, otlpHttpBaseURI, report: sink.report });

		queue.enqueue(resourceLogsOf("a"));
		await queue.flush();
		t.strictEqual(sink.lines.length, 1, "one warning");
		t.end();
	});
}

// A record payload whose JSON body is `bytes` long in UTF-8, made of `char`, which JSON leaves unescaped.
const payloadOfBytes = (bytes: number, char: string) => recordPayload(char.repeat((bytes - recordPayload("").bytes) / new TextEncoder().encode(char).length)).payload;

for (const [payload, keepalive, name] of [
	[() => payloadOfBytes(65536, "a"), true, "a body of exactly 64 KiB"],
	[() => payloadOfBytes(65537, "a"), false, "a body one byte over 64 KiB"],
	[() => payloadOfBytes(80000, "é"), false, "a body under 64 Ki characters but over 64 KiB in UTF-8"],
] as const) {
	test(`keepalive is ${keepalive} for ${name}`, async t => {
		const { calls, fetch } = fetchRecorder();
		const queue = new Queue({ clock: fakeClock(), fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {} });

		queue.enqueue(payload());
		await queue.flush();
		t.strictEqual(calls[0].keepalive, keepalive, "browsers reject a keepalive body over 64 KiB");
		t.end();
	});
}

test("keepalive is true for a protobuf body under 64 KiB", async t => {
	const { calls, fetch } = fetchRecorder();
	const queue = new Queue({ clock: fakeClock(), fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", otlpProtocol: "http/protobuf", report: () => {} });

	queue.enqueue(recordPayload("a".repeat(30000)).payload);
	await queue.flush();
	t.strictEqual(calls[0].keepalive, true, "the protobuf body's own byte length counts");
	t.end();
});

test("a keepalive send that throws goes again at once without keepalive, and nothing is reported", async t => {
	const recorder = fetchRecorder(() => {
		if (recorder.calls[recorder.calls.length - 1].keepalive) throw new TypeError("Failed to fetch");
	});
	const sink = reportSink();
	const queue = new Queue({ clock: fakeClock(), fetch: recorder.fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: sink.report });

	queue.enqueue(resourceLogsOf("a"));
	await queue.flush();
	t.deepEqual(recorder.calls.map(call => call.keepalive), [true, false], "sent with keepalive, then without");
	t.strictEqual(recorder.calls[1].rawBody, recorder.calls[0].rawBody, "the same body both times");
	t.deepEqual(sink.lines, [], "the batch arrived, so nothing is reported");
	t.end();
});

test("a send that throws with and without keepalive is reported once, with the second error, and retried", async t => {
	let attempt = 0;
	const { calls, fetch } = fetchRecorder(() => { throw new TypeError(`offline ${++attempt}`); });
	const sink = reportSink();
	const queue = new Queue({ clock: fakeClock(), fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: sink.report });

	queue.enqueue(resourceLogsOf("a"));
	await queue.flush();
	t.deepEqual(calls.map(call => call.keepalive), [true, false], "two sends");
	t.deepEqual(sink.lines.map(line => [line.msg, line.error]), [["OTLP export failed, will retry", "offline 2"]], "one report");
	t.end();
});

test("a send without keepalive that throws isn't sent again at once", async t => {
	const { calls, fetch } = fetchRecorder(() => { throw new TypeError("offline"); });
	const queue = new Queue({ clock: fakeClock(), fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {} });

	queue.enqueue(payloadOfBytes(65537, "a"));
	await queue.flush();
	t.deepEqual(calls.map(call => call.keepalive), [false], "one send");
	t.end();
});

for (const [protocol, status, reader] of [["http/protobuf", 200, "arrayBuffer"], ["http/protobuf", 400, "arrayBuffer"], ["http/json", 503, "json"]] as const) {
	test(`an ${protocol} export answered ${status} reads its response's body`, async t => {
		let read = false;
		const { fetch } = fetchRecorder(() => ({ ...response({ status }), [reader]: () => {
			read = true;

			return Promise.resolve(reader === "json" ? {} : new ArrayBuffer(0));
		} }));
		const queue = new Queue({ clock: fakeClock(), fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", otlpProtocol: protocol, report: () => {} });

		queue.enqueue(resourceLogsOf("a"));
		await queue.flush();
		t.ok(read, "the body is read");
		t.end();
	});
}

test("a protobuf export whose response's body fails to read still counts as sent", async t => {
	const { calls, fetch } = fetchRecorder(() => ({ ...response(), arrayBuffer: () => Promise.reject(new TypeError("network error")) }));
	const sink = reportSink();
	const queue = new Queue({ clock: fakeClock(), fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", otlpProtocol: "http/protobuf", report: sink.report });

	queue.enqueue(resourceLogsOf("a"));
	await queue.flush();
	t.strictEqual(calls.length, 1, "sent once");
	t.deepEqual(sink.lines, [], "the collector answered 200, so nothing is reported");
	t.end();
});

test("Queue posts each batch", async t => {
	const { calls, fetch } = fetchRecorder();
	const queue = new Queue({ clock: fakeClock(), fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {} });

	queue.enqueue(resourceLogsOf("a"));
	await queue.flush();
	t.strictEqual(calls[0].method, "POST", "OTLP/HTTP takes a POST");
	t.end();
});

// A response's partial success, as the OTLP proto defs lay it out. The tag bytes 0x0a, 0x08 and 0x12 are field 1
// holding bytes, field 1 holding a varint and field 2 holding bytes.
const TOO_OLD = [0x74, 0x6f, 0x6f, 0x20, 0x6f, 0x6c, 0x64];
const rejectedTooOld = (count: number) => Uint8Array.from([0x0a, 0x0b, 0x08, count, 0x12, 0x07, ...TOO_OLD]).buffer;

for (const [name, bytes, expected] of [
	["a count and a message", rejectedTooOld(3), { message: "too old", rejected: 3 }],
	["a count with no message", Uint8Array.from([0x0a, 0x02, 0x08, 0x01]).buffer, { message: undefined, rejected: 1 }],
	["a count over one varint byte", Uint8Array.from([0x0a, 0x03, 0x08, 0xac, 0x02]).buffer, { message: undefined, rejected: 300 }],
	["a message in two-byte characters", Uint8Array.from([0x0a, 0x07, 0x08, 0x02, 0x12, 0x03, 0xc3, 0xa5, 0x21]).buffer, { message: "å!", rejected: 2 }],
	["a length past the end, as far as it goes", Uint8Array.from([0x0a, 0x7f, 0x08, 0x01]).buffer, { message: undefined, rejected: 1 }],
	["a message sent as a varint", Uint8Array.from([0x0a, 0x04, 0x08, 0x01, 0x10, 0x05]).buffer, { message: undefined, rejected: 1 }],
	["a message that is not UTF-8", Uint8Array.from([0x0a, 0x06, 0x08, 0x02, 0x12, 0x02, 0xc3, 0x28]).buffer, { message: undefined, rejected: 2 }],
	["fields it doesn't know, of each wire type, among the ones it does", Uint8Array.from([
		0x10, 0x01, 0x0a, 0x1b, 0x18, 0x05, 0x21, 1, 2, 3, 4, 5, 6, 7, 8, 0x08, 0x04, 0x2d, 1, 2, 3, 4, 0x12, 0x01, 0x78, 0x32, 0x02, 0x01, 0x02, 0x40, 0x07,
	]).buffer, { message: "x", rejected: 4 }],
] as const) {
	test(`protobufPartialRejection reads ${name}`, t => {
		t.deepEqual(protobufPartialRejection(bytes), expected, "the count and the message");
		t.end();
	});
}

for (const [name, bytes] of [
	["a body with no bytes", new ArrayBuffer(0)],
	["a partial success of zero rejected", Uint8Array.from([0x0a, 0x02, 0x08, 0x00]).buffer],
	["a partial success with no count", Uint8Array.from([0x0a, 0x03, 0x12, 0x01, 0x78]).buffer],
	["a count sent as bytes", Uint8Array.from([0x0a, 0x03, 0x0a, 0x01, 0x05]).buffer],
	["a message cut short", Uint8Array.from([0x0a, 0x0b, 0x08]).buffer],
	["a group", Uint8Array.from([0x0a, 0x02, 0x0b, 0x01]).buffer],
	["a count after a group, where the read ends", Uint8Array.from([0x0a, 0x03, 0x0b, 0x08, 0x05]).buffer],
	["a count after a group and four bytes, where the read ends", Uint8Array.from([0x0a, 0x07, 0x0b, 0x01, 0x02, 0x03, 0x04, 0x08, 0x05]).buffer],
	["something that is not bytes", undefined],
] as const) {
	test(`protobufPartialRejection finds no rejection in ${name}`, t => {
		t.strictEqual(protobufPartialRejection(bytes), undefined, "nothing rejected");
		t.end();
	});
}

test("a protobuf Queue reports a partial success of each signal from the response, and never resends the batch", async t => {
	const { calls, fetch } = fetchRecorder(path => response({ bytes: path === "/v1/logs" ? rejectedTooOld(2) : Uint8Array.from([0x0a, 0x02, 0x08, 0x01]).buffer }));
	const sink = reportSink();
	const clock = fakeClock();
	const queue = new Queue({ clock, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", otlpProtocol: "http/protobuf", report: sink.report });

	queue.enqueue(resourceLogsOf("a"));
	queue.enqueue(resourceSpansOf("b"));
	await queue.flush();
	await clock.advance(60000);
	await queue.flush();
	t.strictEqual(calls.length, 2, "one send each, and no resend after the backoff");
	t.deepEqual(sink.lines, [
		{ error: "too old", items: 1, msg: "OTLP export partially rejected", path: "/v1/logs", rejected: 2, status: 200, url: "http://127.0.0.1:4318/v1/logs" },
		{ items: 1, msg: "OTLP export partially rejected", path: "/v1/traces", rejected: 1, status: 200, url: "http://127.0.0.1:4318/v1/traces" },
	], "the count and the collector's message");
	t.end();
});

test("a protobuf Queue doesn't read a partialSuccess from a JSON-shaped response", async t => {
	const { fetch } = fetchRecorder(() => response({ json: { partialSuccess: { errorMessage: "bad record", rejectedLogRecords: 1 } } }));
	const sink = reportSink();
	const queue = new Queue({ clock: fakeClock(), fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", otlpProtocol: "http/protobuf", report: sink.report });

	queue.enqueue(resourceLogsOf("a"));
	await queue.flush();
	t.deepEqual(sink.lines, [], "the queue reads a protobuf response as bytes, never as JSON, so nothing is reported");
	t.end();
});

test("a send that fails with something other than an Error reports an unknown error", async t => {
	const { fetch } = fetchRecorder(() => { throw Object.freeze({ reason: "offline" }); });
	const sink = reportSink();
	const queue = new Queue({ clock: fakeClock(), fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: sink.report });

	queue.enqueue(resourceLogsOf("a"));
	await queue.flush();
	t.deepEqual(sink.lines.map(line => [line.msg, line.error]), [["OTLP export failed, will retry", "Unknown error sending to OTLP"]], "the fallback message");
	t.end();
});

test("a Queue with no otlpProtocol reads back http/json", t => {
	t.strictEqual(new Queue({ otlpHttpBaseURI: "http://127.0.0.1:4318" }).conf.otlpProtocol, "http/json", "README's default");
	t.end();
});

test("queue.conf.storage is hidden from stringify and spread", t => {
	const storage = fakeStorage(false);

	t.strictEqual(Object.getOwnPropertyDescriptor(new Queue({ otlpHttpBaseURI: "http://127.0.0.1:4318", storage }).conf, "storage")?.enumerable, false);
	t.end();
});

test("queue.conf refuses a write to an endpoint, protocol or store key, and reads back what it sends with", async t => {
	const { calls, fetch } = fetchRecorder();
	const storage = fakeStorage(false);
	const queue = new Queue({ acceptPlainHttpCredentials: true, fetch, key: "first", otlpHttpBaseURI: "http://127.0.0.1:4318", otlpProtocol: "http/json", report: () => {}, storage });
	const writes: Record<string, unknown> = { acceptPlainHttpCredentials: false, key: "second", otlpHttpBaseURI: "http://elsewhere.example:4318", otlpProtocol: "http/protobuf", storage: fakeStorage(false) };

	for (const [key, value] of Object.entries(writes)) {
		t.throws(() => { (queue.conf as Record<string, unknown>)[key] = value; }, `a write to ${key} throws`);
	}

	t.deepEqual(
		{ acceptPlainHttpCredentials: queue.conf.acceptPlainHttpCredentials, key: queue.conf.key, otlpHttpBaseURI: queue.conf.otlpHttpBaseURI, otlpProtocol: queue.conf.otlpProtocol, storage: queue.conf.storage },
		{ acceptPlainHttpCredentials: true, key: "first", otlpHttpBaseURI: "http://127.0.0.1:4318", otlpProtocol: "http/json", storage },
		"each reads back as given",
	);

	queue.enqueue(resourceLogsOf("after the writes"));
	await queue.flush();
	t.strictEqual(calls[0].url, "http://127.0.0.1:4318/v1/logs", "the batch goes to the endpoint conf reads back");
	t.end();
});

test("a retried batch put back over maxItems leaves the oldest other item out of storage too", async t => {
	let released = false;
	const { calls, fetch } = fetchRecorder(async () => {
		await waitFor(() => released);

		throw new Error("connection refused");
	});
	const clock = fakeClock();
	const storage = fakeStorage(false);
	const queue = new Queue({ clock, fetch, maxItems: 2, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {}, storage });
	const log = new Log({ clock, otlpQueue: queue, stderr: () => {} });

	log.info("a");

	const round = queue.flush();

	await waitFor(() => calls.length === 1);
	log.info("b");
	log.info("c");
	released = true;
	await round;
	await waitFor(() => storedRecords(storage).join() === "a,c");
	t.deepEqual(storedRecords(storage), ["a", "c"], "the retried batch stays, and the oldest other item goes");
	t.end();
});

test("a delivered batch resets the retry delay", async t => {
	const clock = fakeClock();
	const sink = reportSink();
	const refused = fetchRecorder(() => { throw new Error("connection refused"); });
	const delivering = fetchRecorder();
	let send = refused.fetch;
	const queue = new Queue({ clock, fetch: (...args) => send(...args), otlpHttpBaseURI: "http://127.0.0.1:4318", report: sink.report, retryDelayMs: 20 });

	queue.enqueue(resourceLogsOf("first"));
	await queue.flush();
	send = delivering.fetch;
	await clock.advance(20);
	send = refused.fetch;
	queue.enqueue(resourceLogsOf("second"));
	await queue.flush();
	t.deepEqual(sink.lines.map(line => line.retryInMs), [20, 20], "the failure after a delivery waits retryDelayMs again");
	t.end();
});

test("Queue loading an empty stored list arms no batch timer", async t => {
	const clock = fakeClock();
	const storage = fakeStorage(false);

	storage.data.set("@larvit/log:otlp-queue", "[]");
	new Queue({ clock, otlpHttpBaseURI: "http://127.0.0.1:4318", report: () => {}, storage });
	await clock.settle();
	t.strictEqual(clock.pending.size, 0, "nothing loaded, nothing to send");
	t.end();
});

test("an export the collector doesn't answer is aborted after 3 s and retried", async t => {
	const clock = fakeClock();
	const sink = reportSink();
	let sent = false;
	const unanswered = ((_url: string, init: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
		sent = true;
		init.signal.addEventListener("abort", () => { reject(new Error("aborted")); });
	})) as unknown as typeof fetch;
	const queue = new Queue({ clock, fetch: unanswered, otlpHttpBaseURI: "http://127.0.0.1:4318", report: sink.report });

	new Log({ otlpQueue: queue, stderr: () => {} }).info("x");
	void queue.flush();
	await waitFor(() => sent);
	await clock.advance(2999);
	t.deepEqual(sink.lines, [], "nothing is reported before 3 s");
	await clock.advance(1);
	t.deepEqual(sink.lines.map(line => [line.msg, line.error]), [["OTLP export failed, will retry", "aborted"]], "at 3 s the send is aborted, and the batch kept for a retry");
	t.end();
});

for (const [clock, missing] of [
	[{ now: () => 0, setTimeout: () => 1 }, "clearTimeout"],
	[{ clearTimeout: () => {}, setTimeout: () => 1 }, "now"],
	[{ clearTimeout: () => {}, now: () => 0 }, "setTimeout"],
] as const) {
	test(`a clock missing ${missing} is rejected by the Queue constructor`, t => {
		t.ok(thrown(() => new Queue({ clock: clock as unknown as Clock, otlpHttpBaseURI: "http://127.0.0.1:4318" })).includes("clock must be { now, setTimeout, clearTimeout }"), "the error names the shape a clock takes");
		t.end();
	});
}

test("a malformed percent escape in the endpoint's password is sent as written in the Basic credential", async t => {
	const { calls, fetch } = fetchRecorder();
	const queue = new Queue({ clock: fakeClock(), fetch, otlpHttpBaseURI: "http://user:p%zz@127.0.0.1:4318", report: () => {} });

	new Log({ otlpQueue: queue, stderr: () => {} }).info("x");
	await queue.flush();
	t.strictEqual(callHeader(calls[0], "authorization"), `Basic ${btoa("user:p%zz")}`, "the escape stays undecoded, and the constructor did not throw");
	t.end();
});

test("a removeItem that throws while discarding an unreadable stored queue is not reported, and the next save overwrites it", async t => {
	const { fetch } = fetchRecorder(() => response({ status: 503 }));
	const storage = fakeStorage(false);
	const sink = reportSink();

	storage.data.set("@larvit/log:otlp-queue", "{ not json");
	storage.removeItem = () => { throw new Error("removeItem broke"); };

	const queue = new Queue({ clock: fakeClock(), fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: sink.report, retryDelayMs: 600000, storage });

	new Log({ otlpQueue: queue, stderr: () => {} }).info("kept");
	await queue.flush();
	t.deepEqual(sink.lines.map(line => line.msg).filter(msg => String(msg).startsWith("OTLP queue storage")), ["OTLP queue storage unreadable, discarded"], "only the discard is reported");
	t.deepEqual(storedRecords(storage), ["kept"], "the next save overwrote the unreadable value");
	t.end();
});

test("a removeItem that throws once the queue empties is reported as a failed write", async t => {
	const { fetch } = fetchRecorder();
	const storage = fakeStorage(false);
	const sink = reportSink();

	storage.removeItem = () => { throw new Error("removeItem broke"); };

	const queue = new Queue({ clock: fakeClock(), fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", report: sink.report, storage });

	new Log({ otlpQueue: queue, stderr: () => {} }).info("x");
	await queue.flush();
	await waitFor(() => sink.lines.length > 0);
	t.deepEqual(sink.lines, [{ error: "removeItem broke", key: "@larvit/log:otlp-queue", msg: "OTLP queue storage write failed" }], "the failed removal is reported with its error");
	t.end();
});

test("a Queue option that is NaN, zero or negative warns once per report sink and uses the default", t => {
	const sink = reportSink();
	const options = { batchDelayMs: 0, maxBatchBytes: NaN, maxItems: -1, otlpHttpBaseURI: "http://127.0.0.1:4318", report: sink.report, retryDelayMs: 0 };
	const queue = new Queue(options);

	new Queue(options);
	t.deepEqual(
		{ batchDelayMs: queue.conf.batchDelayMs, maxBatchBytes: queue.conf.maxBatchBytes, maxItems: queue.conf.maxItems, retryDelayMs: queue.conf.retryDelayMs },
		{ batchDelayMs: 1000, maxBatchBytes: 65536, maxItems: 1000, retryDelayMs: 1000 },
		"each falls to its default",
	);
	t.deepEqual(sink.lines.map(line => line.msg), [
		"@larvit/log: batchDelayMs 0 is not above zero, using 1000",
		"@larvit/log: maxBatchBytes NaN is not above zero, using 65536",
		"@larvit/log: maxItems -1 is not above zero, using 1000",
		"@larvit/log: retryDelayMs 0 is not above zero, using 1000",
	], "one warning per option, and none again for a second queue on the same sink");

	const valid = reportSink();
	const kept = new Queue({ batchDelayMs: 5, maxBatchBytes: 10, maxItems: 3, otlpHttpBaseURI: "http://127.0.0.1:4318", report: valid.report, retryDelayMs: 7 });

	t.deepEqual({ batchDelayMs: kept.conf.batchDelayMs, lines: valid.lines.length, maxBatchBytes: kept.conf.maxBatchBytes, maxItems: kept.conf.maxItems, retryDelayMs: kept.conf.retryDelayMs }, { batchDelayMs: 5, lines: 0, maxBatchBytes: 10, maxItems: 3, retryDelayMs: 7 }, "a number above zero is kept, with no warning");

	const text = reportSink();
	const fromJs = new Queue({ maxItems: "many" as unknown as number, otlpHttpBaseURI: "http://127.0.0.1:4318", report: text.report });

	t.deepEqual([fromJs.conf.maxItems, text.lines.map(line => line.msg)], [1000, ["@larvit/log: maxItems many is not above zero, using 1000"]], "so is a value a JS caller gave that is no number");
	t.end();
});

test("an instance with an otlpQueue and no spanName warns once per stderr sink", t => {
	const notice = "@larvit/log: spanName is unset on an instance that has an OTLP queue, so its span is named \"unnamed-span\"; 3.0.0 throws there, so set spanName";
	const { fetch } = fetchRecorder();
	const otlpQueue = new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318" });
	const lines: string[] = [];
	const stderr = (line: string) => { lines.push(line); };
	const named = new Log({ colors: false, otlpQueue, spanName: "app", stderr });

	new Log({ colors: false, stderr });
	named.clone({ spanName: "request" });
	new Log({ parentLog: named });
	t.deepEqual(lines, [], "no warning where there is no queue, or where the span is named, set or inherited");

	named.clone();
	named.clone();
	new Log({ colors: false, otlpQueue, stderr });
	t.strictEqual(lines.length, 1, "a clone that leaves spanName unset, and a Log that sets a queue and no name, warn once for the sink");
	t.ok(lines[0].includes(notice), "and say what 3.0.0 does");
	t.end();
});
