# Changelog

## Unreleased

A `Log` now sends to a list of transports you choose, and you can write your own. The options the
list replaces are deprecated and keep working until 3.0.0. A string `format` other than `"text"` or
`"json"` now warns, and the entry a formatter takes has a new name, `LogEntry`. A second entry
point, `@larvit/log/otel`, exports the spans that OpenTelemetry's instrumentation packages record.
A `Log` also warns once on `stderr` when 3.0.0 will turn its text colour off, will need a `spanName`
it lacks, or will nest under a `traceparent` it ignores today. Only `### Action needed` asks for a
change in your code, now or before 3.0.0.

### Action needed

- **Build a new `Queue` to change its endpoint, protocol or store, since `queue.conf` now throws on
  a write to one.** A write to `acceptPlainHttpCredentials`, `otlpHttpBaseURI` or `otlpProtocol`
  changed what `queue.conf` read back but not what the queue sent with. A write to `key` or `storage`
  made the queue save where it had never loaded from. Each is now read-only, and a write to one
  throws a `TypeError` in strict-mode code, such as a module. README → Queue exports says how to
  retire the old queue.
- **Pass `1` where you passed `0` for a `Queue`'s `batchDelayMs` or `retryDelayMs`.** A zero, negative or `NaN` `batchDelayMs`, `maxBatchBytes`, `maxItems` or `retryDelayMs` now warns once and uses the default. A `0` for a delay, which sent or retried at once, now waits 1000 ms. The warning goes to the queue's `report`, or to the `Log`'s `stderr` for a queue it built.
- **Name the span of a `Log` with an OTLP queue before 3.0.0 throws without `spanName`.** The `Log` warns once now. It fires on a `Log` given `otlpQueue`, and on a child or clone of one with `otlpHttpBaseURI` or `otlpQueue`.
- **Move `colors`, `format`, `printTraceInfo` and `stdout` to `consoleTransport`, and the `otlp*`
  options to `otlpTransport`, before 3.0.0 removes them.** They work as before on a `Log` with no
  `transports`, and write no warning. `otlpHttpBaseURI`, `otlpAdditionalHeaders` and `otlpProtocol`
  become `baseUrl`, `headers` and `protocol`, and `otlpTransport` takes what `new Queue()` took. Two
  things change when you move: pass your `stderr` to `consoleTransport` too, since the `Log`'s then
  takes only this library's warnings, and expect export failure reports on `otlpTransport`'s
  `report`, `console.error` by default, where the `otlp*` options sent them to the `Log`'s `stderr`.
  README → Transports → Deprecated options lists each option.
- **Keep your own copy of an OTLP credential you read out of `queue.conf` or `log.conf`, before
  3.0.0 stops handing one back.** `queue.conf` hands back the endpoint's `user:pass@` and each
  `otlpAdditionalHeaders` header as you passed them. So does `log.conf` on a `Log` using the
  deprecated `otlp*` options, or a child or clone of one. From 3.0.0 neither hands back the
  `user:pass@` or a credential header, as README → Queue exports defines one. A library handed a
  `LogInt` needs no credential to export: a child, `new Log({ parentLog })`, sends through the
  consumer's queue or transports.
- **Import `LogEntry`, and stop using `EntryFormatterConf`, which 3.0.0 removes.** Both name the same
  type, so switching now changes nothing at runtime and leaves nothing to do in 3.0.0.
- **Match both values of `log.fetch`'s `error.type` until every sender runs 3.0.0.** 3.0.0 records
  a string `code`, else `name`, else `"_OTHER"`, as `end({ error })` does. An abort then records
  `"AbortError"` instead of `"20"`, a timeout `"TimeoutError"` instead of `"23"`, and an error with
  no `code` or `name` `"_OTHER"` instead of `"fetch_error"`. See README → `log.fetch` in depth.
- **Group `log.fetch` spans by `server.address` and `server.port` where you grouped them by a span
  name holding the host.** A `log.fetch` span is now named by its method alone, `GET` where it was
  `GET api.example.com:8443`, as the OpenTelemetry HTTP semantic conventions name a client span with
  no url template. An empty method, or one `log.fetch` can't upper-case, such as a number, names it
  `HTTP`. See README → `log.fetch` in depth.
- **Before 3.0.0, find a `log.fetch` method in `http.request.method_original` too, and tell a thrown
  error by its missing `http.response.status_code`.** From 3.0.0 a method the HTTP semantic
  conventions don't know, such as `PURGE`, records `_OTHER` in `http.request.method`, keeps the
  method in `http.request.method_original`, and names the span `HTTP`. A 4xx or 5xx response then
  records its status code as `error.type`, such as `"404"`, so a query on `error.type` alone finds
  those responses beside thrown errors.
- **Make an `OtlpQueue` of your own accept a metrics payload before 3.0.0.** `OtlpPayload`, what
  `enqueue` receives, gains a third payload holding `resourceMetrics`. A queue that forwards
  payloads can pass it on unchanged; one that branches on the payload needs a `default` branch. See
  README → Queue exports.
- **Choose your text colour before 3.0.0 turns it off.** A `Log` warns once per `stderr` sink where it, or a `consoleTransport` in its `transports`, leaves `colors` unset with a format other than `"json"`. It warns only where neither `NO_COLOR` nor `FORCE_COLOR` is set and stdout is no TTY or there is none, as in a browser. To decide now, pass `consoleTransport({ colors })` in `transports`, or set `NO_COLOR` or `FORCE_COLOR`.
- **Match `telemetry.sdk.language` on `nodejs` or `webjs`, where you matched `ecmascript`.** The
  exported resource now carries the OpenTelemetry semantic conventions' value: `nodejs` on Node, Bun
  and Deno 2, and `webjs` in a browser or React Native.
- **Pass `traceparent` or `parentLog`, not both, before 3.0.0 nests the `Log` under `traceparent`.**
  Today a well-formed `traceparent` is ignored beside `parentLog`, and such a `Log` now warns once
  per `stderr` sink. From 3.0.0 it nests under `traceparent` and still inherits `parentLog`'s
  options. To join the incoming trace now, call `clone({ traceparent })` on the parent in place of
  `parentLog`, as README → Join an incoming trace shows; to keep the parent's span, leave
  `traceparent` out.
- **Pass `report: console.error` to keep the export queue's failure lines as errors after 3.0.0.**
  From 3.0.0 an `otlpTransport`'s or a `Queue`'s `report` defaults to `console.warn`, since a failed
  export leaves the app working. See README → Queue exports, the `report` row.

### Everything else

