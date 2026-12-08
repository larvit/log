# todo

## Scoring

`Score = 10 * V / (R + S)`

`Bar = 0.5`

## Items

| ID | Release | Blocked by | Exempt | Item | L | E | I | R | S | Moves | Score |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 01a2574d-4316-7656-b594-9f84536583d8 | 2.7.0 |  | owner | **Make the CI gate take far fewer job slots and far less wall-clock per push, without catching less.** | 4 | 2 | 2 | 6 | 6 |  | 0.0 |
| 01a25711-fdf6-7795-9c3d-d5af76606cf3 | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 | defect | **Carry a span's dropped-attributes, dropped-events and dropped-links counts in its `http/protobuf` export, as its `http/json` export does.** | 1 | 1 | 2 | 2 | 2 | 6 by 3 | 4.7 |
| 01a256c9-99f1-7242-b5d9-b680b714e2aa | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 | owner | **Lint with oxlint instead of eslint, from a `@larvit` oxlint config package carrying the rules `@larvit/eslint-config-typescript-esm` sets, so TypeScript 7 can land.** | 2 | 1 | 2 | 3 | 5 | code health by 4 | 3.1 |
| 01a25764-fa5d-764a-b786-53fb7e8b633b | 2.7.0 |  |  | **Lower the reading cost of the files a chunk reads most before its first commit.** | 2 | 2 | 1 | 3 | 4 | code health by 3 | 2.7 |
| 01a256c9-99f1-7242-b5d9-b68027850480 | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 | owner | **Make the source run under Node's type stripping, and keep it so.** | 2 | 1 | 1 | 2 | 4 | code health by 2 | 2.1 |
| 01a256c9-99f1-7242-b5d9-b64c0098646f | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Bring the built `index.js` within README → Footprint's 10 KB gzipped budget.** | 2 | 1 | 2 | 3 | 3 | 5 by 7 | 1.5 |
| 01a256c9-99f1-7242-b5d9-b65a8c0b76bb | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **End the published `index.js` with a `sourceMappingURL` comment, so a runtime loads `index.js.map` unasked.** | 1 | 1 | 1 | 1 | 2 | 1 by 3 | 1.5 |
| 01a256c9-99f1-7242-b5d9-b65b1da8eb8d | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 | principle | **Keep an injected `clock` or `stdout` that throws from escaping a level method.** | 1 | 1 | 2 | 2 | 2 | 1 by 4 | 1.5 |
| 01a256c9-99f1-7242-b5d9-b65cf9bc06cc | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 | principle | **Match the level set and where this library's own lines go to `~/.claude/principles/logging.md`, or record why not.** | 1 | 1 | 1 | 1 | 2 | 1 by 3 | 1.5 |
| 01a256c9-99f1-7242-b5d9-b64dea94bf2d | 2.7.0 | 01a256c9-99f1-7242-b5d9-b64c0098646f, 01a2574d-4316-7656-b594-9f84536583d8 |  | **Check the footprint budget in CI, so the numbers in README → Footprint fail a build instead of going stale.** | 2 | 1 | 1 | 2 | 5 | 5 by 8 | 1.5 |
| 01a256c9-99f1-7242-b5d9-b64e3531ed59 | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Parse `traceparent` as W3C Trace Context does: ignore uppercase hex, and read a higher version by its first four fields.** | 1 | 1 | 1 | 1 | 2 | 2 by 3 | 1.5 |
| 01a256c9-99f1-7242-b5d9-b64fd4bfbd51 | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Set a log record's `flags` to the W3C trace flags.** | 1 | 1 | 2 | 2 | 2 | 2 by 4 | 1.5 |
| 01a256c9-99f1-7242-b5d9-b6500c91a39f | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Run the suite on Deno and Bun in CI.** | 2 | 1 | 1 | 2 | 3 | 3 by 5 | 1.4 |
| 01a256c9-99f1-7242-b5d9-b65debe9bc67 | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Deprecate `parentLog` together with `traceparent`.** | 1 | 1 | 2 | 2 | 2 | 4 by 4 | 1.3 |
| 01a256c9-99f1-7242-b5d9-b65e251d21b2 | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Measure a full persisted queue's save to `localStorage` on a low-end phone, and budget it in README → Footprint.** | 1 | 2 | 1 | 2 | 3 | 5 by 5 | 1.3 |
| 01a256c9-99f1-7242-b5d9-b65187f53241 | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Name a `log.fetch` span and its errors as HTTP semconv does.** | 2 | 1 | 3 | 4 | 3 | 2 by 6 | 1.3 |
| 01a256c9-99f1-7242-b5d9-b652c52d30c8 | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Let a consumer sample by ratio.** | 3 | 2 | 2 | 5 | 5 | 2 by 5, 5 by 4 | 1.3 |
| 01a256c9-99f1-7242-b5d9-b65393e87f1d | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 | principle | **Run the suite on React Native's Hermes in CI.** | 3 | 1 | 1 | 3 | 5 | 3 by 7 | 1.2 |
| 01a256c9-99f1-7242-b5d9-b6542c9e9f04 | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 | principle | **Test export and `log.fetch` against a real server in a browser.** | 2 | 1 | 1 | 2 | 5 | 3.1 by 6 | 1.2 |
| 01a256c9-99f1-7242-b5d9-b6557a231bb9 | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Honour a collector's `Retry-After` before retrying a batch.** | 2 | 1 | 2 | 3 | 2 | 2 by 4 | 1.2 |
| 01a256c9-99f1-7242-b5d9-b64838e8ff78 | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Hand a custom transport's `span` method a span in a consumer's shape, and each transport its own copy of an entry and a span.** | 3 | 2 | 3 | 6 | 5 | 1 by 4, 4 by 4 | 1.0 |
| 01a256c9-99f1-7242-b5d9-b65f66db288c | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 | principle | **Make `queue.conf` read back what the queue sends with.** | 2 | 1 | 1 | 2 | 4 | 1 by 4 | 1.0 |
| 01a256c9-99f1-7242-b5d9-b6578e161d5a | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Export span events.** | 3 | 1 | 2 | 4 | 5 | 2 by 6 | 1.0 |
| 01a256c9-99f1-7242-b5d9-b66043067f7d | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 | defect | **Check each persisted or enqueued payload's shape, so one corrupt item never drops its batch.** | 2 | 1 | 2 | 3 | 3 | 3 by 4 | 1.0 |
| 01a256c9-99f1-7242-b5d9-b658c15ae5ef | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Report a protobuf export's `partialSuccess` as the JSON transport does.** | 2 | 1 | 2 | 3 | 4 | 2 by 4 | 0.8 |
| 01a256c9-99f1-7242-b5d9-b661ceefcb96 | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 | principle | **Keep a retried export from duplicating log records, or record in `docs/decisions.md` why duplicates stand.** | 2 | 2 | 2 | 4 | 4 | 2 by 4 | 0.7 |
| 01a256c9-99f1-7242-b5d9-b662a90f03ff | 2.7.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Propagate `tracestate`.** | 3 | 2 | 2 | 5 | 5 | 2 by 4 | 0.6 |
| 01a256c9-99f1-7242-b5d9-b6472ae8d5cc | 2.8.0 | 01a2574d-4316-7656-b594-9f84536583d8 | principle | **Cite "Sane defaults" as applied in the clock and randomness decision, once the principle carries its exception for a library.** | 1 | 2 | 1 | 2 | 1 | code health by 1 | 2.1 |
| 01a256c9-99f1-7242-b5d9-b66365fbeb98 | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 | principle | **Make `log.span` and `ended` read-only, and an open span carry no end time.** | 2 | 1 | 1 | 2 | 3 | code health by 4 | 5.0 |
| 01a256c9-99f1-7242-b5d9-b664ab31e07b | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 | principle | **Take `cloneOf` off `Log`'s published constructor and `warn` off `Queue`'s.** | 2 | 1 | 2 | 3 | 3 | code health by 3 | 3.1 |
| 01a256c9-99f1-7242-b5d9-b67a67d15e53 | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 | decision | **Keep every OTLP option, type and encoding inside the OTLP transport, so no other code knows OTLP.** | 4 | 2 | 3 | 7 | 8 | 2 by 5, 4 by 6 | 1.0 |
| 01a256c9-99f1-7242-b5d9-b67bedb1366e | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 | decision | **Remove `entryFormatter`, the option and the `conf` alias of `format` beside it.** | 2 | 1 | 2 | 3 | 3 | 1 by 4 | 1.0 |
| 01a25712-7a4d-7418-986a-ee9c710cc0cc | 3.0.0 | 01a256c9-99f1-7242-b5d9-b67a67d15e53, 01a256c9-99f1-7242-b5d9-b67bedb1366e, 01a2574d-4316-7656-b594-9f84536583d8 | owner | **Reach the comprehension floor: restructure option resolution, cross-module state and credential redaction so each reads whole in one place, and every scoring mean reaches 7.0.** | 4 | 2 | 4 | 8 | 8 | code health by 8 | 3.1 |
| 01a256c9-99f1-7242-b5d9-b665ae7043ca | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 | decision | **Remove the level-string shorthand from `Log` and `clone`.** | 1 | 1 | 2 | 2 | 1 | 1 by 4 | 2.0 |
| 01a256c9-99f1-7242-b5d9-b66635f66d9f | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Reject a `format` string other than `"text"` or `"json"` in the constructor.** | 1 | 1 | 2 | 2 | 1 | 1 by 4 | 2.0 |
| 01a256c9-99f1-7242-b5d9-b66709109791 | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Let per-call metadata win over `context` on a key collision.** | 1 | 1 | 2 | 2 | 1 | 1 by 4 | 2.0 |
| 01a256c9-99f1-7242-b5d9-b6689f6bc9e7 | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 | decision | **Reject `user:pass@` in `otlpHttpBaseURI` beside an `Authorization` in `otlpAdditionalHeaders`, in the constructor.** | 1 | 1 | 2 | 2 | 1 | 1 by 4 | 2.0 |
| 01a256c9-99f1-7242-b5d9-b669aa11983d | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Require `spanName` whenever `otlpQueue` is set or inherited.** | 1 | 1 | 2 | 2 | 1 | 1 by 4 | 2.0 |
| 01a256c9-99f1-7242-b5d9-b66aa610728f | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 | decision | **Write `MIGRATION.md`: one entry per 3.0.0 item, with the 2.x spelling and the 3.0.0 spelling.** | 1 | 2 | 2 | 3 | 3 | 1 by 8 | 2.0 |
| 01a256c9-99f1-7242-b5d9-b66b07a6e5fb | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Retry only what OTLP/HTTP calls retryable: 429, 502, 503 and 504.** | 1 | 1 | 2 | 2 | 2 | 2 by 5 | 1.8 |
| 01a256c9-99f1-7242-b5d9-b66c67b3e0fe | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Stop a child inheriting `spanName`.** | 1 | 1 | 2 | 2 | 1 | 4 by 4 | 1.8 |
| 01a256c9-99f1-7242-b5d9-b66d5055a712 | 3.0.0 | 01a256c9-99f1-7242-b5d9-b65debe9bc67, 01a2574d-4316-7656-b594-9f84536583d8 |  | **Allow `parentLog` with `traceparent`.** | 2 | 1 | 2 | 3 | 3 | 4 by 8 | 1.8 |
| 01a256c9-99f1-7242-b5d9-b66e1b1a6303 | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Make `LogInt` `Logger` plus its own members, `enabled`, `flush` and `sampled` required.** | 1 | 1 | 2 | 2 | 2 | 4 by 5 | 1.7 |
| 01a256c9-99f1-7242-b5d9-b66ff1bb7021 | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Attach a child's log records to its own span instead of the parent's.** | 2 | 1 | 2 | 3 | 2 | 4 by 6 | 1.6 |
| 01a256c9-99f1-7242-b5d9-b67004779439 | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Keep the auth scheme when an allow-listed `authorization` records `REDACTED`.** | 1 | 1 | 2 | 2 | 2 | 1 by 4 | 1.5 |
| 01a256c9-99f1-7242-b5d9-b6717756ed9a | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 | principle | **Require `msTimestamp` in `EntryFormatterConf`, and have the built-in formatters return a value for an unknown level.** | 1 | 1 | 1 | 1 | 2 | 1 by 3 | 1.5 |
| 01a256c9-99f1-7242-b5d9-b6721d900f85 | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Rename `EntryFormatterConf` to `LogEntry`.** | 1 | 1 | 2 | 2 | 2 | 1 by 4 | 1.5 |
| 01a256c9-99f1-7242-b5d9-b673ad4b3da1 | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 | decision | **Default `colors` to `process.stdout.isTTY` when neither `NO_COLOR` nor `FORCE_COLOR` is set.** | 2 | 1 | 2 | 3 | 2 | 1 by 5 | 1.5 |
| 01a256c9-99f1-7242-b5d9-b674a97f3861 | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Export metadata as typed OTLP attribute values instead of coercing every one to `stringValue`.** | 2 | 1 | 3 | 4 | 3 | 2 by 7 | 1.5 |
| 01a256c9-99f1-7242-b5d9-b675dd77c60b | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Spell a redacted `url.full` the way OTel semconv asks: `https://REDACTED:REDACTED@host/x`.** | 1 | 1 | 2 | 2 | 2 | 2 by 4 | 1.5 |
| 01a256c9-99f1-7242-b5d9-b67656907f24 | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Give a `log.fetch` span `end({ error })`'s `error.type`: a string `code`, else `name`, else `"_OTHER"`.** | 1 | 1 | 2 | 2 | 2 | 2 by 4 | 1.5 |
| 01a256c9-99f1-7242-b5d9-b677a2a78bfd | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Make nothing throw after `end()`.** | 2 | 1 | 2 | 3 | 4 | 1 by 6 | 1.3 |
| 01a256c9-99f1-7242-b5d9-b678c51d00fe | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Give the redaction sentinel its own name — `REDACTED by @larvit/log` or similar.** | 1 | 1 | 2 | 2 | 2 | 1 by 3 | 1.1 |
| 01a256c9-99f1-7242-b5d9-b679291d3298 | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Merge a child's `context` per key with the parent's, as `clone()` does.** | 2 | 1 | 2 | 3 | 3 | 4 by 5 | 1.1 |
| 01a256c9-99f1-7242-b5d9-b67ceb99c89c | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 | decision | **Export OTLP metrics from instruments that aggregate for the caller.** | 3 | 2 | 2 | 5 | 8 | 2 by 7 | 0.8 |
| 01a256c9-99f1-7242-b5d9-b67da23b655c | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 | decision | **Keep credentials off `log.conf` and `queue.conf`.** | 2 | 1 | 2 | 3 | 3 | 1 by 3 | 0.8 |
| 01a256c9-99f1-7242-b5d9-b67e679e30d7 | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 |  | **Send `traceparent` cross-origin only to urls the caller lists, or record why not.** | 2 | 2 | 3 | 5 | 3 | 3 by 4 | 0.7 |
| 01a256c9-99f1-7242-b5d9-b67f32113dcc | 3.0.0 | 01a2574d-4316-7656-b594-9f84536583d8 | principle | **Keep two tabs of one web app sharing a `storage` key from sending a record twice or deleting each other's backlog.** | 3 | 2 | 2 | 5 | 5 | 3 by 5 | 0.7 |

