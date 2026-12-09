import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";

import { consoleTransport, Log, otlpTransport, Queue } from "../index.js";
import { judge } from "./footprint-budgets.mjs";

const ROUNDS = 7;

const noop = () => {};

// Timers that never fire and a fetch that never answers, so the queue keeps every item it is given.
const otlpOptions = () => ({
	baseUrl: "http://collector.invalid",
	clock: { clearTimeout: noop, now: () => Date.now(), setTimeout: () => 0 },
	fetch: () => new Promise(noop),
	report: noop,
});

const { maxItems } = new Queue({ otlpHttpBaseURI: "http://collector.invalid" }).conf;

const loggingTo = (...transports) => new Log({ logLevel: "info", transports });

function fastestNsPerCall(makeLog, calls) {
	let fastest = Infinity;

	for (let round = 0; round <= ROUNDS; round++) {
		const log = makeLog();
		const start = process.hrtime.bigint();

		for (let i = 0; i < calls; i++) log.info("A message", { i });

		const nsPerCall = Number(process.hrtime.bigint() - start) / calls;

		// Round 0 warms up. A busy CI runner only ever adds time, so the fastest round measures the code.
		if (round > 0) fastest = Math.min(fastest, nsPerCall);
	}

	return fastest;
}

function retainedBytes(build) {
	globalThis.gc();
	const before = process.memoryUsage().heapUsed;
	const kept = build();

	globalThis.gc();
	const bytes = process.memoryUsage().heapUsed - before;

	// Keeps `kept` reachable until the second reading.
	if (!kept) throw new Error("retainedBytes: build returned nothing");

	return bytes;
}

function fullQueueBytes() {
	return retainedBytes(() => {
		const log = loggingTo(otlpTransport(otlpOptions()));

		for (let i = 0; i < maxItems; i++) log.info("A message", { i });

		return log;
	});
}

if (typeof globalThis.gc !== "function") throw new Error("footprint.mjs: run node with --expose-gc");

const parentLog = loggingTo(consoleTransport({ stdout: noop }), otlpTransport(otlpOptions()));

const { failed, lines } = judge(readFileSync("README.md", "utf8"), [
	{ figure: gzipSync(readFileSync("index.js"), { level: 9 }).length, words: "gzipped" },
	{ figure: fastestNsPerCall(() => new Log({ logLevel: "warn", transports: [consoleTransport({ stdout: noop })] }), 1_000_000), words: "for a call below `logLevel`" },
	{ figure: fastestNsPerCall(() => loggingTo(consoleTransport({ stdout: noop })), 100_000), words: "for a console call" },
	{ figure: fastestNsPerCall(() => loggingTo(otlpTransport(otlpOptions())), 1000), words: "with OTLP configured" },
	{ figure: retainedBytes(() => Array.from({ length: 50_000 }, () => new Log({ parentLog }))) / 50_000, words: "per instance" },
	{ figure: fullQueueBytes() / maxItems, words: "per queued record" },
	{ figure: fullQueueBytes(), words: `for a full ${maxItems}-item queue` },
]);

for (const line of lines) console.log(line);
process.exitCode = failed ? 1 : 0;
