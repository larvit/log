# AGENTS

Guidance for agents working on `@larvit/log`. Keep changes aligned with the README's goals.

## Goals, audience and personas

[README](README.md) → Goals and Audience. They are the public statement of where this is heading
and who it is for, and a design decision that cannot be derived from them belongs in the decision
log.

## Decisions

In [docs/decisions.md](docs/decisions.md):

- The OTLP types and `ResolvedLogConf` stay exported
- No level-string shorthand from 3.0.0
- The OTLP endpoint belongs to the OTLP transport
- A `Log` sends through a list of transports
- `colors` precedence, and colour on by default through 2.x
- `Log` and `Queue` each own a `clock`
- `Clock` hands back the platform's timer handle
- `clock` is a supported option
- A `Log` and a `Queue` default their clock, and a `Log` its randomness
- A required `Resolved*Conf` key is added in a minor and removed in a major
- This library's own warnings are written once per `stderr` sink
- `otlpHttpBaseURI` userinfo becomes an `Authorization: Basic` header
- `log.fetch` traces only `http:` and `https:` urls
- `log.fetch` passes url userinfo through, and redacts it in its own span's status
- A captured value holding a credential records `REDACTED`
- Every rule on credentials in a span sits in one folder
- `format` is the formatter's one name, `entryFormatter` its alias until 3.0.0
- `ResolvedLogConf` keeps `entryFormatter` required
- A query key is redacted by Datadog's suffix rule
- An unsampled `traceparent` drops the span, never the entries
- An empty `logLevel` logs at `info` and warns
- The default `Queue` lives in `conf.otlpQueue`
- A v2.3.0 copy's child loses a function formatter
- The comprehension baseline
- A stringified `Queue` carries its `conf`, less `storage` from 2.5.0
- Every credential header over plain `http:` warns once, and `acceptPlainHttpCredentials` silences it
- `resolveFormatter` is exported
- Both credential spellings stay, and their combination warns
- Inherited `otlpAdditionalHeaders` follow the endpoint's origin
- Metrics will come with instruments that aggregate for the caller
- `ProtoWriter.string` uses `TextEncoder` with no fallback
- The protobuf encoder stays
- In text, a plain space ends a credential and no other whitespace does
- A platform read stays a default, and a consumer injects through `colors`, `clock` and `fetch`
- A constructor parameter marked "Not part of the API" carries what only this library passes
- The package publishes one bundled file per entry point, built from a module per part
- The OpenTelemetry adapter exports a span through the `Log` handed to `runWithLog`, redacted as a `log.fetch` span is
- CI is one `Gate` job that tests the source on the newest Node and one build on Node 18 to 24, on Bun and Deno, and in three browsers, and a branch changing only Markdown skips its tests
- A clock or console sink that throws costs at most one record, never the call that logged
- `index.js` is budgeted at 20 KB gzipped
- A retried batch may deliver a log record twice
- The six levels and the console's `stderr` stay, and an export queue's `report` defaults to `console.warn` from 3.0.0
- A transport is handed a span in a consumer's shape, with millisecond times, and its own copy of each record
- `log.traceHeaders()` hands on a `tracestate`, each member held to W3C's grammar and to OpenTelemetry JS's two limits
- A protobuf response's `partialSuccess` is read by a small decoder of two fields
- Queues sharing a `storage` key each store a `claim` on their payloads, and a queue that starts takes over what is stored

## Working here

- `index.ts` and `otel.ts` hold only the public exports of their entry points. New code joins the
  module whose file name stays true of it, or gets its own. A rule set answering one question —
  what a reader has to check as a whole — lives in one module, or in one folder once it outgrows a
  module.
- `log/deprecated-options/` holds what 3.0.0 deletes or cuts down: the code that serves the
  deprecated options. What a child or clone inherits stays in `log/conf.ts`, the deprecated keys included,
  since a reader checks that rule as a whole.
- Imports point one way: `opentelemetry-adapter/` → `log/` → `tracing/` → `otlp/` →
  `credentials/` → `primitives/`, and inside `otlp/`, `queue/` → `send/`. The decision log names
  each import that runs against it.
