// KB is read as 1000 bytes, the stricter of its two readings, so a pass holds under either.
const UNITS = new Map([["KB", 1000], ["MiB", 1024 * 1024], ["ns", 1], ["µs", 1000]]);

// Judges each figure against the budget README → Footprint states for it, the one place a budget's
// number lives. Only the section's first paragraph counts: a later one states a budget that
// `npm run measure-queue-save` measures. A figure is in bytes or nanoseconds, and `words` are the README's words after its
// budget's number and unit. Every budget the section states must have a figure, so a budget added
// to the README without a measurement fails too.
export function judge(readme, figures) {
	const start = readme.indexOf("## Footprint");
	const [, budgets] = readme.slice(start, readme.indexOf("\n## ", start + 1)).split("\n\n");
	const section = budgets.replace(/\s+/g, " ");
	const unjudged = [...section.matchAll(/≤([\d.]+) (\S+) /g)].map(({ 0: text, 1: amount, 2: unit, index }) => ({ after: section.slice(index + text.length), amount, text, unit }));
	const lines = [];
	let failed = false;

	for (const { figure, words } of figures) {
		const budget = unjudged.find(({ after }) => after.startsWith(words));

		if (!budget) {
			lines.push(`FAIL README → Footprint states no budget "≤<number> <unit> ${words}"`);
			failed = true;
			continue;
		}

		unjudged.splice(unjudged.indexOf(budget), 1);
		const inUnit = figure / UNITS.get(budget.unit);
		const pass = inUnit <= Number(budget.amount);

		lines.push(`${pass ? "ok  " : "FAIL"} ${budget.text}${words}: ${inUnit.toFixed(2)} ${budget.unit}`);
		failed ||= !pass;
	}

	for (const { text } of unjudged) {
		lines.push(`FAIL README → Footprint states "${text}…", which this check doesn't measure`);
		failed = true;
	}

	return { failed, lines };
}
