import { cpus } from "node:os";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";

import { chromium } from "playwright";

const RATES = [1, 10];
const SAVES_PER_RATE = 21;

execFileSync("npm", ["run", "build"], { stdio: "inherit" });

const indexJs = await readFile("index.js");
const server = createServer((req, res) => {
	if (req.url === "/index.js") {
		res.writeHead(200, { "content-type": "text/javascript" });
		res.end(indexJs);
	} else {
		res.writeHead(200, { "content-type": "text/html" });
		res.end("<!doctype html>");
	}
});

await new Promise(ready => server.listen(0, "127.0.0.1", ready));

const browser = await chromium.launch();
const page = await browser.newPage();

await page.goto(`http://127.0.0.1:${server.address().port}/`);

// A send that never settles keeps every entry queued. The entries are sized so a full queue holds
// about 1 MiB, near the 1.1 MiB README → Audience states.
const full = await page.evaluate(async () => {
	const { Log, otlpTransport } = await import("/index.js");
	let saved = { key: "", value: "" };
	const storage = {
		getItem: key => localStorage.getItem(key),
		removeItem: key => localStorage.removeItem(key),
		setItem: (key, value) => {
			saved = { key, value };
			localStorage.setItem(key, value);
		},
	};
	const log = new Log({
		context: { "service.name": "checkout-app" },
		transports: [otlpTransport({ baseUrl: "http://127.0.0.1:9", batchDelayMs: 3_600_000, fetch: () => new Promise(() => {}), storage })],
	});

	for (let i = 0; i < 1100; i++) {
		log.info(`GET /api/orders/${i} answered 200`, {
			durationMs: i % 300,
			"http.route": "/api/orders/:id",
			orderId: crypto.randomUUID(),
			"user_agent.original": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
			userId: `user-${i}`,
		});
	}

	await new Promise(settled => setTimeout(settled, 1000));
	globalThis.saved = { key: saved.key, payloads: JSON.parse(saved.value) };

	return { chars: saved.value.length, items: globalThis.saved.payloads.length };
});

const cdp = await page.context().newCDPSession(page);

console.log(`CPU: ${cpus()[0].model}`);
console.log(`Full queue: ${full.items} items, ${(full.chars / (2 ** 20)).toFixed(2)} Mi characters`);

for (const rate of RATES) {
	await cdp.send("Emulation.setCPUThrottlingRate", { rate });

	const sorted = await page.evaluate(saves => {
		const durations = [];

		for (let i = 0; i < saves; i++) {
			const start = performance.now();

			// Overwrites the full queue its last save stored, as each save does.
			localStorage.setItem(globalThis.saved.key, JSON.stringify(globalThis.saved.payloads));
			durations.push(performance.now() - start);
		}

		return durations.sort((left, right) => left - right);
	}, SAVES_PER_RATE);

	console.log(`${rate}x slowdown: median ${sorted[sorted.length >> 1].toFixed(1)} ms, max ${sorted[sorted.length - 1].toFixed(1)} ms over ${SAVES_PER_RATE} saves`);
}

await browser.close();
server.close();
