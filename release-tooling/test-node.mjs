// Runs the Node suite, the OpenTelemetry adapter's suite and the source-map test from .tmp/test,
// which `npm run build-tests` fills.
import { execFileSync } from "node:child_process";

for (const suite of ["tests/test.js", "tests/otel-adapter.test.js", "tests/source-map.test.js"]) execFileSync("node", [`.tmp/test/${suite}`], { stdio: "inherit" });