## Details

### 01a2574d-4316-7656-b594-9f84536583d8. Make the CI gate take far fewer job slots and far less wall-clock per push, without catching less.

The CI gate is the plan's bottleneck. The `larvit` org's Free plan gives 20 concurrent hosted jobs, shared across the org, and each push to this repo takes 8 of them (`.github/workflows/push.yaml`: a five-version Node matrix, Browser-test, OTLP-test and Lint). With up to six chunks pushing branches at once, a run waits for slots: in run 48145573125 every job waited about 6.5 minutes, and the run took 9 m 47 s. Cancelling a branch's superseded run (PR #429) doesn't help, since the queue is different branches. Make a push take far fewer job slots and far less wall-clock, without the gate catching less. lilleman asked for it to go ahead of every item not already in progress.

Measured on run 48144787264 on `main`, which didn't queue: 2 m 50 s wall-clock, 812 job-seconds over 8 jobs.

| Step | Node job (×5) | Browser | OTLP | Lint |
|---|---|---|---|---|
| Runner setup and checkout | 5–9 s | 2 s | 5 s | 3 s |
| Base image pull | 2 s | 17 s | 2 s | – |
| `npm ci` | 37–42 s | 55 s | 56 s | 53 s |
| Image export | 5 s | 8 s | 9 s | – |
| `build-tests` (esbuild and tsc) | 5–6 s | 8 s | – | – |
| Tests | 19 s | 70 s (about 23 s per engine) | 9 s | 3 s |
| Job total | 91–105 s | 168 s | 93 s | 61 s |

