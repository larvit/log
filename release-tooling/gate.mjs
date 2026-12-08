// `npm test`, and CI's one job: installs and builds once, on the Node image the Dockerfile pins, then
// runs lint, the suite on every Node version, the suite in three browsers and the collector tests
// against that one build. TESTED_BUILD_DIR names a folder that receives the package's files from
// it after a green run: push.yaml uploads that folder and publish.yaml publishes it.
// Needs Docker and Node on the host.
import { cpSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";

// The Dockerfile's Node version builds, and runs the suite first. Renovate bumps each patch version.
const OLDER_NODE_IMAGES = ["node:18.20.8-bookworm-slim", "node:20.20.2-bookworm-slim", "node:22.23.5-bookworm-slim", "node:24.23.0-bookworm-slim"];
const PACKAGE_FILES = ["index.js", "index.js.map", "otel.js", "otel.js.map", "types"];
const LIMITS = ["--memory", "4g", "--memory-swap", "4g"];
// Named per process, so a run in another checkout has an image, a container and a volume of its own.
const NAME = `larvit-log-gate-${process.pid}`;
// The built /app, as a volume every later container mounts read-only.
const BUILT_APP = ["--volume", `${NAME}:/app:ro`, "--workdir", "/app"];

const { devDependencies } = JSON.parse(readFileSync("package.json", "utf8"));
// This image ships the browsers of the playwright version the build installed.
const PLAYWRIGHT_IMAGE = `mcr.microsoft.com/playwright:v${devDependencies.playwright}-noble`;

function stage(name, tool, args) {
	console.log(`\n=== ${name} ===`);
	execFileSync(tool, args, { stdio: "inherit" });
}

function removeWhatThisRunMade() {
	for (const args of [["rm", "--force", NAME], ["volume", "rm", "--force", NAME], ["rmi", "--force", NAME]]) {
		try {
			execFileSync("docker", args, { stdio: "ignore" });
		} catch {
			// Not made yet.
		}
	}
}

process.on("exit", removeWhatThisRunMade);
// A kill becomes an exit, so the handler above runs on every way out.
for (const [signal, code] of [["SIGHUP", 129], ["SIGINT", 130], ["SIGTERM", 143]]) process.on(signal, () => process.exit(code));

try {
	stage("Install", "docker", ["build", "--tag", NAME, "."]);
	// An empty volume mounted on /app starts as a copy of the image's /app, and keeps what the build writes there.
	stage("Lint, build, and the suite on the Dockerfile's Node", "docker", ["run", "--name", NAME, ...LIMITS, "--volume", `${NAME}:/app`, NAME, "sh", "-c", "npm run lint && npm run ci"]);
	for (const image of OLDER_NODE_IMAGES) {
		stage(`The suite on ${image}`, "docker", ["run", "--rm", ...LIMITS, ...BUILT_APP, image, "node", "release-tooling/test-node.mjs"]);
	}
	// pwuser is the image's unprivileged user: Chromium's sandbox refuses root.
	stage("The suite in Chromium, Firefox and WebKit", "docker", ["run", "--rm", "--init", "--ipc=host", "--user", "pwuser", ...LIMITS, ...BUILT_APP, PLAYWRIGHT_IMAGE, "node", "e2e-tests/run-browser-tests.mjs"]);

	const tested = process.env.TESTED_BUILD_DIR || ".tmp/tested-build";

	mkdirSync(tested, { recursive: true });
	// `docker cp` merges into a folder that exists, so clear the types an earlier run left.
	rmSync(`${tested}/types`, { force: true, recursive: true });
	for (const file of PACKAGE_FILES) execFileSync("docker", ["cp", `${NAME}:/app/${file}`, `${tested}/`], { stdio: "inherit" });
	// The collector tests run on the host, where they start the collector, and import ./index.js.
	cpSync(`${tested}/index.js`, "index.js");
	stage("Export to a real OpenTelemetry Collector", "node", ["e2e-tests/run-otlp-tests.mjs"]);
} catch (err) {
	// A stage that ran and failed has printed why.
	if (typeof err.status !== "number") console.error(err);
	process.exit(err.status || 1);
}
