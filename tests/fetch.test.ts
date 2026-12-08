import { buildUrlFull } from "../credentials/url-full.ts";
import { callHeader, capture, clientSpan, exportedRecords, exportedSpans, fetchRecorder, nextTurn, response, stubFetch, testFetchTrace, waitFor } from "./test-doubles.ts";
import { capturedHeaders, fetchFailure, isStringOrUrl, pageHref, requestAttributes, responseAttributes, spanStatusCode } from "../tracing/fetch.ts";
import { formatTraceparent, generateSpanId, generateTraceId, Log, parseTraceparent, Queue, type TimerHandle } from "../index.ts";
import { isCredentialHeaderName } from "../credentials/header-names.ts";
import { STATUS_CODE_ERROR, STATUS_CODE_UNSET } from "../otlp/payloads.ts";
import test from "./tap.ts";

test("log.fetch traces a successful call and drops the query by default", async t => {
	const { calls, logFetch, trace } = testFetchTrace({ context: { "service.name": "svc", tenant: "acme" } });

	const res = await logFetch("https://api.test:8443/users?token=secret&q=hi", { method: "POST" });

	t.strictEqual(res.status, 200, "the underlying response is returned");

	// The outgoing request continues this log's trace under a fresh child span.
	const sent = parseTraceparent(callHeader(calls.find(call => call.path === "/users")!, "traceparent") ?? "");

	t.strictEqual(sent?.traceId, trace.span.traceId, "outgoing request continues this log's trace");
	t.notStrictEqual(sent?.spanId, trace.span.spanId, "a fresh child span id is propagated, not the calling span's");

	const span = clientSpan(calls);
	const attr = (key: string) => span.attributes.find((attribute: any) => attribute.key === key)?.value.stringValue;

	t.strictEqual(span.kind, 3, "client span kind");
	t.strictEqual(span.name, "POST", "named by its method alone, as HTTP semconv names a span with no url template");
	t.strictEqual(span.parentSpanId, trace.span.spanId, "span nests under the calling log span");
	t.strictEqual(span.spanId, sent?.spanId, "the propagated span id is the exported span");
	t.strictEqual(attr("http.request.method"), "POST", "method attribute");
	t.strictEqual(attr("url.full"), "https://api.test:8443/users", "url.full drops query and userinfo");
	t.strictEqual(attr("url.scheme"), "https", "scheme attribute");
	t.strictEqual(attr("server.address"), "api.test", "server.address attribute");
	t.strictEqual(attr("server.port"), "8443", "server.port attribute");
	t.strictEqual(attr("tenant"), "acme", "the log's context rides on the span");
	t.strictEqual(attr("http.response.status_code"), "200", "status_code attribute");
	t.end();
});

test("log.fetch sends a Request passed as init with its own method, body, signal and headers", async t => {
	const sent: Request[] = [];
	// What the platform's fetch(url, init) builds from its two arguments, whichever shape init has.
	const { logFetch, trace } = testFetchTrace({
		fetch: async (input, init) => {
			sent.push(new Request(input, init));

			return response() as unknown as Response;
		},
	});
	const controller = new AbortController();
	const makeRequest = () => new Request("https://api.test/x", { body: "payload", headers: { "x-keep": "kept" }, method: "POST", signal: controller.signal });
	// Firefox's Request constructor, like its own fetch(url, request), drops the body of a Request passed as init,
	// so the body to expect is whatever this platform's constructor keeps from an identical Request.
	const bodyKept = await new Request("https://api.test/x", makeRequest()).text();

	await logFetch("https://api.test/x", makeRequest());
	controller.abort();

	t.strictEqual(sent.length, 1, "one request is sent");
	t.strictEqual(sent[0].method, "POST", "the Request's method is kept");
	t.strictEqual(await sent[0].text(), bodyKept, "the Request's body is kept as the platform keeps it");
	t.strictEqual(sent[0].signal.aborted, true, "the Request's signal is kept");
	t.strictEqual(sent[0].headers.get("x-keep"), "kept", "the Request's headers are kept");
	t.strictEqual(sent[0].headers.get("traceparent")?.split("-")[1], trace.span.traceId, "the request continues the log's trace");
	t.end();
});

for (const key of [...["GoogleAccessId", "X-Amz-Credential", "X-Amz-Security-Token", "X-Amz-Signature", "X-Goog-Credential"], ...["access_token", "API_KEY", "apikey", "key", "Token", "access-token", "AccessToken", "api-key", "auth_token", "client_secret", "id_token", "password", "refresh_token", "Secret", "Subscription-Key", "authToken", "client-secret", "X_Amz_Signature", "apiKey", "x-api-key", "code", "id_token_hint", "auth", "old_password", "Passphrase", "consumer_id", "PrivateKeyId", "pwd", "X-Custom-Signed", "urn%3Asecret", "pword", "new_password2", "_code"]]) {
	test(`buildUrlFull with captureQuery records the value of a ${key} query key as REDACTED`, t => {
		t.strictEqual(buildUrlFull(new URL(`https://api.test/x?q=kept&${key}=v4lue`), true), `https://api.test/x?q=kept&${key}=REDACTED`, "the key is kept, its value redacted");
		t.end();
	});
}

// One url that tests every captureQuery rule at once. Each row below checks one rule against the span's url.full.
const CAPTURE_QUERY_URL = "https://api.test/fetch/https://myuser:pwpath@cb.test/x?q=hi&Signature=abc&Signature=def&next=https%3A%2F%2Fmyuser%3Ahunter2%40cb.test%2Fx&deep=https%253A%252F%252Fmyuser%253Apwdeep%2540cb.test%252Fx&X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAEXAMPLE%2F20260923%2Feu-north-1%2Fs3%2Faws4_request&X-Amz-Security-Token=FwoGZXIvYXdz&X-Amz-Signature=8b1c9f&X-Goog-Credential=svc%40proj.iam.gserviceaccount.com%2F20260923%2Fauto%2Fstorage%2Fgoog4_request&GoogleAccessId=svc%40proj.iam.gserviceaccount.com&access_token=ya29tok&API_KEY=k1api&apikey=k2api&key=k3api&Token=k4tok&access-token=v0cred&AccessToken=v1cred&api-key=v2cred&auth_token=v3cred&client_secret=v4cred&id_token=v5cred&password=v6cred&refresh_token=v7cred&Secret=v8cred&Subscription-Key=v9cred&authToken=w0cred&client-secret=w1cred&X_Amz_Signature=w2cred&apiKey=w3cred&x-api-key=u0cred&code=u1cred&id_token_hint=u2cred&auth=u3cred&old_password=u4cred&Passphrase=u5cred&consumer_id=u6cred&PrivateKeyId=u7cred&pwd=u8cred&X-Custom-Signed=u9cred&urn:secret=u10cred&pword=u11cred&new_password2=u14cred&_code=u12cred&https://u:pw47@h.test/x/token=u13cred&zipcode=kept2&X-Amz-SignedHeaders=host&keyword=kept&?kept=1&https://a@b=pw20@evil.test&https://dXNlcg==:pw21@evil.test&https://t.test/x?token=k5tok&then=https://t.test/y?sig=k6sig&n2=https://my+user:pw9@cb.test/x&n6=https%3A%2F%2Ft.test%2Fx%3Fnext2%3Dhttps%253A%252F%252Fu.test%252F%253Ftoken%253Dk10tok&https://t.test/x?next=https%3A%2F%2Fuser%3Ap%2523w40%40h.test%2F&https://t.test/y?next=https%3A%2F%2Fuser%3Ap%252Fw41%40h.test%2F&https%3A%2F%2Ft.test%2Fx%3Fnext%3Dhttps%253A%252F%252Fuser%253Apw42%2540h.test=%3C&https://user:pa=ss43@host&%20https://user:pa=ss44@host&h%09ttps://user:pa=ss45@host&%01https://user:pa=ss46@host&flow=1&redirect_uri=https%3A%2F%2Flocalhost%3A3000&scope=openid&login_hint=bob%40x.test&next2=myapp:///cb%3Faccess_token%3Dk20tok&q2=a:b&//u:pw50@h.test=v&//u:p=w51@h.test&//u:p=w52@h.test/x?n=//x:y@z&d10=db%20postgres://u:pw53%5Cw@h&d9=%25252525252525252525252541&https%3A%2F%2Fmyuser%3Ahunter2%40cb.test%2Fz";