Evidence, from a proposal a subagent wrote on 2026-12-08; none of it is the prescribed repair:

- `npm ci` installs the same 292 packages in all 8 jobs: about 6 of the 13.5 job-minutes per push.
- The 1,133 other tests run in under 1 s together. About 18 s of each suite run goes to the 64 KiB body tests in `tests/otlp.test.ts` (about lines 406–408, 1819 and 1830), in all five Node jobs and all three browser engines: about 2.6 job-minutes per push. One `log.info("d".repeat(70000))` seems to take about 3 s, once before the console line and once on the OTLP path. If something in the library scales superlinearly with an entry's length, such as a credential redaction scan, that is a defect a consumer hits, not only test cost. Find the cause before changing the tests. `larv-review places` names `credentials/query.ts` `NestedQueryReader.pair` and `credentials/query-userinfo-runs.ts` `pairsInUserinfoRuns` as hard to read; where the fix touches either, make it easier to read.
- One job that builds the image and installs once, then runs lint, `build-tests` and every runtime against that one build, was estimated at about 2 job-minutes and about 2 minutes wall-clock per push. Today Node 18 tests its own build, not the one `publish.yaml` publishes.
- 78 of the last 200 commits on `main` changed only Markdown.
- dev-factory's own guidance: `~/dev-factory/docs/decisions.md` → "tests: CI runs the suite through `ci.sh`…" (one script, one check, that runs locally as in CI), `skills/larv-review/SKILL.md` → "Test inventory" and "Markdown only", and README goal 1.5: a faster gate helps "only while it still catches every defect the slower one did".

Constraints:

- Keep proving Node 18 to 26, the three browser engines and a real collector, as README → Development says CI does.
- `publish.yaml` publishes the `tested-build` artifact of a passing Push run for the release's exact commit, so every `main` commit still gets the whole gate and that upload. Never skip or cancel on `main`.
- Branch protection requires the checks named "Build-and-test (18)" through "(26)", Browser-test, OTLP-test and Lint. A check that never reports blocks a merge, so a `paths-ignore` filter is out. Changing the required names needs lilleman in the repo's settings as the change merges: say so in the chunk's summary, with the exact new names.
- The `concurrency` group PR #429 added stays.

Touches:

- `.github/workflows/push.yaml`
- `.github/workflows/publish.yaml`
- `release-tooling/test-in-docker.py`
- `release-tooling/test-browser.mjs`
- `Dockerfile`
- `package.json`: `scripts` (small)
- `tests/otlp.test.ts`: lines 395-410 (small), lines 1810-1835 (small)
- `README.md`: `## Development` (small)

### 01a25711-fdf6-7795-9c3d-d5af76606cf3. Carry a span's dropped-attributes, dropped-events and dropped-links counts in its `http/protobuf` export, as its `http/json` export does.

README → "Export what OpenTelemetry instrumentation records" promises an adapter span's left-out
events, links and list attributes "counted in the span's `droppedEventsCount`, `droppedLinksCount`
and `droppedAttributesCount`". `opentelemetry-adapter/recorded-span.ts` sets those counts on the
`OtlpSpan`, and the `http/json` body is `JSON.stringify(payload)` (`otlp/send/batch.ts`), so it carries
them. `encodeOtlpSpanPayload` in `otlp/protobuf.ts` writes Span fields 1, 2, 4, 5, 6, 7, 8, 9 and
15 only, never `dropped_attributes_count` (10), `dropped_events_count` (12) or
`dropped_links_count` (14), so over `http/protobuf` every count reaches the collector as 0. Goals #6,
Correct OTLP: the same span differs by wire format. `tests/otel-adapter.test.ts` checks the counts
only on the span a transport is handed, never on a protobuf body.

Touches:

- `otlp/protobuf.ts`: `encodeOtlpSpanPayload` (small)
- `tests/protobuf-decode.ts`: `pbDecodeSpans` (small)
- `tests/otel-adapter.test.ts`

### 01a256c9-99f1-7242-b5d9-b680b714e2aa. Lint with oxlint instead of eslint, from a `@larvit` oxlint config package carrying the rules `@larvit/eslint-config-typescript-esm` sets, so TypeScript 7 can land.

PR #194, Renovate's bump to `typescript` 7.0.2, fails only its Lint job: `@typescript-eslint/eslint-plugin`
8.61.1, which `@larvit/eslint-config-typescript-esm` pulls in, takes `typescript` `>=4.8.4 <6.1.0`.
typescript-eslint is built on the compiler's JavaScript API, which the Go port in TypeScript 7 does
not offer the same way, so the block lasts until typescript-eslint catches up. Oxlint runs its
type-aware rules through `tsgolint`, built on typescript-go, the compiler TypeScript 7 is.

The maintainer chose oxlint on 2026-12-08, and asked that the rules come as a package other projects
use the way they use `@larvit/eslint-config-typescript-esm` today: a sibling package in its own repo,
say `@larvit/oxlint-config-typescript-esm`, carrying every rule the eslint config sets. A rule oxlint
has no equivalent for is listed in that package's README, with what replaces it or why none does.

This repo's own additions move too: the two `perfectionist/sort-imports` settings in
`eslint.config.js`, by oxlint's JS plugin support or an equivalent rule, so an import still sorts on
its first binding. The item is done when `npm run lint` runs oxlint from the new package, eslint and
its plugins leave `package.json`, the same files lint clean, and PR #194's Lint job passes.

The new package's repo and this repo's oxlint config file name are not predictable; `.oxlintrc.json` stands in for the latter.
The change deletes `eslint.config.js`.
Touches:

- `.oxlintrc.json`
- `eslint.config.js`
- `package.json`: lines 10-23 (small), lines 24-36 (small)
- `package-lock.json`
- `.github/workflows/push.yaml`: `Lint` (small)
- `README.md`: `## Development` (small)
- `AGENTS.md`: `## Working here` (small)

### 01a25764-fa5d-764a-b786-53fb7e8b633b. Lower the reading cost of the files a chunk reads most before its first commit.

`reading-cost` reported a rise on 2026-12-08: the last 5 chunks' median is 98929 new input tokens before their first commit, the 5 before them 60224.

