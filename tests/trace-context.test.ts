import { callHeader, exportedRecords, exportedSpans, fakeClock, fetchRecorder } from "./test-doubles.ts";
import { formatTraceparent, generateSpanId, generateTraceId, Log, type LogInt, type Metadata, type OtlpLogPayload, type OtlpSpan, parseTraceparent, Queue } from "../index.ts";
import { pbDecode, pbDecodeLogs, pbMsg } from "./protobuf-decode.ts";
import test from "./tap.ts";

test("spans of different names share one scopeSpans entry in a POST", async t => {
	const { calls, fetch } = fetchRecorder();
	const log = new Log({ otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318" }), spanName: "parent", stderr: () => {} });

	void new Log({ parentLog: log, spanName: "child" }).end();
	await log.end();

	const scopeSpans = calls.filter(call => call.path === "/v1/traces").flatMap(call => call.body.resourceSpans.flatMap((resourceSpan: any) => resourceSpan.scopeSpans));

	t.deepEqual(scopeSpans.map(scopeSpan => scopeSpan.spans.map((span: any) => span.name)), [["child", "parent"]], "both spans under the one scope");
	t.end();
});

test("a batch merges per scope, keeping a v2.4.0 stored payload's apart", async t => {
	const { calls, fetch } = fetchRecorder();
	const queue = new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318" });
	const resource = { attributes: [{ key: "service.name", value: { stringValue: "svc" } }] };
	const record = (msg: string) => ({ body: { stringValue: msg }, severityNumber: 9, severityText: "INFO", timeUnixNano: "1" });
	const span = (name: string): OtlpSpan => ({ attributes: [], droppedAttributesCount: 0, droppedEventsCount: 0, droppedLinksCount: 0, endTimeUnixNano: "2", events: [], kind: 1, links: [], name, spanId: generateSpanId(), startTimeUnixNano: "1", status: { code: 0 }, traceId: generateTraceId() });
	const scope = { name: "@larvit/log", version: "2.5.0" };

	const logsPayload = (scopeLog: { logRecords: ReturnType<typeof record>[], scope?: typeof scope }) => ({ resourceLogs: [{ resource, scopeLogs: [scopeLog] }] });
	const spansPayload = (spanScope: { name: string, version?: string }, name: string) => ({ resourceSpans: [{ resource: { ...resource, droppedAttributesCount: 0 }, scopeSpans: [{ scope: spanScope, spans: [span(name)] }] }] });

	queue.enqueue(logsPayload({ logRecords: [record("new")], scope }));
	// A v2.4.0 stored payload carries no scope.
	queue.enqueue(logsPayload({ logRecords: [record("stored")] }));
	queue.enqueue(logsPayload({ logRecords: [record("new too")], scope }));
	queue.enqueue(spansPayload(scope, "new"));
	queue.enqueue(spansPayload({ name: "stored" }, "stored"));
	queue.enqueue(spansPayload(scope, "new too"));

	await queue.flush();

	const logs = calls.find(call => call.path === "/v1/logs")!.body.resourceLogs;
	const traces = calls.find(call => call.path === "/v1/traces")!.body.resourceSpans;

	t.deepEqual(logs.map((entry: any) => entry.scopeLogs.map((scopeLog: any) => [scopeLog.scope?.name, scopeLog.logRecords.map((rec: any) => rec.body.stringValue)])), [[["@larvit/log", ["new", "new too"]], [undefined, ["stored"]]]], "records group under one resource, per scope");
	t.deepEqual(traces.map((entry: any) => entry.scopeSpans.map((scopeSpan: any) => [scopeSpan.scope.name, scopeSpan.spans.map((item: any) => item.name)])), [[["@larvit/log", ["new", "new too"]], ["stored", ["stored"]]]], "and so do spans");

	const protobuf = new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", otlpProtocol: "http/protobuf" });

	calls.length = 0;
	protobuf.enqueue({ resourceLogs: [{ resource, scopeLogs: [{ logRecords: [record("stored")] }] }] });
	await protobuf.flush();
	t.strictEqual(pbMsg(pbMsg(pbDecode(calls[0].rawBody).get(1)![0]).get(2)![0]).get(1), undefined, "a scopeless stored record goes out with no scope on the wire, as v2.4.0 sent it");
	t.end();
});

test("formatTraceparent/parseTraceparent round-trip", t => {
	const traceId = generateTraceId();
	const spanId = generateSpanId();
	const header = formatTraceparent(traceId, spanId);

	t.ok(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/.test(header), "formatted header has the W3C shape and is sampled");

	const parsed = parseTraceparent(header);

	t.strictEqual(parsed?.traceId, traceId, "round-tripped traceId");
	t.strictEqual(parsed?.spanId, spanId, "round-tripped spanId");
	t.end();
});

test("parseTraceparent rejects malformed headers", t => {
	t.strictEqual(parseTraceparent("garbage"), null, "non-hex garbage is rejected");
	t.strictEqual(parseTraceparent(`00-${"0".repeat(32)}-${"a".repeat(16)}-01`), null, "all-zero traceId is rejected");
	t.strictEqual(parseTraceparent(`00-${"a".repeat(32)}-${"0".repeat(16)}-01`), null, "all-zero spanId is rejected");
	t.strictEqual(parseTraceparent(`00-${"a".repeat(31)}-${"b".repeat(16)}-01`), null, "wrong-length traceId is rejected");
	t.strictEqual(parseTraceparent(`ff-${"a".repeat(32)}-${"b".repeat(16)}-01`), null, "version ff is rejected");
	t.end();
});

test("parseTraceparent follows W3C Trace Context on case and versions", t => {
	const traceId = "4bf92f3577b34da6a3ce929d0e0e4736";
	const spanId = "00f067aa0ba902b7";

	t.strictEqual(parseTraceparent(`00-${traceId.toUpperCase()}-${spanId}-01`), null, "an uppercase traceId is ignored");
	t.strictEqual(parseTraceparent(`00-${traceId}-${spanId.toUpperCase()}-01`), null, "an uppercase spanId is ignored");
	t.strictEqual(parseTraceparent(`00-${traceId}-${spanId}-0B`), null, "uppercase flags are ignored");
	t.strictEqual(parseTraceparent(`0A-${traceId}-${spanId}-01`), null, "an uppercase version is ignored");
	t.strictEqual(parseTraceparent(`00-${traceId}-${spanId}-01-extra`), null, "version 00 with a fifth field is ignored");
	t.deepEqual(parseTraceparent(`01-${traceId}-${spanId}-01-extra`), { flags: "01", sampled: true, spanId, traceId }, "a higher version is read by its first four fields");
	t.deepEqual(parseTraceparent(`cc-${traceId}-${spanId}-00`), { flags: "00", sampled: false, spanId, traceId }, "a higher version with four fields is read");
	t.strictEqual(parseTraceparent(`01-${traceId}-${spanId}-01extra`), null, "a higher version whose flags run on without a dash is ignored");
	t.strictEqual(parseTraceparent(`01-${traceId}-${spanId}-0`), null, "a higher version shorter than 55 characters is ignored");
	t.strictEqual(parseTraceparent(`x00-${traceId}-${spanId}-01`), null, "text before the version is ignored");
	t.deepEqual(parseTraceparent(` 00-${traceId}-${spanId}-01\t`), { flags: "01", sampled: true, spanId, traceId }, "whitespace around the header, which HTTP strips, is dropped");
	t.deepEqual(parseTraceparent(`00-${traceId.slice(0, -1)}0-${spanId.slice(0, -1)}0-01`), { flags: "01", sampled: true, spanId: `${spanId.slice(0, -1)}0`, traceId: `${traceId.slice(0, -1)}0` }, "ids that only end in zeros are valid");
	t.end();
});

test("parseTraceparent reads the sampled flag", t => {
	const ids = `${generateTraceId()}-${generateSpanId()}`;

	t.strictEqual(parseTraceparent(`00-${ids}-01`)?.sampled, true, "01 is sampled");
	t.strictEqual(parseTraceparent(`00-${ids}-00`)?.sampled, false, "00 is unsampled");
	t.strictEqual(parseTraceparent(`00-${ids}-03`)?.sampled, true, "only the lowest bit decides");
	t.strictEqual(parseTraceparent(`00-${ids}-02`)?.sampled, false, "a higher bit alone is unsampled");
	t.end();
});

test("traceparent adoption: incoming joins; malformed, parentLog and clone do not", t => {
	const traceId = generateTraceId();
	const spanId = generateSpanId();

	// An incoming traceparent: join the trace and nest under its span.
	const adopted = new Log({ traceparent: formatTraceparent(traceId, spanId) });

	t.strictEqual(adopted.span.traceId, traceId, "adopts the incoming trace");
	t.strictEqual(adopted.span.parentSpanId, spanId, "nests under the incoming span");

	// Malformed (untrusted) input is ignored: a fresh trace starts, no throw.
	let fresh!: Log;

	t.doesNotThrow(() => { fresh = new Log({ traceparent: "not-a-traceparent" }); }, "malformed traceparent does not throw");
	t.notStrictEqual(fresh.span.traceId, traceId, "malformed traceparent starts a fresh trace");
	t.strictEqual(fresh.span.parentSpanId, undefined, "no parent span for a fresh trace");

	// An in-process parentLog wins over a supplied traceparent.
	const parent = new Log();
	const child = new Log({ parentLog: parent, traceparent: formatTraceparent(traceId, spanId) });

	t.strictEqual(child.span.traceId, parent.span.traceId, "parentLog trace wins over the header");
	t.strictEqual(child.span.parentSpanId, parent.span.spanId, "parentLog span is the parent");

	const noop = () => {};
	const v230Level = (msg: string, metadata?: Metadata) => Object.values(metadata ?? {}).map(value => value.toString());
	const v230Parent: LogInt = { conf: {}, debug: noop, end: async () => {}, error: v230Level, fetch: async () => new Response(), info: noop, silly: noop, span: parent.span, traceparent: () => "", verbose: noop, warn: v230Level };
	const forwarded: Metadata = { key: "value" };
	const v230Child = new Log({ parentLog: v230Parent });

	t.strictEqual(v230Child.span.parentSpanId, parent.span.spanId, "a parentLog written against v2.3.0 is nested under");
	t.strictEqual(v230Child.sampled, true, "and its missing sampled reads as sampled");
	t.strictEqual(new Log({ parentLog: v230Parent, traceSampleRatio: 0 }).sampled, true, "whatever the child's traceSampleRatio");
	v230Parent.info("forwarded", forwarded);

	// A clone is its own trace, never re-adopting the base's traceparent.
	t.notStrictEqual(adopted.clone().span.traceId, adopted.span.traceId, "clone starts its own trace");
	t.strictEqual(adopted.conf.traceparent, formatTraceparent(traceId, spanId), "the instance given it reads it back");
	t.strictEqual(new Log({ parentLog: adopted }).conf.traceparent, undefined, "a child does not inherit it");
	t.end();
});

test("a log.span reference taken before end() sees the end time, status and attributes", async t => {
	const clock = fakeClock();
	const log = new Log({ clock, context: { job: "nightly" }, stderr: () => {} });
	const span = log.span;

	await clock.advance(5);
	await log.end({ error: new Error("job failed") });
	t.strictEqual(log.span, span, "log.span is the same object");
	t.deepEqual([span.startTimeUnixNano, span.endTimeUnixNano], ["1758150000000000000", "1758150000005000000"], "the reference carries the end time");
	t.deepEqual(span.status, { code: 2, message: "job failed" }, "the reference carries the error status");
	t.deepEqual(span.attributes.map(attribute => attribute.key), ["job", "error.type"], "the reference carries the attributes");
	t.end();
});

test("an unsampled log.span carries no attributes after end()", async t => {
	const traceparent = formatTraceparent(generateTraceId(), generateSpanId(), false);
	const log = new Log({ context: { job: "nightly" }, stderr: () => {}, stdout: () => {}, traceparent });

	await log.end();
	t.deepEqual(log.span.attributes, [], "the context stays off the span");
	t.end();
});

test("log.traceparent() emits the current span context", t => {
	const log = new Log();

	t.strictEqual(log.traceparent(), formatTraceparent(log.span.traceId, log.span.spanId), "emitted header carries this span's context");
	t.strictEqual(log.sampled, true, "a fresh trace is sampled");
	t.end();
});

test("an unsampled traceparent exports records but no spans, passes 00 on and still prints", async t => {
	const { calls, fetch } = fetchRecorder();
	const stdout: string[] = [];
	const traceparent = formatTraceparent(generateTraceId(), generateSpanId(), false);
	const log = new Log({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", stderr: () => {}, stdout: line => { stdout.push(line); }, traceparent });
	const child = new Log({ parentLog: log, spanName: "child" });
	const clone = log.clone({ spanName: "clone" });

	t.strictEqual(log.sampled, false, "the incoming flag is honoured");
	t.strictEqual(child.sampled, false, "a child inherits the flag");
	t.strictEqual(clone.sampled, true, "a clone is its own, sampled, trace");
	t.ok(log.traceparent().endsWith("-00"), "the outgoing header says unsampled");
	t.ok(child.traceparent().endsWith("-00"), "a child's outgoing header says unsampled");
	t.ok(clone.traceparent().endsWith("-01"), "a clone's outgoing header says sampled");

	log.info("kept on the console");
	child.info("child record");
	await log.fetch("https://api.test/x");
	await child.end();
	await log.end();

	t.ok(callHeader(calls.find(call => call.path === "/x")!, "traceparent")?.endsWith("-00"), "log.fetch propagates the unsampled flag");
	t.strictEqual(exportedRecords(calls).join(","), "kept on the console,child record", "records export whatever the flag says");
	t.strictEqual(exportedSpans(calls).length, 0, "no span reaches the collector");
	t.strictEqual(stdout.length, 2, "console output is unaffected");

	clone.info("clone record");
	await clone.end();

	t.ok(exportedRecords(calls).includes("clone record"), "the clone's record exports");
	t.strictEqual(exportedSpans(calls).map(span => span.name).join(","), "clone", "only the clone's span exports");
	t.end();
});

test("a well-formed traceparent beside parentLog warns once that 3.0.0 nests under it", t => {
	const quiet: string[] = [];
	const quietParent = new Log({ colors: false, stderr: line => { quiet.push(line); } });

	new Log({ parentLog: quietParent });
	new Log({ parentLog: quietParent, traceparent: "" });
	new Log({ parentLog: quietParent, traceparent: "not-a-traceparent" });
	t.deepEqual(quiet, [], "no traceparent, or a malformed one, which 3.0.0 ignores too, doesn't warn");

	const stderr: string[] = [];
	const parent = new Log({ colors: false, stderr: line => { stderr.push(line); } });
	const traceparent = formatTraceparent(generateTraceId(), generateSpanId());

	new Log({ parentLog: parent, traceparent });
	new Log({ parentLog: parent, traceparent });
	t.strictEqual(stderr.length, 1, "one warning per stderr sink");
	t.ok(stderr[0].includes("traceparent is ignored beside parentLog"), "says what happens today");
	t.ok(stderr[0].includes("3.0.0 nests it under traceparent"), "says what 3.0.0 changes");
	t.ok(stderr[0].includes("clone({ traceparent }) on the parent"), "names the fix that joins the trace now");
	t.end();
});

test("a log record's flags carry the W3C trace flags of the span it is exported under", async t => {
	const { calls, fetch } = fetchRecorder();
	const unsampled = new Log({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", stderr: () => {}, stdout: () => {}, traceparent: formatTraceparent(generateTraceId(), generateSpanId(), false) });
	const child = new Log({ parentLog: unsampled, spanName: "child" });
	const sampled = unsampled.clone({ spanName: "clone" });

	unsampled.info("unsampled");
	child.info("unsampled child");
	sampled.info("sampled");
	await child.end();
	await unsampled.end();
	await sampled.end();

	const records = calls.filter(call => call.path === "/v1/logs").flatMap(call => (call.body as OtlpLogPayload).resourceLogs.flatMap(resourceLog => resourceLog.scopeLogs.flatMap(scopeLog => scopeLog.logRecords)));

	t.deepEqual(Object.fromEntries(records.map(record => [record.body.stringValue, record.flags])), { sampled: 1, unsampled: 0, "unsampled child": 0 }, "01 for a sampled trace, 00 for an unsampled one");

	const proto = fetchRecorder();
	const protoUnsampled = new Log({ fetch: proto.fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", otlpProtocol: "http/protobuf", stderr: () => {}, stdout: () => {}, traceparent: formatTraceparent(generateTraceId(), generateSpanId(), false) });
	const protoSampled = protoUnsampled.clone({ spanName: "clone" });

	protoUnsampled.info("unsampled");
	await protoUnsampled.end();
	protoSampled.info("sampled");
	await protoSampled.end();
	t.deepEqual(proto.calls.filter(call => call.path === "/v1/logs").map(call => pbDecodeLogs(call.rawBody).logRecord.flags), [undefined, 1], "protobuf leaves out an unsampled record's flags, as proto3 does a zero");
	t.end();
});

// A randomBytes whose trace id ends in the seven bytes given, the ones a sampling decision is read from.
function traceIdEnding(...last7: number[]): (size: number) => Uint8Array {
	return size => size === 16 ? Uint8Array.from([...new Array(9).fill(0xab), ...last7]) : new Uint8Array(size).fill(1);
}

test("traceSampleRatio samples a new trace where its id's last seven bytes reach the ratio's threshold", t => {
	const quiet = { stderr: () => {}, stdout: () => {} };
	const atHalf = traceIdEnding(0x80, 0, 0, 0, 0, 0, 0);
	const belowHalf = traceIdEnding(0x7f, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff);
	const highest = traceIdEnding(0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff);
	const lowest = traceIdEnding(0, 0, 0, 0, 0, 0, 0);

	t.strictEqual(new Log({ ...quiet, randomBytes: atHalf, traceSampleRatio: 0.5 }).sampled, true, "at 0.5, an id on the threshold is sampled");
	t.strictEqual(new Log({ ...quiet, randomBytes: belowHalf, traceSampleRatio: 0.5 }).sampled, false, "at 0.5, an id one under the threshold isn't");
	t.strictEqual(new Log({ ...quiet, randomBytes: belowHalf, traceSampleRatio: 0.75 }).sampled, true, "at 0.75, that id is sampled");
	t.strictEqual(new Log({ ...quiet, randomBytes: highest, traceSampleRatio: 0 }).sampled, false, "at 0, not even the highest id is sampled");
	t.strictEqual(new Log({ ...quiet, randomBytes: lowest, traceSampleRatio: 1 }).sampled, true, "at 1, even the lowest id is sampled");
	t.strictEqual(new Log({ ...quiet, randomBytes: lowest }).sampled, true, "unset, every trace is sampled");
	t.ok(new Log({ ...quiet, randomBytes: belowHalf, traceSampleRatio: 0.5 }).traceparent().endsWith("-00"), "an unsampled trace propagates 00");
	t.end();
});

test("an incoming traceparent's flag and a parent's decision win over traceSampleRatio", t => {
	const quiet = { stderr: () => {}, stdout: () => {} };
	const lowest = traceIdEnding(0, 0, 0, 0, 0, 0, 0);
	const highest = traceIdEnding(0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff);
	const lowTraceId = `${"ab".repeat(9)}${"00".repeat(7)}`;

	t.strictEqual(new Log({ ...quiet, traceSampleRatio: 0, traceparent: formatTraceparent(lowTraceId, generateSpanId(), true) }).sampled, true, "a sampled traceparent stays sampled at ratio 0");
	t.strictEqual(new Log({ ...quiet, traceSampleRatio: 1, traceparent: formatTraceparent(generateTraceId(), generateSpanId(), false) }).sampled, false, "an unsampled traceparent stays unsampled at ratio 1");
	t.strictEqual(new Log({ ...quiet, randomBytes: lowest, traceSampleRatio: 0.5, traceparent: "not a traceparent" }).sampled, false, "a malformed traceparent starts a new trace, which the ratio decides");

	const unsampled = new Log({ ...quiet, randomBytes: lowest, traceSampleRatio: 0.5 });
	const sampled = new Log({ ...quiet, randomBytes: highest, traceSampleRatio: 0.5 });

	t.strictEqual(new Log({ parentLog: unsampled, traceSampleRatio: 1 }).sampled, false, "a child of an unsampled trace is unsampled, whatever its own ratio");
	t.strictEqual(new Log({ parentLog: sampled, traceSampleRatio: 0 }).sampled, true, "a child of a sampled trace is sampled, whatever its own ratio");
	t.strictEqual(new Log({ parentLog: sampled }).conf.traceSampleRatio, 0.5, "a child inherits the ratio");
	t.strictEqual(unsampled.clone().conf.traceSampleRatio, 0.5, "a clone inherits the ratio");
	t.strictEqual(unsampled.clone().sampled, false, "and decides by it for its own trace");
	t.strictEqual(unsampled.clone({ randomBytes: highest }).sampled, true, "so a clone of an unsampled trace may be sampled");
	t.end();
});

test("a trace the ratio leaves unsampled exports the entries and no spans", async t => {
	const { calls, fetch } = fetchRecorder();
	const log = new Log({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", stderr: () => {}, stdout: () => {}, traceSampleRatio: 0 });

	log.info("kept");
	await log.end();

	t.deepEqual(exportedRecords(calls), ["kept"], "the entry is exported");
	t.deepEqual(exportedSpans(calls), [], "the span isn't");
	t.end();
});

test("a traceSampleRatio outside 0 to 1 throws", t => {
	t.throws(() => new Log({ traceSampleRatio: -0.1 }), "-0.1 is refused");
	t.throws(() => new Log({ traceSampleRatio: 1.1 }), "1.1 is refused");
	t.throws(() => new Log({ traceSampleRatio: NaN }), "NaN is refused");
	t.throws(() => new Log({ traceSampleRatio: "0.5" as unknown as number }), "the string \"0.5\" is refused");
	t.throws(() => new Log({ parentLog: new Log(), traceSampleRatio: 2 }), "and 2 on a child, whose parent decides");

	const messageFor = (traceSampleRatio: number): string => {
		try {
			new Log({ traceSampleRatio });
		} catch (err) {
			return (err as Error).message;
		}

		return "";
	};

	t.ok(/traceSampleRatio.*number 2\b.*0 to 1/.test(messageFor(2)), "the error names the option, the value with its type, and the range");
	t.ok(/traceSampleRatio.*string 0\.5\b/.test(messageFor("0.5" as unknown as number)), "and says a string is a string");
	t.end();
});

test("tracestate: an incoming one is handed on, by a child too, and only beside a traceparent that is joined", t => {
	const traceparent = formatTraceparent(generateTraceId(), generateSpanId());
	const tracestate = "congo=t61rcWkgMzE,rojo=00f067aa0ba902b7";
	const joined = new Log({ traceparent, tracestate });

	t.deepEqual(joined.traceHeaders(), { traceparent: joined.traceparent(), tracestate }, "the instance hands on both headers");
	t.strictEqual(joined.conf.tracestate, tracestate, "the instance given it reads it back");

	const child = new Log({ parentLog: joined });
	const grandchild = new Log({ parentLog: child });

	t.deepEqual(child.traceHeaders(), { traceparent: child.traceparent(), tracestate }, "a child hands on its parent's");
	t.deepEqual(grandchild.traceHeaders(), { traceparent: grandchild.traceparent(), tracestate }, "and so does a child's child");
	t.strictEqual(child.conf.tracestate, undefined, "a child does not inherit the option");

	const fresh = new Log();

	t.deepEqual(fresh.traceHeaders(), { traceparent: fresh.traceparent() }, "a new trace has no tracestate key");
	t.deepEqual(Object.keys(new Log({ tracestate }).traceHeaders()), ["traceparent"], "without a traceparent it is ignored");
	t.deepEqual(Object.keys(new Log({ traceparent: "not-a-traceparent", tracestate }).traceHeaders()), ["traceparent"], "beside a malformed traceparent it is ignored");
	t.deepEqual(Object.keys(new Log({ parentLog: fresh, traceparent, tracestate }).traceHeaders()), ["traceparent"], "beside a parentLog it is ignored, as traceparent is");
	t.deepEqual(Object.keys(joined.clone().traceHeaders()), ["traceparent"], "a clone starts a new trace without it");

	// A LogInt of an older minor has no traceHeaders.
	const older = Object.assign(Object.create(joined) as LogInt, { traceHeaders: undefined });

	t.deepEqual(Object.keys(new Log({ parentLog: older }).traceHeaders()), ["traceparent"], "a parent without traceHeaders hands on none");
	t.end();
});

test("tracestate: W3C's list-member rules and OpenTelemetry's limits decide what is handed on", t => {
	const traceparent = formatTraceparent(generateTraceId(), generateSpanId());
	const handedOn = (tracestate: string) => new Log({ traceparent, tracestate }).traceHeaders().tracestate;
	const members = (count: number) => Array.from({ length: count }, (_, index) => `k${index}=v`);

	t.strictEqual(handedOn("a=1 , \tb=2"), "a=1,b=2", "whitespace around a member is dropped");
	t.strictEqual(handedOn("a=1,,b=2"), "a=1,b=2", "an empty member is dropped");
	t.strictEqual(handedOn("a=1,B=2,c,d=,=5,e=x=y,f=é,g=2\r\nx: y"), "a=1", "an invalid member is dropped and the valid ones kept");
	t.strictEqual(handedOn("fw529a3039@dt=x,1a@b=y,a_-*/=z y!"), "fw529a3039@dt=x,1a@b=y,a_-*/=z y!", "a tenant key and every key character are kept");
	t.strictEqual(handedOn("1a=x,a@1b=y,@a=z"), undefined, "a key starts with a letter, or with a digit only before @");
	t.strictEqual(handedOn(`a=${"v".repeat(256)}`), `a=${"v".repeat(256)}`, "a 256-character value is kept");
	t.strictEqual(handedOn(`${"k".repeat(256)}=1`), `${"k".repeat(256)}=1`, "a 256-character key is kept");
	t.strictEqual(handedOn(`${"t".repeat(241)}@${"s".repeat(14)}=1`), `${"t".repeat(241)}@${"s".repeat(14)}=1`, "and so is one with a 241-character tenant and a 14-character system");
	t.strictEqual(handedOn(`a=${"v".repeat(257)},${"k".repeat(257)}=1,${"t".repeat(242)}@s=1,t@${"s".repeat(15)}=1`), undefined, "a longer key or value is dropped");
	t.strictEqual(handedOn("a=1,b=2 "), "a=1,b=2", "a value doesn't end in a space");
	t.strictEqual(handedOn(members(33).join(",")), members(32).join(","), "the first 32 members are kept");
	t.strictEqual(handedOn(`a=${"v".repeat(250)},b=${"v".repeat(250)},c=${"v".repeat(4)},d=1`)?.length, 512, "members are kept up to 512 characters");
	t.strictEqual(handedOn(`a=${"v".repeat(250)},b=${"v".repeat(250)},c=${"v".repeat(5)},d=1`), `a=${"v".repeat(250)},b=${"v".repeat(250)},d=1`, "one that passes 512 is skipped and a later, shorter one kept");
	t.strictEqual(handedOn(" , "), undefined, "nothing valid leaves no tracestate");
	t.end();
});
