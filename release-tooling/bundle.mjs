// Bundles the entry point <name>.ts into the minified <name>.js and its source map:
// `node release-tooling/bundle.mjs index`. A Node script, since the build runs in the Node image,
// which holds no Python. @opentelemetry/api stays an import, since the app's instrumentation has
// to share that one copy.
import { readFileSync, writeFileSync } from "node:fs";

import { buildSync } from "esbuild";
import { minify } from "uglify-js";

const [name] = process.argv.slice(2);
const { version } = JSON.parse(readFileSync("package.json", "utf8"));

const { metafile, outputFiles } = buildSync({
	bundle: true,
	entryPoints: [`${name}.ts`],
	external: ["@opentelemetry/api"],
	format: "esm",
	logLevel: "warning",
	metafile: true,
	minifySyntax: true,
	outfile: `${name}.js`,
	sourcemap: "external",
	sourcesContent: false,
	target: "es2020",
	write: false,
});
const built = extension => outputFiles.find(file => file.path.endsWith(`${name}${extension}`)).text;

// `toplevel` shortens every name in the bundle's scope, where most of its names sit. A debugger
// and a stack trace print an export's own name, so each stays: esbuild names a class that refers
// to itself `_<name>`, as `Log` is.
const exported = metafile.outputs[`${name}.js`].exports;
const minified = minify({ [`${name}.js`]: built(".js").replaceAll("__version__", version) }, {
	compress: { passes: 2 },
	mangle: { reserved: exported.flatMap(exportName => [exportName, `_${exportName}`]) },
	sourceMap: { content: built(".js.map"), url: `${name}.js.map` },
	toplevel: true,
});
if (minified.error) throw minified.error;
writeFileSync(`${name}.js`, minified.code);
writeFileSync(`${name}.js.map`, minified.map);