Read most over the last 5 (opens and searches): `README.md` 29, `todo.md` 11, `docs/decisions.md` 7, `log/log.ts` 6, `tests/transports.test.ts` 6, `log/conf.ts` 4, `otlp/payloads.ts` 4, `log/entry-format.ts` 3, `otlp/protobuf.ts` 3, `package.json` 3. `docs/reading-cost.md` holds the figures.

`larv-review places` names `log/conf.ts` `resolveConf` as hard to read; where the change touches it, make it easier to read. The chunk that ships this runs `reading-cost --reset`.

Touches:

- `README.md`
- `AGENTS.md`

Which part of either file the change touches is not predictable before the chunk measures what its readers look up.

### 01a256c9-99f1-7242-b5d9-b68027850480. Make the source run under Node's type stripping, and keep it so.

Node 22.18 and later run a `.ts` file by stripping its types, and so do Deno and Bun, but not this
source: two constructors declare parameter properties, which need TypeScript to rewrite them, and
206 relative imports name a `.js` file that only exists after a compile. So every run of the suite
compiles first, through `npm run build-tests` into `.tmp/test`, and nothing stops new code from
adding syntax a stripper can't erase.

The maintainer asked for it on 2026-12-08. CI still runs Node 18 and 20, which strip no types, so
those keep a compiled run while README → Runtimes supports them. Today the tests import the bundled
`index.js` and `otel.js`; a run straight from source tests the modules instead, and the item settles
which of the two each run covers.

Which lines of each `.ts` file with a relative import change is not predictable; its folder stands for those files.
Touches:

- `tsconfig.build.json`: lines 1-16 (small)
- `tsconfig.test.json`: lines 1-11 (small)
- `credentials/path.ts`: lines 1-4 (small)
- `credentials/query-userinfo-runs.ts`: lines 1-2 (small)
- `credentials/query.ts`: lines 1-4 (small)
- `credentials/span-values.ts`: lines 1-6 (small)
- `credentials/text.ts`: lines 1-2 (small)
- `credentials/url-full.ts`: lines 1-2 (small)
- `index.ts`: lines 2-15 (small)
- `log/conf.ts`: lines 1-11 (small)
- `log/console-output.ts`: lines 1-2 (small)
- `log/console-transport.ts`: lines 1-4 (small)
- `log/deprecated-options/default-changes-in-3.ts`: lines 1-2 (small)
- `log/deprecated-options/default-queue.ts`: lines 1-5 (small)
- `log/deprecated-options/deprecated-console.ts`: lines 1-4 (small)
- `log/deprecated-options/formatter-alias.ts`: lines 1-2 (small)
- `log/deprecated-options/replaced-by-transports.ts`: lines 1-1 (small)
- `log/entry-format.ts`: lines 1-3 (small)
- `log/log.ts`: lines 1-12 (small)
- `log/otlp-transport.ts`: lines 1-4 (small)
- `log/queue-transport.ts`: lines 1-3 (small)
- `log/stderr-lines.ts`: lines 1-5 (small)
- `log/transport.ts`: lines 1-5 (small)
- `log/types.ts`: lines 1-6 (small)
- `opentelemetry-adapter/recorded-span.ts`: lines 2-8 (small), `RecordedSpan.constructor` (small)
- `opentelemetry-adapter/tracer-provider.ts`: lines 2-5 (small)
- `otel.ts`: lines 1-1 (small)
- `otlp/payloads.ts`: lines 1-2 (small)
- `otlp/protobuf.ts`: lines 1-1 (small)
- `otlp/queue/export-scheduler.ts`: lines 1-2 (small)
- `otlp/queue/queue-storage.ts`: lines 1-5 (small)
- `otlp/queue/queue-types.ts`: lines 1-3 (small)
- `otlp/queue/queue.ts`: lines 1-9 (small), `Queue.constructor` (small)
- `otlp/send/batch.ts`: lines 1-4 (small)
- `otlp/send/endpoint.ts`: lines 1-2 (small)
- `otlp/send/response.ts`: lines 1-1 (small)
- `otlp/send/sender.ts`: lines 1-6 (small)
- `tests/console.test.ts`: lines 1-5 (small)
- `tests/credentials.test.ts`: lines 1-7 (small)
- `tests/fetch.test.ts`: lines 1-7 (small)
- `tests/otel-adapter.test.ts`: lines 2-5 (small)
- `tests/otlp.test.ts`: lines 1-10 (small)
- `tests/test-doubles.ts`: lines 1-4 (small)
- `tests/test.ts`: lines 1-6 (small)
- `tests/trace-context.test.ts`: lines 1-4 (small)
- `tests/transports.test.ts`: lines 1-3 (small)
- `tracing/fetch.ts`: lines 1-6 (small)
- `tracing/spans.ts`: lines 1-6 (small)
- `release-tooling/build-tests.mjs`
- `release-tooling/test-node.mjs`
- `package.json`: lines 10-23 (small)
- `README.md`: `## Development` (small)
- `AGENTS.md`: `## Working here` (small)

### 01a256c9-99f1-7242-b5d9-b64c0098646f. Bring the built `index.js` within README → Footprint's 10 KB gzipped budget.

README → Footprint budgets `index.js` at ≤10 KB gzipped for Goals #5. On 2026-11-10, during the
2.5.0 release review, the build was 11056 bytes: `npm run build` in the repo's container image, then
`gzip -9c index.js | wc -c`. The budget is broken, and nothing checks it. Whether to shrink the
build or re-state the budget is for this item to work out. Item 01a256c9-99f1-7242-b5d9-b64dea94bf2d will check the budget in CI, and
that check will fail from its first run until this item lands. Found on 2026-10-28, at 10439 bytes.
On 2026-11-13 the bundled build was 11366 bytes, and 11668 after the release review of 2.6.0
split the credential, settings and queue modules. With `uglifyjs --toplevel` the 11366 became 10241. That flag
shortens every top-level name, keeping only the names consumers import. So `Log.name` and
`Queue.name`, which a debugger prints, are shortened too unless the build reserves them.
On 2026-11-15 `transports`, with `consoleTransport` and `otlpTransport`, took the build to 13638 bytes.
The maintainer approved merging `transports` over the budget the same day; this item brings the build
back under it.

Which source modules the item shrinks, if it shrinks any beyond the minifier's flags, is not predictable.
Touches:

- `release-tooling/bundle.mjs`: lines 13-15
- `README.md`: `## Footprint` (small)

### 01a256c9-99f1-7242-b5d9-b65a8c0b76bb. End the published `index.js` with a `sourceMappingURL` comment, so a runtime loads `index.js.map` unasked.

The map matches `index.js` since the module split of 2026-11-13, yet `index.js` doesn't name it, so
Node's `--enable-source-maps` and a browser's devtools don't load it. The comment adds about 40
bytes to a file over README → Footprint's budget (item 01a256c9-99f1-7242-b5d9-b64c0098646f).

Touches:

- `release-tooling/bundle.mjs`: lines 15-15 (small)

### 01a256c9-99f1-7242-b5d9-b65b1da8eb8d. Keep an injected `clock` or `stdout` that throws from escaping a level method.

`log.fetch` guards the same failure; `log.info` lets it through to the app. Principle: Handle errors
explicitly, as values.

Touches:

- `log/log.ts`: `Log.log`
- `log/console-output.ts`: `writeConsoleLine` (small)
- `README.md`: `## Options` (small), `### Write your own` (small)
- `tests/console.test.ts`
- `tests/transports.test.ts`

### 01a256c9-99f1-7242-b5d9-b65cf9bc06cc. Match the level set and where this library's own lines go to `~/.claude/principles/logging.md`, or record why not.