for (const [rule, holds] of [
	["a url nested in the request path records REDACTED, and a non-sensitive query param is kept", urlFull => urlFull.startsWith("https://api.test/fetch/REDACTED?q=hi&")],
	["a repeated sensitive key keeps one redaction per occurrence", urlFull => urlFull.includes("Signature=REDACTED&Signature=REDACTED")],
	["neither sensitive value is leaked", urlFull => !urlFull.includes("abc") && !urlFull.includes("def")],
	["a query value parsing as a url with userinfo once decoded records REDACTED", urlFull => urlFull.includes("&next=REDACTED&")],
	["a url percent-encoded twice records REDACTED", urlFull => urlFull.includes("&deep=REDACTED&")],
	["a credentialed url written as a bare query key is redacted, its value with it", urlFull => urlFull.endsWith("&REDACTED=REDACTED")],
	["the nested password is not leaked", urlFull => !urlFull.includes("hunter2")],
	["a presigned url's non-credential params are kept", urlFull => urlFull.includes("X-Amz-Algorithm=AWS4-HMAC-SHA256")],
	["no presigned credential value is leaked", urlFull => !/AKIAEXAMPLE|FwoGZXIvYXdz|8b1c9f|gserviceaccount/.test(urlFull)],
	["no token value is leaked, nor the userinfo of a url key ending in a term, a spelling with `-` or `_` dropped or added included", urlFull => !/ya29tok|k1api|k2api|k3api|k4tok|[uvw]\d+cred|pw47/.test(urlFull)],
	["a key merely starting with a listed name is kept, and a key's leading ? with it", urlFull => urlFull.includes("keyword=kept&%3Fkept=1&")],
	["a key ending in an exact-only name, or holding a term short of its end, is kept", urlFull => urlFull.includes("&zipcode=kept2&X-Amz-SignedHeaders=host&")],
	["a url in a query key is read with its value: userinfo running across `=` or a listed key in it redacts both", urlFull => urlFull.includes("&REDACTED=REDACTED&REDACTED=REDACTED&REDACTED=REDACTED&then=") && !/pw2[01]|k5tok/.test(urlFull)],
	["a url nested in a query value has its listed key redacted", urlFull => urlFull.includes("&then=https%3A%2F%2Ft.test%2Fy%3Fsig%3DREDACTED&")],
	["userinfo holding a space is redacted", urlFull => urlFull.includes("&n2=REDACTED&")],
	["a url nested two deep has its listed key redacted", urlFull => urlFull.includes("&n6=https%3A%2F%2Ft.test%2Fx%3Fnext2%3Dhttps%253A%252F%252Fu.test%252F%253Ftoken%253DREDACTED&")],
	["a url in a query key is read alone too, where its value breaks the joined reading, and a key cut short by an = in its password is read with its value, whitespace or a control character the parser drops included", urlFull => urlFull.includes("&n6=https%3A%2F%2Ft.test%2Fx%3Fnext2%3Dhttps%253A%252F%252Fu.test%252F%253Ftoken%253DREDACTED&REDACTED=REDACTED&REDACTED=REDACTED&REDACTED=REDACTED&REDACTED=REDACTED&REDACTED=REDACTED&REDACTED=REDACTED&REDACTED=REDACTED&flow=1&") && !/w4[01]|pw42|ss4[3-6]/.test(urlFull)],
	["a url without a host has its listed key redacted, and a scheme alone leaves a value be", urlFull => urlFull.includes("&next2=myapp%3A%2F%2F%2Fcb%3Faccess_token%3DREDACTED&q2=a%3Ab&")],
	["userinfo in a key, or across its =, redacts both, and a value past eight encodings records REDACTED", urlFull => urlFull.includes("&q2=a%3Ab&REDACTED=REDACTED&REDACTED=REDACTED&REDACTED=REDACTED&d10=REDACTED&d9=REDACTED&") && !/pw5[0-3]/.test(urlFull)],
	["an encoded url in a value leaves the pairs after it alone", urlFull => urlFull.includes("&flow=1&redirect_uri=https%3A%2F%2Flocalhost%3A3000&scope=openid&login_hint=bob%40x.test&")],
] as [string, (urlFull: string) => boolean][]) {
	test(`log.fetch captureQuery: ${rule}`, async t => {
		const { calls, logFetch } = testFetchTrace({ captureQuery: true });

		await logFetch(CAPTURE_QUERY_URL);
		t.ok(holds(clientSpan(calls).attributes.find((attribute: any) => attribute.key === "url.full").value.stringValue), rule);
		t.end();
	});
}

test("log.fetch captureQuery reads a value up to eight encodings and eight nested urls deep", async t => {
	const { calls, logFetch } = testFetchTrace({ captureQuery: true });
	let encoded = "a/b";

	for (let i = 0; i < 8; i++) encoded = encodeURIComponent(encoded);

	const chain = (depth: number) => `${"https://h.test/?n=".repeat(depth - 1)}https://h.test/?q=1`;

	await logFetch(`https://api.test/x?v8=${encoded}&v9=${encodeURIComponent(encoded)}`);
	await logFetch(`https://api.test/x?n=${chain(8)}`);
	await logFetch(`https://api.test/x?n=${chain(9)}`);

	const urlFulls = exportedSpans(calls).filter(span => span.kind === 3).map(span => span.attributes.find((attribute: any) => attribute.key === "url.full").value.stringValue);

	t.strictEqual(urlFulls[0], `https://api.test/x?v8=${encoded}&v9=REDACTED`, "a value percent-encoded eight times is kept, and nine times records REDACTED");
	t.strictEqual(urlFulls[1], `https://api.test/x?n=${encodeURIComponent(chain(8))}`, "a url nested eight deep is kept, percent-encoded as a query value");
	t.ok(/%(?:25)*3DREDACTED$/.test(urlFulls[2]) && !urlFulls[2].includes("q%"), "the url nested ninth records REDACTED whole");
	t.end();
});

