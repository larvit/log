import { Log, otlpTransport, parseTraceparent } from "../index.ts";
import test, { type Assertions } from "./tap.ts";

type Received = { body?: string, bytes: number, contentType?: string, method: string, path: string, traceparent?: string };

// The runner hands over the server's url: Node's as an environment variable, a browser's as a global.
const runtime = globalThis as { crossOriginServer?: string, process?: { env: Record<string, string | undefined> } };
const serverUrl = runtime.process?.env.CROSS_ORIGIN_SERVER ?? runtime.crossOriginServer ?? "";

async function takeReceived(): Promise<Received[]> {
	return await (await fetch(`${serverUrl}/received`)).json() as Received[];
}

function exportingLog(protocol: "http/json" | "http/protobuf" = "http/json") {
	const reports: string[] = [];
	const log = new Log({ transports: [otlpTransport({ baseUrl: serverUrl, protocol, report: (msg, metadata) => reports.push(`${msg}: ${String(metadata?.error)}`) })] });

	return { log, reports };
}

async function exportedBytes(message: string): Promise<{ bytes: number[], reports: string[] }> {
	const { log, reports } = exportingLog();

	log.info(message);
	await log.flush();

	const posts = (await takeReceived()).filter(request => request.path === "/v1/logs");

	return { bytes: posts.map(post => post.bytes), reports };
}

test("the runner hands over the cross-origin server's url", t => {
	t.ok(serverUrl, "the url is set");
	t.end();
});

// Each case: its name, then its message and its body's size in bytes, each made from `padding`, what an empty
// message's body lacks of 64 KiB.
const keepaliveCases: [string, (padding: number) => string, (padding: number) => number][] = [
	["a batch of exactly 64 KiB, sent with keepalive", padding => "x".repeat(padding), () => 65536],
	["a batch one byte over 64 KiB, sent without keepalive", padding => `${"x".repeat(padding)}y`, () => 65537],
	// A cap measured in characters would send it with keepalive, and a browser refuses that.
	["a batch of 64 Ki characters and more bytes, sent without keepalive", padding => "é".repeat(padding), padding => 65536 + padding],
];

for (const [name, message, bodyBytes] of keepaliveCases) {
	test(`${name}, arrives`, async t => {
		await takeReceived();

		const [emptyMessageBytes = 0] = (await exportedBytes("")).bytes;
		const padding = 65536 - emptyMessageBytes;

		t.deepEqual(await exportedBytes(message(padding)), { bytes: [bodyBytes(padding)], reports: [] }, "it arrives whole, and the queue doesn't report a failure");
		t.end();
	});
}

// Each case: its name, then what runs before the batch, handing back any request it leaves in flight.
const heldKeepaliveCases: [string, (t: Assertions) => Promise<{ inFlight?: Promise<Response> }>][] = [
	["after a protobuf export", async t => {
		const { log, reports } = exportingLog("http/protobuf");

		log.info("first");
		await log.flush();

		const posts = (await takeReceived()).filter(request => request.path === "/v1/logs");

		t.deepEqual([reports, posts.map(post => post.contentType)], [[], ["application/x-protobuf"]], "the protobuf export arrives first");

		return {};
	}],
	// The server answers /hold once the test fetches /release, so this request is in flight while the batch is sent.
	["while the app's own keepalive request is in flight", () => Promise.resolve({ inFlight: fetch(`${serverUrl}/hold`, { body: "x".repeat(1000), keepalive: true, method: "POST" }) })],
];

for (const [name, runBefore] of heldKeepaliveCases) {
	test(`a batch of exactly 64 KiB, ${name}, arrives`, async t => {
		await takeReceived();

		const [emptyMessageBytes = 0] = (await exportedBytes("")).bytes;
		const { inFlight } = await runBefore(t);

		t.deepEqual(await exportedBytes("x".repeat(65536 - emptyMessageBytes)), { bytes: [65536], reports: [] }, "it arrives whole, and the queue doesn't report a failure");

		if (inFlight) {
			await fetch(`${serverUrl}/release`);
			// Its body read, the request stops holding part of the 64 KiB in the tests after this one.
			await (await inFlight).arrayBuffer();
		}

		t.end();
	});
}

for (const [protocol, contentType] of [["http/json", "application/json"], ["http/protobuf", "application/x-protobuf"]] as const) {
	test(`an ${protocol} export reaches a cross-origin server that allows only Content-Type`, async t => {
		await takeReceived();

		const { log, reports } = exportingLog(protocol);

		log.info("across origins");
		await log.flush();

		const posts = (await takeReceived()).filter(request => request.path === "/v1/logs");

		t.deepEqual(reports, [], "the queue doesn't report a failure");
		t.deepEqual(posts.map(post => post.contentType), [contentType], "the entry arrives, in its own encoding");
		t.end();
	});
}

test("log.fetch reaches a cross-origin server that allows only traceparent, and its span exports", async t => {
	await takeReceived();

	const { log, reports } = exportingLog();
	const res = await log.fetch(`${serverUrl}/echo`);

	await log.flush();

	const received = await takeReceived();
	const sent = parseTraceparent(received.find(request => request.path === "/echo")?.traceparent ?? "");
	const spans = received.find(request => request.path === "/v1/traces");

	t.strictEqual(res.status, 200, "the response carries the server's 200");
	t.ok(sent, "the request carries a traceparent");
	t.deepEqual(reports, [], "the queue doesn't report a failure");
	t.ok(spans?.body?.includes(`"spanId":"${sent?.spanId}"`), "the span named in traceparent exports");
	t.end();
});