It names five levels where this has six, `verbose` exports in `debug`'s severity band, the queue's
own failures log at `error` where the app still works, `error` and `warn` go to `stderr` where the
principle says OTLP or stdout, and nothing turns the console off beside OTLP. Principle:
`~/.claude/principles/logging.md`, levels and where each goes.

Whether the item changes the levels and their routing or records why not is not predictable; the code parts are those a match would change, and a new decision's heading is unknown.
Touches:

- `primitives/levels.ts`: `LogLevels`
- `log/console-output.ts`: `writeConsoleLine` (small)
- `log/console-transport.ts`: `consoleTransport` (small)
- `log/stderr-lines.ts`: `writeStderr` (small)
- `log/deprecated-options/default-queue.ts`: `attachDefaultQueue` (small)
- `README.md`: `## Transports` (small), `## Queue exports` (small)
- `docs/decisions.md`
- `tests/console.test.ts`

### 01a256c9-99f1-7242-b5d9-b64dea94bf2d. Check the footprint budget in CI, so the numbers in README → Footprint fail a build instead of going stale.

Bundle size is the easy half; the per-operation figures need a stable enough harness to not flake.

Built in PR #427, which waits for item 01a256c9-99f1-7242-b5d9-b64c0098646f: its `Footprint` job fails on the 14.26 KB gzipped `index.js` until that item brings the build within budget, and merging it first would put a red check on `main` and on every other pull request. Once that item merges, `chunk-pr merge` on PR #427 brings in `main` and finishes this item.

The new footprint check's file name is not predictable; `release-tooling/footprint.mjs` stands in for it.
Touches:

- `release-tooling/footprint.mjs`
- `package.json`: lines 10-23 (small)
- `.github/workflows/push.yaml`
- `README.md`: `## Footprint`, `## Development` (small)

### 01a256c9-99f1-7242-b5d9-b64e3531ed59. Parse `traceparent` as W3C Trace Context does: ignore uppercase hex, and read a higher version by its first four fields.

`parseTraceparent` lowercases its input and requires an exact length.

Touches:

- `tracing/traceparent.ts`: `parseTraceparent`
- `tests/trace-context.test.ts`

### 01a256c9-99f1-7242-b5d9-b64fd4bfbd51. Set a log record's `flags` to the W3C trace flags.

An unsampled request's records export without their span, and nothing on them tells the backend that
span will never arrive.

Touches:

- `otlp/payloads.ts`: `OtlpLogPayload` (small), `buildLogPayload`
- `otlp/protobuf.ts`: `ProtoWriter` (small), `encodeOtlpLogPayload` (small)
- `log/transport.ts`: `TransportEntry` (small)
- `log/log.ts`: `Log.log` (small)
- `log/queue-transport.ts`: `queueTransport` (small)
- `README.md`: `### Write your own` (small)
- `tests/otlp.test.ts`
- `tests/protobuf-decode.ts`: `pbDecode` (small), `pbDecodeLogs` (small)
- `tests/trace-context.test.ts`
- `tests/transports.test.ts`

### 01a256c9-99f1-7242-b5d9-b6500c91a39f. Run the suite on Deno and Bun in CI.

README → Runtimes says Deno and Bun meet the rule and are not in CI; CI proving more runtimes is Goals #3's signal. Found by the goals principles audit on 2026-10-26.

Touches:

- `.github/workflows/push.yaml`
- `package.json`: lines 10-23 (small)
- `release-tooling/test-node.mjs`
- `README.md`: `## Audience` (small), `## Development` (small)

### 01a256c9-99f1-7242-b5d9-b65debe9bc67. Deprecate `parentLog` together with `traceparent`.

Today `traceparent` is silently ignored.

Touches:

- `log/deprecated-options/default-changes-in-3.ts`: `defaultChangeWarnings` (small)
- `README.md`: `## Join an incoming trace` (small), `## Options` (small)
- `tests/trace-context.test.ts`

### 01a256c9-99f1-7242-b5d9-b65e251d21b2. Measure a full persisted queue's save to `localStorage` on a low-end phone, and budget it in README → Footprint.

Each save stringifies the whole queue, about 1.1 MiB when full, and `localStorage` writes
synchronously on the main thread.

Touches:

- `README.md`: `## Footprint` (small)

### 01a256c9-99f1-7242-b5d9-b65187f53241. Name a `log.fetch` span and its errors as HTTP semconv does.

That is `{method}` alone without a url template, where today it is `{method} {host}`; an unknown
method as `_OTHER` with `http.request.method_original`; and `error.type` set to the status code on a
4xx or 5xx.

Touches:

- `tracing/fetch.ts`: `sendTraced`, `requestAttributes`, `responseAttributes` (small), `tracedFetch` (small)
- `README.md`: `` ## `log.fetch` in depth ``
- `tests/fetch.test.ts`

### 01a256c9-99f1-7242-b5d9-b652c52d30c8. Let a consumer sample by ratio.

A fleet of phones on cellular has no way to cap what it sends, so the 1000-item queue bound is a
sampling decision made by accident. An incoming `traceparent` flag still wins where there is one.

Touches:

- `log/types.ts`: `LogConf` (small)
- `log/conf.ts`: `INHERITED_BY` (small), `withDefaults` (small)
- `tracing/spans.ts`: `SpanOrigin` (small), `openSpan`
- `README.md`: `## Join an incoming trace` (small), `## Options` (small)
- `tests/trace-context.test.ts`

### 01a256c9-99f1-7242-b5d9-b65393e87f1d. Run the suite on React Native's Hermes in CI.

README → Audience calls React Native a primary target, but CI runs Node and the browsers only, so a break
under Hermes or React Native's own globals, such as a `URL` whose getters throw, ships unseen. Item 01a256c9-99f1-7242-b5d9-b6542c9e9f04 doesn't cover
it. `~/.claude/principles/frontend.md` → Testability and broad device support.

The new runner's file names are not predictable; the two new files below stand for a host script and an in-container runner.
Touches:

- `.github/workflows/push.yaml`: lines 39-48
- `package.json`: lines 10-36
- `package-lock.json`
- `release-tooling/test-hermes.mjs`
- `e2e-tests/run-hermes-tests.mjs`
- `README.md`: `## Development` (small)

### 01a256c9-99f1-7242-b5d9-b6542c9e9f04. Test export and `log.fetch` against a real server in a browser.

The browser run stubs `globalThis.fetch`, so the 64 KiB `keepalive` cap and the CORS preflight are
never exercised. A `fetch` passed to `otlpTransport` lets a test skip the global swap, but does not close this gap. `~/.claude/principles/frontend.md` →
testability.

The browser test's own file is not predictable; `tests/browser-server.test.ts` stands in for it.
Touches:

- `e2e-tests/run-browser-tests.mjs`
- `tests/browser-server.test.ts`
- `release-tooling/test-browser.mjs`: lines 10-11 (small)
- `README.md`: `## Development` (small)

### 01a256c9-99f1-7242-b5d9-b6557a231bb9. Honour a collector's `Retry-After` before retrying a batch.

OTLP/HTTP asks a client to wait as long as a 429 or 503 response's `Retry-After` says. Today the
queue retries on its own backoff, which can hit a throttling collector again too soon. It adds to
what the queue does, so it ships in a minor.

Touches:

- `otlp/send/response.ts`: `SendFailure` (small), `statusFailure`
- `otlp/send/sender.ts`: `OtlpSender.send` (small)
- `otlp/queue/export-scheduler.ts`: `SchedulerEvent` (small), `transition` (small), `ExportScheduler.backoff`
- `otlp/queue/queue.ts`: `Queue.round` (small)
- `README.md`: `## Queue exports` (small)
- `tests/otlp.test.ts`

### 01a256c9-99f1-7242-b5d9-b64838e8ff78. Hand a custom transport's `span` method a span in a consumer's shape, and each transport its own copy of an entry and a span.