- A `// --- name ---` banner divides a source module only where a technical limit stops a split.
- A done `todo.md` item leaves the file: a change a consumer can observe is reworded for them
  under `CHANGELOG.md` → `## Unreleased`; anything else is deleted outright.
- A `todo.md` item states the problem, and working out *how* is part of it: a mechanism it names
  is evidence of the problem, never the prescribed repair.
- A release section opens with a few lines on its most important changes, and each bullet with a
  bold one-sentence tagline of the change, so the taglines alone say what the release holds.
- A release section puts what a consumer must act on under `### Action needed`, right after that
  intro and ahead of `### Everything else`: a rotation advisory, an exposure still open, a change
  that takes effect on upgrade, a deprecation to move off before the next major. One with none omits
  both headings. Thirty flat bullets is where a rotation notice goes unread. v2.4.0 and v2.5.0 call
  the heading `### Security`.
- Tests-first. Tests sit in one file per part of the library, as `tests/otlp.test.ts`, beside the
  doubles they share in `tests/test-doubles.ts`. Import a new test file in `tests/test.ts`, the
  entry the Node and browser runs both load. A test of `@larvit/log/otel` goes in
  `tests/otel-adapter.test.ts`, which only `release-tooling/test-node.mjs` runs. A test that reads
  a built file's text, such as its source map, goes in `tests/bundle.test.ts`, which likewise only
  `release-tooling/test-node.mjs` runs. The suite injects `stdout`, `stderr` and `fetch`, so the same tests cover console + OTLP in both runtimes.
  `tests/cross-origin.test.ts` alone sends through the runtime's own `fetch`, to the server
  `e2e-tests/cross-origin-server.mjs`, which `release-tooling/test-node.mjs` and the browser run
  start.
- Import a module by its `.ts` name: the newest Node runs the suite from the source, where a `.js`
  name doesn't find a file.
- `npm test` runs everything CI does: lint, the Node suite on Node 18 to 26, the same suite on Bun
  and Deno, the browser suite and the collector tests. [README](README.md) → Development has the lint and mutation test commands.
- Print one README section with `markdown-section README.md <fragment of its heading>` instead of
  opening the file, which runs to about 900 lines. The fragment for `log.fetch` in depth is
  `log.fetch`, since the heading's backticks count. Where to look, in the README's order:
  - Audience: the supported runtimes and what semver covers.
  - Transports: a transport and the span it is handed, with that transport's options.
  - Queue exports: retries, storage, the limits and the queue's options.
  - Options: the `Log` options, and each one's default.
  - `log.fetch` in depth: the span a `log.fetch` call records.
  - Credentials in a captured value, under `log.fetch` in depth: what a captured url, header or
    value is redacted to.
  - Footprint: the budgets.
- Don't wait on CodeRabbit: under 10 stars it reviews only when triggered by hand.

## Words

One word per concept, in code, docs and the plan alike:

- **entry**: what one call to a level method, such as `log.info("…")`, makes. OTLP calls it a log
  record; say "log record" only of that wire shape.
- **span**: one timed operation in a trace, such as a `log.fetch` request.
- **payload**: an OTLP `resourceLogs` or `resourceSpans` body, holding log records or spans.
- **queue**: the `Queue`, or any `OtlpQueue`, that a `Log` hands payloads to for export.
- **transport**: a destination a `Log` hands entries to; this library ships two, console and OTLP.

## Scoring run

The project values for `~/.claude/skills/comprehension-panel/seat-prompts.md`:

- `{language}`: TypeScript
- `{kind}`: a zero-dependency logging and tracing library with an OTLP exporter
- `{domain}`: OpenTelemetry logs and traces exported over OTLP/HTTP
- `{domain docs}`: the OpenTelemetry specification
- `{3am question}`: a mobile app's entries stopped reaching the collector overnight and its queue
  dropped batches, or a password showed up in an exported span's `url.full`
