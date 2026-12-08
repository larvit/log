import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const IMAGE = "larvit-log-measure-queue-save";
const { devDependencies } = JSON.parse(readFileSync("package.json", "utf8"));
const run = args => execFileSync("docker", args, { stdio: "inherit" });

// The Playwright image ships the browsers of the playwright version the build installs.
run(["build", "-t", IMAGE, "--build-arg", `BASE_IMAGE=mcr.microsoft.com/playwright:v${devDependencies.playwright}-noble`, "."]);
run(["run", "--rm", "--init", "--ipc=host", "--memory", "4g", "--memory-swap", "4g", IMAGE, "node", "release-tooling/measure-queue-save.mjs"]);