- **Queues that share a `storage` key, as two tabs of one web app do, no longer send each other's
  stored items twice or overwrite each other's backlog.** Each queue now writes only its own items
  beside the others', and a queue that starts takes over what is stored, so a queue still running
  drops those items. A batch in flight at that moment can still arrive twice, and so can an item
  stored by a tab on a version before 2.7.0. A save now reads the key before it writes.
  README → Queue exports has the details.
- **Bun and Deno are tested in CI.** Every push now runs the suite on Bun 1 and Deno 2, beside Node
  18 to 26 and Chromium, Firefox and WebKit.
- **A `Log` hands on the W3C `tracestate` it is given.** Pass the incoming header as the new
  `tracestate` option beside `traceparent`: children inherit it, `log.fetch` sends it,
  `@larvit/log/otel` puts it in the span context, and the new `log.traceHeaders()` returns
  `{ traceparent }`, with `tracestate` where the trace has one, for a client that is not `fetch`.
  A member that breaks W3C's rules is left out, as is each past the 32nd or past 512 characters.
- **Sample new traces by ratio with `traceSampleRatio`.** A number from `0` to `1`: a `Log` that
  starts a trace exports its spans for about that share of traces, decided from the trace id. An
  unsampled trace passes `00` on and still exports every log entry. An incoming `traceparent`'s flag
  and a parent's decision win over the ratio, children and clones inherit it, and a value outside
  the range throws.
- **Group by `service.version` and `deployment.environment.name` in Grafana.** A context's
  `service.version`, `service.namespace`, `service.instance.id`, `deployment.environment.name` and
  `deployment.environment` keys now go on the exported resource too, and stay on each record and
  span. See README → Group logs into a trace.
- **Send to any set of destinations with `transports`.**
  `new Log({ transports: [consoleTransport({ format: "json" }), otlpTransport({ baseUrl })] })`
  lists every destination, and an object with `entry(entry)`, `span(span)` or `flush()` is a
  transport of your own, such as one for Sentry or a test spy. Each transport is handed its own copy
  of an entry and of a span, the span with millisecond times and its kind and status as words. See
  README → Transports.
- **Export the spans OpenTelemetry's instrumentation packages record, such as pg or Prisma queries,
  through a `Log`.** `logTracerProvider()` and `runWithLog(reqLog, next)`, both from the new entry
  point `@larvit/log/otel`, nest each span under the request's `Log` and send it to that `Log`'s
  transports, with no OpenTelemetry SDK. It needs `@opentelemetry/api` and a context manager, and
  an app that doesn't import it doesn't load anything new. A credential in an attribute, the span's
  name or its status message records `REDACTED`, as in a `log.fetch` span, and each value is
  exported as a string like every attribute this library sends. See README → Export
  what OpenTelemetry instrumentation records.
- **Send OTLP with a `fetch` of your own.** `otlpTransport({ baseUrl, fetch })` exports through the
  `fetch` you pass, such as `expo/fetch` or one that pins TLS, and no longer needs the global one.
- **Get a warning, once per `stderr` sink, for a `format` string other than `"text"` or `"json"`.**
  `new Log({ format: process.env.LOG_FORMAT })` wrote text, without a word, for `"pretty"`. It still
  writes text, and now says why.
- **Follow the `entryFormatter` warning to `consoleTransport({ format })`.** It used to say "use
  `format`", a name 3.0.0 also removes from a `Log`. It now says `transports: [consoleTransport({
  format })]`.
- **Answer a CORS preflight at your collector when you export from a browser.** README → Queue
  exports now says every cross-origin OTLP POST is preflighted for its `Content-Type`, and that
  without CORS on the collector each batch fails as a network error and is retried.
- **A query value opening a url nested past eight levels records `REDACTED` even where the runtime
  cannot parse it.** A key there, and a value the runtime parses, already did, so the change only
  redacts more: `https://[` nested nine urls deep was exported as written.
- **`log.fetch` leaves a `Request` object untraced and passes it to the platform whole.** Before, a browser recorded a span for a url made of the page's address and `[object Request]`. Pass a `string` or a `URL` to have the call traced.
- **Hand a `Log` the `fetch` it sends through, with the new `fetch` option.** `log.fetch` and the queue built from `otlpHttpBaseURI` send with it, and a child and a clone inherit it. A `Log` handed none still sends through the global `fetch`, read at each call, so a polyfill installed later still wins. See README → Options.
- **A queue's `clock` whose `setTimeout` or `clearTimeout` throws no longer throws out of `log.info`, and the throw doesn't cost an item.**
  A send it stops is retried. A `flush()` whose round it stops rejects with the error instead of
  throwing it. Otherwise the queue reports "OTLP queue clock threw, queued items are kept" through
  `report`. A `setTimeout` that keeps throwing stops every send, so items queue until `maxItems`
  drops the oldest. Before, the throw reached the app through the level method or a timer, lost the
  batch being sent, and, while the queue restored its saved payloads, failed every flush.
- **A malformed payload costs only itself, never the batch it would be sent in.** The queue checks
  each payload loaded from `storage` or handed to `enqueue` against the shape this library builds,
  drops one that doesn't match, and reports it through `report`. Before, a payload holding a broken
  log record or span was queued, and the whole batch it joined was dropped, since the batch failed to
  encode or the collector rejected it. A stored item of no known kind discarded every stored payload.
- **CI runs the browser suite in Firefox and WebKit as well as Chromium.** README → Runtimes now says so; no library code changed.
- **A `stdout`, `stderr` or `clock.now()` that throws no longer throws out of `log.info` and the
  other level methods.** A sink that throws loses its line, and a `clock` whose `now()` throws loses
  the entry. `consoleTransport` doesn't pass on what its sinks throw, so the transports after it are
  still reached.
- **Each exported log record's `flags` carry its trace's W3C sampled flag.** A record of a sampled
  trace carries `1`, and one of an unsampled trace `0`, so a backend can tell its span will never
  arrive. A transport's `entry` is handed the same flag, as `sampled`.
- **Load a smaller `index.js`, under 13 KB gzipped.** The build now also compresses the code and
  shortens its internal names, which saves about a tenth of the file, and every export keeps its
  name. README → Footprint budgets `index.js` at 13 KB gzipped, where it said 10 KB.
- **Debug `index.js` and `otel.js` against their TypeScript source.** Each now ends with a
  `sourceMappingURL` comment, so browser devtools, `node --enable-source-maps` and a bundler's
  source-map loader find its map unasked. The map carries the source, since the package ships no
  `.ts` files.
- **Ignore a `traceparent` with uppercase hex, and join one of version `01` to `fe` by its first four
  fields, as W3C Trace Context says.** An uppercase header now starts a new trace, where it used to be
  joined. A header of version `01` to `fe` with fields after its flags is now joined, where it used to
  start a new trace.