// Where a key opens userinfo, every pair from that key up to the last @ before a delimiter records
// REDACTED. Where a value opens a url, or a delimiter comes before the @, the pairs stay as written.
const redactedPairs = (count: number) => Array.from({ length: count }, () => "REDACTED=REDACTED").join("&");
const SPLIT_USERINFO_QUERIES: [string, string][] = [
	["a=1&//u:pw60&w@h.test&b=2", `a=1&${redactedPairs(2)}&b=2`],
	["//u:pw61&w@h.test/x&k=1", `${redactedPairs(2)}&k=1`],
	["//u:pw62@x&w@h.test&m=1", `${redactedPairs(2)}&m=1`],
	["//u:pw63&k=v&w%40h.test&m=1", `${redactedPairs(3)}&m=1`],
	["//u:pw64&w%2540h.test&m=1", `${redactedPairs(2)}&m=1`],
	["\\\\u:pw65&w@h.test&m=1", `${redactedPairs(2)}&m=1`],
	["x=1&//u:pw66@x&k=v&w@h.test", `x=1&${redactedPairs(3)}`],
	["//u:pw67&a/b&w@h.test", "%2F%2Fu%3Apw67=&a%2Fb=&w%40h.test="],
	["//u:pw68=/x&w@h.test", "%2F%2Fu%3Apw68=%2Fx&w%40h.test="],
	["//u:pw69&a/b//v:pw70&w@h.test&m=1", `%2F%2Fu%3Apw69=&${redactedPairs(2)}&m=1`],
	["//user:pw71=ss%2F%2Fx@h.test&m=1", `${redactedPairs(1)}&m=1`],
	["//u:pw72=a/b@c", "%2F%2Fu%3Apw72=a%2Fb%40c"],
	["//u:pw73&a?b&w@h.test", "%2F%2Fu%3Apw73=&a%3Fb=&w%40h.test="],
	["%252F%252Fu%253Apw74&w@h.test&m=1", `${redactedPairs(2)}&m=1`],
	["//u:pw75&q//v:pw76&w@h.test", `%2F%2Fu%3Apw75=&${redactedPairs(2)}`],
	[`//u:pw77&%${"25".repeat(10)}40&m=1`, `${redactedPairs(2)}&m=1`],
	[`%${"25".repeat(10)}41&w@h.test&m=1`, `${redactedPairs(2)}&m=1`],
	["//u:pw78@h.test/x=1&m=1", `${redactedPairs(1)}&m=1`],
	["//u:pw79&k=w@&m=1", `${redactedPairs(2)}&m=1`],
	["//u:pw80&/x@y&m=1", "%2F%2Fu%3Apw80=&%2Fx%40y=&m=1"],
	["e=//host&mail=a@b.test&%2F%2Fx/y&z=4", "e=%2F%2Fhost&mail=a%40b.test&%2F%2Fx%2Fy=&z=4"],
	// Raw, `+`, `%2F`, `%3F` and `%23` stay inside userinfo, which the form-decoded reading would end.
	["//u:pw81+x@h.test&m=1", `${redactedPairs(1)}&m=1`],
	["next=//my+user:pw82@cb.test/x&m=1", "next=REDACTED&m=1"],
	["//u:pw83&a%2Fb&w@h.test&m=1", `${redactedPairs(3)}&m=1`],
	["//u:pw84&a%3Fb&w@h.test&m=1", `${redactedPairs(3)}&m=1`],
	["//u:pw85&a%23b&w@h.test&m=1", `${redactedPairs(3)}&m=1`],
	// A consumer that decodes `%09`, `%0A` or `%0D` gets a tab, newline or carriage return, which a url parser drops.
	["//us%09er:pw86&w%40h.test&m=1", `${redactedPairs(2)}&m=1`],
	["//u:pw87&w%09x%40h.test&m=1", `${redactedPairs(2)}&m=1`],
	["//u:pw88&w%0Ax%40h.test&m=1", `${redactedPairs(2)}&m=1`],
	["\\\\us%0Der:pw89&w%40h.test&m=1", `${redactedPairs(2)}&m=1`],
	// A no-break space, or other whitespace a url parser keeps, doesn't end the userinfo. A plain space does.
	["//&u:p@host", redactedPairs(2)],
	["%5C%5C&u:p@host", redactedPairs(2)],
	["%2F%2Fu:p%C2%A0x&w@host", redactedPairs(2)],
	["%5C%5Cu:p%C2%A0x&w@host", redactedPairs(2)],
	["//u:p&x%C2%A0y%40h", redactedPairs(2)],
	["%2F%2Fhost&and%20mail%20a%40b", "%2F%2Fhost=&and+mail+a%40b="],
	["%2F%2Fh&a%23b%40c", "%2F%2Fh=&a%23b%40c="],
	["//b/c&x@y", "%2F%2Fb%2Fc=&x%40y="],
	["%5C%5Cb/c&x@y", "%5C%5Cb%2Fc=&x%40y="],
	["%5C%5Ca%5Cb&x@y", "%5C%5Ca%5Cb=&x%40y="],
	["a+b=c+d&q=1+2", "a+b=c+d&q=1+2"],
	// `%2540` is an `@` encoded twice, and `%C2%25A0` a no-break space with its second byte encoded twice.
	["next=//user:pw86%C2%25A0ss%2540host/x&m=1", "next=REDACTED&m=1"],
	["//u:p87+q&w%40h.test&m=1", `${redactedPairs(2)}&m=1`],
	["//u:pw88+x&w%2540h.test&m=1", `${redactedPairs(2)}&m=1`],
	["//my+user:pw89&x%40cb.test/x", redactedPairs(2)],
	["&//u:pw90+x@h.test&m=1", `${redactedPairs(1)}&m=1`],
	["a=1&&next=//my+user:pw91@cb.test/x&m=1", "a=1&next=REDACTED&m=1"],
	["//u:pw92+x=y&z@h.test&m=1", `${redactedPairs(2)}&m=1`],
	["//u:pw93=a%2Fb&w@h.test&m=1", `${redactedPairs(2)}&m=1`],
	["%252F%252Fuser%C2%25A0x:pw94&w%252540h.test&m=1", `${redactedPairs(2)}&m=1`],
];

for (const [query, expected] of SPLIT_USERINFO_QUERIES) {
	test(`buildUrlFull with captureQuery records ?${query} as ?${expected}`, t => {
		t.strictEqual(buildUrlFull(new URL(`https://api.test/x?${query}`), true), `https://api.test/x?${expected}`, "records the expected url");
		t.end();
	});
}

test("log.fetch captureQuery redacts a url key whose scheme holds a tab the parser drops", async t => {
	const { calls, logFetch } = testFetchTrace({ captureQuery: true });

	await logFetch("https://api.test/x?a=1&ht%09tps://h.test/p?code=pw90&b=2");

	const urlFull = clientSpan(calls).attributes.find((attribute: any) => attribute.key === "url.full").value.stringValue;

	t.strictEqual(urlFull, "https://api.test/x?a=1&REDACTED=REDACTED&b=2", "a key opening a url once its tab is dropped is redacted with its value");
	t.end();
});

test("log.fetch captureQuery redacts a listed key after a ? in a kept value's fragment", async t => {
	const { calls, logFetch } = testFetchTrace({ captureQuery: true });

	await logFetch("https://api.test/x?a=1&back=https%3A%2F%2Fh.test%2Fx%23a%3Ftoken%3Dpwfrag&b=2");

	const urlFull = clientSpan(calls).attributes.find((attribute: any) => attribute.key === "url.full").value.stringValue;

	t.strictEqual(urlFull, "https://api.test/x?a=1&back=REDACTED&b=2", "a url parsing whole with the key in its fragment records REDACTED");
	t.end();
});

test("log.fetch captureQuery redacts a listed key opening a kept value's fragment", async t => {
	const { calls, logFetch } = testFetchTrace({ captureQuery: true });

	await logFetch("https://api.test/x?a=1&back=https%3A%2F%2Fh.test%2Fcb%23access_token%3Dpwfrag2%26token_type%3Dbearer&b=2");

	const urlFull = clientSpan(calls).attributes.find((attribute: any) => attribute.key === "url.full").value.stringValue;

	t.strictEqual(urlFull, "https://api.test/x?a=1&back=REDACTED&b=2", "a url parsing whole with the key opening its fragment records REDACTED");
	t.end();
});

const NESTED_URL_PATHS: Record<string, string> = {
	"/a/https://u:pw1@cb.test/x": "/a/REDACTED",
	"/b/c/https%3A%2F%2Fu%3Apw2%40cb.test%2Fx": "/b/c/REDACTED",
	"/d/https%253A%252F%252Fu%253Apw3%2540cb.test": "/d/REDACTED",
	"/e/https:%5C%5Cu:pw4@cb.test": "/e/REDACTED",
	"/f/https%3A%2F%2Fs3.test%2Fk%3FX-Amz-Signature%3Dpw5%26X-Amz-Date%3D1": "/f/REDACTED",
	"/g/x:y/https://u:pw6@cb.test": "/g/REDACTED",
	"/h//u:pw7@cb.test/x": "/REDACTED",
	"/h2/%2F%2Fu:pw8@a.test/https:%2F%2Fv:pw9@cb.test": "/REDACTED",
	"/h3//tok_en:pw10@a.test/https:%2F%2Fv:pw11@cb.test": "/REDACTED",
	"/i/a:/a:/a:/a:/a:/a:/a:/a:/a:/x": "/i/a:/a:/a:/a:/a:/a:/a:/a:/REDACTED",
	"/j/%25252525252525252525252541": "/REDACTED",
	"/k/s3.test/k%3Fsig%3Dpw12": "/k/s3.test/REDACTED",
	"/l/s3.test/k%3FX-Amz-Date%3D1%26X-Amz-Signature%3Dpw13": "/l/s3.test/REDACTED",
	"/m/x=https:%2F%2Fcb.test%2Fx%3Fpassword%3Dpw14": "/m/REDACTED",
	"/n/x;https:%2F%2Fcb.test%2Fx%3Ftoken%3Dpw15": "/n/REDACTED",
	"/o/s3.test/k%253Fsig%253Dpw16": "/o/s3.test/REDACTED",
	"/p/k%3Fsig%3Dpw17/x%3Ftoken%3Dpw18": "/p/REDACTED",
	"/p2/a;token=pw62/https://u:pw63@cb.test/x": "/p2/REDACTED",
	"/p3/x%3Ftoken=pw64/https:%2F%2Fu:pw65@cb.test": "/p3/REDACTED",
	"/q/p%3F%20token%3Dpw60/x": "/q/REDACTED",
	"/q/p%3Fa%23token%3Dpw61/x": "/q/REDACTED",
	"/q/s3.test/k%3Fpage%3D2/token": "/q/s3.test/k%3Fpage%3D2/token",
	"/r/s3.test/k%3Fsi%09g%3Dpw19": "/r/s3.test/REDACTED",
	"/r2/https://s3.test/k%3Fsig%3Dpw20": "/r2/REDACTED",
	"/r3/https%3A%2F%2Fcb.test%2Fx%23access_token%3Dpw21": "/r3/REDACTED",
	"/registry/@larvit/log/users/bob@x.test/https://cb.test/x?q=1": "/registry/@larvit/log/users/bob@x.test/https://cb.test/x",
};

