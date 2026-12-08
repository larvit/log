// Bundles the entry point <name>.ts into the minified <name>.js and its source map:
// `node release-tooling/bundle.mjs index`. @opentelemetry/api stays an import, since the app's
// instrumentation has to share that one copy.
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
	target: "es2020",
	write: false,
});
const built = extension => outputFiles.find(file => file.path.endsWith(`${name}${extension}`)).text;

// `toplevel` shortens every name but the exports' and their `_<name>`, which esbuild names a class
// that refers to itself, such as `Log`: a debugger and a stack trace print those names.
const exported = metafile.outputs[`${name}.js`].exports;
const minified = minify({ [`${name}.js`]: built(".js").replaceAll("__version__", version) }, {
	compress: { passes: 2 },
	mangle: { reserved: exported.flatMap(exportName => [exportName, `_${exportName}`]) },
	// The map carries the sources, since the package ships no .ts file for a debugger or a bundler.
	sourceMap: { content: built(".js.map"), includeSources: true, url: `${name}.js.map` },
	toplevel: true,
});
if (minified.error) throw minified.error;
writeFileSync(`${name}.js`, minified.code);
writeFileSync(`${name}.js.map`, minified.map);