- **Expect a log record to reach the collector twice at times.** A batch the collector stored before
  a network error, timeout or 5xx is sent again, and OTLP gives a log record no id to deduplicate
  on. README → Queue exports says when it happens.
- **Expect a batch near 64 KiB to arrive from a browser page with other `keepalive` requests in
  flight.** A browser caps the `keepalive` requests in flight on a page at 64 KiB together, and
  refused such a batch as a network error, on every retry. A send the browser refuses with
  `keepalive` now goes again at once without it, so a network error costs two attempts before the
  queue reports it. Every response's body is now read, as Chromium counts a request until then.
- **Wait as long as a collector's `Retry-After` asks before retrying a batch.** After a 429 or 503,
  the export queue waits as long as the response's `Retry-After` asks, in seconds or as an HTTP
  date, where that is longer than its own backoff, and never more than 30 s, as the OpenTelemetry
  Collector's own exporters do. The `retryInMs` of each `OTLP export failed, will retry` line names
  the wait. A browser app reads the header only where the collector lists `Retry-After` in its
  CORS `exposed_headers`.
- **Report a partially rejected batch under `http/protobuf` as under `http/json`.** The export queue
  now reads a protobuf response's `partialSuccess`, where it counted such a batch as delivered, and
  writes `OTLP export partially rejected` with `rejected` and the collector's message as `error`. The
  batch is not resent.

## v2.6.1

The code behind the OTLP export and `log.fetch` is reorganised so it is easier to read and test.
Behaviour and the API are unchanged, so nothing here needs a change in your code.

## v2.6.0

Trace and span ids can be made predictable in a test, through the new `randomBytes` option. The
source map now matches the published file, and the type declarations moved to `types/`. Nothing
here needs a change in your code.

- **Ship an `index.js.map` that matches the minified `index.js`.** The map used to describe the
  build before minifying, so a stack trace mapped to the wrong place. It now names the source
  modules the file is built from.
- **Find the type declarations under `types/`, no longer in `index.d.ts`.** The package's `types`
  entry points there, so an import of `@larvit/log` resolves its types as before.
- **Pass `randomBytes` to control the random bytes behind each trace and span id a `Log` makes.** A
  test can hand back fixed bytes and check the ids exactly. Unset, ids come from Web Crypto, else
  `Math.random`, as before; a child and a clone inherit the option, and `log.conf.randomBytes` reads
  back the function in use. `generateTraceId()` and `generateSpanId()` don't use it.
- **Leave out the second parameter that `new Log()` now shows in its types.** `clone()` passes it,
  it is not part of the API, and 3.0.0 removes it.

## v2.5.0

Rotate the credentials that several Security entries name: earlier versions exported them. One
exposure stays open: keep credentials out of a url you base64-encode into a request path.
Fewer ways for a credential to reach a span: a url nested in the request path, a header Elastic
APM's rule names, a query key Datadog's rule names, userinfo in more spellings, and the url in a
span's status message all record `REDACTED`. A batch survives a failed send, a full queue and a
throwing `storage`, and no longer holds the process open. The text format writes the time to the
millisecond, and `resolveFormatter` is new. README → Audience now promises only that a credential
records `REDACTED` in the shapes README → Credentials in a captured value lists.

### Security

- **Keep credentials out of a url you base64-encode into a request path: `url.full` exports it as
  written.** An image proxy such as imgproxy takes its source url this way. `log.fetch` still
  exports any credential in that url, on every such call, as it has since v2.3.0. Send such a
  request with the global `fetch`, which records no span, or keep the credential out of the url.
  Search `url.full` in spans from any version for `aHR0c`, which finds such a url where the encoded
  text starts with `http`, and rotate any credential a hit holds.
- **`url.full` records `REDACTED` for a url nested in the request path, raw or percent-encoded.**
  Since v2.3.0, `log.fetch("https://proxy.test/fetch/https://user:pass@cb.test/x")` — the shape a
  fetch-through, CORS or image proxy takes — exported the password in `url.full` with no capture
  option involved, and a signed url percent-encoded into the path exported its signature. Now the
  path records `REDACTED` from the first segment starting with a scheme and opening a url that holds a
  credential, at any depth of percent-encoding: `https://proxy.test/fetch/REDACTED`. It also records
  `REDACTED` from the first segment holding a query key that names a credential, wherever the
  nested url sits: `/fetch/s3.test/k%3Fsig%3D…` records `/fetch/s3.test/REDACTED`, and
  `/a/x=https:%2F%2Fcb.test%2Fx%3Fpassword%3D…` records `/a/REDACTED`; so does a matrix
  parameter such as `/m/img;sig=…/x.png`, which records `/m/REDACTED`. A path showing userinfo
  after `//`, `\\`, `/\` or `\/`, raw or percent-encoded, such as `/users//bob@x.test`, records
  `/REDACTED` whole, and so does one percent-encoded more than eight times. A dashboard grouping on
  `url.full` sees such a path change, and some paths holding no credential too: a nested url's
  `?key=` lookup cuts the path, and so does a ninth nested url. Rotate what such a path carried in
  spans an earlier version exported, as v2.4.0 says.
- **An invalid `otlpAdditionalHeaders` name is reported by its position, never by the name.** Since
  v2.4.0, a whole header line pasted as a name, such as `{ "Authorization: Bearer …": "" }`, wrote
  the token in the queue's `OTLP export headers invalid, batch dropped` report, to `stderr` or your
  `report`. Now a name that isn't a valid header name reports as
  `otlpAdditionalHeaders carries an invalid header name at position 1 (counting from 1)`. Search those reports for
  `carries an invalid` and rotate any credential the name shows.
- **A captured header records `REDACTED` by Elastic APM's default `sanitize_field_names` rule.**
  Since v2.3.0 only `authorization`, `cookie`, `proxy-authorization` and `set-cookie` did, so a
  listed `x-api-key`, `x-auth-token` or `x-amz-security-token` exported its value. Now a name that,
  in any casing, is `passwd`, `password`, `pwd` or `secret`, ends in `key`, or holds `auth`, `card`,
  `credit`, `principal`, `session` or `token` records `REDACTED` too, so a dashboard grouping on
  such a header sees it change, a non-secret `www-authenticate` or `x-idempotency-key` included.
  Check `captureRequestHeaders` and `captureResponseHeaders` for such a name, and rotate what it
  carried.
