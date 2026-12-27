# Decisions

## The OTLP types and `ResolvedLogConf` stay exported

2026-09-16, the maintainer: the OTLP types (`OtlpSpan`, `OtlpAttribute`, `OtlpLogPayload`,
`OtlpSpanPayload`) and `ResolvedLogConf` stay exported. `log.span` and `log.conf` are public, so
declaration emit requires the first two and the last; queue implementers need the payloads. Serves
README → Goals #8 and #4.

## No level-string shorthand from 3.0.0

2026-09-16, the maintainer: no level-string shorthand; `{ logLevel }` is the one spelling from
3.0.0 (`todo.md` item 01a256c9-99f1-7242-b5d9-b665ae7043ca). Serves README → Goals #1.

## The OTLP endpoint belongs to the OTLP transport

2026-11-15, the maintainer, revising 2026-09-16's "the OTLP endpoint belongs to the queue": the
endpoint, its headers, its protocol and the `fetch` it is sent with are options of `otlpTransport`,
which owns one `Queue`. Through 2.x the `otlp*` options on `Log` and `otlpQueue` keep working as
before on a `Log` with no `transports`: the three shorthands build a default `Queue`, and are
rejected beside an `otlpQueue` they did not build. One `Queue` class, in memory or persisted through
`storage`; a second implementation needs a reason a `storage` cannot give. Serves README → Goals #4.
Valid while `otlpTransport` exports through a `Queue`.

## A `Log` sends through a list of transports

2026-11-15, the maintainer, on a spelling that eight fresh readers, seated from README → Audience,
benched:

- `transports` lists every destination. `consoleTransport` and `otlpTransport` are factory
  functions, and a transport is an object with optional `entry`, `span` and `flush`.
- Each kind of record has its own method, so a later kind ships in a minor as one more optional
  method.
- A list replaces the default one, and a child or clone inherits it. A library author adds to a
  parent's list by spreading `parentLog.conf.transports`.
- Every option a list replaces is deprecated until 3.0.0, the console ones included. An option on
  `Log` that assumes a console transport is implicit;
  `transports: [consoleTransport({ format: "json" })]` is explicit.
- A replaced option beside a list throws, whether the list is the `Log`'s own or inherited.
- The library's own warnings stay on `stderr`, since no transport can be trusted to carry them.
- `otlpTransport` names its endpoint options `baseUrl`, `headers` and `protocol`. The README so
  holds two sets of names, against README → Goals #2, until `todo.md` item 01a256c9-99f1-7242-b5d9-b67a67d15e53 removes the old set in
  3.0.0. The maintainer approved that cost.

The implementing agent, same day, on what that leaves open:

- The deprecated options write no warning. Nearly every configured consumer sets one, so a line per
  `stderr` sink would change the output of code that did not change, in a minor. The `@deprecated`
  tags, the README and the changelog say it instead. The maintainer approved this.
- `log.conf.transports` is unset on a `Log` given no list. What such a `Log` sends to is read from
  `log.conf` at each record, because 2.x documents that a write to `log.conf.format` takes effect
  from the next line. It is one `Log`'s own, so a child cannot inherit it as a list, and it is built
  per call so that a `Log` stays within README → Footprint's 1 KB per instance.
- A clone writes as the `Log` it clones. `plain.clone({ parentLog: listed })` so keeps `plain`'s
  console options and takes no list from `listed`, also where `plain` was given no option, since a
  `Log` with no list writes text to the console.
- Beside a list, `log.conf.colors` and `log.conf.stdout` are not enumerable. `ResolvedLogConf`
  requires both until 3.0.0, and `new Log({ ...log.conf })` would otherwise throw for holding them.
- A transport that throws, throws from the call that logged; a console sink that throws is the
  exception, as "A clock or console sink that throws costs at most one record, never the call that
  logged" says. A `flush()` that rejects, rejects `log.flush()` and `log.end()` once every transport has
  flushed, as a failed `Queue` flush does in 2.x.
- `otlpTransport` rewrites the option names in what its `Queue` throws and reports to `baseUrl` and
  `headers`, the names its caller wrote. The rewrite goes when item 01a256c9-99f1-7242-b5d9-b67a67d15e53 leaves one set of names.
- `TransportSpan` sits in `primitives/`, below `otlp/`, which converts it, and `Transport` and
  `TransportEntry` sit in `log/` with both shipped transports, so every import follows AGENTS →
  "Working here".

Serves README → Goals #1, #2, #4 and #8. Valid while 2.x is maintained; 3.0.0 removes the replaced
options and what they keep alive, the formatter alias and the default queue.

## `colors` precedence, and colour on by default through 2.x

2026-09-17, the maintainer: `colors` precedence is code, then `NO_COLOR`, then `FORCE_COLOR`, then
the default. The default stays on through 2.x: a terminal is a new user's first sight of the
library, and a minor never changes output for a consumer whose env says nothing. Following the TTY
is a 3.0.0 change (`todo.md` item 01a256c9-99f1-7242-b5d9-b673ad4b3da1); Rails' always-on `colorize_logging` is the precedent for what
unconditional colour costs log pipelines. Serves README → Goals #1 and #8. Valid while text is the
default format.

## `Log` and `Queue` each own a `clock`

2026-09-18, the implementing agent: `Log` and `Queue` each own a `clock`, because each is usable
without the other. A `Log` passes its clock to the default `Queue` it builds; a `Queue` the consumer
built keeps its own, like its endpoint, since a `Log` must not mutate a queue it may share. Serves
README → Goals #4. Valid while a queue is independently constructible.

## `Clock` hands back the platform's timer handle

2026-09-18, the implementing agent: `Clock` is `{ now, setTimeout, clearTimeout }` with an exported
`TimerHandle`, not a `setTimeout` returning a cancel function. `unref` needs the real handle to keep
a pending batch or retry from holding a Node or Deno process alive, and every timer the queue sets
for them is unref'd; the `| number` arm is what lets a browser, React Native or test clock type-check against types built
with `"types": ["node"]`. A clock that delegates to platform timers is unref'd like the system one;
only Deno's numeric `unrefTimer` is skipped for an injected clock, whose id may not be Deno's.
Serves README → Goals #9. Valid while a pending batch or retry must not hold the process open.

## `clock` is a supported option

2026-09-18, the implementing agent: `clock` is a supported option, not a test-only seam. Applies
the technical principle "Functional core, imperative shell". Valid while a delegating clock leaves
process-exit behaviour intact.

## A `Log` and a `Queue` default their clock, and a `Log` its randomness

2026-11-10, the maintainer: a `Log` and a `Queue` use the system clock unless their `clock` option
says otherwise, and a `Log` draws trace and span ids from `globalThis.crypto`, else `Math.random`,
unless its `randomBytes` option says otherwise. Asking the caller for either would break Goal 1
("Simple to use") and Goal 2 ("Useful with no config"). This departs from the technical principle
"Sane defaults", which has a library ask for its clock and randomness. Item
01a254b3-c88a-7190-a61e-9afb80b778bb of the plan that keeps the technical principles will give
"Sane defaults" an exception for a library whose goals ask that it work with no config, where a
documented option overrides each default. The `clock` and `randomBytes` options are documented, so
that item ends the departure for both, and then
`todo.md` item 01a256c9-99f1-7242-b5d9-b6472ae8d5cc rewords this entry to cite the principle as
applied. Serves README → Goals #1 and #2. Valid while Goal 2 asks for a logger useful with no config.

