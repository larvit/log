import assert from "node:assert/strict";
import { test } from "node:test";

import { judge } from "./footprint-budgets.mjs";

const readme = `## Footprint

Budgets: ≤10 KB gzipped, ≤50 ns for
a call below \`logLevel\`, ≤1.5 MiB for a full queue.

A save takes ≤200 ms, which another tool measures.

## Exports

≤1 KB elsewhere.
`;

const within = [
	{ figure: 10_000, words: "gzipped" },
	{ figure: 50, words: "for a call below `logLevel`" },
	{ figure: 1.5 * 1024 * 1024, words: "for a full queue" },
];

// The paragraph after the budgets states ≤200 ms, which the figures leave out and so must not fail.
test("a figure at its budget passes, a budget wrapped across lines included", () => {
	assert.deepEqual(judge(readme, within), {
		failed: false,
		lines: ["ok   ≤10 KB gzipped: 10.00 KB", "ok   ≤50 ns for a call below `logLevel`: 50.00 ns", "ok   ≤1.5 MiB for a full queue: 1.50 MiB"],
	});
});

test("a KB is 1000 bytes, so 10001 bytes breaks ≤10 KB", () => {
	assert.equal(judge(readme, [{ figure: 10_001, words: "gzipped" }, ...within.slice(1)]).lines[0], "FAIL ≤10 KB gzipped: 10.00 KB");
});

test("one figure over its budget fails the check, though the figures after it pass", () => {
	assert.equal(judge(readme, [{ figure: 51, words: "for a call below `logLevel`" }, ...within.filter(({ words }) => !words.startsWith("for a call"))]).failed, true);
});

test("a figure for a budget the README doesn't state fails", () => {
	assert.deepEqual(judge(readme, [...within, { figure: 1, words: "per instance" }]), {
		failed: true,
		lines: [
			"ok   ≤10 KB gzipped: 10.00 KB",
			"ok   ≤50 ns for a call below `logLevel`: 50.00 ns",
			"ok   ≤1.5 MiB for a full queue: 1.50 MiB",
			"FAIL README → Footprint states no budget \"≤<number> <unit> per instance\"",
		],
	});
});

test("a budget the README states without a figure fails", () => {
	assert.deepEqual(judge(readme, within.slice(1)), {
		failed: true,
		lines: [
			"ok   ≤50 ns for a call below `logLevel`: 50.00 ns",
			"ok   ≤1.5 MiB for a full queue: 1.50 MiB",
			"FAIL README → Footprint states \"≤10 KB …\", which this check doesn't measure",
		],
	});
});

test("a budget in a unit the check doesn't know fails as unmeasured", () => {
	assert.deepEqual(judge(readme.replace("full queue.", "full queue, ≤5 ms to save one."), within).lines.at(-1), "FAIL README → Footprint states \"≤5 ms …\", which this check doesn't measure");
});

test("a budget stated twice fails the copy no figure measured", () => {
	assert.deepEqual(judge(readme.replace("full queue.", "full queue, ≤1 KB gzipped."), within).lines.at(-1), "FAIL README → Footprint states \"≤1 KB …\", which this check doesn't measure");
});