- **`log.fetch` redacts the url it fetched in its span's status message as `url.full`'s query is
  with `captureQuery` on, whatever `captureQuery` says.** Since v2.4.0,
  `log.fetch("https://u:p@h.test/x?access_token=…")` on Node or in a browser exported the token in
  the rejection the runtime quotes the url into; only the userinfo was redacted. Now the url in it
  records `https://REDACTED@h.test/x?access_token=REDACTED`. An `end({ error })` message that is a
  url is redacted the same way, so a `?key=` lookup or a `?token=` cursor in one records `REDACTED`
  and a dashboard grouping on status messages sees it change. Search status messages with the regex
  `(?i)([?&#;]|%(25)*(3f|26|23|3b))[-_]*([^&=%\s]*(auth|authentication|authorization|consumer[-_]?id|credential|key|key[-_]?id|pass|pass[-_]?phrase|p(ass)?w(or)?d[12]?|secret|sig|sign|signature|signed|token)|code|googleaccessid|id[-_]?token[-_]?hint)[-_]*(=|%(25)*3d)`
  for a match followed by anything but `REDACTED`, and rotate what it finds.
- **Userinfo is redacted in `\\` and mixed-slash spellings among other text, in a slashless url, and
  percent-encoded.** Since v2.3.0, a captured `location` of `https:\\u:pw@h` or `http:u:pw@h`
  exported `pw`. So did `https:\\u:pw@h` or `https:/\u:pw@h` among other text in a header value, a
  kept query value such as `?next=https://my+user:pw@cb.test/x`, and a url percent-encoded twice or
  more into a header value or three times or more into a query value. Since v2.4.0, either spelling
  among other text in a status message did too. Search captured header values, status messages and
  `url.full` with `(?i)(https?:|([\\/]|%(25)*(2F|5C)){2})\S*(@|%(25)*40)` and rotate any password a
  match holds; a match reading `REDACTED` before its `@` holds none.
- **A query key that names a credential has its value redacted in a header value, a kept query key
  or value or a status message, where the rules for a parsed url left it.** Since v2.3.0,
  `location: /cb?token=…`, a `link: </next?access_token=…>` header and a kept query value holding a
  scheme-less or protocol-relative url, such as `?src=%2F%2Fcdn.test%2Fk%3Fsig%3D…`, exported the
  credential, and so did a key opening a fragment, such as an OAuth implicit-flow redirect's
  `location: https://app.test/cb#access_token=…`; since v2.4.0, so did an `end({ error })` message
  such as node-fetch's `request to …?token=… failed`. Now a header value or query value holding such
  a key after a `?`, `&`, `#` or `;` records `REDACTED` whole, and a query key records it with its value. A status message records
  `REDACTED` in place of the value, which ends at `&`, `#` or a plain space:
  `request to https://h/x?token=REDACTED failed`. Text percent-encoded is read decoded up to eight
  times, and a status message holding a key only decoded, or encoded deeper, records `REDACTED`
  whole. A dashboard grouping on such a header, message or `url.full` sees it change, a `?key=`
  lookup included. Search captured header values, status messages and `url.full` with the regex in
  the status-message entry above for a match followed by anything but `REDACTED`, and rotate what it
  finds.
- **`captureQuery` redacts a url a query key or value holds once decoded, at every level.** Its
  userinfo records `REDACTED` in place of the whole key or value, and a matched key's value
  `REDACTED` in place: since v2.3.0, `?next=https%3A%2F%2Ft.test%2Fx%3Ftoken%3D…` with
  `captureQuery` on exported the token in `url.full`, and now records
  `next=https%3A%2F%2Ft.test%2Fx%3Ftoken%3DREDACTED`. A url in a key is read with its value too, as
  a proxy taking `?<url>` reads it, and where that finds a credential both record `REDACTED`:
  `?https://t.test/x?token=…` and `?https://a@b=pw@evil.test`, whose userinfo runs across the `=`.
  `?//u:pw&w@evil.test`, whose userinfo runs across the `&`, records
  `REDACTED=REDACTED&REDACTED=REDACTED`; README → Credentials in a captured value says which pairs
  such userinfo takes.
  Search `url.full` with
  `(?i)%(25)*(3f|26|23|3b)[-_]*([^&=%]*(auth|authentication|authorization|consumer[-_]?id|credential|key|key[-_]?id|pass|pass[-_]?phrase|p(ass)?w(or)?d[12]?|secret|sig|sign|signature|signed|token)|code|googleaccessid|id[-_]?token[-_]?hint)[-_]*(=|%(25)*3d)`,
  and with `(?i)(^|[?&])[^&=]*%(25)*2F%(25)*2F\S*%(25)*40` for a match followed by anything
  but `REDACTED`, and rotate what it finds; a presigned SigV4 url only while unexpired, as v2.4.0
  says.
- **`captureQuery` redacts userinfo holding a `+`, `%2F`, `%3F` or `%23` in a kept query.** Since v2.3.0,
  `?//u:pw+x@host`, `?//u:p&a%2Fb&w@host` and `?next=//my+user:pw@cb.test/x`, with `captureQuery`
  on, exported the password in `url.full`: the query was read form-decoded only, where those turn
  into a space and delimiters that end userinfo. It is now read as typed too, and userinfo either
  reading finds records `REDACTED`. Text holding a url and later an `@`, with only `+` or `%20`
  between, records `REDACTED` too, as in `?text=Visit+https://app.test+or+mail+help@app.test`, so a
  dashboard grouping on such a `url.full` sees it change. Search `url.full` with
  `(?i)(//|%(25)*2F%(25)*2F)\S*(@|%(25)*40)` and rotate any password a match holds.
- **`captureQuery` redacts the value of a query key that names a credential, by the key terms of
  Datadog's default rule.** A key's value records `REDACTED` when the key, in any casing and with
  `-` and `_` ignored, ends in a term such as `token`, `key`, `secret`, `password` or `auth`, or is
  `code`, `googleaccessid` or `idtokenhint`; README → Credentials in a captured value lists them.
  Since v2.3.0, `log.fetch("https://api.test/me?access_token=…")` with `captureQuery` on exported
  the token in `url.full`; search `url.full` with
  `(?i)[?&][-_]*([^&=]*(auth|authentication|authorization|consumer[-_]?id|credential|key|key[-_]?id|pass|pass[-_]?phrase|p(ass)?w(or)?d[12]?|secret|sig|sign|signature|signed|token)|code|googleaccessid|id[-_]?token[-_]?hint)[-_]*=`
  for a match followed by anything but `REDACTED`, and rotate what it finds. Search a spelling with
  a `-` or `_` inside a term, such as `pass_word`, for itself. A value that is no secret, such as a
  `key` lookup, a `token` pagination cursor or an `oauth` flag, records `REDACTED` too, so a
  dashboard grouping on such a `url.full` sees it change.
- **A child or clone sending to another origin than its source's no longer inherits
  `otlpAdditionalHeaders`.** Since v1.4.0 for a child and v2.2.0 for a clone,
  `new Log({ parentLog, otlpHttpBaseURI: other })` sent the parent's headers, a bearer token
  included, to `other`; rotate any token that may have reached such a host. Set the headers on the
  child where that host should get them.