for (const [path, expected] of Object.entries(NESTED_URL_PATHS)) {
	test(`buildUrlFull records the path ${path} as ${expected}`, t => {
		t.strictEqual(buildUrlFull(new URL(`https://proxy.test${path}`), false), `https://proxy.test${expected}`, "records the expected path");
		t.end();
	});
}

test("log.fetch exports a url nested base64-encoded in the request path as written", async t => {
	const { calls, logFetch } = testFetchTrace();
	// base64url of https://s3.test/photo.jpg?sig=SECRET, as an image proxy takes it.
	const path = "/insecure/rs:fit:300/aHR0cHM6Ly9zMy50ZXN0L3Bob3RvLmpwZz9zaWc9U0VDUkVU";

	await logFetch(`https://proxy.test${path}`);

	const [span] = exportedSpans(calls).filter(exported => exported.kind === 3);

	t.strictEqual(span.attributes.find((attribute: any) => attribute.key === "url.full").value.stringValue, `https://proxy.test${path}`, "the path records as written");
	t.end();
});

// Each url below is long, deeply encoded or deeply nested. A redaction that rescans its input takes
// quadratic time on it, and tap's per-test timeout fails that test.
const deepPercent = `%${"25".repeat(16384)}41`;
const nestedSevenDeep = Array.from({ length: 7 }).reduce<string>(nested => `https://a/?${encodeURIComponent(nested)}=b`, `https://t/?x=${"a".repeat(40000)}`);

for (const query of ["?u=https://a/?".repeat(16384), "?https://a/?".repeat(16384), `?${nestedSevenDeep}`, `${"/a:".repeat(16384)}%3F`, `${deepPercent}/https:/${deepPercent}?q=${deepPercent}`, `?q=${"\\".repeat(32768)} x`, `?q=//${"\\".repeat(32768)} x`, `${"%5C".repeat(32768)}%20x`, `?//u:p${"&a@".repeat(16384)}`, `?//u:p=/${"&a@".repeat(16384)}`, `?${"//u:p&a@&".repeat(8192)}`]) {
	test(`log.fetch redacts and exports the long url https://proxy.test/${query.slice(0, 13)}…`, async t => {
		const { calls, logFetch } = testFetchTrace({ captureQuery: true, captureRequestHeaders: ["x-deep"] });

		await logFetch(`https://proxy.test/${query}`, { headers: { "x-deep": deepPercent } });
		t.strictEqual(exportedSpans(calls).filter(span => span.kind === 3).length, 1, "its span is exported");
		t.end();
	});
}

test("log.fetch leaves a non-http(s) URL untraced", async t => {
	const { calls, logFetch } = testFetchTrace({ captureQuery: true });

	await logFetch("myapp:user:hunter2@api.test/x");
	await logFetch("data:text/plain,secret-payload");

	const exported = JSON.stringify(calls.filter(call => call.path.startsWith("/v1/")));

	t.strictEqual(exportedSpans(calls).length, 0, "no client span is exported");
	t.ok(!exported.includes("hunter2"), "userinfo never reaches the collector");
	t.ok(!exported.includes("secret-payload"), "a data: payload never reaches the collector");

	const passed = calls.find(call => call.url.startsWith("myapp:"));

	t.strictEqual(passed?.url, "myapp:user:hunter2@api.test/x", "the input reaches fetch unchanged");
	t.strictEqual(callHeader(passed!, "traceparent"), null, "no trace context is propagated");
	t.end();
});

test("log.fetch keeps a url's credentials off the exported span", async t => {
	// The traced call reaches the runtime's own fetch, which refuses a url carrying credentials while
	// building the Request, so nothing leaves the machine.
	const { calls, logFetch } = testFetchTrace({ fetch: globalThis.fetch.bind(globalThis) });
	let rejection = "";

	await logFetch("http://myuser:hunter2@127.0.0.1:45231/x?access_token=s3cr3t").catch((err: Error) => { rejection = err.message; });

	const span = clientSpan(calls);
	const urlFull = span.attributes.find((attribute: any) => attribute.key === "url.full").value.stringValue;

	t.ok(!JSON.stringify(calls).includes("hunter2"), "the password reaches nothing the collector is sent");
	t.ok(!JSON.stringify(calls).includes("myuser"), "the username reaches nothing the collector is sent");
	t.ok(!JSON.stringify(calls).includes("s3cr3t"), "the access_token reaches nothing the collector is sent");
	t.strictEqual(urlFull, "http://127.0.0.1:45231/x", "url.full keeps the url without the userinfo");
	t.strictEqual(span.status.code, 2, "the span is ERROR");
	// Node, Chromium and Firefox quote the url in the rejection, WebKit doesn't, and the wording around it
	// differs, Firefox's span message also losing its tail. So the span holds the redacted url exactly when the
	// runtime quoted the credential.
	t.strictEqual(span.status.message.includes("http://REDACTED@127.0.0.1:45231/x?access_token=REDACTED"), rejection.includes("hunter2"), "the runtime's own message survives with the userinfo redacted");
	t.end();
});

test("log.fetch redacts its url in a runtime's rejection that parses as a url whole", async t => {
	const href = "https://myuser:hunter2@api.test/fetch/https:%2F%2Fcb.test%2Fy%3Ftoken%3Dnested1?token=s3cr3t";
	const { calls, logFetch } = testFetchTrace({}, path => {
		if (path.startsWith("/fetch/")) {
			// Firefox's wording, whose `Window.fetch:` prefix is a scheme.
			throw new TypeError(`Window.fetch: ${href} is an url with embedded credentials.`);
		}
	});

	await logFetch(href).catch(() => {});

	const exported = JSON.stringify(calls.filter(call => call.path.startsWith("/v1/")));

	t.ok(!exported.includes("hunter2") && !exported.includes("s3cr3t") && !exported.includes("nested1"), "neither the password nor a token, in the query or in a url nested in the path, reaches the collector");
	t.end();
});

test("log.fetch redacts a listed query key in a header value or kept query value that no url parser reads whole", async t => {
	const { calls, logFetch } = testFetchTrace({
		captureQuery: true,
		captureResponseHeaders: ["link", "location", "x-cursor", "x-enc", "x-keyword", "x-matrix", "x-nested", "x-plain", "x-semi", "x-tab"],
	}, path => path === "/h" ? response({ headers: new Headers({ link: "</next?page=2&access_token=hunter2>; rel=next", location: "/cb?token=hunter2", "x-cursor": "page=2&sig=hunter2", "x-enc": "cb%3Ftoken%3Dhunter2", "x-keyword": "/search?keyword=kept&q=a", "x-matrix": "/cdn/img;sig=hunter2", "x-nested": "/login?next=/cb?token=hunter2", "x-plain": "text/html; q=0.9", "x-semi": "/cdn/img;v;code=hunter2", "x-tab": "/cb?to\tken=hunter2" }) }) : undefined);

	await logFetch("https://api.test/h?src=%2F%2Fcdn.test%2Fk%3Fsig%3Dhunter2&via=cdn.test%2Fk%3Fx-amz-signature%3Dhunter2%26a%3Db&%2F%2Fcdn.test%2Fk%3Fsig%3Dhunter2&plain=cdn.test%2Fk%3Fpage%3D2&n=%2F%2Fcdn.test%2Fk%3Ftoken%3DREDACTED&v=%2Flogin%3Fnext%3D%2Fcb%3Ftoken%3Dhunter2&w=/cb?my%20token=hunter2");

	const span = clientSpan(calls);
	const attr = (key: string) => span.attributes.find((attribute: any) => attribute.key === key)?.value.stringValue;

	t.strictEqual(attr("http.response.header.location"), "REDACTED", "a relative url holding a listed key records REDACTED");
	t.strictEqual(attr("http.response.header.link"), "REDACTED", "so does a link header holding one in angle brackets");
	t.strictEqual(attr("http.response.header.x-cursor"), "REDACTED", "so does text holding one with no url around it");
	t.strictEqual(attr("http.response.header.x-enc"), "REDACTED", "and one percent-encoded");
	t.strictEqual(attr("http.response.header.x-nested"), "REDACTED", "and one after a ? in another pair's value");
	t.strictEqual(attr("http.response.header.x-tab"), "REDACTED", "and one with a tab the parser drops from a key");
	t.strictEqual(attr("http.response.header.x-matrix"), "REDACTED", "and one after a ; as a matrix parameter");
	t.strictEqual(attr("http.response.header.x-semi"), "REDACTED", "also behind another ; key");
	t.strictEqual(attr("http.response.header.x-keyword"), "/search?keyword=kept&q=a", "a key that no listed name ends is kept");
	t.strictEqual(attr("http.response.header.x-plain"), "text/html; q=0.9", "a value with no query is kept");

	const urlFull = attr("url.full") as string;

	t.ok(urlFull.includes("?src=REDACTED&via=REDACTED&REDACTED=REDACTED&plain=cdn.test%2Fk%3Fpage%3D2&"), "a kept query value or key holding a protocol-relative or scheme-less url with a listed key records REDACTED");
	t.ok(urlFull.includes("&n=%2F%2Fcdn.test%2Fk%3Ftoken%3DREDACTED&"), "a value whose listed key is already redacted is kept");
	t.ok(urlFull.includes("&v=REDACTED&"), "a listed key after a ? in another pair's value records REDACTED");
	t.ok(urlFull.endsWith("&w=REDACTED"), "so does one whose key holds a space");
	t.ok(!urlFull.includes("hunter2"), "no credential is exported in url.full");
	t.notOk(JSON.stringify(calls.filter(call => call.path.startsWith("/v1/"))).includes("hunter2"), "no credential reaches the collector");
	t.end();
});