## A required `Resolved*Conf` key is added in a minor and removed in a major

2026-09-18, the implementing agent: adding a key to `ResolvedLogConf`/`ResolvedQueueConf`'s required
half ships in a minor; removing one, or making it optional, waits for a major, because a consumer
reading that key stops compiling. They are output types describing what the library produces; a
consumer hand-building one is writing a test double, not running existing code. Serves README →
Goals #8.

## This library's own warnings are written once per `stderr` sink

2026-09-18, the implementing agent: a deprecation, or a setting this library cannot use, is written
once per `stderr` sink through the instance's formatter at `warn`, whatever `logLevel` is. The
options a `transports` list replaces are deprecated without a warning, for the reason "A `Log` sends
through a list of transports" gives. Instances sharing the default `console.error` share that one
warning; a sink the caller injects gets its own, which keeps a test independent of run order. A `warnOnce` message is literal: anything varying in it
breaks the once-only rule. Every such line opens with `@larvit/log: `, part of that literal, so an
app developer can tell which dependency emitted one about code they may not own. A `Queue`'s failure
lines through `report` carry no prefix, since they report that developer's own setup; its
plain-`http:` `Authorization` warning is a warning, and keeps it. Serves README → Goals #1. Writing
to `stderr` is checked against `logging.md` in "The six levels and the console's `stderr` stay, and an export queue's `report` defaults to `console.warn` from 3.0.0".
Valid while this library writes its own warnings to a `stderr` sink.

## `otlpHttpBaseURI` userinfo becomes an `Authorization: Basic` header

2026-09-19, the implementing agent: `otlpHttpBaseURI` userinfo is sent as an `Authorization: Basic`
header, never in the request url. WHATWG `fetch` refuses a url carrying credentials and quotes that
url into the `TypeError`, so keeping them there made basic auth unusable on Node and in browsers and
leaked them into the report line of every failed attempt. A `Queue` keeps its `Content-Type` and any
endpoint `Authorization` in one `Headers` and applies `otlpAdditionalHeaders` onto a copy per send,
so a name overrides by any casing where the object spread this replaced could not, a rotated token
reaches the next send, and a header the caller got wrong fails that export instead of the
construction of their `Log`. A colon in the user-id is passed through rather than rejected: RFC 7617
forbids it and a server splits on the first one, so there is no reading to salvage. Only `http:` and
`https:` are accepted, both because nothing else is fetchable and because any other scheme written
without `//` parses to an opaque path, where the userinfo stays in `pathname` and the
credential-free url cannot be built from its parts. `btoa` is assumed present beside `TextEncoder`,
on the same floor as "`ProtoWriter.string` uses `TextEncoder` with no fallback": Hermes added both
(facebook/hermes#1178) and React Native has shipped them since 0.74. Both spellings stand per "Both
credential spellings stay, and their combination warns". Serves README → Goals #3 and #7. Valid
while `otlpTransport` exports through a `Queue`.

## `log.fetch` traces only `http:` and `https:` urls

2026-09-19, the implementing agent: `log.fetch` traces only urls that resolve to `http:`/`https:`,
the floor the queue's endpoint already takes. A scheme written without `//` parses to an opaque
path, where `URL.origin` is the string `"null"` and the userinfo stays in `pathname`, so `url.full`
cannot be rebuilt from the parts without shipping what the url holds — credentials, or a whole
`data:` payload. A `blob:`, `data:` or `file:` read is a local one, not a network call worth a
client span. It ships in a minor rather than waiting for 3.0.0 because it is the security fix
itself, and what it drops is telemetry for urls nobody traces over the network: the timing and
status of those spans were right, their `url.full` (`nulluser:pass@host/x`,
`https://example.comhttps://example.com/uuid`) was not. Serves README → Goals #6 and #7. Valid while
`url.full` is built from `origin` + `pathname`.

## `log.fetch` passes url userinfo through, and redacts it in its own span's status

2026-09-20 by the implementing agent, amended 2026-09-29 by the maintainer: a `log.fetch` url
carrying userinfo reaches the runtime's `fetch` untouched, and its span's status replaces that url,
as the runtime quotes it back, with its redacted form. A rejection forwarded to `end({ error })` has
its userinfo redacted in place, as any status message does. Turning the userinfo into an
`Authorization: Basic` header, as `otlpHttpBaseURI` does with the same spelling, is what README →
`log.fetch` in depth forbids of it: "The request differs from yours only by `traceparent`" and
"never a success the platform would have refused". The two spellings differ because the queue's
endpoint is this library's own request to make, where `log.fetch`'s is the caller's, so the same
string means "authenticate me" in one and "mirror what my runtime does with this" in the other.
React Native does put them on the wire, on one of its two platforms: `whatwg-fetch` hands the url to
`XMLHttpRequest.open` untouched and sets no header, iOS keeps the userinfo through `[RCTConvert
NSURL:]` and runs `NSURLSession` with no challenge delegate, so the system answers
`WWW-Authenticate` with the credentials, while Android passes the string to
`Request.Builder().url()` and OkHttp derives no `Authorization` from it — leaving the caller a 401,
and writing the userinfo out only in a plain-`http:` proxy's request line. Same at `v0.74.0` and at
`main` on 2026-09-20. Mirroring keeps that the platform's behaviour. It ships in a minor on the
precedent of the entry above, being the security fix itself. Serves README → Goals #3 and #7. Valid
while `log.fetch` is a drop-in for the runtime's `fetch`.

## A captured value holding a credential records `REDACTED`

2026-09-20 by the implementing agent, header names revised 2026-09-30 and v2.4.0's text rule
restored 2026-10-03 by the maintainer: a value `log.fetch` copies onto a span records `REDACTED`
where it holds a credential: a header value whole, a query key or value whole where its url holds
userinfo, and a listed key's value in place, per README → Goals #7, "Credentials never leave". One
rule for captured header values and for the query values `captureQuery` keeps — and for a query key,
since a url written as a bare key reaches `url.full` the same way its value would — because the same
credentialed url arrives by every one of those routes and separate rules would disagree the way the
two allow-lists used to. A value no header-name rule below covers is redacted where, parsed whole as
a url, it holds a credential, or where its text holds userinfo after `//`, `\\`, `/\` or `\/`, or a
listed key after a `?`, `&`, `#` or `;`. The `//` rule is v2.4.0's, so 2.5.0 redacts all v2.4.0 did. A header goes by name where its name,
ignoring case, matches Elastic APM's default `sanitize_field_names` (`password`, `passwd`, `pwd`,
`secret`, `*key`, `*token*`, `*session*`, `*credit*`, `*card*`, `*auth*`, `set-cookie`,
`*principal*`) or is `cookie`, the spec's optional addition
(https://github.com/elastic/apm/blob/main/specs/agents/sanitization.md). Elastic's is the one
published cross-agent spec that requires redacting request and response headers: OTel redacts no
header value, Datadog's tracers only in AppSec, and Datadog's eight exact names there miss
`x-api-key` and every `x-*-token`; the four RFC 9110 and RFC 6265 names 2.3.0 hard-coded missed them
too. Redacting rather than rejecting the allow-list entry is what a minor allows — README → Audience
deprecates a breaking change in a 2.x minor first, and the leak is open now — and it matches the
stance the query-key list already took. `REDACTED` over dropping the attribute keeps the telemetry
reader's "was the header there?", so a false hit costs a value, never the header's presence. Valid
while Elastic's default list is the published one.

## Every rule on credentials in a span sits in one folder

2026-09-20, the implementing agent: every rule deciding whether a credential reaches a span sits in
one place, grouped by that question and not by the caller asking it, so `parseHttpUrl` and
`buildUrlFull` are there and not beside `log.fetch`. README → Goals #7 is checkable only against
the whole set, and the rules used to sit in two places ~800 lines apart with the call running
upward and no comment at either end naming the other. Neither a comment there nor this
entry lists the routes in: prose has nothing keeping a count true, and the
userinfo-free-by-construction choices at the `log.fetch` call site are not rules it holds. Scoped
to spans because the remaining credential rules are the queue's. 2026-11-13, the release review of 2.6.0: one module outgrew one read, so the place is
the folder `credentials/`, a module per kind of value, which `credentials/span-values.ts` maps in
its opening comment. The folder sits below `otlp/`, since the queue's plain-`http:` warning reads
the header-name rule `isCredentialHeaderName` too. 2026-11-16, the implementing agent: the comprehension
seats read `parseHttpUrl` as `log.fetch`'s filter, but it stays in `credentials/url-full.ts`, beside
`buildUrlFull`. For a url it rejects, `buildUrlFull` would put userinfo or a `data:` payload in
`url.full`. `redactedAsUrl` calls it too, so a move to `tracing/` would run the imports against
their order. Serves README → Goals #7 and code health. Valid
while a rule on a span's credentials has no reason to sit beside its caller.

## `format` is the formatter's one name, `entryFormatter` its alias until 3.0.0

2026-09-21, the implementing agent, on the maintainer's choice of `format`: `format` is the
formatter's one name, and `conf.entryFormatter` a deprecated alias of it, read and write, until
3.0.0 drops both. `entryFormatter` is the same setting as `format`, winning over a `"text"`/`"json"`
one as 2.x documented, and two *different* formatters throw: nothing can hold that combination yet,
while rejecting the documented one would break a minor. The alias stays because v2.3.0 filled
`conf.entryFormatter` on every instance, whichever spelling set the formatter; it is one
module-level descriptor, because a closure pair per `Log` measured 1347 bytes against README →
Footprint's 1 KB, on `node:22-bookworm-slim` over 50 000 retained instances. Serves README → Goals
#1 for the one name, README → Goals #8 for the alias. Valid until `todo.md` item 01a256c9-99f1-7242-b5d9-b67bedb1366e removes
`entryFormatter` in 3.0.0.

2026-09-28, the maintainer, superseding the alias above on `log.conf`: `conf.format` keeps v2.3.0's
read type, per README → Audience: it never holds a function, and a string written beside
`entryFormatter` reads back as written. A function formatter reads back from `conf.entryFormatter`
alone and wins over any `conf.format`, as in v2.3.0, so writing `conf.format` on a
function-formatted instance changes nothing. Reading or writing `conf.entryFormatter` does not warn,
since 2.x has no other spelling to move to. Its `@deprecated` tag stays and names 3.0.0's
`conf.format`, because README → Audience deprecates every 3.0.0 break in a minor first. A parent
built by another copy of this module hands its child only a function, its built-in formatters
included, so writing that child's `conf.format` changes nothing either.

2026-11-15, the implementing agent, confirmed by the maintainer, correcting the paragraph above:
`transports` makes `format` on a `Log` a deprecated name too, removed in 3.0.0, so `conf.format` is
not where a reader moves to. The `@deprecated` tag and the warning name `consoleTransport({ format })`
instead; `conf.format` still never holds a function before 3.0.0.

2026-10-03, the maintainer, superseding the reason above for reads: a read of `conf.entryFormatter`
still does not warn, though 2.5.0's `resolveFormatter` replaces it. The reader is almost always a
library handed a consumer's `Log`, so the warning would reach an app developer who cannot change
that library's code. Each of this library's own reads would also need a way to skip the warning,
which adds to the formatter code, already the hardest part to hold in one's head (code
health). The `@deprecated` tag now points reads at `resolveFormatter(log.conf)`. The tag and the
CHANGELOG announce the break, and so will `MIGRATION.md` once `todo.md` item 01a256c9-99f1-7242-b5d9-b66aa610728f writes it, as README
→ Goals #8 asks.

