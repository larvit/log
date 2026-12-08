// What the build makes of each published file, beyond what its exports do: only Node runs these,
// since a browser cannot read a file's text.
import * as core from "../index.js";
import * as otel from "../otel.js";
import { readFileSync } from "node:fs";
import test from "./tap.js";

test("an export keeps its name, which a debugger and a stack trace print", t => {
	for (const [exported, value] of Object.entries({ ...core, ...otel })) {
		if (typeof value !== "function") continue;
		// esbuild names a class that refers to itself `_<name>`, so `Log.name` is `_Log`.
		t.strictEqual(value.name.replace(/^_/, ""), exported, `${exported}.name`);
	}
});

test("each published file names its source map, so a runtime loads it unasked", t => {
	for (const file of ["index.js", "otel.js"]) {
		const text = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

		t.ok(text.endsWith(`\n//# sourceMappingURL=${file}.map`), `${file} ends naming ${file}.map`);
	}
});