Today `TransportSpan` is `{ attributes: Metadata, span: OtlpSpan }`, and README → Transports documents it. Nothing is published yet, so 2.7.0 can still change it. Three problems:

- A custom transport gets the OTLP wire form: nanosecond strings, numeric kind and status codes.
- The attributes travel twice. `span.attributes` is the wire list without `service.name`; `attributes` is the `Metadata`, which `buildSpanPayload` reads only to find `service.name`.
- After item 01a256c9-99f1-7242-b5d9-b67a67d15e53 (3.0.0), only the OTLP transport knows OTLP, so the shape would break one major after it ships.

The maintainer chose, on 2026-11-15: give `TransportSpan` a consumer's shape in 2.7.0, and convert to `OtlpSpan` inside the OTLP transport. A shape such as `{ name, traceId, spanId, parentSpanId?, kind, startMs, endMs, status, attributes, serviceName? }` is a starting point. The shape is a spelling consumers read, so a panel seated as README → Audience picks it before it ships. The decision "A `Log` sends through a list of transports" and README → Transports follow the shape.

`Log.end` hands every transport the `Log`'s own `this.span` object, and `log/log.ts` → `Log`'s entry hand-off gives every transport one `entry` object, so a transport that writes to either changes what the next one gets. README → Transports only asks a transport to copy before changing. Hand each transport its own copy of both. The implementing agent chose a copy over a frozen object, since a frozen one fails at runtime in a transport that writes to it; the maintainer was told and did not object.

Touches:

- `tracing/spans.ts`: `TransportSpan`, `exportSpan`, `spanEnd`
- `log/log.ts`: `Log.log`, `Log.end`
- `log/queue-transport.ts`: `queueTransport`
- `otlp/payloads.ts`: `buildSpanPayload`
- `log/transport.ts`: `TransportEntry` (small)
- `opentelemetry-adapter/recorded-span.ts`: `RecordedSpan.end` (small)
- `tracing/fetch.ts`: `tracedFetch` (small)
- `README.md`: `## Transports`, `### Write your own`, `## Exports` (small)
- `tests/transports.test.ts`
- `tests/otel-adapter.test.ts`
- `tests/test-doubles.ts`

### 01a256c9-99f1-7242-b5d9-b65f66db288c. Make `queue.conf` read back what the queue sends with.

A write to `otlpHttpBaseURI`, `otlpProtocol` or `acceptPlainHttpCredentials` doesn't change anything the
sender froze, and a replaced `storage` is saved to a store it was never loaded from. Principle:
Don't Repeat Yourself (two spellings that can disagree).

Touches:

- `otlp/queue/queue.ts`: `Queue.constructor`
- `otlp/queue/queue-types.ts`: `ResolvedQueueConf` (small)
- `README.md`: `## Queue exports` (small)
- `tests/otlp.test.ts`

### 01a256c9-99f1-7242-b5d9-b6578e161d5a. Export span events.

A reader expects to find the exception on an errored span, and the OTLP shape carries a
dropped-count we would owe them.

Touches:

- `otlp/payloads.ts`: `OtlpSpan` (small)
- `otlp/protobuf.ts`: `encodeOtlpSpanPayload`
- `tracing/spans.ts`: `SpanEnd` (small), `spanEnd`
- `log/log.ts`: `Log.end` (small)
- `opentelemetry-adapter/recorded-span.ts`: `RecordedSpan.addEvent`, `RecordedSpan.recordException`
- `README.md`: `## Group logs into a trace` (small), `## Export what OpenTelemetry instrumentation records` (small)
- `tests/otlp.test.ts`
- `tests/otel-adapter.test.ts`
- `tests/protobuf-decode.ts`

### 01a256c9-99f1-7242-b5d9-b66043067f7d. Check each persisted or enqueued payload's shape, so one corrupt item never drops its batch.

`isOtlpPayload` checks the top-level array only; `mergePayloads` then throws and every valid record
merged with it is lost, on the offline phone path. Principle: Validate data and build DTOs as early
as possible.

Touches:

- `otlp/payloads.ts`: `isOtlpPayload`
- `otlp/queue/queue-storage.ts`: `parseStoredPayloads`
- `otlp/queue/queue.ts`: `Queue.enqueue` (small)
- `README.md`: `## Queue exports` (small)
- `tests/otlp.test.ts`

### 01a256c9-99f1-7242-b5d9-b658c15ae5ef. Report a protobuf export's `partialSuccess` as the JSON transport does.

Under `http/protobuf` a partially rejected batch counts as delivered.

Touches:

- `otlp/send/response.ts`: `partialRejection`
- `otlp/send/sender.ts`: `OtlpSender.send` (small)
- `README.md`: `## Queue exports` (small)
- `tests/otlp.test.ts`
- `tests/test-doubles.ts`: `response` (small)

### 01a256c9-99f1-7242-b5d9-b661ceefcb96. Keep a retried export from duplicating log records, or record in `docs/decisions.md` why duplicates stand.

A timeout or 5xx after the collector accepted a batch sends it again; spans dedupe by id, records do
not, and OTLP has no idempotency key. Principle: Idempotent data writing.

Whether the item dedupes records or records why duplicates stand is not predictable; the list assumes a new decision, whose heading is not predictable.
Touches:

- `docs/decisions.md`
- `README.md`: `## Queue exports` (small)

### 01a256c9-99f1-7242-b5d9-b662a90f03ff. Propagate `tracestate`.

It is invisible when unused, and the W3C rules it must hold to — 512-char limit, list-member
ordering, the `ot` vendor key — are where the cost sits.

Touches:

- `tracing/traceparent.ts`
- `tracing/spans.ts`: `SpanOrigin` (small), `openSpan`
- `tracing/fetch.ts`: `FetchTrace` (small), `outgoing`, `tracedFetch` (small)
- `log/types.ts`: `LogConf` (small), `LogInt` (small)
- `log/conf.ts`: `INHERITED_BY` (small)
- `log/log.ts`: `Log.constructor` (small), `Log.fetchTrace` (small)
- `opentelemetry-adapter/tracer-provider.ts`: `runWithLog` (small)
- `opentelemetry-adapter/recorded-span.ts`: `RecordedSpan.spanContext` (small)
- `index.ts`: lines 5-5 (small)
- `README.md`: `## Trace outgoing HTTP` (small), `## Join an incoming trace`, `## Options` (small), `## Exports` (small)
- `tests/trace-context.test.ts`
- `tests/fetch.test.ts`
- `tests/otel-adapter.test.ts`

### 01a256c9-99f1-7242-b5d9-b6472ae8d5cc. Cite "Sane defaults" as applied in the clock and randomness decision, once the principle carries its exception for a library.

`docs/decisions.md` → "A `Log` and a `Queue` default their clock, and a `Log` its randomness"
departs from the technical principle "Sane defaults", which still has a library ask for its clock
and randomness. Item 01a254b3-c88a-7190-a61e-9afb80b778bb of dev-factory's plan, planned for
dev-factory's release 0.23.0, gives the principle an exception for such a library. When it lands,
reword the decision to cite the principle as applied, and finish this item. Until then the code
stays: README → Goals #1 and #2 need the defaults. Found by the principles pass of 2.6.0's release
review. The maintainer moved it out of 2.7.0 on 2026-12-08, so 2.7.0 doesn't wait for
dev-factory's 0.23.0.

Touches:

- `docs/decisions.md`: `` ## A `Log` and a `Queue` default their clock, and a `Log` its randomness ``

### 01a256c9-99f1-7242-b5d9-b66365fbeb98. Make `log.span` and `ended` read-only, and an open span carry no end time.

Anyone handed a `LogInt` can rewrite what is exported, `log.ended = false` exports a span twice, and
an open span reads as a finished zero-length one. Principle: One owner per value.

