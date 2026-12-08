// Node only: these read the built files' text, which a browser test cannot. They import the built
// index.js and otel.js, not the source.
import * as core from "../index.js";
import * as otel from "../otel.js";
import { readdirSync, readFileSync } from "node:fs";
import test from "./tap.ts";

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

test("the build replaces the placeholder version that a span's scope and resource carry", t => {
	t.notOk(read("index.js").includes("__version__"), "in index.js");
	t.notOk(read("otel.js").includes("__version__"), "in otel.js");
});

test("each published file names its source map, which carries the source modules", t => {
	t.strictEqual(lastLine("index.js"), "//# sourceMappingURL=index.js.map");
	t.strictEqual(lastLine("otel.js"), "//# sourceMappingURL=otel.js.map");

	const map = JSON.parse(read("index.js.map")) as { sources: string[], sourcesContent?: string[] };

	t.ok(map.sourcesContent?.[map.sources.indexOf("log/log.ts")]?.includes("export class Log"), "index.js.map holds log/log.ts");
});

test("the declarations import each module by its .js name, which TypeScript before 5.0 resolves", t => {
	const files = readdirSync(new URL("../types", import.meta.url), { recursive: true }).map(String).filter(file => file.endsWith(".d.ts"));

	t.ok(files.includes("index.d.ts"), "types/ holds index.d.ts");
	t.deepEqual(files.filter(file => /from "\.{1,2}\/[^"]*\.ts"/.test(read(`types/${file}`))), []);
});
