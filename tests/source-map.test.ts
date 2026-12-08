// Node only: it starts a second Node with `--enable-source-maps`, as an app reading a stack trace does.
import { execFileSync } from "node:child_process";
import test from "./tap.js";

test("Node maps a stack frame in index.js to its source module, with no path to the map given", t => {
	const indexJs = new URL("../index.js", import.meta.url).href;
	const script = `const { Log } = await import(${JSON.stringify(indexJs)}); new Log({ format: () => new Error().stack }).info("x");`;
	const stack = execFileSync(process.execPath, ["--enable-source-maps", "--input-type=module", "--eval", script], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

	const mapped = /log\/[\w-]+\.ts:\d+:\d+/.test(stack);

	t.ok(mapped, "a frame names a module under log/");
	if (!mapped) t.comment(stack);
});