### 01a256c9-99f1-7242-b5d9-b664ab31e07b. Take `cloneOf` off `Log`'s published constructor and `warn` off `Queue`'s.

Each is a second constructor parameter only this library passes, marked "Not part of the API" in
its JSDoc: `clone()` hands `Log` the `Log` it clones, and a `Log` hands the queue it builds the
function that writes its warnings. A consumer can still pass either, and `cloneOf` silently turns
`new Log` into a clone. Removing a parameter from a published signature needs a major. Against the
technical principles "Make invalid states unrepresentable" and "Explicit over implicit". Found by
the principles pass of 2.6.0's release review.

### 01a256c9-99f1-7242-b5d9-b67a67d15e53. Keep every OTLP option, type and encoding inside the OTLP transport, so no other code knows OTLP.

The 3.0.0 half of `transports`, removing what 2.7.0 deprecates: no part of the source outside the OTLP
transport knows or depends on anything OTLP. This takes over item 74's aim, one OTLP representation
in `conf`: today `log.conf.otlpHttpBaseURI` stays readable beside the `Queue` built from it, and
`isQueueFor` exists to match the two. Items naming `otlpQueue` or the `OtlpQueue` type, such as 17,
21, 56 and 77, still say so and are reworded to the transport shape when each is planned.

### 01a256c9-99f1-7242-b5d9-b67bedb1366e. Remove `entryFormatter`, the option and the `conf` alias of `format` beside it.

`format` is `"text" | "json" | ((entry) => string)`. This closes the one unsoundness 2.4.0 could
not: the alias is non-enumerable, so `ResolvedLogConf` declares a member a spread of a conf does not
carry.

### 01a25712-7a4d-7418-986a-ee9c710cc0cc. Reach the comprehension floor: restructure option resolution, cross-module state and credential redaction so each reads whole in one place, and every scoring mean reaches 7.0.

