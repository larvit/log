// Node only: these read the built files' text, which a browser test cannot.
import * as core from "../index.js";
import * as otel from "../otel.js";
import { readFileSync } from "node:fs";
import test from "./tap.js";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const lastLine = (file: string) => read(file).split("\n").pop();
const functionNames = (exports: Record<string, unknown>) => Object.fromEntries(Object.entries(exports).flatMap(([exported, value]) => typeof value === "function" ? [[exported, value.name]] : []));

test("the minifier keeps each function export's name, which a debugger prints", t => {
	t.deepEqual(functionNames(core), {
		// esbuild's name for a class that refers to itself.
		Log: "_Log",
		Queue: "Queue",
		consoleTransport: "consoleTransport",
		formatTraceparent: "formatTraceparent",
		generateSpanId: "generateSpanId",
		generateTraceId: "generateTraceId",
		msgJsonFormatter: "msgJsonFormatter",
		msgTextFormatter: "msgTextFormatter",
		otlpTransport: "otlpTransport",
		parseTraceparent: "parseTraceparent",
		resolveFormatter: "resolveFormatter",
	});
	t.deepEqual(functionNames(otel), { logTracerProvider: "logTracerProvider", runWithLog: "runWithLog" });
});

test("each published file names its source map, which carries the source modules", t => {
	t.strictEqual(lastLine("index.js"), "//# sourceMappingURL=index.js.map");
	t.strictEqual(lastLine("otel.js"), "//# sourceMappingURL=otel.js.map");

	const map = JSON.parse(read("index.js.map")) as { sources: string[], sourcesContent?: string[] };

	t.ok(map.sourcesContent?.[map.sources.indexOf("log/log.ts")]?.includes("export class Log"), "index.js.map holds log/log.ts");
});