- **A `Queue`'s `storage` no longer reaches a stringified `log.conf` or `queue.conf`.** `storage` is
  non-enumerable on `queue.conf`, so a `localStorage` given as one stays out of `JSON.stringify` and
  of a spread; the v2.4.0 entry says what to rotate. A `Queue` built from `{ ...queue.conf }` has no
  `storage`; pass `storage` to it by name.
- **A credential header sent over plain `http:` to a host other than `localhost`, `127.0.0.0/8` or
  `::1` writes one `@larvit/log:` warning naming the host and the header, unless the `Queue` sets
  the new `acceptPlainHttpCredentials: true`.** A credential header is any whose name `log.fetch`
  redacts, such as `Authorization` or `api-key`, set by `user:pass@` in `otlpHttpBaseURI` or in
  `otlpAdditionalHeaders` at any time. Each line is written once per host, header and credential
  source: to each `report` function, or at `warn` to each `stderr` for a queue a `Log` built. The
  request still goes. Rotate a credential that has crossed a network you do not trust. On one you
  do, a `Log` using `otlpHttpBaseURI` moves its `otlp*` options to
  `otlpQueue: new Queue({ acceptPlainHttpCredentials: true, otlpHttpBaseURI })`, whose report lines
  then go to that queue's `report`, `console.error` unless you pass one.
- **Userinfo holding any whitespace character but a space is redacted in text that isn't a whole
  url.** A url parser drops a tab, newline or carriage return, so `https://admin:hun<TAB>ter2@db.test/x`
  has the password `hunter2`, and keeps any other whitespace character percent-encoded, so
  `https://admin:hun<NBSP>ter2@db.test/x` has the password `hun%C2%A0ter2`. Since v2.3.0 a captured
  header value that isn't a whole url, and since v2.4.0 a status message from `end({ error })` or a
  failed `log.fetch`, exported such userinfo unchanged; so did `url.full` with `captureQuery`, when a
  tab sat in a query key and the `@` was percent-encoded, or another such character sat in a query
  key or value. Now no whitespace character but a space ends userinfo after `//`, `\\`, `/\` or
  `\/`: a status message records `REDACTED` in place of the userinfo, as in
  `retry https://REDACTED@db.test/x`, and a header value records `REDACTED` whole. Text with no
  credential in it is redacted too when such a character sits between its `//` and an `@`: `//note`,
  a line break and `@mention`. Search captured header values, status messages and `url.full` with
  `(?i)(https?:|([\\/]|%(25)*(2F|5C)){2})[^ ]*(@|%(25)*40)` and rotate any password a match holds; a
  match reading `REDACTED` before its `@` holds none.

### Everything else

- **The text format writes the time to the millisecond, as `2022-09-24T23:40:39.123Z [inf] …`.**
  It cut the time to whole seconds, so entries written within one second lost their order in a
  backend reading `stdout`. A parser of the text line sees it change; parse `format: "json"`
  instead, as README → Audience says.
- **README → Audience promises that a credential records `REDACTED` in each shape README →
  Credentials in a captured value lists.** A minor may add a shape. A value holding no credential
  may record `REDACTED`, as one percent-encoded more than eight times or holding a ninth nested url
  does. A minor may change such a redaction and those limits, so the value may show again. A
  credential in any other shape exports as written, text you log and a url you base64-encode into a
  request path included.
- **README → Runtimes says a React Native app installs a `URL` polyfill.** React Native's own `URL`
  and `URLSearchParams` throw "not implemented" from members that `new Log({ otlpHttpBaseURI })`,
  `new Queue` and `log.fetch` read, so those calls throw in an app with no polyfill. Nothing in the
  package changed; install one such as `react-native-url-polyfill` before the app's code uses it.
- **`log.fetch(url, request)` sends a `Request` passed as `init` with its own method, body, signal and
  other settings.** Before, only its headers were kept, so `log.fetch(url, new Request(url, { method:
  "POST", body }))` sent a GET with no body, though the span named a POST. Now the request is the one
  `fetch(url, request)` sends, plus `traceparent`.
- **A batch whose retry was reported survives the `maxItems` trim.** Before, a failed batch went
  back in front of the queue and the trim dropped it first, so an offline app at `maxItems` reported
  "OTLP export failed, will retry" for items the retry then found gone. Now the trim drops the
  oldest items behind that batch, also while entries are logged during the retry wait, and the
  batch is retried whole.
- **A batch being sent stays in `storage` until its send settles.** Before, an entry logged during
  the send saved the queue without the batch, so a process that died then lost it.
- **A `storage` whose `getItem` throws keeps what it holds.** Before, one failed read at startup
  deleted the stored queue, and the first save overwrote it. Now the queue reports "OTLP queue
  storage unreadable, stored queue kept and not written to", leaves the stored queue as it is, and
  writes nothing to it until the next start; new entries and spans are still sent from memory.
  Content that reads but isn't a list of payloads is still discarded.
- **`log.enabled(level)` never writes, so a library author's check emits no line.** Before, an
  unknown `logLevel` made `enabled()` write the warning, and which caller warned depended on call
  order. Now only the level methods warn, once per `stderr` sink as before, and `enabled()` still
  treats an unknown `logLevel` as `info`.
- **A pending batch no longer holds a Node, Bun or Deno process open, so `await end()` before exit.**
  A script that awaits neither `end()` nor `flush()` now exits without exporting what it queued.
  Before, a queued entry or span kept the process alive for up to `batchDelayMs`, and so did an
  entry logged while a successful export was in flight, after `await log.flush()` had returned.
- **Spans and log records export under the instrumentation scope `@larvit/log`, at this package's
  version.** A span's scope was its span name, and records had none, so a query or dashboard
  grouping on the scope name sees it change; group on the span name instead.
- **`user:pass@` in `otlpHttpBaseURI` beside an `Authorization` in `otlpAdditionalHeaders` writes
  one `@larvit/log:` line per `report` function, or per `stderr` for a queue a `Log` built, and
  throws from 3.0.0.** The `otlpAdditionalHeaders` `Authorization` is still sent and the userinfo is
  not, as in v2.4.0. Keep one of the two.
- **`resolveFormatter(conf)` hands back the `EntryFormatter` a conf writes with.** Read
  `resolveFormatter(log.conf)` where you read `log.conf.entryFormatter`, which 3.0.0 removes.
- **A 401 or 403 from the collector reports `OTLP export unauthorized, batch dropped`.** It read
  `OTLP export rejected, batch dropped`, so an alert matching that text sees it change.
- **An invalid name in `captureRequestHeaders` or `captureResponseHeaders` is skipped, with one
  `warn` line per `stderr`.** It rejected every traced call, or turned a response the runtime
  delivered into a rejection.