The scoring run at 460e10d on 2026-12-08 scored Navigation 7.38, Locality 6.00, Shape 6.75,
Self-sufficiency 6.13, overall 6.63. The run before, at 4f96af8 on 2026-11-15 (PR #391), scored
Navigation 7.38, Locality 5.88, Shape 6.63, Self-sufficiency 6.63, overall 6.50. Locality is the
lowest and needs 1.00 more, Self-sufficiency fell by 0.50 and needs 0.87, and Shape needs 0.25. This
item is one refactor sized to bring every mean to 7.0, not touch-ups place by place; it is the
successor the previous floor item filed, at PR #422.

The problem: three questions a reader asks each need several modules open at once, and the answer
turns on object identity or on state set somewhere else. The places the seats named, each to be made
easier to read:

1. **What does a Log's conf hold, and where does an entry go?** All four seats named this; it is the
   main Locality cost.
   - `log/conf.ts:198` `resolveConf`, with `inherited`, `keptOut`, `keptOutByEndpoint` and
     `handedDown`: `INHERITED_BY`, three keep-out rules, `handedDown`'s formatter case, and a clone
     that inherits twice. Its step order is stated only in another file's comment: the
     warning-before-queue order sits in `log/deprecated-options/default-changes-in-3.ts`.
   - `log/deprecated-options/formatter-alias.ts:16` `ENTRY_FORMATTER_ALIAS`: the formatter sits in
     a module WeakMap behind a getter, the getter's identity marks provenance, and `conf.ts`'s
     `ownConf` reaches into the WeakMap.
   - `log/deprecated-options/default-queue.ts:18` `isDefaultQueueFor`: a marker subclass plus header
     identity, its rule split with `log/conf.ts:83` `keptOutByEndpoint`.
   - `log/log.ts:189` `Log.transports` and `log/transport.ts:35` `transportsOf`: the default list is
     rebuilt per entry from a writable `conf`, so a write to `conf.otlpQueue` reroutes the next entry.
2. **Will this line print, and is this batch kept?** The answer depends on state outside the
   function read.
   - `log/otlp-transport.ts:14` `inTransportNames` regex-rewrites the Queue's message text, so a
     rewording in `otlp/send/endpoint.ts` silently breaks the rename. Three seats named it, as did
     the run before.
   - `primitives/once-per-sink.ts:1` `warned`: whether a warning prints depends on every other `Log`
     sharing the sink.
   - `otlp/queue/queue.ts:146` `round` and `:244` `trim`: `retrying` and `batchBeingSent` are set in
     `round` and read by `trim` and by `StoredQueue` through a closure.
3. **Is this captured value redacted?** Much of the difficulty is the problem's own, but the seats
   named these for Locality and Self-sufficiency.
   - `credentials/query.ts:63` `NestedQueryReader.pair`: up to 11 conditions over two spellings, in
     a memoised four-function cycle (`search`, `pair`, `part`, `readPart`), not checkable without
     README → "Credentials in a captured value" open beside it.
   - `credentials/query-userinfo-runs.ts:16` `pairsInUserinfoRuns`: two closures move `start` and
     `lastAtSign`, and the whole runs three times.
   - `credentials/span-values.ts:89` `redactedRecordedValue` and `:101` `redactedRecordedAttribute`:
     a second `url.full` path beside `credentials/url-full.ts:20` `buildUrlFull`, with different
     rules.

Done when each question reads whole in one module, or one folder: its steps in the order they run,
stated where they run; no rule told by an object's identity or by rewriting another module's text;
and each credentials rule checkable from its code and comments, with the README only confirming it.
The behaviour a consumer sees doesn't change, and the existing suite passes unchanged. Its tagline
names the floor, so its chunk ends with the four-seat scoring run; where a mean stays under 7.0, it
files items for the places the seats name and a successor of this item, as
the previous floor item did.

Blocked by 01a256c9-99f1-7242-b5d9-b67a67d15e53, which deletes `inTransportNames`, `deprecatedEntry`,
the default queue and the OTLP keys `keptOutByEndpoint` weighs, and by
01a256c9-99f1-7242-b5d9-b67bedb1366e, which deletes the `entryFormatter` alias and its WeakMap.
Restructuring resolution before them would rework code the same release deletes, and both change
`log/conf.ts`. What stays after them is this item's: `INHERITED_BY` and the keep-out rules left,
the clone that inherits twice, the per-entry default list where it survives, the once-per-sink
state, the queue's shared state, and the credentials rules. Item
01a256c9-99f1-7242-b5d9-b664ab31e07b takes `cloneOf` off `Log`'s constructor but leaves the double
inheritance.

`AGENTS.md` → "Working here" keeps what a child or clone inherits in `log/conf.ts`. This item keeps
it there. Where the restructure finds that rule itself in the way of Locality, the rule needs a
decision in `docs/decisions.md` first; this item doesn't break it.

Which parts of most files change is not predictable before the two blocking items land, so most
bullets name the whole file.

Touches:

- `log/conf.ts`
- `log/log.ts`: `Log.transports`, `Log.spanHost` (small)
- `log/transport.ts`: `transportsOf`
- `log/deprecated-options/default-changes-in-3.ts`
- `log/otlp-transport.ts`
- `log/stderr-lines.ts`: `warnOnceToStderr` (small)
- `primitives/once-per-sink.ts`
- `otlp/queue/queue.ts`
- `otlp/queue/queue-storage.ts`: `StoredQueue`
- `credentials/query.ts`
- `credentials/query-userinfo-runs.ts`
- `credentials/span-values.ts`
- `credentials/url-full.ts`: `buildUrlFull`
- `AGENTS.md`: `## Working here` (small)

### 01a256c9-99f1-7242-b5d9-b66709109791. Let per-call metadata win over `context` on a key collision.

The more specific value wins; today `context` wins.

### 01a256c9-99f1-7242-b5d9-b6689f6bc9e7. Reject `user:pass@` in `otlpHttpBaseURI` beside an `Authorization` in `otlpAdditionalHeaders`, in the constructor.

2.5.0 warns first.

### 01a256c9-99f1-7242-b5d9-b669aa11983d. Require `spanName` whenever `otlpQueue` is set or inherited.

A child or clone of an OTLP-configured instance must name its span, and the constructor rejects one
that does not, so no backend shows `unnamed-span`.

### 01a256c9-99f1-7242-b5d9-b66aa610728f. Write `MIGRATION.md`: one entry per 3.0.0 item, with the 2.x spelling and the 3.0.0 spelling.

`entryFormatter` needs the pair case too: renaming the key beside a `format` string leaves two
`format` keys, and the last one wins.

### 01a256c9-99f1-7242-b5d9-b66b07a6e5fb. Retry only what OTLP/HTTP calls retryable: 429, 502, 503 and 504.

Today 408, 500 and 501 retry too, and README → Queue exports documents that set, so narrowing it
waits for the major. Honouring `Retry-After` was split off as item 01a256c9-99f1-7242-b5d9-b6557a231bb9, which ships in a minor.

### 01a256c9-99f1-7242-b5d9-b66c67b3e0fe. Stop a child inheriting `spanName`.

Default to `"unnamed-span"` for both derivations.

### 01a256c9-99f1-7242-b5d9-b66d5055a712. Allow `parentLog` with `traceparent`.

Settings inherit from `parentLog`, the span nests under the upstream `traceparent`. This is the
request-handler case; today it silently loses the trace.

### 01a256c9-99f1-7242-b5d9-b66ff1bb7021. Attach a child's log records to its own span instead of the parent's.

OTel's rule is that a record carries the active span, and a child's `log.fetch` spans already nest
under it. No test asserts the old behaviour; write one for the new rule first.

### 01a256c9-99f1-7242-b5d9-b67004779439. Keep the auth scheme when an allow-listed `authorization` records `REDACTED`.

`Bearer REDACTED` and `Basic REDACTED` tell a reader chasing a 401 whether the caller sent the wrong
kind of credential, and RFC 9110's `auth-scheme` is a fixed token, never the secret. Split on the
first space and keep the prefix only where it matches the token grammar. README documents the value
as `REDACTED`, so per Goals #8 this waits for the major.

### 01a256c9-99f1-7242-b5d9-b6717756ed9a. Require `msTimestamp` in `EntryFormatterConf`, and have the built-in formatters return a value for an unknown level.

Today they fall back to `Date.now()`, bypassing `clock`, and `msgTextFormatter` throws. Principle:
Functional core, imperative shell.

### 01a256c9-99f1-7242-b5d9-b6721d900f85. Rename `EntryFormatterConf` to `LogEntry`.

It is an entry, and the option it was named after is gone.

### 01a256c9-99f1-7242-b5d9-b673ad4b3da1. Default `colors` to `process.stdout.isTTY` when neither `NO_COLOR` nor `FORCE_COLOR` is set.

A browser, with no `process`, defaults to off. The TTY detection and its tests are in commit
9706b0a.

### 01a256c9-99f1-7242-b5d9-b674a97f3861. Export metadata as typed OTLP attribute values instead of coercing every one to `stringValue`.

Use `boolValue` for a boolean, `intValue` for a safe integer, `doubleValue` for any other number, so
OTLP carries what the JSON formatter already emits. Breaking because a backend that indexed these as
strings re-types the field, and queries and dashboards built on the string change with it.

### 01a256c9-99f1-7242-b5d9-b675dd77c60b. Spell a redacted `url.full` the way OTel semconv asks: `https://REDACTED:REDACTED@host/x`.

Today the userinfo is dropped silently, so a span can carry `url.full` showing a credential-free url
beside a `status.message` quoting `http://REDACTED@host/x`, and the reader is told both that
credentials were written and that they were not. Only React Native reaches it; Node and browsers
refuse the url first. README → `log.fetch` in depth documents `url.full` as the url without its
userinfo, so per Goals #8 this waits for the major.

### 01a256c9-99f1-7242-b5d9-b677a2a78bfd. Make nothing throw after `end()`.

Level methods still write to the console and their OTLP records attach to the ended span, entering
the queue like any other record, so the queue's size/time flush exports them with no further call.
`end()` a second time resolves `{ err }`. Add `ended` to `LogInt`. `log.fetch` on an ended log sends
untraced, where today it throws synchronously, which the runtime's `fetch` never does.

### 01a256c9-99f1-7242-b5d9-b678c51d00fe. Give the redaction sentinel its own name — `REDACTED by @larvit/log` or similar.

Today one token means three things to the telemetry reader: a header redacted by name, a value that
matched a credential shape, and a value the consumer's own app had already redacted upstream.
`REDACTED` shipped in 2.3.0 and README → Audience promises each documented span value, so renaming
it waits for the major.

### 01a256c9-99f1-7242-b5d9-b679291d3298. Merge a child's `context` per key with the parent's, as `clone()` does.

Today a child's `context` replaces the parent's wholesale. Settle first which parent value merges: a
clone takes the live `log.context`, a child today reads `conf.context`, so they differ once
`log.context` is written to.

### 01a256c9-99f1-7242-b5d9-b67ceb99c89c. Export OTLP metrics from instruments that aggregate for the caller.

The caller records measurements, and this library aggregates them and sends a metrics kind in
`OtlpPayload`, batched through `Queue` and POSTed to `/v1/metrics`. The decision "Metrics will come
with instruments that aggregate for the caller" says what aggregating covers. Collecting must never
hold a process open (Goals #9). It waits for the major because an `OtlpQueue` implementer receives
the wider union. Measure what the metrics messages and the instruments add against the 10 KB budget
before choosing which instruments ship.

### 01a256c9-99f1-7242-b5d9-b67da23b655c. Keep credentials off `log.conf` and `queue.conf`.

`otlpHttpBaseURI`'s `user:pass@` and an `otlpAdditionalHeaders` bearer token sit there verbatim, so
a consumer who logs their own conf puts them in their log store. Goals #7 stops at what this library
emits, so this is a Goals #8 break. Item 01a256c9-99f1-7242-b5d9-b67a67d15e53 clears `log.conf`; `queue.conf` still needs redacting,
or its credentials held off it.

Today the queue's sender reads `otlpAdditionalHeaders` from the object `queue.conf` returns, afresh on
every send (`otlp/send/sender.ts`, `OtlpSender.send`). So a consumer can rotate a token in two ways:
by writing to `queue.conf.otlpAdditionalHeaders`, or by mutating the headers object they passed in.
Keeping credentials off `queue.conf` may stop the first way working, so the item has to decide how a
token is rotated in 3.0.0 and say so in MIGRATION.md. The product-owner review of the chunk that
announced this change (item 01a256c9-99f1-7242-b5d9-b659cfdc95c7) found this.

### 01a256c9-99f1-7242-b5d9-b67e679e30d7. Send `traceparent` cross-origin only to urls the caller lists, or record why not.

OTel's browser fetch instrumentation defaults that way (`propagateTraceHeaderCorsUrls`), because the
header preflights a cross-origin request; today `log.fetch` sends it everywhere, so narrowing it
changes a default.

### 01a256c9-99f1-7242-b5d9-b67f32113dcc. Keep two tabs of one web app sharing a `storage` key from sending a record twice or deleting each other's backlog.

Every tab builds a `Queue` on the same `localStorage` key: each loads another tab's backlog at start,
then overwrites or removes the key on every change, so offline records go twice and a tab that drains
first deletes another's backlog. README's "one `Queue` per `key` per process" is advice a web app
cannot follow. `~/.claude/principles/frontend.md` → Prefer state in the URL first, backend second.
