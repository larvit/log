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

// A Log exporting only to the server, with every failure its queue reports.
function exportingLog(protocol: "http/json" | "http/protobuf" = "http/json") {
	const reports: string[] = [];
	const log = new Log({ transports: [otlpTransport({ baseUrl: serverUrl, protocol, report: msg => reports.push(msg) })] });

	return { log, reports };
}

// The size of the one POST that exports `message`.
async function exportedBytes(message: string): Promise<number | undefined> {
	const { log, reports } = exportingLog();

	log.info(message);
	await log.flush();

	const posts = (await takeReceived()).filter(request => request.path === "/v1/logs");

	return reports.length === 0 && posts.length === 1 ? posts[0].bytes : undefined;
}

test("an export reaches a cross-origin server that allows only Content-Type, in JSON and in protobuf", async t => {
	t.ok(serverUrl, "the runner handed over the server's url");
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

test("a batch of exactly 64 KiB, sent with keepalive, and one a byte past it both arrive", async t => {
	await takeReceived();

	const emptyMessageBytes = await exportedBytes("");

	t.ok(emptyMessageBytes, "an entry with an empty message arrives");

	const padding = 65536 - (emptyMessageBytes ?? 0);

	t.strictEqual(await exportedBytes("x".repeat(padding)), 65536, "the largest body a browser takes with keepalive arrives");
	t.strictEqual(await exportedBytes(`${"x".repeat(padding)}y`), 65537, "a body one byte larger arrives, sent without keepalive");
	// 65536 characters, more bytes: a cap measured in characters would send it with keepalive, and a browser refuses that.
	t.strictEqual(await exportedBytes("é".repeat(padding)), 65536 + padding, "a body of 64 KiB characters and more bytes arrives");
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
