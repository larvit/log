// `npm test`, and CI's one job. Needs Docker and Node on the host.
import { cpSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

// Renovate bumps each image within its major.
const NEWEST_NODE_IMAGE = "node:26.14.0-bookworm-slim";
const OLDER_NODE_IMAGES = ["node:18.20.8-bookworm-slim", "node:20.20.2-bookworm-slim", "node:22.23.5-bookworm-slim", "node:24.23.0-bookworm-slim"];
// Each runs the same compiled suite as the older Node images, on its own runtime. Renovate bumps each image within its major.
const BUN_IMAGE = "oven/bun:1.4.5-debian";
const DENO_IMAGE = "denoland/deno:debian-2.9.9";
const PACKAGE_FILES = ["index.js", "index.js.map", "otel.js", "otel.js.map", "types"];
const LIMITS = ["--memory", "4g", "--memory-swap", "4g"];
// Named per run, so it shares no image, container or volume with a run beside it, or with one killed before it.
const NAME = `larvit-log-gate-${randomUUID()}`;
// Each later suite runs in a container of this name, one at a time, so a kill can remove it.
const STAGE = `${NAME}-stage`;
const COLLECTOR = process.env.OTLP_CONTAINER || `${NAME}-otlp`;
const BUILT_APP = ["--volume", `${NAME}:/app:ro`, "--workdir", "/app"];

const { devDependencies } = JSON.parse(readFileSync("package.json", "utf8"));
// This image ships the browsers of the playwright version the build installed.
const PLAYWRIGHT_IMAGE = `mcr.microsoft.com/playwright:v${devDependencies.playwright}-noble`;

const REMOVE_CONTAINERS = ["rm", "--force", NAME, STAGE, COLLECTOR];

// Settles with the exit code of the first signal that stops the run.
const stopped = new Promise(resolve => {
	for (const [signal, code] of [["SIGHUP", 129], ["SIGINT", 130], ["SIGTERM", 143]]) process.on(signal, () => resolve(code));
});

function removeWhatThisRunMade(...commands) {
	for (const args of commands) {
		try {
			execFileSync("docker", args, { stdio: "ignore" });
		} catch {
			// Not made yet.
		}
	}
}

function groupRuns(pid) {
	try {
		process.kill(-pid, 0);

		return true;
	} catch {
		return false;
	}
}

// A `docker run` killed while it makes its container leaves that container behind. So a stage that is
// a `docker run` is not killed: removing its container ends it. A stage has ended once no process of
// its group runs: the collector tests run docker themselves, and may still be making a container.
async function stop(child) {
	if (child.spawnargs[1] !== "run") child.kill();
	while (groupRuns(child.pid)) {
		removeWhatThisRunMade(REMOVE_CONTAINERS);
		await sleep(500);
	}
}

async function stage(name, tool, args, env) {
	console.log(`\n=== ${name} ===`);
	// A process group of its own keeps Ctrl-C from the stage, so that only `stop` ends it early.
	const child = spawn(tool, args, { detached: true, env: { ...process.env, ...env }, stdio: "inherit" });
	const exited = once(child, "exit");
	const signalCode = await Promise.race([stopped, exited.then(() => 0)]);

	if (signalCode) {
		await stop(child);
		process.exit(signalCode);
	}

	const [status] = await exited;

	// The stage has printed why it failed.
	if (status !== 0) process.exit(status || 1);
}

process.on("exit", () => {
	removeWhatThisRunMade(REMOVE_CONTAINERS, ["volume", "rm", "--force", NAME], ["rmi", "--force", NAME]);
	// A stopped collector stage leaves what the collector received, in a folder named after its container.
	rmSync(`.tmp/otlp/${COLLECTOR}`, { force: true, recursive: true });
});

await stage("Install", "docker", ["build", "--build-arg", `BASE_IMAGE=${NEWEST_NODE_IMAGE}`, "--tag", NAME, "."]);
// An empty volume mounted on /app starts as a copy of the image's /app, and keeps what the build writes there.
await stage(`Lint, build, and the suite from the source on ${NEWEST_NODE_IMAGE}`, "docker", ["run", "--name", NAME, ...LIMITS, "--volume", `${NAME}:/app`, NAME, "sh", "-c", "npm run lint && npm run ci"]);
for (const image of OLDER_NODE_IMAGES) {
	await stage(`The suite on ${image}`, "docker", ["run", "--rm", "--name", STAGE, ...LIMITS, ...BUILT_APP, image, "node", "release-tooling/test-node.mjs"]);
}
await stage(`The suite on ${BUN_IMAGE}`, "docker", ["run", "--rm", "--name", STAGE, ...LIMITS, ...BUILT_APP, BUN_IMAGE, "bun", "release-tooling/test-node.mjs"]);
await stage(`The suite on ${DENO_IMAGE}`, "docker", ["run", "--rm", "--name", STAGE, ...LIMITS, ...BUILT_APP, DENO_IMAGE, "deno", "run", "--allow-all", "release-tooling/test-node.mjs"]);
// Reads the budgets in README → Footprint, and fails where the build breaks one.
await stage(`The footprint budgets on ${NEWEST_NODE_IMAGE}`, "docker", ["run", "--rm", "--name", STAGE, ...LIMITS, ...BUILT_APP, NEWEST_NODE_IMAGE, "npm", "run", "test-footprint"]);
// pwuser is the image's unprivileged user: Chromium's sandbox refuses root.
await stage("The suite in Chromium, Firefox and WebKit", "docker", ["run", "--rm", "--name", STAGE, "--init", "--ipc=host", "--user", "pwuser", ...LIMITS, ...BUILT_APP, PLAYWRIGHT_IMAGE, "node", "e2e-tests/run-browser-tests.mjs"]);

// push.yaml uploads this folder, and publish.yaml publishes the upload.
const tested = process.env.TESTED_BUILD_DIR || ".tmp/tested-build";

mkdirSync(tested, { recursive: true });
// `docker cp` merges into a folder that exists, so clear the types an earlier run left.
rmSync(`${tested}/types`, { force: true, recursive: true });
for (const file of PACKAGE_FILES) execFileSync("docker", ["cp", `${NAME}:/app/${file}`, `${tested}/`], { stdio: "inherit" });
// The collector tests run on the host, where they start the collector, and import ./index.js.
cpSync(`${tested}/index.js`, "index.js");
await stage("Export to a real OpenTelemetry Collector", "node", ["e2e-tests/run-otlp-tests.mjs"], { OTLP_CONTAINER: COLLECTOR });
