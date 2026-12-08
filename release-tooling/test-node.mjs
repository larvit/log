// Runs the Node suites from .tmp/test, which `npm run build-tests` fills.
import { once } from "node:events";
import { spawn } from "node:child_process";

import { startCrossOriginServer } from "../e2e-tests/cross-origin-server.mjs";

const server = await startCrossOriginServer();
let status = 0;

// Spawned, not run synchronously, so the server in this process answers while a suite runs.
for (const suite of ["tests/test.js", "tests/otel-adapter.test.js", "tests/bundle.test.js"]) {
	const child = spawn("node", [`.tmp/test/${suite}`], { env: { ...process.env, CROSS_ORIGIN_SERVER: server.url }, stdio: "inherit" });
	const [code] = await once(child, "exit");

	status = code ?? 1;
	if (status !== 0) break;
}

server.close();
process.exitCode = status;
