// Builds the package: the declaration files under types/, and index.js and otel.js, each bundled
// with a source map. Run it as `npm run build`, which puts tsc on the PATH.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const run = (tool, args) => execFileSync(tool, args, { stdio: "inherit" });

for (const path of ["index.js", "index.js.map", "otel.js", "otel.js.map", "types"]) rmSync(path, { force: true, recursive: true });
run("tsc", ["-p", "tsconfig.build.json"]);
// tsc keeps the source's .ts module names in a declaration, both after `from` and in an `import()`
// type, and TypeScript before 5.0 rejects them.
for (const file of readdirSync("types", { recursive: true }).filter(file => file.endsWith(".d.ts"))) {
	const path = `types/${file}`;

	writeFileSync(path, readFileSync(path, "utf8").replace(/((?:from |import\()"\.{1,2}\/[^"]*)\.ts"/g, "$1.js\""));
}
run("node", ["release-tooling/bundle.mjs", "index"]);
run("node", ["release-tooling/bundle.mjs", "otel"]);
