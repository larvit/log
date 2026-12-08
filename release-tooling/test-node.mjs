// Runs the Node suite, the OpenTelemetry adapter's suite and the bundle's from .tmp/test, which
// `npm run build-tests` fills.
import { execFileSync } from "node:child_process";

for (const suite of ["tests/test.js", "tests/otel-adapter.test.js", "tests/bundle.test.js"]) execFileSync("node", [`.tmp/test/${suite}`], { stdio: "inherit" });
