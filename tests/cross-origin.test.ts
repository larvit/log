// Export and `log.fetch` through the runtime's own fetch to a real server, which a browser reaches
// cross-origin: e2e-tests/cross-origin-server.mjs says what it allows. Other suites stub fetch, so only
// these reach a browser's CORS preflight and its 64 KiB cap on a keepalive request.
import { Log, otlpTransport, parseTraceparent } from "../index.js";
import test from "./tap.js";

type Received = { body?: string, bytes: number, contentType?: string, method: string, path: string, traceparent?: string };

// The runner hands over the server's url: Node's as an environment variable, a browser's as a global.
const runtime = globalThis as { crossOriginServer?: string, process?: { env: Record<string, string | undefined> } };
const serverUrl = runtime.process?.env.CROSS_ORIGIN_SERVER ?? runtime.crossOriginServer ?? "";

async function takeReceived(): Promise<Received[]> {
	return await (await fetch(`${serverUrl}/received`)).json() as Received[];
}

// A Log exporting only to the server, with every failure its queue reports and why.
function exportingLog(protocol: "http/json" | "http/protobuf" = "http/json") {
	const reports: string[] = [];
	const log = new Log({ transports: [otlpTransport({ baseUrl: serverUrl, protocol, report: (msg, metadata) => reports.push(`${msg}: ${String(metadata?.error)}`) })] });

	return { log, reports };
}

// The size of each POST that exports `message`, and each failure the queue reported.
async function exportedBytes(message: string): Promise<{ bytes: number[], reports: string[] }> {
	const { log, reports } = exportingLog();

	log.info(message);
	await log.flush();

	const posts = (await takeReceived()).filter(request => request.path === "/v1/logs");

	return { bytes: posts.map(post => post.bytes), reports };
}

// Runs before any protobuf export. Chromium counts a keepalive request against the page's 64 KiB until its response is
// read, and the queue doesn't read a protobuf response (item 01a257b6-b572-7743-8545-4f0d3d8d0019).
test("a batch of exactly 64 KiB, sent with keepalive, and one a byte past it both arrive", async t => {
	t.ok(serverUrl, "the runner handed over the server's url");
	await takeReceived();

	const [emptyMessageBytes = 0] = (await exportedBytes("")).bytes;

	t.ok(emptyMessageBytes, "an entry with an empty message arrives");

	const padding = 65536 - emptyMessageBytes;

	t.deepEqual(await exportedBytes("x".repeat(padding)), { bytes: [65536], reports: [] }, "the largest body a browser takes with keepalive arrives");
	t.deepEqual(await exportedBytes(`${"x".repeat(padding)}y`), { bytes: [65537], reports: [] }, "a body one byte larger arrives, sent without keepalive");
	// 65536 characters, more bytes: a cap measured in characters would send it with keepalive, and a browser refuses that.
	t.deepEqual(await exportedBytes("é".repeat(padding)), { bytes: [65536 + padding], reports: [] }, "a body of 64 KiB characters and more bytes arrives");
	t.end();
});

test("an export reaches a cross-origin server that allows only Content-Type, in JSON and in protobuf", async t => {
	await takeReceived();

	for (const protocol of ["http/json", "http/protobuf"] as const) {
		const { log, reports } = exportingLog(protocol);

		log.info("across origins");
		await log.flush();

		const [post] = (await takeReceived()).filter(request => request.path === "/v1/logs");

		t.deepEqual(reports, [], `${protocol}: the queue reports no failure`);
		t.strictEqual(post?.method, "POST", `${protocol}: the entry arrives`);
		t.strictEqual(post?.contentType, protocol === "http/json" ? "application/json" : "application/x-protobuf", `${protocol}: in its own encoding`);
	}

	t.end();
});

test("log.fetch reaches a cross-origin server that allows only traceparent, and its span exports", async t => {
	await takeReceived();

	const { log, reports } = exportingLog();
	const res = await log.fetch(`${serverUrl}/echo`);

	await log.flush();

	const received = await takeReceived();
	const sent = parseTraceparent(received.find(request => request.path === "/echo")?.traceparent ?? "");
	const spans = received.find(request => request.path === "/v1/traces");

	t.strictEqual(res.status, 200, "the response reads as the server's");
	t.ok(sent, "the request carries a traceparent");
	t.deepEqual(reports, [], "the queue reports no failure");
	t.ok(spans?.body?.includes(`"spanId":"${sent?.spanId}"`), "the span named in traceparent exports");
	t.end();
});
