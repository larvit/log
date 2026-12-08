// Its CORS answers allow only what README.md says a server must: `Content-Type` on the OTLP paths,
// and `traceparent` on /echo. So a request header the README doesn't name makes a browser refuse the request.

import { createServer } from "node:http";

const ALLOWED_HEADERS = { "/echo": "traceparent", "/v1/logs": "content-type", "/v1/traces": "content-type" };

export async function startCrossOriginServer() {
	let received = [];
	// What /hold left unanswered, until a GET /release answers it.
	let held = [];

	const server = createServer(async (req, res) => {
		const path = (req.url ?? "/").split("?")[0];
		const chunks = [];

		for await (const chunk of req) chunks.push(chunk);

		const body = Buffer.concat(chunks);

		// Echo the page's origin: a collector set up as README.md says allows that origin alone.
		res.setHeader("access-control-allow-origin", req.headers.origin ?? "*");

		if (req.method === "OPTIONS" && path in ALLOWED_HEADERS) {
			res.writeHead(204, { "access-control-allow-headers": ALLOWED_HEADERS[path], "access-control-allow-methods": "GET, POST" });
			res.end();

			return;
		}

		if (req.method === "GET" && path === "/received") {
			res.writeHead(200, { "content-type": "application/json" });
			res.end(JSON.stringify(received));
			received = [];

			return;
		}

		if (req.method === "GET" && path === "/release") {
			for (const heldRes of held) {
				heldRes.writeHead(200);
				heldRes.end();
			}

			held = [];
			res.writeHead(204);
			res.end();

			return;
		}

		if (path === "/hold") {
			held.push(res);

			return;
		}

		received.push({
			body: req.headers["content-type"] === "application/json" ? body.toString("utf8") : undefined,
			bytes: body.length,
			contentType: req.headers["content-type"],
			method: req.method,
			path,
			traceparent: req.headers.traceparent,
		});

		if (path === "/v1/logs" || path === "/v1/traces") {
			res.writeHead(200, { "content-type": "application/json" });
			res.end("{\"partialSuccess\":{}}");

			return;
		}

		res.writeHead(path === "/echo" ? 200 : 404);
		res.end();
	});

	await new Promise(ready => server.listen(0, "127.0.0.1", ready));

	return { close: () => server.close(), url: `http://127.0.0.1:${server.address().port}` };
}