## `ResolvedLogConf` keeps `entryFormatter` required

2026-09-21, the implementing agent: `ResolvedLogConf` keeps `entryFormatter` in its required half
while the property is non-enumerable, so a spread's type promises a formatter the spread does not
carry. Accepted rather than fixed: v2.3.0 shipped the member required and a minor may not narrow it,
per the required-half entry above, and no type can say "non-enumerable". `todo.md` item 01a256c9-99f1-7242-b5d9-b67bedb1366e
closes it. Serves README → Goals #8. Valid until 3.0.0 removes `entryFormatter`.

## A query key is redacted by Datadog's suffix rule

2026-09-30, the maintainer, choosing from published defaults over names guessed one by one: a query
key records `REDACTED` when, ignoring case, `-` and `_`, it ends in a term of Datadog's default
query obfuscation (`DD_TRACE_OBFUSCATION_QUERY_STRING_REGEXP` as dd-trace-py documents it, whose
password terms take a trailing `1` or `2`), `key`, `credential` or `sig`, or is one of the names a
primary source documents a credential under in a url: Azure Functions' `code`, OIDC logout's
`id_token_hint`, GCS V2's `GoogleAccessId`. The names OTel semconv's default lists (main on
2026-09-30: `AWSAccessKeyId`, `Signature`, `sig`, `X-Amz-Credential`, `X-Amz-Security-Token`,
`X-Amz-Signature`, `X-Goog-Signature`) all match. Datadog's is the one widely deployed default built
for query keys; semconv's covers signed urls only, and Elastic, Sentry and Django skip the query or
redact every value. Semconv asks for case-sensitive matching, which only narrows its own list, so
matching more breaks no spec.

A false hit such as `oauth`, `bypass` or `design` costs the reader a value, never the key. The rest
of a presigned url is kept, because `X-Amz-Date` and `X-Amz-Expires` are what README → Audience #3
reads to explain a 403.

Serves README → Goals #7; over-redaction in a minor stands on the 2026-09-20 captured-value entry.
Valid while Datadog's default and semconv's list stay within these terms.

## An unsampled `traceparent` drops the span, never the entries

2026-09-25, the maintainer: an incoming `traceparent` with the sampled flag off drops the span,
never the entries. OTel's stable logs spec defines no sampling; a record links to its trace by
id, so an unsampled request's `log.error` still reaches the log store. Serves README → Goals #6.
Valid until OTel's trace-based log filtering is stable and on by default.

## An empty `logLevel` logs at `info` and warns

2026-09-25, the maintainer: an empty `logLevel` (`""`, as compose's `${LOG_LEVEL}` substitutes
for an unset variable) is a value the caller wrote: it logs at `"info"` and
warns once, like any other unknown level, so the operator sees the empty substitution. Only
`undefined` means unset. Serves README → Goals #1. Valid while an unknown `logLevel` logs at the
default and warns.

## The default `Queue` lives in `conf.otlpQueue`

