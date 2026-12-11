// Runs the Node suites, on Bun or Deno where one of them runs this file. With `--source`, it runs
// the .ts suites, which import the source modules. That needs Node 22.18 or later, and the bundle
// `npm run build` makes for tests/bundle.test.ts.
// Without it, it runs the compiled suites in .tmp/test, which `npm run build-tests` fills. There
// the suites import the bundle in place of index.ts and otel.ts.
import { once } from "node:events";
import { spawn } from "node:child_process";

import { startCrossOriginServer } from "../e2e-tests/cross-origin-server.mjs";

const [folder, extension] = process.argv.includes("--source") ? [".", "ts"] : [".tmp/test", "js"];
// Each suite runs on the runtime that runs this file. Deno needs `run` and its permissions spelled out.
const runtime = process.versions.deno ? [process.execPath, "run", "--allow-all"] : [process.execPath];
const server = await startCrossOriginServer();
let status = 0;

// Spawned, not run synchronously, so the server in this process answers while a suite runs.
for (const suite of ["test", "otel-adapter.test", "bundle.test"]) {
	const child = spawn(runtime[0], [...runtime.slice(1), `${folder}/tests/${suite}.${extension}`], { env: { ...process.env, CROSS_ORIGIN_SERVER: server.url }, stdio: "inherit" });
	const [code] = await once(child, "exit");

	status = code ?? 1;
	if (status !== 0) break;
}

server.close();
process.exitCode = status;