test("log.fetch redacts userinfo holding a tab the parser drops, in a captured header value and the request path", async t => {
	const { calls, logFetch } = testFetchTrace({ captureResponseHeaders: ["x-tab", "x-tab2"] }, path => path === "/h" ? response({ headers: new Headers({ "x-tab": "retry https://admin:hun\tter2@db.test/x", "x-tab2": "db \\\\admin:hun\tter2@h" }) }) : undefined);

	await logFetch("https://api.test/h");
	await logFetch("https://api.test/p/%2F%2Fusr:pa%09ssw0rd@h.test/z");

	const spans = exportedSpans(calls).filter(span => span.kind === 3);
	const attr = (span: any, key: string) => span.attributes.find((attribute: any) => attribute.key === key)?.value.stringValue;

	t.strictEqual(attr(spans[0], "http.response.header.x-tab"), "REDACTED", "a captured header value holding a tab in a password is redacted");
	t.strictEqual(attr(spans[0], "http.response.header.x-tab2"), "REDACTED", "and one opened by a backslash pair");
	t.strictEqual(attr(spans[1], "url.full"), "https://api.test/REDACTED", "a path segment opening userinfo that holds a decoded tab records REDACTED from it on");
	t.end();
});

// A url parser keeps these in userinfo, so a status message redacts it; only a plain space ends it in text.
for (const character of ["\v", "\f", "\u00a0", "\u1680", "\u2000", "\u200a", "\u2028", "\u2029", "\u202f", "\u205f", "\u3000", "\ufeff"]) {
	test(`userinfo holding U+${character.charCodeAt(0).toString(16).padStart(4, "0")} is redacted in a status message`, async t => {
		const { calls, fetch } = fetchRecorder();

		await new Log({ otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318" }), stderr: () => {} }).end({ error: new Error(`retry https://us${character}er:pw${character}hunter2@db.test/x and \\\\us${character}er:pw${character}hunter2@h and https:\\/pw${character}hunter2@h`) });

		t.deepEqual(exportedSpans(calls)[0].status, { code: 2, message: "retry https://REDACTED@db.test/x and \\\\REDACTED@h and https:\\/REDACTED@h" }, "after //, \\\\ and \\/");
		t.end();
	});
}

// A url parser keeps these in a query value.
for (const character of ["\v", "\f", "\u00a0", "\u1680", "\u2000", "\u200a", "\u2028", "\u2029", "\u202f", "\u205f", "\u3000", "\ufeff"]) {
	test(`a listed key's value holding U+${character.charCodeAt(0).toString(16).padStart(4, "0")} is redacted whole in a status message`, async t => {
		const { calls, fetch } = fetchRecorder();

		await new Log({ otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318" }), stderr: () => {} }).end({ error: new Error(`request to https://h.test/x?token=ab${character}cd&page=2 failed`) });

		t.deepEqual(exportedSpans(calls)[0].status, { code: 2, message: "request to https://h.test/x?token=REDACTED&page=2 failed" });
		t.end();
	});
}

test("a plain space still ends userinfo in a status message", async t => {
	const { calls, fetch } = fetchRecorder();

	await new Log({ otlpQueue: new Queue({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318" }), stderr: () => {} }).end({ error: new Error("see //host and mail a@b, see \\\\host and mail a@b") });

	t.deepEqual(exportedSpans(calls)[0].status, { code: 2, message: "see //host and mail a@b, see \\\\host and mail a@b" });
	t.end();
});

test("a Log's captureQuery reaches the url.full of its log.fetch span", async t => {
	const { calls, fetch } = fetchRecorder();
	const log = new Log({ captureQuery: true, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", stderr: () => {} });

	await log.fetch("https://api.test/x?q=hi");
	await log.end();

	const span = clientSpan(calls);

	t.strictEqual(span.attributes.find((attribute: any) => attribute.key === "url.full")?.value.stringValue, "https://api.test/x?q=hi");
	t.end();
});

test("log.fetch redacts userinfo holding a no-break space in a captured header value", async t => {
	const { calls, logFetch } = testFetchTrace({ captureResponseHeaders: ["x-nbsp", "x-nbsp2"] }, path => path === "/h" ? response({ headers: new Headers({ "x-nbsp": "retry https://admin:hun\u00a0ter2@db.test/x", "x-nbsp2": "db \\\\admin:hun\u00a0ter2@h" }) }) : undefined);

	await logFetch("https://api.test/h");

	const span = exportedSpans(calls).find(exported => exported.kind === 3);
	const attr = (key: string) => span.attributes.find((attribute: any) => attribute.key === key)?.value.stringValue;

	t.strictEqual(attr("http.response.header.x-nbsp"), "REDACTED", "after //");
	t.strictEqual(attr("http.response.header.x-nbsp2"), "REDACTED", "and after a backslash pair");
	t.end();
});

test("log.fetch captures allow-listed request and response headers only, never a credential", async t => {
	const { calls, logFetch } = testFetchTrace({
		captureRequestHeaders: ["Authorization", "cookie", "referer", "x-amz-security-token", "X-Api-Key", "x-keyboard", "x-password", "x-req"],
		captureResponseHeaders: ["link", "location", "set-cookie", "x-app", "x-callback", "x-db", "x-db2", "x-deep", "x-frag", "x-frag2", "x-next", "x-opaque", "x-resp", "x-slash"],
	}, path => path === "/h" ? response({ headers: new Headers({ link: "<https://user:pwlink@cdn.test>; rel=preconnect", location: "https://idp.test/authorize?redirect_uri=https%3A%2F%2Fmyuser%3Ahunter2%40cb.test%2Fx&state=a%b", "set-cookie": "sid=hunter2", "x-app": "myapp:///cb?access_token=hunter2", "x-callback": "https%3A%2F%2F%C5ke%3Apwenc%40cb.test%2Fx", "x-db": "db=postgres://u:pw\\db@h", "x-db2": "see <https:/\\u:pwmix1@h>; rel=x", "x-deep": "https%253A%252F%252Fu%253Apwdeep%2540h.test", "x-frag": "https://h.test/x#a?token=pwfrag", "x-frag2": "https://h.test/cb#access_token=pwfrag2&token_type=bearer", "x-next": "https://api.test/page?token=hunter2", "x-opaque": "http:u:pwopaque@h.test/x", "x-resp": "rv", "x-secret": "nope", "x-slash": "https:/u:pwslash@h.test/x" }) }) : undefined);

	await logFetch("https://api.test/h", { headers: { authorization: "Bearer hunter2", cookie: "sid=hunter2", referer: "https://myuser:hunter2@cb.test/x", "x-amz-security-token": "hunter2", "x-api-key": "hunter2", "x-keyboard": "dvorak", "x-other": "ignored", "x-password": "kept", "x-req": "MyBot/1.0 (+https://mybot.test; ops@mybot.test)" } });

	const span = clientSpan(calls);
	const attr = (key: string) => span.attributes.find((attribute: any) => attribute.key === key)?.value.stringValue;

	t.strictEqual(attr("http.request.header.x-req"), "MyBot/1.0 (+https://mybot.test; ops@mybot.test)", "allow-listed request header captured, a host then an address past a space included");
	t.strictEqual(attr("http.request.header.x-other"), undefined, "non-listed request header not captured");
	t.strictEqual(attr("http.request.header.authorization"), "REDACTED", "an allow-listed credential header records its presence, not its value");
	t.strictEqual(attr("http.request.header.x-api-key"), "REDACTED", "a header named by Elastic APM's sanitize_field_names records REDACTED, *key");
	t.strictEqual(attr("http.request.header.x-amz-security-token"), "REDACTED", "and *token*");
	t.strictEqual(attr("http.request.header.x-keyboard"), "dvorak", "a name holding key but not ending in it is exported as written");
	t.strictEqual(attr("http.request.header.x-password"), "kept", "and so is one holding password but not being it");
	t.strictEqual(attr("http.request.header.cookie"), "REDACTED", "cookie, the spec's optional addition, records REDACTED");
	t.strictEqual(attr("http.request.header.referer"), "REDACTED", "a captured header value holding url userinfo is redacted whole");
	t.strictEqual(attr("http.response.header.x-resp"), "rv", "allow-listed response header captured");
	t.strictEqual(attr("http.response.header.x-secret"), undefined, "non-listed response header not captured");
	t.strictEqual(attr("http.response.header.location"), "REDACTED", "a url in a header whose query value holds userinfo is redacted whole");
	t.strictEqual(attr("http.response.header.x-app"), "REDACTED", "so is one without a host holding a listed key");
	t.strictEqual(attr("http.response.header.x-next"), "REDACTED", "so is one with a listed query key");
	t.strictEqual(attr("http.response.header.link"), "REDACTED", "a url with userinfo among other text in a header is redacted whole");
	t.strictEqual(attr("http.response.header.x-callback"), "REDACTED", "so is a percent-encoded one");
	t.strictEqual(attr("http.response.header.x-deep"), "REDACTED", "and one percent-encoded twice");
	t.strictEqual(attr("http.response.header.x-db"), "REDACTED", "and one whose password holds a backslash");
	t.strictEqual(attr("http.response.header.x-db2"), "REDACTED", "and one opened by a mixed /\\");
	t.strictEqual(attr("http.response.header.x-frag"), "REDACTED", "and one with a listed key after a ? in its fragment");
	t.strictEqual(attr("http.response.header.x-frag2"), "REDACTED", "and one with a listed key opening its fragment");
	t.strictEqual(attr("http.response.header.x-opaque"), "REDACTED", "and one with a single colon, http:u:pw@host");
	t.strictEqual(attr("http.response.header.x-slash"), "REDACTED", "and one with a single slash, https:/u:pw@host");
	t.strictEqual(attr("http.response.header.set-cookie"), "REDACTED", "an allow-listed set-cookie records its presence, not its value");
	t.ok(!JSON.stringify(calls.filter(call => call.path.startsWith("/v1/"))).includes("hunter2"), "no credential reaches the collector");
	t.end();
});

test("log.fetch marks error spans for 4xx and for network failures, propagating each outcome", async t => {
	const down = Object.assign(new Error("down"), { code: "ECONNREFUSED" });
	const { calls, logFetch } = testFetchTrace({}, path => {
		if (path === "/missing") return response({ status: 404 });
		if (path === "/boom") throw down;
		if (path === "/abort") throw new DOMException("aborted", "AbortError");
		if (path === "/bare") throw "bare";
		if (path.startsWith("/a/")) throw new Error("fetch failed: https://api.test/a/https:%2F%2Fu:hunter3%40z/b");

		return undefined;
	});

	// A 4xx is a returned response, not an exception.
	const res = await logFetch("https://api.test/missing");

	t.strictEqual(res.status, 404, "a 4xx response is still returned");

	// A network failure re-throws unchanged.
	let thrown: unknown;

	try {
		await logFetch("https://api.test/boom");
	} catch (err) {
		thrown = err;
	}
	t.strictEqual(thrown, down, "the underlying network error propagates to the caller, as the same object");

	await logFetch("https://api.test/abort").catch(() => {});
	await logFetch("https://api.test/bare").catch(() => {});
	await logFetch("https://api.test/a/https:%2F%2Fu:hunter3%40z/b").catch(() => {});

	const spans = exportedSpans(calls);
	const attr = (span: any, key: string) => span.attributes.find((attribute: any) => attribute.key === key)?.value.stringValue;
	const span404 = spans.find(span => attr(span, "http.response.status_code") === "404")!;
	const spanBoom = spans.find(span => attr(span, "error.type") === "ECONNREFUSED")!;

	t.deepEqual(span404.status, { code: 2 }, "the 4xx span is ERROR without a status message");
	t.deepEqual(spanBoom.status, { code: 2, message: "down" }, "the network-failure span is ERROR with the error message");
	t.strictEqual(attr(spanBoom, "error.type"), "ECONNREFUSED", "error.type captured from the error code");
	t.ok(spans.some(span => attr(span, "error.type") === "20"), "a numeric code (DOMException) is kept, as v2.3.0 documented");
	t.ok(spans.some(span => attr(span, "error.type") === "fetch_error"), "error.type is \"fetch_error\" when there is neither code nor name");
	t.ok(spans.some(span => span.status.message === "fetch failed: https://api.test/a/REDACTED"), "the url the runtime quotes back is redacted as the known url, its path's nested userinfo included");
	t.end();
});

test("log.fetch sends the Log's tracestate beside the traceparent it sets", async t => {
	const { calls, fetch } = fetchRecorder();
	const incoming = formatTraceparent(generateTraceId(), generateSpanId());
	const joined = new Log({ fetch, stderr: () => {}, stdout: () => {}, traceparent: incoming, tracestate: "congo=t61rcWkgMzE" });
	const header = (path: string, name: string) => callHeader(calls.find(call => call.path === path)!, name);

	await joined.fetch("https://api.test/joined");
	await new Log({ parentLog: joined }).fetch("https://api.test/child");
	await joined.fetch("https://api.test/own-state", { headers: { tracestate: "rojo=1" } });
	await joined.fetch("https://api.test/own-parent", { headers: { traceparent: incoming } });
	await new Log({ fetch, stderr: () => {}, stdout: () => {} }).fetch("https://api.test/fresh");

	t.strictEqual(header("/joined", "tracestate"), "congo=t61rcWkgMzE", "the Log's tracestate is sent");
	t.strictEqual(header("/child", "tracestate"), "congo=t61rcWkgMzE", "a child sends its parent's");
	t.strictEqual(header("/own-state", "tracestate"), "rojo=1", "the caller's tracestate is not overwritten");
	t.strictEqual(header("/own-parent", "tracestate"), null, "beside the caller's own traceparent none is sent");
	t.strictEqual(header("/fresh", "tracestate"), null, "a Log without one sends no header");
	t.end();
});

test("log.fetch keeps a caller-supplied traceparent", async t => {
	const { calls, logFetch } = testFetchTrace();
	const supplied = formatTraceparent(generateTraceId(), generateSpanId());

	await logFetch("https://api.test/x", { headers: { traceparent: supplied } });

	t.strictEqual(callHeader(calls.find(call => call.path === "/x")!, "traceparent"), supplied, "the caller's traceparent is not overwritten");
	t.end();
});

test("await log.end() drains a fire-and-forget log.fetch span, and its rejection still goes unhandled", async t => {
	const { calls, fetch } = fetchRecorder(path => {
		if (path === "/fail") throw new TypeError("network down");

		return undefined;
	});
	const log = new Log({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", stderr: () => {} });
	const unhandled: unknown[] = [];
	const onNode = (reason: unknown) => { unhandled.push(reason); };
	const onBrowser = (event: PromiseRejectionEvent) => { event.preventDefault(); unhandled.push(event.reason); };
	const nodeProcess = typeof process === "undefined" ? undefined : process;

	nodeProcess?.on("unhandledRejection", onNode);
	globalThis.addEventListener?.("unhandledrejection", onBrowser);

	log.fetch("https://api.test/bg"); // deliberately NOT awaited
	log.fetch("https://api.test/fail"); // deliberately NOT awaited

	await log.end();
	await waitFor(() => unhandled.length > 0);
	nodeProcess?.off("unhandledRejection", onNode);
	globalThis.removeEventListener?.("unhandledrejection", onBrowser);

	// The span must be delivered by the time end() resolves, else a short-lived process would exit first.
	t.strictEqual(exportedSpans(calls).find(span => span.kind === 3 && span.status.code !== 2)?.name, "GET", "the client span was exported before end() resolved");
	t.strictEqual(unhandled.length, 1, "a rejection nobody awaited reaches the runtime, as plain fetch's would");
	t.end();
});

test("await log.flush() waits for a fire-and-forget log.fetch still in flight, and delivers its span", async t => {
	let released = false;
	let flushed = false;
	const { calls, fetch } = fetchRecorder(async () => {
		await waitFor(() => released);

		return undefined;
	});
	const log = new Log({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", stderr: () => {} });

	void log.fetch("https://api.test/slow"); // deliberately NOT awaited
	const flushing = log.flush().then(() => { flushed = true; });

	await nextTurn();
	t.notOk(flushed, "flush() waits while the request is in flight");
	released = true;
	await flushing;
	t.strictEqual(exportedSpans(calls).find(span => span.kind === 3)?.name, "GET", "and resolves once the client span is delivered");
	t.end();
});

for (const [input, expected, name] of [
	["https://api.test/x", true, "a string"],
	[new URL("https://api.test/x"), true, "a URL"],
	[{ href: "https://api.test/x" }, true, "an object holding a string href"],
	[{ href: 5 }, false, "an object whose href is no string"],
	[{ url: "https://api.test/x" }, false, "a Request-like object holding a url, not an href"],
	[null, false, "null"],
	[5, false, "a number"],
] as const) {
	test(`log.fetch traces ${name}: ${expected}`, t => {
		t.strictEqual(isStringOrUrl(input), expected, name);
		t.end();
	});
}

for (const [scope, expected, name] of [
	[{ location: { href: "https://app.test/page" } }, "https://app.test/page", "a page's location"],
	[{}, undefined, "no location"],
	[{ location: { href: 5 } }, undefined, "a location whose href is not a string"],
	[Object.defineProperty({}, "location", { get: () => { throw new Error("blocked"); } }), undefined, "a location getter that throws"],
] as const) {
	test(`pageHref reads ${name}`, t => {
		t.strictEqual(pageHref(scope), expected, name);
		t.end();
	});
}

test("log.fetch skips an invalid name in captureRequestHeaders or captureResponseHeaders and warns once per stderr", async t => {
	const { calls, fetch } = fetchRecorder(path => path === "/x" ? response({ headers: new Headers({ "x-resp": "rv" }) }) : undefined);
	const { log, stderr } = capture({ captureRequestHeaders: ["X-Api-Key: hunter2", "x-req"], captureResponseHeaders: ["x-resp", "bad\nname"], fetch, format: "json", otlpHttpBaseURI: "http://127.0.0.1:4318" });

	t.strictEqual((await log.fetch("https://api.test/x", { headers: { "x-req": "rq" } })).status, 200, "call 1 resolves with the platform's response");
	t.strictEqual((await log.fetch("https://api.test/x", { headers: { "x-req": "rq" } })).status, 200, "call 2 resolves with the platform's response");

	await log.end();

	const span = clientSpan(calls);
	const attr = (key: string) => span.attributes.find((attribute: any) => attribute.key === key)?.value.stringValue;

	t.deepEqual([attr("http.request.header.x-req"), attr("http.response.header.x-resp"), span.status.code], ["rq", "rv", 0], "the valid names are captured and the span is no error");
	t.deepEqual(stderr.map(line => [JSON.parse(line).logLevel, JSON.parse(line).msg]), [
		["warn", "@larvit/log: captureRequestHeaders[0] is not a valid header name, so log.fetch skips it"],
		["warn", "@larvit/log: captureResponseHeaders[1] is not a valid header name, so log.fetch skips it"],
	], "each invalid name warns once per stderr, by index, never echoing it");
	t.end();
});

test("log.fetch skips a captureResponseHeaders name that is no string, with its warning", async t => {
	const { fetch } = fetchRecorder();

	const untyped = capture({ captureResponseHeaders: [null as unknown as string], fetch });

	t.strictEqual((await untyped.log.fetch("https://api.test/x")).status, 200, "a name that is no string is skipped too");
	t.strictEqual(untyped.stderr.length, 1, "with its warning");
	t.end();
});

test("a stderr that throws on log.fetch's header-name warning never changes the result", async t => {
	const { fetch } = fetchRecorder();

	const broken = new Log({ captureRequestHeaders: ["bad name"], fetch, stderr: () => { throw new Error("stderr closed"); } });

	t.strictEqual((await broken.fetch("https://api.test/x")).status, 200, "a stderr that throws on the warning never changes the result");
	t.end();
});

test("log.fetch with an invalid header rejects but never hangs end()", async t => {
	const { calls, fetch } = fetchRecorder();
	const log = new Log({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", stderr: () => {} });

	let threw = false;

	try {
		// An invalid header name makes `new Headers()` throw during setup, before the request goes out.
		await log.fetch("https://api.test/x", { headers: { "bad header name": "v" } });
	} catch {
		threw = true;
	}

	// Must resolve, not hang — the tracked promise has to settle even when setup throws.
	await log.end();

	t.ok(threw, "the setup error propagates to the caller");
	t.strictEqual(clientSpan(calls).status.code, 2, "an error span is still exported for the failed call");
	t.end();
});

test("log.fetch keeps the log's context and the url on the error span of a request whose method it can't upper-case", async t => {
	const { calls, logFetch } = testFetchTrace({ context: { tenant: "acme" } });

	await logFetch("https://api.test:8443/x", { method: 5 as unknown as string }).catch(() => {});

	const span = clientSpan(calls);
	const attr = (key: string) => span.attributes.find((attribute: any) => attribute.key === key)?.value.stringValue;

	t.strictEqual(attr("tenant"), "acme", "the context rides on the span");
	t.strictEqual(attr("server.address"), "api.test", "the host rides on the span");
	t.strictEqual(attr("server.port"), "8443", "the explicit port rides on the span");
	t.strictEqual(attr("url.full"), "https://api.test:8443/x", "the url rides on the span");
	t.strictEqual(attr("url.scheme"), "https", "the scheme rides on the span");
	t.strictEqual(attr("http.request.method"), undefined, "no method is recorded");
	t.strictEqual(span.status.code, 2, "the span is an error");
	t.strictEqual(span.name, "HTTP", "a method it can't read names the span HTTP");
	t.end();
});

test("log.fetch names the span of a request with an empty method HTTP", async t => {
	const { calls, logFetch } = testFetchTrace();

	await logFetch("https://api.test/x", { method: "" }).catch(() => {});

	t.strictEqual(clientSpan(calls).name, "HTTP", "an empty method names the span HTTP");
	t.end();
});

test("log.fetch traces a call on a runtime with no Request", async t => {
	const { calls, logFetch } = testFetchTrace();
	const original = Object.getOwnPropertyDescriptor(globalThis, "Request")!;

	Reflect.set(globalThis, "Request", undefined);

	try {
		await logFetch("https://api.test/x", { headers: { "x-keep": "kept" } });
	} finally {
		Object.defineProperty(globalThis, "Request", original);
	}

	t.strictEqual(callHeader(calls.find(call => call.path === "/x")!, "x-keep"), "kept", "the call goes out with its headers");
	t.strictEqual(clientSpan(calls).kind, 3, "its client span is exported");
	t.end();
});

// The platform's timers, for a test clock that replaces only now().
const platformTimers = { clearTimeout: (timer?: TimerHandle) => clearTimeout(timer), setTimeout: (callback: () => void, delayMs: number) => setTimeout(callback, delayMs) };

test("a clock whose now() is fractional keeps the fraction on a log.fetch span", async t => {
	const { calls, fetch } = fetchRecorder();
	const fractional = new Log({ clock: { ...platformTimers, now: () => 1758150000000.3 }, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", stderr: () => {}, stdout: () => {} });

	fractional.info("record");
	await fractional.fetch("https://api.test/x");
	await fractional.end();
	t.ok(clientSpan(calls).startTimeUnixNano.startsWith("1758150000000300"), "a fraction of a millisecond is kept");
	t.deepEqual(exportedRecords(calls), ["record"], "and the record is exported");
	t.end();
});

test("a clock whose now() throws never changes a log.fetch result or hangs end()", async t => {
	let broken = false;
	const { calls: ended, fetch } = fetchRecorder(path => {
		if (path === "/closes") broken = true;

		return undefined;
	});
	const brokenNow = () => {
		if (broken) throw new Error("clock broke");

		return Date.now();
	};
	const throwing = new Log({ clock: { ...platformTimers, now: brokenNow }, fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", stderr: () => {}, stdout: () => {} });

	throwing.info("before");
	t.strictEqual((await throwing.fetch("https://api.test/closes")).status, 200, "a now() throwing as the span closes leaves the platform's response");
	t.strictEqual((await throwing.fetch("https://api.test/opens")).status, 200, "and one throwing as it opens still sends the request");

	t.strictEqual(await throwing.end().then(() => "resolved", () => "rejected"), "rejected", "end() rejects on the clock, never hangs");
	t.deepEqual(exportedRecords(ended), ["before"], "and still delivers what was queued");
	t.end();
});

test("log.fetch throws when the log is already ended", async t => {
	const log = new Log({ stderr: () => {} });

	await log.end();
	t.throws(() => log.fetch("https://api.test/x"), "fetch on an ended log throws, like the log methods");
	t.end();
});

test("log.fetch reads the platform's fetch at the call, so one installed after the Log was made sends the request", async t => {
	const log = new Log({ stderr: () => {} });
	const { calls } = stubFetch();

	await log.fetch("https://api.test/x");
	t.deepEqual(calls.map(call => call.url), ["https://api.test/x"], "the fetch in place at the call sent it");
	await log.end();
	t.end();
});

test("log.fetch calls a handed fetch with no this, since a browser's fetch throws when called as a method of anything but the window", async t => {
	const receivers: unknown[] = [];

	function fetch(this: unknown) {
		receivers.push(this);

		return Promise.resolve(response() as unknown as Response);
	}
	const log = new Log({ fetch, stderr: () => {} });

	await log.fetch("https://api.test/x");
	t.deepEqual(receivers, [undefined], "this is undefined, not the conf that holds the function");
	t.end();
});

test("log.fetch works without OTLP, still injecting a traceparent", async t => {
	const { calls, fetch } = fetchRecorder();
	const log = new Log({ fetch, stderr: () => {} });

	const res = await log.fetch("https://api.test/x");

	await log.end();

	t.strictEqual(res.status, 200, "fetch still returns the response");
	t.ok(calls.every(call => call.path !== "/v1/traces"), "no span is exported when OTLP is not configured");
	t.ok(callHeader(calls.find(call => call.path === "/x")!, "traceparent"), "traceparent is still injected for downstream continuation");
	t.end();
});

test("isCredentialHeaderName tells a credential header from any other, read from its own module", t => {
	t.strictEqual(isCredentialHeaderName("Authorization"), true, "Authorization is a credential header");
	t.strictEqual(isCredentialHeaderName("Content-Type"), false, "Content-Type is not");
	t.end();
});

test("requestAttributes drops the query and keeps the port and scheme", t => {
	const attributes = requestAttributes(testFetchTrace().trace, new URL("https://api.test:8443/users?token=secret"));

	t.deepEqual(attributes, {
		"server.address": "api.test",
		"server.port": 8443,
		"url.full": "https://api.test:8443/users",
		"url.scheme": "https",
	}, "no token, no query, and no method, which log.fetch adds once it reads one");
	t.end();
});

test("capturedHeaders captures a named request header and redacts a credential one", t => {
	const headers = new Headers({ Authorization: "Bearer abc", "X-Request-Id": "r1" });
	const attributes = capturedHeaders(testFetchTrace({ captureRequestHeaders: ["X-Request-Id", "Authorization"] }).trace, "captureRequestHeaders", headers);

	t.strictEqual(attributes["http.request.header.x-request-id"], "r1", "the plain header is captured");
	t.strictEqual(attributes["http.request.header.authorization"], "REDACTED", "the credential is not");
	t.end();
});

test("capturedHeaders warns of a header name it can't read, by position and not by name", t => {
	const { trace, warnings } = testFetchTrace({ captureRequestHeaders: ["bad name: value"] });

	capturedHeaders(trace, "captureRequestHeaders", new Headers());
	t.deepEqual(warnings, ["@larvit/log: captureRequestHeaders[0] is not a valid header name, so log.fetch skips it"], "the index stands in for the name");
	t.end();
});

test("responseAttributes records the status and a captured response header", t => {
	const res = new Response(null, { headers: { "X-Trace": "t1" }, status: 503 });

	t.deepEqual(responseAttributes(testFetchTrace({ captureResponseHeaders: ["X-Trace"] }).trace, res), { "http.response.header.x-trace": "t1", "http.response.status_code": 503 }, "status and header");
	t.end();
});

test("spanStatusCode leaves a 399 status unset", t => {
	t.strictEqual(spanStatusCode(399), STATUS_CODE_UNSET, "not an error");
	t.end();
});

test("spanStatusCode marks a 400 status as an error", t => {
	t.strictEqual(spanStatusCode(400), STATUS_CODE_ERROR, "an error");
	t.end();
});

test("fetchFailure names the error by its code, else its name, else fetch_error", t => {
	const url = new URL("https://api.test/");
	const named = Object.assign(new TypeError("x"), { code: "ECONNREFUSED" });

	t.strictEqual(fetchFailure(named, url).errorType, "ECONNREFUSED", "code first");
	t.strictEqual(fetchFailure(new TypeError("x"), url).errorType, "TypeError", "then name");
	t.strictEqual(fetchFailure("boom", url).errorType, "fetch_error", "then the fallback");
	t.end();
});

test("log.fetch: a pending request's span goes to the queue the Log had when the request started", async t => {
	const first = fetchRecorder();
	const second = fetchRecorder();
	let release = () => {};
	const held = new Promise<void>(resolve => { release = resolve; });

	const { fetch } = fetchRecorder(async () => {
		await held;

		return response();
	});

	const firstQueue = new Queue({ fetch: first.fetch, otlpHttpBaseURI: "http://127.0.0.1:4318" });
	const secondQueue = new Queue({ fetch: second.fetch, otlpHttpBaseURI: "http://127.0.0.1:4319" });
	const log = new Log({ fetch, otlpQueue: firstQueue, stderr: () => {}, stdout: () => {} });
	const pending = log.fetch("https://api.test/x");

	log.conf.otlpQueue = secondQueue;
	release();
	await pending;
	await firstQueue.flush();
	await secondQueue.flush();

	t.deepEqual(exportedSpans(first.calls).map(span => span.name), ["GET"], "the queue set at the call takes the span, as in 2.6.1");
	t.deepEqual(exportedSpans(second.calls), [], "and a queue written to log.conf.otlpQueue while it was pending takes none");
	t.end();
});

test("a Log handed a fetch sends log.fetch, its span and the default queue through it, and a child and a clone keep it", async t => {
	const { calls, fetch } = fetchRecorder();
	const globalFetch = globalThis.fetch;
	let globalCalls = 0;

	globalThis.fetch = () => {
		globalCalls++;

		return Promise.reject(new Error("the global fetch"));
	};

	try {
		const log = new Log({ fetch, otlpHttpBaseURI: "http://127.0.0.1:4318", stderr: () => {} });

		await log.fetch("https://api.test/a");
		await log.clone().fetch("https://api.test/b");
		await new Log({ parentLog: log, stderr: () => {} }).fetch("https://api.test/c");
		await log.end();
	} finally {
		globalThis.fetch = globalFetch;
	}

	t.deepEqual(calls.filter(call => call.url.startsWith("https://api.test/")).map(call => call.url), ["https://api.test/a", "https://api.test/b", "https://api.test/c"], "log.fetch of the Log, its clone and its child go through the handed fetch");
	t.ok(calls.some(call => call.path === "/v1/traces"), "the queue the otlp* shorthand builds sends through it too");
	t.strictEqual(globalCalls, 0, "the global fetch is never called");
	t.end();
});

test("log.fetch hands a Request, which its signature does not take, to the platform untraced and whole", async t => {
	const seen: { init: RequestInit | undefined, input: unknown }[] = [];
	const { calls, logFetch } = testFetchTrace({
		fetch: async (input, init) => {
			seen.push({ init, input });

			return response() as unknown as Response;
		},
	});
	const request = new Request("https://api.test/x", { body: "payload", method: "POST" });
	const init = { headers: { "x-keep": "kept" } };

	await logFetch(request as unknown as string, init);
	t.strictEqual(seen[0].input, request, "the platform gets the Request itself, with its own method, body and url");
	t.strictEqual(seen[0].init, init, "and the init as given, with no traceparent injected");
	t.deepEqual(calls, [], "no span is exported");
	t.end();
});