- **Chrome 80–84 and Firefox 74–78 parse the module again, and README → Runtimes states the browser
  floor: Chrome 80, Firefox 74 or Safari 14.** v2.4.0 added `??=`, which raised the floor to
  Chrome 85 and Firefox 79, so a bundler leaving `node_modules` untranspiled gave those browsers a
  `SyntaxError`. The build now targets ES2020, so it lowers newer syntax and rejects newer
  built-ins.

## v2.4.0

An export queue that batches, retries and can hold records and spans across an app restart;
fewer ways for a credential to reach a span or `stderr`, with some still open; `format` taking a
formatter function; and `log.enabled`, the `Logger` type, the `clock` option and an honoured
unsampled `traceparent`. A child no longer inherits its parent's `traceparent`, and
`entryFormatter` and the level-string shorthand are deprecated.
Read Security first: several entries ask you to rotate credentials v2.3.0 exported, and some
exposures are still open.

### Security

- **Name a span after its route, never its url: `spanName` and other text you write is exported as
  written.** Goals now say plainly which text this library will never clean for you: the log message,
  metadata, `context`, `spanName`, and a header or query value you allow-list that simply *is* a
  secret. Nothing exported has changed — `spanName` has always gone out as you wrote it — but if
  you build one from a request url (`spanName: "GET " + req.url`), its credentials reach your
  tracing backend, in the span name, the scope name and, under `printTraceInfo`, your console; a
  child log inherits the name, so one such `spanName` labels the whole trace. Name the route, not
  the url.
- **`log.fetch` still exports credentials in a url nested in the request path, in `url.full`.** Not fixed, and
  exporting on every such call until it is: `url.full` is built from the origin and the path, and only
  the query is redacted, so
  `log.fetch("https://proxy.test/fetch/https://user:pass@cb.test/x")` — the shape a fetch-through
  proxy, a CORS or image proxy or a webhook replay endpoint takes — exports that password to your
  tracing backend with no capture option involved, which means you cannot rule yourself out by
  reading your capture config. Percent-encoding it changes nothing. It is deferred rather than
  unfixable: a path is not a value, so neither redaction rule in the next bullet transfers cleanly.
  **Rotate any credential you have passed inside a url nested in a path.** The `@`, `%40` and
  `%2540` search in the next bullet finds its userinfo. Its query — where a signed url keeps
  `X-Amz-Signature`, `sig` or `access_token` — reaches the path only percent-encoded, so also search
  `url.full` for `%3F` and `%253F`, upper or lower case, and for `aHR0c`, which begins a
  base64-encoded url. Rotate any token a hit holds; a SigV4 one not base64-encoded also holds
  `aws4_request` and follows the presigned-url bullet below, `captureQuery` or not. `log.fetch` first exported
  `url.full` in v2.3.0, so no older span carries it.
- **An allow-listed credential header, or url credentials in a captured value, records `REDACTED`.**
  A header you allow-list is no longer a way to export a credential: `authorization`,
  `proxy-authorization`, `cookie` and `set-cookie` named in `captureRequestHeaders` or
  `captureResponseHeaders` record `REDACTED`, so the span still shows the header was there. Any
  other captured header value records `REDACTED` too where it holds url userinfo — a `referer` or a
  `location` carrying an OAuth `redirect_uri` — and with `captureQuery` on so does a query value,
  where matching only the key left `?next=https://user:pass@host/x` exporting the password, as does
  a query key, so a credentialed url written as a bare key records as a parameter named `REDACTED`.
  It sees through one layer of percent-encoding but not two; a second layer still gets past it. A
  value merely shaped like a credential goes the same way: a `location` of
  `https://cdn.test//logo@2x.png` records `REDACTED` whole. What it does not reach is a header or
  query value that simply *is* a secret — `x-api-key`, your own signed token — which is exported as
  you sent it, so don't allow-list one.
  **Rotate any credential you named one of those four headers for, or put in a url you captured in
  a header or a query string**: search each header you allow-listed, under
  `http.request.header.*` and `http.response.header.*`, for those four names, and search those same
  attributes and `url.full` for `@`, `%40` or `%2540`. `log.fetch`, both allow-lists and
  `captureQuery` first shipped in v2.3.0, so a span an older version exported holds none of these
  attributes.
- **Presigned SigV4 and GCS credentials in a captured query record `REDACTED`.** With
  `captureQuery` on, a presigned SigV4 url — S3 or any S3-compatible store — exported its
  `X-Amz-Signature`, the access key id in `X-Amz-Credential` and the session token in
  `X-Amz-Security-Token` in `url.full`; a GCS url exported the service account's email in
  `X-Goog-Credential` or `GoogleAccessId`, its signature already redacted. All five now record
  `REDACTED`; every other parameter is kept. A GCS url needs nothing: an email leaked and no
  signature did. **On v2.3.0 or later with `captureQuery` on, act on every leaked SigV4 url that has
  not expired**: it is replayable until its `X-Amz-Date` plus `X-Amz-Expires`, both still in
  `url.full`, has passed, and the signature, key id and session token alone reveal no secret, so an
  expired one needs nothing. Search `url.full` for `aws4_request`, which every leaked
  `X-Amz-Credential` ends in and a redacted one never holds; on S3 itself no presigned url outlives
  seven days, so only the last week's spans can hold a live one. For a live hit, a credential
  starting `ASIA` is temporary, and the url died with that session whatever `X-Amz-Expires` says:
  revoke the role's active sessions only if it may still be open. Any other is a long-term key:
  rotate it.
- **A span's status message no longer carries url credentials.** Userinfo in a url the message quotes
  is exported as `http://REDACTED@host/x`. On Node and in browsers `fetch` refuses a url carrying
  credentials and quotes the whole url into its `TypeError`, which reached the backend both as the
  `log.fetch` span's own status and, once you caught that rejection and forwarded it, as
  `end({ error })` on the span around it. The rejection reaching the caller is unchanged;
  `log.span.status.message` now shows the redacted text, and `error.type` is untouched. Nothing to
  rotate: no released version exported a span status message at all — `end()` took no argument and
  `OtlpSpan.status` had no `message` — so both routes exist only alongside their own redaction.
- **On React Native, `log.fetch` of a `user:pass@` url still hands the credentials to the
  platform.** Not fixed: on React Native, whose `fetch` is an `XMLHttpRequest` polyfill,
  `log.fetch("https://user:pass@host/x")` reaches the platform with the credentials still in the
  url, where Node and browsers refuse it outright. On iOS the URL loading system answers the
  server's `WWW-Authenticate` challenge with them, so they go on the wire; on Android OkHttp sends
  no credentials and hands you the 401, except through a plain-`http:` proxy, whose request line
  carries the whole url. `log.fetch` mirrors whatever the runtime does, so it cannot close this.
  Nothing about it reaches your tracing backend — `url.full` never holds the outer url's userinfo —
  so there is nothing to rotate on account of this platform difference; the exposure is the network path to the host, in
  the clear if that url is `http:`. Pass an `Authorization` header, and strip userinfo from a url
  you did not build.