2026-09-27, the implementing agent: the default `Queue` a `Log` builds from the `otlp*` shorthand
lives in `conf.otlpQueue`, beside the shorthand it was built from. A `parentLog` is any `LogInt`,
whose `conf` holds every setting a child reads from it, so only there does the queue share through a
wrapper; and 3.0.0's plan (`todo.md` item 01a256c9-99f1-7242-b5d9-b67a67d15e53) moves every OTLP setting into the OTLP transport, so
moving the queue off `conf` before then would move it twice. Only a queue this library built may sit beside the
shorthand, and only beside exactly the endpoint its own conf holds; a queue the consumer built is
rejected beside any shorthand, even an identical one. It leaves `JSON.stringify(log.conf)` circular.
"A stringified `Queue` carries its `conf`" fixes that on the `Queue`, so the queue can stay on
`conf`. Serves README → Goals #4. Valid until 3.0.0 clears the shorthand from `conf`.

## A v2.3.0 copy's child loses a function formatter

2026-09-28, the maintainer: a child built by a library's own v2.3.0 copy under a 2.4.0 parent logs
default text when the parent has a function formatter, because v2.3.0 copies
`Object.keys(parentLog.conf)` and `conf.entryFormatter` is non-enumerable from 2.4.0. Accepted:
README → Audience lets enumerability change in a minor, and making the alias enumerable again
hands it back to a spread of `log.conf` as an option the caller never wrote. Serves README → Goals
#8, and works against #4 until `todo.md` item 01a256c9-99f1-7242-b5d9-b67bedb1366e removes `entryFormatter`.

## The comprehension baseline

2026-09-27, the maintainer: the comprehension baseline is the 2026-09-27 four-seat panel at
depth 1 — 6/10 overall; Navigation 7, Locality 5.25, Shape 6, Self-sufficiency 6 — and a later
four-seat run at the same depth may not score lower. Comprehension work ships in the release it
is found in, ahead of that release's other items. Serves code health. Valid until a later
run at or above 7.0 replaces the baseline; the plan's floor item, whose tagline opens `Reach the
comprehension floor:`, measures it, and files the next items while a score stays under.

2026-10-03, the maintainer: a chunk under the floor merges while no score drops below this
baseline, so each chunk leaves the code no harder to read; the 2026-10-03 run scored Navigation
7.1, Locality 5.5, Shape 6.25, Self-sufficiency 6.25, overall 6.1, and merged.

2026-10-26, the maintainer: the work to reach the floor is specific items, each lifting a place the
seats named, and one item, the plan's floor item, that scores again once they ship. While a score stays
under 7.0, that item files the next specific items and a successor of itself, so the floor is
pursued without one open-ended item.

## A stringified `Queue` carries its `conf`, less `storage` from 2.5.0

2026-09-28, the maintainer: `JSON.stringify` of a `Queue`, and so of `log.conf`, carries the queue's
`conf` and none of its working state — items, timers, scheduler — which is what made it circular.
From 2.5.0 `storage` is non-enumerable on `queue.conf`, so neither a stringify nor a spread carries
it: what it holds reaches nothing but the queue it restores, and a browser's `localStorage` holds
the origin's session tokens. That is data the app never handed this library as configuration; a
credential in `conf` is one the app wrote there itself. Credentials in that `conf` stringify as
written, as `log.conf`'s own `otlp*` keys beside a queue built from them already do: README →
Credentials in a captured value stops at what this library emits, and redacting in a `toJSON` would
be a second spelling of `todo.md` item 01a256c9-99f1-7242-b5d9-b67da23b655c, which keeps credentials off `conf` from 3.0.0. Serves
README → Goals #7. Valid until 3.0.0 keeps credentials off `log.conf` and `queue.conf`.

## Every credential header over plain `http:` warns once, and `acceptPlainHttpCredentials` silences it

2026-11-08, the maintainer, on two open questions: the header-name rule
`SENSITIVE_HEADER_NAME` stays as it is. It is the rule already tested for redaction, and a longer
list of vendor names, such as `x-honeycomb-team`, needs a published source, and none has been
chosen. The opt-out gets a new name covering every credential header, since the warning it silences
no longer covers `Authorization` alone and an option does no more than its name says (README →
Goals #1). The new name is `acceptPlainHttpCredentials`. 2026-11-09, the maintainer: the first
name, `acceptPlainHttpAuthorization`, was never in a release, since it first appeared under 2.5.0's
unreleased changes, so Goals #8 gives it no claim. It is dropped and never ships: no alias, no
deprecation line. Valid while no published list of credential header names is chosen.

2026-10-28, the maintainer: every credential header warns, not only `Authorization`. A header
crossing plain `http:` exposes its value whatever its name, so the check covers every name the
header-name rule above redacts, such as `api-key`, with one line per header name, and the
2026-09-28 paragraph below holds for each of them.

2026-09-28, the maintainer: an `http:` `otlpHttpBaseURI` naming a host other than `localhost`,
`127.0.0.0/8` or `::1` warns when a send carries an `Authorization`, from `user:pass@` or
`otlpAdditionalHeaders`, and still sends. It is checked at each send, so a header set later warns
too, and written once per sink, host and source: through the Log's `stderr` at `warn` for a queue a
Log built, else the queue's `report`. The line names the host and the header, never its value. Both
spellings warn, so moving the credential never silences the exposure; refusing would break the
in-cluster `http:` collector, a deliberate and common setup. 2026-09-30, the maintainer: a `Queue`
given `acceptPlainHttpCredentials: true` (the name above) does not warn, the opt-out for a network
the consumer trusts; it sits on the queue alone, which owns the endpoint. Serves README → Goals #7,
"Credentials never leave", on the wire, without spending #8. No expiry: the setups it serves are
not all known. Its `stderr` route is checked against `logging.md` in
"The six levels and the console's `stderr` stay, and an export queue's `report` defaults to `console.warn` from 3.0.0".

## `resolveFormatter` is exported

2026-09-28, the maintainer: the resolver from a conf to the `EntryFormatter` it writes with is
exported, so a library author handed a conf renders a line the way the instance does once 3.0.0
takes `conf.entryFormatter` away. Serves README → Goals #1 and Audience #2; an export is a minor
under #8.

## Both credential spellings stay, and their combination warns

2026-09-28, the maintainer: `user:pass@` in `otlpHttpBaseURI` and `otlpAdditionalHeaders: {
Authorization }` both stay: a vendor hands the endpoint over as one `https://id:token@host` string,
the only shape one env var carries, and a bearer token has no userinfo spelling. The two can
disagree, so setting both warns once per `report` sink, or per `stderr` for a queue a `Log` built,
in 2.x, and throws when the queue is built from 3.0.0 (`todo.md` item 01a256c9-99f1-7242-b5d9-b6689f6bc9e7): v2.4.0 documents the
header winning, so rejecting the combination sooner would spend README → Goals #8. A header added
later is not rechecked. Serves README → Goals #1.

## Inherited `otlpAdditionalHeaders` follow the endpoint's origin

2026-09-28, the implementing agent: a child or clone naming its own `otlpHttpBaseURI` inherits
`otlpAdditionalHeaders` only from a source with no endpoint or one of the same origin, the line
fetch draws when a redirect drops `Authorization`; a new path on the same collector keeps working.
Serves README → Goals #7, "Credentials never leave", on the wire.

## Metrics will come with instruments that aggregate for the caller

