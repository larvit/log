import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "./tap.js";

test("Node maps a stack frame in index.js to its source module, with no path to the map given", t => {
	const indexJs = new URL("../index.js", import.meta.url).href;
	const script = `const { Log } = await import(${JSON.stringify(indexJs)}); new Log({ format: () => new Error().stack }).info("x");`;
	const stack = execFileSync(process.execPath, ["--enable-source-maps", "--input-type=module", "--eval", script], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

	t.ok(/log\/[\w-]+\.ts:\d+:\d+/.test(stack), "a frame names a module under log/");
});

// The package ships none of the .ts modules the map names, so a bundler or a devtools that loads
// the map reads each module's text from it.
test("index.js.map carries the text of every source module it names", t => {
	const map = JSON.parse(readFileSync(new URL("../index.js.map", import.meta.url), "utf8")) as { sources: string[], sourcesContent?: (null | string)[] };

	t.deepEqual(map.sources.filter((_, i) => typeof map.sourcesContent?.[i] !== "string"), [], "no source lacks its text");
});