- **`log.fetch` traces only a url that resolves to `http:` or `https:`.** Anything else is fetched
  untraced — no span, and no `traceparent` sent. It used to export a span whose `url.full` held
  whatever the url did: written without `//`, a url parses to an opaque path, so
  `log.fetch("myapp:user:pass@host/x")` exported `nulluser:pass@host/x` and a `data:` url exported
  its whole payload. **If you have passed credentials or private data in such a url, rotate them**:
  search your tracing backend for spans whose `url.full` starts with `null` or matches
  `https?://[^/]*https?:.*`, which finds a `blob:` url's `https://example.comhttps://example.com/uuid`.
  `log.fetch` first exported `url.full` in v2.3.0, so no older span carries it.
- **Credentials in `otlpHttpBaseURI` no longer reach `stderr`, and basic auth works.** `fetch` rejects
  a `user:pass@` url outright on Node and in browsers, and that rejection quoted the whole url —
  credentials included — into the error line of every failed export. `user:pass@` is now sent as an
  `Authorization: Basic` header, percent-decoded, and the request url carries none.
  **If you have ever set `user:pass@` in `otlpHttpBaseURI`, rotate those credentials**: they are in
  whatever collects your `stderr`, findable by searching it for your collector's hostname.
  Percent-encode any `/ ? #` in a password, and a literal `%` as `%25`.
- **Not fixed until 3.0.0: `log.conf` and `queue.conf` hold your OTLP credentials as written.**
  `queue.conf` holds `otlpHttpBaseURI`, `user:pass@` included, and
  `otlpAdditionalHeaders`, a bearer token included, exactly as you gave them, and `log.conf` holds
  them too, whether you set them on `Log` or on the `Queue` you passed as `otlpQueue`. Logging,
  serialising or sending either `conf` puts the credentials wherever it lands. Don't log a `conf`.
  **If you ever have, rotate those credentials**: search where it landed for `otlpHttpBaseURI` and
  `otlpAdditionalHeaders`, which every serialised `conf` holding them carries.
- **Not fixed: a stringified `conf` whose `Queue` uses `storage: localStorage` carries every
  localStorage entry of the origin.** Serialising either `conf` writes them under `"storage"`.
  **If you have serialised one, rotate any session token it carries**: search where a `conf` landed for
  `"storage":`.

### Everything else

- **A child no longer inherits its parent's `traceparent`.** For `new Log({ parentLog })`,
  `child.conf.traceparent` is `undefined` unless you pass one, as a clone's already was. Read the
  incoming header from the parent's `conf`, or propagate with `log.traceparent()`. The child's span
  was never affected.
- **An unknown `logLevel` logs at `info` and warns, instead of throwing.** A `logLevel` that is not a
  level — `LOG_LEVEL=trace` from pino, `http` from winston — threw from every level method. It logs at `"info"` and writes one `warn` line per `stderr` sink
  naming the value.
- **A failed export no longer holds a Node or Deno process open.** A record logged while the failing
  round was in flight scheduled a batch send of its own that the retry backoff did not take over,
  so the process stayed alive for up to `batchDelayMs` after `await log.flush()` or
  `await log.end()` had already returned.
- **A repeated query key keeps every occurrence in `url.full`.** With `captureQuery` on, a repeated
  known-sensitive key — `?Signature=a&Signature=b` — used to collapse to one `REDACTED`.
- **An `otlpHttpBaseURI` that is not `http:` or `https:` throws in the constructor.**
  `otlp:collector.example.com` used to build a queue that could never export. Written without
  `//`, such a URI parses to an opaque path, which put any `user:pass@` in it straight back into
  the reported url.
- **A header in `otlpAdditionalHeaders` wins over the queue's own, and is read on every send.** It
  replaces the one the queue sets itself whatever its casing, and is read afresh on each send, so a rotated token takes effect. A name or value the runtime
  rejects drops that batch, reported as `OTLP export headers invalid, batch dropped` naming the
  header, never its value.
- **`format` takes a formatter function, and the `entryFormatter` option is deprecated.** It is
  `(entry) => string`, and `format` is what children and clones
  inherit. New export: `EntryFormatter`.
  The `entryFormatter` option is deprecated: it still formats and still wins over a
  `"text"`/`"json"` `format`, writes one `warn` line per `stderr` sink for each distinct warning
  text whatever `logLevel` says, and 3.0.0 removes it. Two different formatters, one per spelling,
  throw.
- **`log.conf.entryFormatter` is deprecated and non-enumerable.** `{ ...log.conf }` and
  `Object.keys(log.conf)` no longer carry it, so a spread carries at most a `"text"`/`"json"`
  `format`, never the function formatter — use `clone()`. 3.0.0 removes it, and `log.conf.format`
  holds a function from then. Until then keep reading it: it reads the formatter in use, writing it
  swaps it, and it wins over `log.conf.format` as in v2.3.0. `log.conf.format` never holds a
  function; it reads `undefined` after `format: fn`.
  `ResolvedLogConf` still declares it, so `const c: ResolvedLogConf = { ...log.conf }` compiles
  and `c.entryFormatter(entry)` throws at runtime.
- **`JSON.stringify(log.conf)` carries `format` and, with OTLP, the queue's `conf`.** It carries
  `format`, `"text"` by default, where v2.3.0 left the key
  absent unless you passed one — and omits it when you passed a function, as it omits any function.
  With OTLP configured it carries a `Queue` in `otlpQueue` — the one `otlpHttpBaseURI` builds
  included — as its `conf`, so dropping the top-level `otlp*` keys no longer keeps the credentials out.
  Not promised; see below.
- **A `format` set on a child now applies.** Before, on a child (`parentLog`), the parent's resolved formatter
  silently kept winning. `log.conf.format` is read where a line is written, so writing it swaps
  the formatter on a live instance that has no function formatter.
- **What a spread or `JSON.stringify` of `log.conf` carries is outside semver; copy settings with
  `clone()`.** It may change in a minor.
- **Every deprecation line names the package**: `@larvit/log: …`.
- **The level-string shorthand, `new Log("debug")` and `log.clone("debug")`, is deprecated.** It still
  sets the level, writes one `warn` line per `stderr` sink for each distinct warning text,
  whatever `logLevel` says, and 3.0.0 removes it. Pass `{ logLevel }` instead.