2026-10-28, the maintainer: when metrics ship, the caller records measurements and this library
aggregates them. It keeps the running totals, a stable `startTimeUnixNano` and bucket boundaries
that match across a series. A caller left to aggregate needs a second library, which README → Goals
#1 counts against. An earlier choice, that the caller hands over points it aggregated itself to keep
the API and the bundle small (Goals #1 and #5), is dropped. Which instruments ship, and how they are
collected without holding a process open (Goals #9), is `todo.md` item 01a256c9-99f1-7242-b5d9-b67ceb99c89c's. Valid until item 01a256c9-99f1-7242-b5d9-b67ceb99c89c
ships; then the README documents it.

## `ProtoWriter.string` uses `TextEncoder` with no fallback

2026-09-17, the maintainer: `new TextEncoder()` in `ProtoWriter.string` has no fallback. Hermes has
had the global since React Native 0.74 (Expo SDK 51 changelog, 2024-05-07), and every supported
React Native has it. Serves README → Goals #5. Valid while README → Audience → Runtimes requires
`TextEncoder`.

## The protobuf encoder stays

2026-09-16, the maintainer: the protobuf encoder stays. Collectors that reject JSON are real, and
the published `index.js`, encoder included, was 4.7 KB gzipped then. Serves README → Goals #6.
Valid while `index.js` stays within README → Footprint.

## In text, a plain space ends a credential and no other whitespace does

2026-11-08, the maintainer: where a credential sits in text that is not a whole url, such as a span
status message, userinfo (`SLASHED_USERINFO`, `URL_DELIMITER`) and a listed query key's value
(`redactTextQueryKeys`) end at a plain space and at no other whitespace. A url parser keeps a
no-break space, `\v`, `\f`, U+2028 and the like in both, so ending there would export the rest of the
credential, and prose such as `see //host and mail a@b` stays readable. Serves README → Goals #7.
Valid while a url parser keeps such whitespace in userinfo and a query value.

## A platform read stays a default, and a consumer injects through `colors`, `clock` and `fetch`

2026-11-13, the implementing agent: `colorsFromEnv`, `parseHttpUrl` and `unref` take the value they
read, and `processEnv` and `denoUnrefTimer` read it at their callers. `pageHref` reads the global
object it is handed, `globalThis` by default. No option is added
for these reads: a consumer already injects through `colors`, which beats the env, through `clock`,
whose timers `unref` handles, and through an absolute url, which needs no page address. A further
option would grow the documented surface for what only a default reads. Applies the technical
principle "Functional core, imperative shell". The suite tests `colorsFromEnv` and `unref` with
the value passed in, and `pageHref` with a stand-in for the global object. A test hands a `Queue`
or `otlpTransport` its `fetch`, and a `Log` its `fetch` option, which `log.fetch` and the queue built
from `otlpHttpBaseURI` send through. The suite swaps a global by name only in the tests of the default
that reads it:
- `Deno` and `setTimeout`, to prove that only the system clock's timer ids reach `Deno.unrefTimer`.
- `fetch`, to prove a `Log` handed none sends through the global (one installed after the `Log` was made
  too), and to prove that code handed a `fetch` leaves the global alone.
- `performance`, to prove the OpenTelemetry adapter reads `performance.timeOrigin`.
- `process`, to prove the colour default reads the env, and the colour warning reads stdout's TTY flag.
- `Request`, to prove `log.fetch` traces a call on a runtime without one.

One test swaps `URL` to count the parses `redactedQuery` makes, since that function takes no
parser. Serves README → Goals #2 and #5. Valid while no
consumer needs the page address or the env injected apart from these.

2026-11-16, the implementing agent: `Log` gains a `fetch` option, because `log.fetch` and the queue built
from `otlpHttpBaseURI` send through the network, and none of `colors`, `clock` or an absolute url
replaces that. A consumer needs it for `expo/fetch`, a fetch that pins TLS or a test that records the
requests, and a test that swaps the global instead cannot run beside another. The spelling is `fetch`,
as `Queue` and `otlpTransport` already spell it. A panel of a server app developer, a library author
and a mobile app developer picked it unanimously over `httpClient` and `fetchImpl`, since `httpClient`
reads as taking an object and `fetchImpl` as another option than the queue's. A `Log` does not hand
the function on as a method of `conf`, since a browser's `fetch` throws then. The option stays out of
`Log`'s second constructor parameter, which carries only what this library passes.

## A constructor parameter marked "Not part of the API" carries what only this library passes

2026-11-13, the implementing agent, in the release review of 2.6.0: `Queue`'s second parameter
`warn` and `Log`'s second parameter are each passed only by this library, and each says so in the
JSDoc its published type carries. README documents neither, and a caller who passes one gets no
promise from Goal 8. Only a major removes either parameter, but a minor may change what one
carries.

2026-11-14, the implementing agent: `Log`'s second parameter changes from 2.6.0's
`cloneSettings`, a clone's settings already inherited, to 2.7.0's `cloneOf`, the `Log` it clones.
`log/conf.ts` → `resolveConf` can then read the caller's options before it inherits anything, so
one function makes the whole conf. Serves code health; bounded by README → Goals #8. Valid until
3.0.0, where `todo.md` item 01a256c9-99f1-7242-b5d9-b664ab31e07b takes both off the published constructors.

## The package publishes one bundled file per entry point, built from a module per part

2026-11-13, the implementing agent, on the maintainer's request for source files in folders: the
source is `index.ts`, holding only the public exports, and one module per part under `log/`,
`credentials/`, `otlp/`, `primitives/` and `tracing/`. esbuild bundles them into the one `index.js` the package has
always published, shortening syntax as it goes, and `uglifyjs -m` minifies it as before.
Publishing the compiler's modules instead would stop a minifier shortening any name one module
exports to another, and a browser without a bundler would fetch about thirty files. Measured in
the repo's container image at the split, the bundle was 11366 bytes gzipped against 11480 for the
single source file. Declarations are not bundled:
`types/` mirrors the modules, and `types/index.d.ts` names the public ones. The compiled suite
tests the bundle through `index.js`, and the newest Node's run from the source tests the modules
(see "CI is one `Gate` job"). A test that imports a module directly never tests the bundle, so it
suits a pure rule and never what the bundler or minifier could change.
Imports point one way, `log/` → `tracing/` → `otlp/` → `credentials/` → `primitives/`, and no
import runs against it: `Log` hands `tracing/` plain values (`SpanOrigin`, `SpanHost`, and
`FetchTrace` with its `fetch` and `warn` functions), so `tracing/` never names `Log`. Building those values added
263 bytes gzipped, 11608 to 11871. Serves code health and
README → Goals #5; applies the technical principle "Compose, do not entangle". Valid while every
supported runtime loads one ESM file.

2026-11-15, the implementing agent: `otel.ts` is a second entry point,
bundled the same way into `otel.js` by `release-tooling/bundle.mjs`, with `@opentelemetry/api` left
as an import so the app's instrumentation shares that one copy. `otel.js` carries its own copy of
the few core modules it imports, 2652 bytes gzipped in all, so it never loads `index.js` and an app
that doesn't import it doesn't load anything new. One consequence: the once-per-sink record of written
warnings exists once per bundle.

2026-12-08, the implementing agent: uglify-js also compresses the bundle and shortens its
top-level names, and the source maps carry the sources.

## The OpenTelemetry adapter exports a span through the `Log` handed to `runWithLog`, redacted as a `log.fetch` span is

2026-11-15, the implementing agent, on what the maintainer settled on
2026-11-14: a second entry point of this package, nesting by OpenTelemetry's own context manager,
and the `Log` handed over explicitly at the request's edge. What that left open:

- **Names.** `logTracerProvider()` and `runWithLog(log, callback)` from `@larvit/log/otel`. A panel
  of three readers seated from README → Audience picked them in two rounds: `withLog` read as a
  wrapper that returns a function, `otelTracerProvider` as OpenTelemetry's own provider, and a
  class with `new` as something to configure.
- **A span with no `Log` in its context is not recorded.** The provider takes no fallback `Log`,
  since that would be a hidden global (README → Goals #10). Such a span, and one under an unsampled
  `Log`, passes its parent's ids on so propagation still names the caller.
- **Each string attribute, the span's name and its status message are read as `log.fetch`'s status
  message is, and as a url where one parses** (README → Goals #7). An instrumentation may put a url
  in any of them, and no list of attribute names would keep up with every instrumentation's, so no
  value is trusted by its key. Three kinds of key are read by name. A header attribute,
  `http.request.header.<name>` or `http.response.header.<name>`, takes the header-name rule, as a
  header `log.fetch` captures does. `url.query` and `url.fragment` are written without their `?` and
  `#` in OpenTelemetry's semantic conventions, and the text rules find a pair only after one. A
  value starting with `/` or `?` is read as a relative url, so `url.path` and the older
  `http.target` get the path rules. A value with nothing to redact stays as recorded: re-serialising
  a url would change what a dashboard groups on. The `Log`'s context is the app's own and goes out
  as written, as on a `log.fetch` span.
- **What an `OtlpSpan` cannot hold is left out and counted.** Its `events` and `links` are typed
  empty and its attribute values are strings, and README → Audience lets only a major widen a type
  a consumer reads. So an event, a link and a list-valued attribute raise the span's dropped
  counts, which is what OTLP's fields are for (README → Goals #6).
- **The tracer's name and version travel as `otel.scope.name` and `otel.scope.version`.** A
  transport is handed a span and no scope, and these are the attributes OpenTelemetry's
  specification gives an exporter without a scope field ("Instrumentation Scope" under its
  non-OTLP compatibility mappings).
- **A number below `performance.timeOrigin` is a `performance.now()` reading,** as
  `timeInputToHrTime` in `@opentelemetry/core` reads it, since instrumentation is written against
  that SDK.
- **The adapter reads the `Log`'s transports from its documented fields.** `RecordedSpan.end`
  calls `log/transport.ts` → `transportsOf(log.conf)` and hands the
  list, with `log.sampled`, to `tracing/spans.ts` → `exportSpan`. `Log` builds its own list with
  the same function, so the rule "`transports`, or else what the deprecated options make" has one
  home. A method on `Log` for the hand-off would add a public member, and README → Goals #2 counts
  the public surface. `Log` passes that function its deprecated console, and the adapter doesn't
  pass one: it exports only spans, which no console takes.
- **The peer range is `>=1.3.0 <2`,** the floor OpenTelemetry's own `sdk-trace-base` accepts.
- **The suite covers the adapter outside a browser only,** in `tests/otel-adapter.test.ts`, which
  `release-tooling/test-node.mjs` runs after `tests/test.ts`. The browser run serves the compiled
  modules with no bundler, which cannot resolve the bare `@opentelemetry/api` import.

Serves README → Goals #2 and #4. Valid while the adapter ships from this package.

## CI is one `Gate` job that tests the source on the newest Node and one build on Node 18 to 24, on Bun and Deno, and in three browsers, and a branch changing only Markdown skips its tests

2026-12-08, lilleman's ask through the plan's CI gate item. `release-tooling/gate.mjs` installs
once, in an image on the newest Node it tests, and there lints the source, builds, and runs the
suite from the source. It then runs that build's suite on each older Node, on Bun, on Deno and in
three browsers, from a read-only mount, and that build's `index.js` against a real collector, on the host.
`npm test` runs it locally as `.github/workflows/push.yaml` does.

- **One job, not eight.** The `larvit` org shares 20 concurrent hosted jobs, and with six branches
  pushing, an eight-job run waited about 6.5 minutes for slots. Six of a push's 13.5 job-minutes
  went to installing the same packages eight times.
- **The newest Node runs the suite from the source, and every other runtime tests the build that
  is published.** lilleman asked on 2026-12-08 that the source run under Node's type stripping,
  and stay so. A run from the source proves that, and tests the modules without a compile. Node 18
  and 20 can't strip types, so they need the compiled suite. Node 22, 24, Bun, Deno and the browsers
  run it too, so a fault of the bundle still fails the gate. `tests/bundle.test.ts` checks the built
  files' text on every runtime that runs the suite outside a browser.
- **The gate builds once.** Each Node version used to install and build for itself, so Node 18
  tested a build nobody publishes. What the gate no longer proves is that esbuild and tsc run on
  Node 18 to 24: no consumer builds this package, and a contributor builds in the `Dockerfile`'s
  image.
- **`gate.mjs` names all five Node images, one Bun image and one Deno image, and Renovate keeps each on its
  major.** The `Dockerfile`'s default, which Renovate may move to a new major, is the Node of `npm run test-mutation` alone.
- **A branch that changes only Markdown skips the tests and reports green,** since no test, build
  or lint step reads a Markdown file, and 78 of 200 commits on `main` changed only Markdown. A
  `paths-ignore` filter would leave the required check unreported and block the merge. `main` never
  skips. `publish.yaml` takes only a `main` run's build, so it never picks a branch's skipped run
  at the release's commit.

Serves README → Goals #3, whose signal is what CI proves, and code health: a gate that answers in
minutes is run before every merge. Valid while the org's job slots are shared, and while no test,
build or lint step reads a Markdown file: one that does ends the skip.

## A clock or console sink that throws costs at most one record, never the call that logged

2026-12-08, the implementing agent: where an injected `clock.now()`, `stdout` or `stderr` throws
during a level method, a library warning or `log.fetch`, the record being written is lost and the
call returns as usual. A level method loses its entry, `consoleTransport` and the console its line,
the library's own warning its line, and `log.fetch` its span. A log call that throws turns a broken
sink into a broken app, which a reader of a call that only logs wouldn't guess. Serves README →
Goals #1, and applies the technical principle "Handle errors explicitly, as values". A transport
that throws still throws, as "A `Log` sends through a list of transports" says.

2026-12-09, the implementing agent: a throw from a queue's clock's `setTimeout` or `clearTimeout`
doesn't cost an item. The error goes to a `flush()` waiting on the round it stops, or else to the queue's
`report`, and the items stay queued.

Valid while the clock and the console sinks are injectable.

## `index.js` is budgeted at 20 KB gzipped

2026-12-08, the implementing agent, under the plan item that let it shrink the build or restate
the budget: README → Footprint budgets `index.js` at 13 KB gzipped, 13312 bytes, where it said
10 KB. Measured in the repo's container image with `gzip -9`, `index.js` was 14212 bytes before
this change. uglify-js now also compresses, and shortens every top-level name but the exports',
which brought it to 12619 bytes, its `sourceMappingURL` comment included. Getting under 10240
bytes would take 2379 more off, about a fifth of the file, and this change found no way to do that
short of removing code the goals ask for. The maintainer accepted the `transports` option taking
`index.js` over the 10 KB budget on 2026-11-15. Serves README → Goals #2, which outranks #5; 13 KB
keeps a budget that a new feature has to argue its bytes against. Valid until 3.0.0 deletes the
deprecated options: `todo.md` item 01a2571e-dc59-77b4-8c3d-c645a338d135 then measures `index.js` again
and tightens the budget.

2026-12-09, the implementing agent: the queue's payload shape check (`otlp/payload-shape.ts`) ships
over the budget. With it, `index.js` went from 13938 to 14428 bytes, and most of the 490 is the check.
A lighter check lets a malformed payload reach the encoder or the collector, and then its whole batch
is dropped. Goals #2 outranks #5: a logger that loses good entries beside a bad one isn't the one
you reach for first.

2026-12-09, the implementing agent: the protobuf `partialSuccess` decoder (`otlp/send/response.ts`)
ships over the budget. `npm run build`, then `gzip -9 -c index.js | wc -c` in the repo's container
image, gave 14428 bytes at `1434501`, which this branched from, and 14679 with the decoder. Goals #6,
correct OTLP, is a maintain goal and holds whatever the decoder costs #5: a protobuf export that counts a
rejected batch as delivered loses telemetry without a word, and the JSON transport already reports it.

2026-12-09, the maintainer: README → Footprint budgets `index.js` at 20 KB gzipped, 20480 bytes,
where it said 13 KB, and this heading says so. The build measures 14.3 to 14.7 KB, so the check in
`npm run test-footprint` passes with about 5.8 KB to spare, and a feature that wants those bytes
still argues for them. The 13 KB figure had the build over budget on purpose, and that failed `Gate`
on `main` and on every other pull request. Serves README → Goals #2, which outranks #5. Valid until
3.0.0, where `todo.md` item 01a2571e-dc59-77b4-8c3d-c645a338d135 measures `index.js` again and
tightens the budget.

## A retried batch may deliver a log record twice

2026-12-08, the implementing agent: a batch the collector stored before the send failed with a
network error, a timeout or a 5xx is sent again. With `storage`, so is one whose 2xx the queue
hadn't yet saved when the app stopped. Either way its log records may be stored twice. OTLP defines
no idempotency key, and its specification, under Known Limitations → Duplicate Data, calls
re-sending data the client can't confirm "a deliberate choice" and "the right tradeoff for telemetry
data". A span comes again with its span id, so a trace store can drop the copy. A log record's only
id is semantic conventions' `log.record.uid`, still in Development, and this change found no log
store that deduplicates on it. Stamping one on every record would add about 80 bytes of JSON to
each, which no store would act on. Dropping a batch whose send went unanswered would instead lose
every batch a flaky cellular link times out, the case README → Audience makes a primary target.
The technical principle "Idempotent data writing" needs a key the receiver honours, and OTLP doesn't
give a log record one, so it can't apply here. Serves README → Goals #6 and #5. Valid while OTLP
defines no idempotency key, and no log store this README names, such as Loki, deduplicates on
`log.record.uid`.

## The six levels and the console's `stderr` stay, and an export queue's `report` defaults to `console.warn` from 3.0.0

2026-12-08, the implementing agent: this library keeps its six levels, their severity numbers and
the console's `stderr`, though the technical principles' `logging.md` names five levels and sends
logs to OTLP or stdout. That file is written for a service, so the check is whether a service that
logs through this library can follow `logging.md`. Only the export queue's failure lines break it,
and those become warnings in 3.0.0.

- Levels: the principle's five are this library's six less `silly`, which a service following it
  doesn't call. Removing `silly` would break every consumer that does.
- `verbose` stays at `DEBUG2`, severity 6. The principle makes `verbose` a level to turn on in
  production, which would put it in OTel's INFO range, 9 to 12. But `verbose` has to sort below
  `info`, and `info` holds 9, the lowest of that range, with the text `INFO` a log store filters on.
  So `verbose` could join that range only by moving `info` up, to a severity whose text is `INFO2`.
- Console streams: `consoleTransport` writes `error` and `warn` to `stderr` by default, which the
  principle doesn't name. A service that follows it passes
  `consoleTransport({ stderr: console.log })`, and passes `console.log` as the `Log`'s own `stderr`, where this library's warnings go, and
  as an `otlpTransport`'s `report`, where its queue's go. Changing any of these defaults is a break.
  A container runtime collects `stderr` as it collects stdout, so each default still reaches the
  observability platform, as the principle asks.
- The export queue's failure lines: `report` defaults to `console.error`, and the `Log`-built queue
  writes them at `error`. The principle keeps `error` for a crash or equal catastrophe, and calls a
  fault that leaves the app working a warning, as a failed export does. A stream is where a line
  goes, and `stderr` reaches the platform; the `error` level, and `console.error` in a browser, call
  a working app's fault a catastrophe, which the principle's levels don't allow. README → Queue
  exports documents the `console.error` default, and a default changes only in a major. So the
  `report` row now says 3.0.0 makes it `console.warn`, which
  `todo.md` item 01a257b8-0022-7743-bb0f-4e46bcb7b0b4 does. The `Log`-built queue goes in 3.0.0
  with the other deprecated options.

Serves README → Goals #8, and #6 for the severity numbers. Valid while `logging.md`'s levels and
infrastructure rules read as they did on 2026-12-08.

## A transport is handed a span in a consumer's shape, with millisecond times, and its own copy of each record

2026-11-15, the maintainer: `TransportSpan` takes a consumer's shape in 2.7.0, before `transports`
is published, and the OTLP transport converts it to an `OtlpSpan`. 2026-12-08, the implementing
agent, after a panel of three readers seated as README → Audience, two app developers and a library
author:

- **`startMsTimestamp` and `endMsTimestamp` are epoch milliseconds.** Both app developers chose
  them over OpenTelemetry's `[seconds, nanoseconds]` pair and OTLP's nanosecond string: they match
  an entry's `msTimestamp`, go straight into `new Date()`, and survive `JSON.stringify`. All three
  read the candidate name `startMs` as a duration. The library author chose the pair, which is exact. A double holds
  epoch milliseconds to about 244 ns, so a time a `clock` gave comes back as it was, and a finer
  one that OpenTelemetry instrumentation recorded reaches the collector rounded by up to 122 ns.
  The app developer is the first reader, and README → Goals #1 ranks first.
- **`kind` and `status.code` are words.** All three chose them: OpenTelemetry's API numbers the
  kinds from 0 and OTLP from 1, so a number invites an off-by-one.
- **`dropped` groups the three counts.** Two of three chose it over OpenTelemetry's three names.
- **`service.name` sits only in `attributes`,** as in an entry's `metadata`. All three chose one
  place.
- **Each transport is handed its own copy of an entry and of a span.** A frozen object would throw
  in a strict-mode transport that writes to it, and drop the write silently in any other.

`otlp/payloads.ts` converts a `TransportSpan` both ways. `log.span` stays an `OtlpSpan`, as README documents it.

Serves README → Goals #1 and #4. Valid while a `Log` keeps its own span as an `OtlpSpan`; `todo.md`
item 01a256c9-99f1-7242-b5d9-b67a67d15e53 moves OTLP into the OTLP transport in 3.0.0.

## `log.traceHeaders()` hands on a `tracestate`, each member held to W3C's grammar and to OpenTelemetry JS's two limits

2026-12-09, by the implementing agent. A panel of three
readers seated from README → Audience chose the method's name and shape.

- **Each valid member as it came.** This library has no vendor state of its own, so it doesn't
  add, move or rewrite a member; it drops only the whitespace around one. W3C Trace Context orders
  members by who wrote last, and a service that writes none keeps the order. A repeated key is
  handed on as it came too, though W3C allows a key once: dropping one costs bytes of `index.js`.
  A propagator under `runWithLog` sends such a key once, since OpenTelemetry's `TraceState` keeps
  one value per key.
- **Read only beside a `traceparent` the `Log` joins,** as W3C Trace Context asks: with a
  `parentLog`, or a missing or malformed `traceparent`, the option is ignored.
- **The member grammar and the two numbers are those of `TraceState` in `@opentelemetry/core`,**
  OpenTelemetry's own reader for JavaScript: a member that breaks W3C's key or value grammar is
  skipped, as is each past the 32nd and each that would take the header past 512 characters. W3C
  lets a reader drop an invalid entry or the whole header. `TraceState` in v1.30.1 drops a whole
  header over 512 characters, and on `main`, read 2026-12-09, it skips the members that don't
  fit, as this library does: skipping a member keeps the other vendors' state.
- **`log.traceHeaders()` returns `{ traceparent }`, with `tracestate` only where there is one.**
  All three readers chose that method over a `log.tracestate()` method and a `log.tracestate` field, each
  returning `""`: W3C asks a sender to avoid an empty `tracestate`, and one call can't hand on one
  header without the other. `log.traceparent()` stays.
- **No `parseTracestate` export.** Only `openSpan` reads the header, and README → Goals #2 counts
  each export against the surface.
- **A span doesn't carry `traceState` to the collector.** OTLP's field is optional, and the bytes
  count against `index.js`.

Serves README → Goals #4 and #6. Valid while this library writes no `tracestate` member of its own,
such as OpenTelemetry's `ot=th:` sampling threshold.

## A protobuf response's `partialSuccess` is read by a small decoder of two fields

2026-12-09, the implementing agent, under the plan item that reports a protobuf export's
`partialSuccess`: `otlp/send/response.ts` reads field 1 of the response, then its rejected count
(field 1) and message (field 2), the same numbers in `ExportLogsPartialSuccess` and
`ExportTracePartialSuccess` in the OTLP proto defs (v1). It skips a fixed-width field by its width, so
a field a later proto adds doesn't hide the count. A group, which proto3 doesn't have, ends the read.
It reads a message that ends short as far as it goes, since a rejected count is worth reporting even
from a damaged response. Message bytes that aren't UTF-8 drop the message and keep the count. It
decodes the message with `decodeURIComponent` over the bytes, not `TextDecoder`, which README →
Audience → Runtimes doesn't require.

A decoder of the count alone would lose the collector's reason, which the JSON report carries.
Serves README → Goals #6. Valid while the OTLP response messages keep these field numbers.

## Queues sharing a `storage` key each store a `claim` on their payloads, and a queue that starts takes over what is stored

2026-12-11, the implementing agent, under the plan item on two tabs sharing a `storage` key.
Storage is `getItem`, `setItem` and `removeItem`: no lock, no change event, and nothing that says
whether another queue still runs. `otlp/queue/queue-storage.ts` therefore keeps who sends what in
the stored list itself:

- **Each stored payload carries `claim: { owner, seq }`,** where `owner` is a random id per queue and
  `seq` counts that queue's items. A write reads the key first and replaces only the queue's own
  payloads, so it keeps another queue's.
- **A queue that starts takes over everything stored.** It cannot tell a stopped queue's backlog,
  which nobody else will send, from a running one's. It stores a note beside its items,
  `{ claim: { owner, took }, resourceLogs: [] }`, where `took` holds the highest `seq` it took from
  each owner.
- **A running queue that reads such a note about itself drops the items it covers.** It reads
  before each batch and in each write. A note, not the item's absence, tells it: a version before
  2.7.0 overwrites the key with its own items, and a queue that dropped its items then would lose
  them.
- **The stored shape stays one an older 2.x reads.** It is still a list of payloads, under the same
  key. `isOtlpPayload` passes a payload with an extra key, and one with no log records. Every
  version since 2.4.0 builds a batch from `resourceLogs` and `resourceSpans` alone, so no version
  sends a `claim`. An older version that loads a note sends at most one export of no records.
- **An item stays stored while it is sent,** as "A retried batch may deliver a log record twice"
  decided. Removing it first would keep a starting queue from sending it again, and would lose
  every batch in flight when a phone kills the app.

What this leaves between two queues on this version:

- **A duplicate:** a queue that starts while another's batch is in flight sends that batch too.
- **A duplicate:** queue A's items are taken over by queue B, which stops before sending them. A
  third queue starts, takes them over from B and removes B's note. Where A has not read storage in
  between, A and the third queue both send them.
- **An item unstored for a while:** two queues read the key in the same instant and then write, so
  the second write leaves out the first one's newest item until that queue's next save. It is lost
  where that queue stops first. Versions before 2.7.0 do the same, and a storage with no lock
  cannot close it.
- **A delay:** items taken over by a queue that stops before sending wait for the next start,
  though their first owner still runs. A lease that expires would hand them back, and needs a timer
  in every tab and a threshold with no source to cite.
- **A refused first write:** the takeover is stored by the queue's next write that succeeds, which
  replaces everything under the key, another queue's items since then included. That queue stores
  them again with its next save.

Between a queue on this version and one before 2.7.0, an item stored under the key may be sent by
both, whichever started last, as between two queues before 2.7.0: the older one loads everything at
its start, sends it and tells nobody, and this version cannot tell its payloads from a stopped
queue's backlog. This version keeps the older queue's stored items. The older one overwrites the
key with its own, so this version's items are out of storage until its next save, and lost if it
stops before then. The plan item's condition, that the two share a
key "without either losing or duplicating the other's backlog", is read as what the fix may not add:
it needs no new key name and no stored shape an older version cannot read, the two things the item
says would wait for 3.0.0, and it makes no case between the two worse than it was.

A tombstone per item was rejected for one note per queue, which stays a few bytes however many
items it covers.

`Math.random` draws `owner`, and no option overrides it. This departs from the technical principle
"Sane defaults", which has a library ask for its randomness, as "A `Log` and a `Queue` default
their clock, and a `Log` its randomness" does, and here no documented option overrides the default
either. `todo.md` item 01a264b9-17ce-72fa-8f65-edf007feb91c ends the departure. Until then the
default stays: Goal 2 ("Useful with no config") needs it, no export carries `owner`, and only its
difference from another queue's matters. It guards no secret, and the import direction
keeps `otlp/` from `tracing/`'s random bytes.

A save reads the key before it writes. Parsing a full queue's text takes longer than building it,
3.7 ms against 2.5 ms on Node at full speed, and a full queue's save measured a median of 182 to 205 ms with the parse, against README → Footprint's 200 ms,
where it measured 120 to 151 ms before this change. So the queue holds the text of its last write, and
doesn't parse a stored value that still equals it, unless it has parsed another since: 151, 163 and 153 ms in three runs. The price is that text in memory,
about 1 MiB for a full queue with `storage`, which README → Footprint's memory budget, measured
without `storage`, doesn't count.

Serves README → Goals #3 and #9, and the Audience's offline mobile app. Valid while `QueueStorage`
has no lock or change event, and while a 2.x before 2.7.0 may share the key.