- **New `clock` option on `Log` and `Queue`, so a test drives time.** `{ now, setTimeout, clearTimeout }` behind every span and
  record timestamp and behind the queue's batch, retry and send-timeout timers. Defaults to the system clock, inherited by children and clones.
  New exports: `Clock`, `TimerHandle`.
- **The constructor and `clone()` leave the options object they are given untouched.** They no
  longer write defaults, inherited settings or the built `Queue`
  into the options object they are given, so one object reused for several instances no longer
  makes them share a queue.
- **An incoming `traceparent` with the sampled flag off is honoured.** The instance and its children
  export no spans, and `log.traceparent()` and `log.fetch` pass `00` downstream. Log records still
  export. New `log.sampled` field, on `LogInt`; `parseTraceparent` returns `sampled`
  and rejects version `ff`.
- **Any 2xx is JSON export success.** Before, a body other than `{}` or `{"partialSuccess":{}}` was
  reported as a rejection. A `partialSuccess` with a rejected count is reported through `report`
  as `OTLP export partially rejected`, with `rejected` and the collector's `errorMessage` as `error`.
- **`colors: false` turns off the ANSI colour codes in text output.** Unset in code, `NO_COLOR`
  (non-empty) turns it off; otherwise `FORCE_COLOR` turns it on, except `0` or `false` which turn
  it off. A value set in code wins over both. Inherited by children and clones. Formatters receive the setting as `EntryFormatterConf.colors`; `msgTextFormatter`
  colours unless it is `false`.
- **An export queue batches, retries and can persist records and spans.** Records and spans are batched into one POST per path, by time (1 s) or size (64 KiB),
  sent with `keepalive` and retried with backoff on a network error, timeout, 408, 429 or 5xx; other
  non-2xx drops the batch. One stderr line per failed attempt. Bounded at 1000 items, oldest dropped
  and the count reported once. `otlpHttpBaseURI` builds the default `Queue`, read back as `log.conf.otlpQueue` and shared by
  children and clones; `otlpQueue` takes your own, e.g.
  `new Queue({ otlpHttpBaseURI, storage: AsyncStorage })` to survive an app restart. `log.flush()` delivers without ending; `end()` flushes after closing
  the span. New exports: `Queue`, `OtlpQueue`, `OtlpPayload`, `QueueConf`, `ResolvedQueueConf`,
  `QueueStorage`.
- **`end({ error })` marks the instance's span failed.** Status `ERROR` with the error's message, and an
  `error.type` span attribute from the error's string `code`, else `name`, else `"_OTHER"`. `log.error()` does not mark the
  span. `OtlpSpan.status` gains an optional `message`. A `log.fetch` span that failed with a thrown
  error now carries the same status message.
- **Level methods and `context` accept `undefined` values, and drop those keys.** `Log`'s and
  `Logger`'s level methods and `context` accept them, typed by the new
  `MetadataInput`; `LogInt`'s keep `Metadata` until 3.0.0. Such keys are dropped from console,
  custom-formatter and OTLP output, so `{ port: options.port }` with an optional field type-checks.
  New export: `LogOptions`, what `new Log()` and `clone()` take. `LogConf` keeps `context` as
  `Metadata`, and `log.conf.context` reads back with those keys already dropped, so a `LogConf`
  you built for v2.3.0 still constructs and a read of `log.conf.context` still compiles.
  `Metadata` and `MetadataValue` are unchanged.
- **New `log.enabled(level)`, so a caller skips building metadata nobody will see.** `true` when a call at that level would output; `false` for a level it does not know.
- **New `Logger` type for a library that accepts a logger.** The six level methods plus `enabled`. Libraries accept `Logger`;
  `parentLog` takes `LogInt`, which gains `enabled`, `flush` and `sampled` as optional members, so a
  `LogInt` you wrote against v2.3.0 still compiles. 3.0.0 makes it `Logger` plus the rest, those
  three required.
- **Trace ids are sixteen random bytes, no longer beginning `01`.** Match this library's spans on the `telemetry.sdk.name` resource attribute,
  `@larvit/log`.

## v2.3.0

- `log.fetch(input, init?)`: a drop-in `fetch` that records an OTel client span under the log's span,
  injects a W3C `traceparent` header and sets the HTTP semantic-convention attributes. The query
  string is dropped from `url.full` unless `captureQuery`; headers are recorded only through the
  `captureRequestHeaders`/`captureResponseHeaders` allow-lists; bodies are never captured. 4xx/5xx
  and thrown errors mark the span errored. Spans export in the background and flush on `end()`.
- `traceparent` option: adopt an incoming trace and nest under its span; malformed values are ignored.
- `log.traceparent()` returns the current context as a header value.
- Exported `parseTraceparent` and `formatTraceparent`.

## v2.2.0

- `otlpProtocol: "http/protobuf"` exports over HTTP/protobuf; default stays `"http/json"`. Both POST
  to the same endpoint. The encoder is built in, so the library stays dependency-free.
- Fixed: `clone()` now inherits `otlpHttpBaseURI`, `otlpProtocol`, `otlpAdditionalHeaders` and
  `printTraceInfo`. A clone is still its own span, not a child of the original.

## v2.1.0

- `Metadata` values may be `number` or `boolean` as well as `string`; new exported `MetadataValue`
  type. OTLP receives the stringified form (`{ count: 5 }` → `"5"`); the JSON formatter keeps it native.
- Browsers are a tested target: the suite runs in Chromium in CI alongside the Node matrix.
- Package `exports` map, `types` and `sideEffects: false`.
- Test tooling: `tape`/`tap-spec`/`express`/`ts-node` replaced with a built-in TAP harness and a
  `fetch` stub. `npm install` pins exact versions.
- All tests run inside Docker with dependencies installed in the container.

## v2.0.0

- **Breaking:** requires Node.js 18 or later; the OTLP transport uses the global `fetch`.
- **Breaking:** removed the unused options `otlpExportTimeoutMillis`, `otlpMaxExportBatchSize`,
  `otlpMaxQueueSize`, `otlpScheduledDelayMillis`.
- `end()` returns a `Promise`; `await log.end()` guarantees delivery before exit.
- Fixed: OTLP logs set `service.name` and `telemetry.sdk.*` on the resource, so Grafana/Loki shows
  the service for logs as well as traces.
- Fixed: a base path in `otlpHttpBaseURI` is kept (`http://host/otel` → `http://host/otel/v1/logs`).
- `printTraceInfo` implemented (was a no-op).
- Span/trace ids use `crypto.getRandomValues` when available; `msgJsonFormatter` no longer mutates
  caller metadata or throws on undefined metadata; fixed inverted `verbose`/`debug` ordering.
- Tooling: yarn replaced with npm.
