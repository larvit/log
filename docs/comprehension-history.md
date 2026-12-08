# Comprehension history

## 2026-11-10T19:39:17Z, PR #345 at bf3cc54, against 2300869

Ruling: better

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Mid A | better | better | better | better | better |
| Inherited architect | better | better | better | better | better |

Mid A, decided by:

- Shape, Navigation: `index.ts:1023` `redactedPath`: the base64 chain machinery and its six constants are gone, so the path cut is one read of each segment's percent-decoded levels
- Shape, Self-sufficiency: `index.ts:713` `MAX_PERCENT_LEVELS`: one overloaded MAX_URL_DEPTH became three named limits, and a typed UNREADABLE replaces an undefined each caller had to read as a credential
- Locality: `index.ts:1534` `Queue.retrying`: a set of the retried items, assigned in one place, replaces a front-of-queue count that three steps had to keep in order
- Navigation, Locality: `index.ts:704` `isCredentialHeaderName`: the header-name rule now sits in the credentials section instead of the sender section
- Shape: `index.ts:825` `holdsUserinfoAtAnyLevel`: the names say whether a check covers every decoded level, and `opensUserinfo` returns a plain boolean
- Self-sufficiency: `index.ts:122` `DEFAULT_LOG_LEVEL`: each default has one source instead of repeated literals
- Self-sufficiency: `index.ts:2265` `Log.fetch`: a comment says why settle is always set, and throwIfEnded replaces three copies of the ended check
- Self-sufficiency: `AGENTS.md:60` "Words": the glossary settles entry versus log record

Inherited architect, decided by:

- Navigation, Locality: `index.ts:704` "Credentials on a span": the header-name rule and the query-key rule now sit in one section, so a leaked url.full is chased in one place
- Shape, Locality, Navigation: `index.ts:1023` `redactedPath`: about 170 lines of base64 chain decoding, with a closure changing five outer variables, are gone; the cut fits on a screen
- Shape, Self-sufficiency: `index.ts:713` `MAX_PERCENT_LEVELS`: each limit is named for what it bounds, and the rule that a limit only redacts more is stated once
- Locality: `index.ts:1534` `retrying`: the trim is correct wherever the retried items sit, and no second function resets it
- Shape: `index.ts:825` `holdsUserinfoAtAnyLevel`: the names say which checks decode, and `opensUserinfo` is a yes-or-no check
- Locality, Self-sufficiency: `index.ts:123` `DEFAULT_LOG_LEVEL`: each default has one source
- Self-sufficiency: `index.ts:955` `redactQueryPair`: the caller's precondition is in the head comment
- Locality: `index.ts:2303` `throwIfEnded`: the ended guard is no longer copied three times

## 2026-11-10T20:52:06Z, PR #346 at cb63f44

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Junior A | 7 | 5.5 | 6 | 6 | 6 |
| Mid A | 7 | 5.5 | 6 | 6 | 6 |
| Maintainability senior | 7 | 5.5 | 6 | 6.5 | 6 |
| Inherited architect | 7 | 6 | 6 | 7 | 6.5 |
| Mean | 7.00 | 5.63 | 6.00 | 6.38 | 6.13 |

Junior A, hardest first:

- `index.ts:901` `redactedSearch`: three readings each run through `splitUserinfoPairs`, whose run state two closures mutate; which reading catches a shape stays opaque without tracing by hand
- `index.ts:959` `redactQueryPair`: recursion through `redactQueryPart` and `readQueryPart`, a depth counter, a memo keyed by a string, and five redact-or-keep exits
- `index.ts:1023` `redactedPath`: the loop bound is `cut`, which the loop itself lowers, and a whole-path fallback can discard the result
- `index.ts:198` `formatFunctions`: the formatter in use lives in a WeakMap keyed by the conf, set and read by five functions in two sections
- `index.ts:1206` `ExportScheduler.flush`: `running`, `pending` and `timer.retry` interact, and `next` re-enters `flush`
- `index.ts:656` `logWarningOfReport`: a Log-built queue's warnings route through a WeakMap keyed by a closure, across three sections
- `index.ts:1065` `failureMessage`: five redactors chained, and only the first one's order is explained
- `index.ts:1701` `Queue.countAndTrim`: who may drop what depends on `retrying`, which only `round` sets

Mid A, hardest first:

- `index.ts:901` `redactedSearch`: three readings, each split with a different predicate and joined, then recursed into; the comments name cases but not the invariant
- `index.ts:959` `redactQueryPair`: four ordered tiers, raw and decoded key and value side by side, and the depth limit checked here and in `readQueryPart`
- `index.ts:1023` `redactedPath`: `cut` set by one rule and lowered by a loop, each scheme-led tail decoded again, and a fallback that discards it all
- `index.ts:1065` `failureMessage`: four layered redactors whose order and division of labour the code doesn't say
- `index.ts:1968` `withDefaults`: deletes `conf.format` and installs a getter; the formatter's state spans five functions and a WeakMap keyed by object identity
- `index.ts:1835` `otlpKeysNotToInherit`: an inherited queue passes only while its headers object is reference-equal, and `resolveLogConf`'s step order matters
- `index.ts:1658` `Queue.warnOnce`: routes a warning by looking up its `report` in a WeakMap a `Log` filled
- `index.ts:801` `redactTextQueryKeys`: two global regexes' `lastIndex` and a `copied` cursor juggled in one loop

Maintainability senior, hardest first:

- `index.ts:840` `splitUserinfoPairs`: two `if`s on `start` can both run in one iteration once the closure `read` has called `close`
- `index.ts:959` `redactQueryPair`: a recursion cycle signalled only by two eslint-disable lines, a depth added in one place and checked in two, and an order of returns nothing marks as load-bearing
- `index.ts:1023` `redactedPath`: two cut rules share one variable that bounds the loop, and the loop starts at 1 with no comment
- `index.ts:1065` `failureMessage`: five transforms in a fixed order; whether swapping two of them leaks is unclear
- `index.ts:1887` `ENTRY_FORMATTER_ALIAS`: six functions in two sections cooperate on one hidden formatter state, told apart by a getter's identity
- `index.ts:1854` `defaultQueues`: queue identity in a WeakSet, its warnings in a WeakMap declared in another section, and a header reference-equality check
- `index.ts:1206` `ExportScheduler.flush`: three pieces of state and three paths, with `next` calling `flush` again; hard, but marked
- `index.ts:801` `redactTextQueryKeys`: the guard `opener.lastIndex > copied` carries a rule explained only by a dense comment

Inherited architect, would restructure first:

- `index.ts:704` "Credentials on a span": 385 lines and about 30 interlocking units with no sub-banners or entry-point list, and it also hosts the queue's header-name rule and `traceableUrl`
- `index.ts:921` `redactQueryPart`: three readings, eight decoding depths and a memo keyed `${depth} ${part}` must be held at once to explain why a shape slipped into `url.full`
- `index.ts:656` `logWarningOfReport`: a hidden WeakMap link between `buildDefaultQueue` and `Queue.warnOnce` carries a Log-built queue's warnings
- `index.ts:198` `formatFunctions`: a function formatter is never on `conf`; a side table and an accessor carry it, and a clone keeps it through `confFromOptions`
- `index.ts:726` `Levels`: "level" names log level, percent-decoding depth and url nesting
- `index.ts:1794` `OTLP_TRANSPORT_KEYS`: "transport" here means endpoint keys, and at `index.ts:1154` encodings, against the glossary's destination
- `index.ts:1532` `Queue.inflight`: differs only in case from `Log.inFlight`, which means un-awaited fetches
- `index.ts:1801` `INHERITED_BY`: the inheritance rule is spread across this table, `otlpKeysNotToInherit`, `sourceFormatFunction` and the skips in `inheritSettings`

## 2026-11-10T20:55:31Z, PR #346 rerun at cb63f44

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Junior A | 7 | 5.5 | 6 | 6 | 6 |
| Mid A | 7 | 5.5 | 6 | 6.5 | 6 |
| Maintainability senior | 7 | 5.5 | 6 | 6.5 | 6 |
| Inherited architect | 7 | 6 | 6 | 7 | 6.5 |
| Mean | 7.00 | 5.63 | 6.00 | 6.50 | 6.13 |

Junior A, hardest first:

- `index.ts:901` `redactedSearch`: five functions recurse into each other carrying a depth and a memo, over three readings unioned; the output for an input can't be predicted without tracing
- `index.ts:1023` `redactedPath`: two kinds of cut and a fallback that can discard both, with a loop bound that the loop itself changes
- `index.ts:1065` `failureMessage`: four redactions in a fixed order, and why that order is safe is only partly explained
- `index.ts:198` `formatFunctions`: the formatter lives in a WeakMap keyed by conf identity, copied, deleted and read back through six units whose order matters
- `index.ts:1206` `ExportScheduler.flush`: three fields, a timer cleared once `ready` settles, and re-entry through `next`
- `index.ts:1658` `Queue.warnOnce`: behaves differently when its `report` is a key in a WeakMap another section fills
- `index.ts:801` `redactTextQueryKeys`: two global regexes' `lastIndex` advanced by hand, and one comparison carries the already-redacted rule
- `index.ts:1701` `Queue.countAndTrim`: `retrying` is set only in `round` but read in the trim

Mid A, hardest first:

- `index.ts:840` `splitUserinfoPairs`: a state machine in two closure variables changed by two inner closures and a first-pair seed; its edges had to be traced by hand
- `index.ts:901` `redactedSearch`: three calls to `splitUserinfoPairs` and a recursion cycle visible only across four functions
- `index.ts:959` `redactQueryPair`: four ordered branches mixing decoded and raw key and value, with no map from a README rule to its branch
- `index.ts:1023` `redactedPath`: `cut` is both the loop bound and the result, reassigned inside the loop
- `index.ts:1917` `sourceFormatFunction`: the invariant that `conf.format` never holds a function and the WeakMap entry follows every conf copy is stated nowhere as one sentence
- `index.ts:1206` `ExportScheduler.flush`: what a third caller during a round gets needed tracing
- `index.ts:1864` `buildDefaultQueue`: a `Log` reaches its queue's warnings through two module-level registries
- `index.ts:2165` `tracedFetch`: its `error.type` differs from `Log.end`'s by one call, explained only by a pointer to semconv's rule

Maintainability senior, hardest first:

- `index.ts:840` `splitUserinfoPairs`: both blocks of the `forEach` run on the opening pair, `end` is set twice, and the name says split where it returns indices to redact
- `index.ts:959` `redactQueryPair`: four exits in an order that matters, in a recursion cycle marked only by two eslint-disable lines
- `index.ts:1023` `redactedPath`: two independent cuts and a fallback, the loop starting at 1 for a reason left implicit
- `index.ts:1065` `failureMessage`: a load-bearing order of four redactions, and `known` built by one redactor then partly overwritten by another
- `index.ts:801` `redactTextQueryKeys`: a hand scan with two global regexes whose invariants need three reads of the comment
- `index.ts:1887` `ENTRY_FORMATTER_ALIAS`: a getter and setter on a WeakMap, copied and deleted across five functions with no lifecycle stated in one place
- `index.ts:1854` `defaultQueues`: a queue the `Log` built is told by a WeakSet, field equality and header reference equality, and `Queue` doesn't say a `Log` reaches in
- `index.ts:726` `Levels`: means percent-decoding levels in a file whose other levels are log levels

Inherited architect, would restructure first:

- `index.ts:704` "Credentials on a span": about 30 declarations in 385 lines, recursing through a depth and a cache, with no map from a README rule to its function
- `index.ts:656` `logWarningOfReport`: a queue's warning routes through a WeakMap another section fills, the costliest correction to the map
- `index.ts:1968` `withDefaults`: deletes `conf.format`; the formatter is reached through four handles in three places
- `index.ts:1794` `OTLP_TRANSPORT_KEYS`: "transport" names endpoint options here, encodings at `index.ts:1154`, and a destination in the glossary
- `index.ts:698` `warnOnce`: keyed per stderr sink, while `Queue.warnOnce` is keyed per report function; one name, two rules
- `index.ts:2062` `childSpan`: makes only `log.fetch`'s client span, while `openSpan` makes child spans too
- `index.ts:1541` `Queue.unreadable`: a throwing `getItem` silently stops every storage write until the next start

## 2026-11-13T20:18:02Z, item-98 at 83091b4

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Junior A | 7 | 5.5 | 6 | 6 | 6 |
| Mid A | 7.5 | 6 | 6.5 | 6.5 | 6.5 |
| Maintainability senior | 8 | 6 | 6 | 7 | 6.5 |
| Inherited architect | 7.5 | 6 | 6 | 6.5 | 6.5 |
| Mean | 7.50 | 5.88 | 6.13 | 6.50 | 6.38 |

Junior A, hardest first:

- `index.ts:903` `redactedSearch`: three readings each run through `splitUserinfoPairs`, whose run state two closures mutate, then a four-function recursion with a depth and a shared cache; which pair an input ends up redacting stayed opaque
- `index.ts:961` `redactQueryPair`: five ordered checks over decoded and raw key and value side by side, and a rule whose order matters
- `index.ts:1025` `redactedPath`: two cut rules and a whole-path fallback, a loop bound that the loop lowers, and a start at 1 with no comment
- `index.ts:1947` `confFromOptions`: a clone's function formatter reaches it through a WeakMap written in `optionsFromSettings` and keyed by whichever object is in hand; four places held in mind at once
- `index.ts:1993` `inherited`: a skip set, a formatter rule, a per-key merge and a queue identity check by reference sit on top of the `INHERITED_BY` table
- `index.ts:803` `redactTextQueryKeys`: two regexes' `lastIndex` and a `copied` cursor, and a dense guard `opener.lastIndex > copied`
- `index.ts:1067` `failureMessage`: four stacked redactors whose order is explained only by README bullets
- `index.ts:1225` `ExportScheduler.flush`: `running`, `pending` and `timer.retry` plus a recursive `next`

Mid A, hardest first:

- `index.ts:842` `splitUserinfoPairs`: a state machine in `start` and `end` changed by two closures, and a stop rule resting on `URL_DELIMITER`; the three readings' union stayed half-opaque
- `index.ts:961` `redactQueryPair`: the four-function cycle through `redactQueryPart` and `readQueryPart`, marked only by two eslint-disable lines, with an order of checks only a comment states
- `index.ts:1025` `redactedPath`: `cut` set by one rule and then bounding the loop that lowers it, with a fallback that discards both
- `index.ts:1932` `ENTRY_FORMATTER_ALIAS`: the formatter is carried in seven names across a WeakMap and a getter-identity check, so a clone's function reaches the constructor invisibly
- `index.ts:1879` `otlpKeysNotToInherit`: a child keeps a default queue only while its headers object is the same reference as the conf's
- `index.ts:1225` `ExportScheduler.flush`: a comment about a bug already gone and three interacting fields
- `index.ts:1067` `failureMessage`: layered redaction whose order only the README bullets justify
- `index.ts:726` `Levels`: means percent-decoding depth beside `LogLevels`

Maintainability senior, hardest first:

- `index.ts:842` `splitUserinfoPairs`: two `if`s on `start` can both fire on one pair, and the name says split where it returns indices to redact
- `index.ts:961` `redactQueryPair`: a recursion cycle marked only by two eslint-disable lines and an order of checks nothing marks as load-bearing
- `index.ts:1025` `redactedPath`: `cut` bounds the loop it is lowered in, and the loop starts at 1 for an unstated reason
- `index.ts:1932` `ENTRY_FORMATTER_ALIAS`: a clone's formatter travels by a WeakMap entry keyed by the options object, and a getter's identity tells a conf this module built
- `index.ts:803` `redactTextQueryKeys`: the guard `opener.lastIndex > copied` carries a rule explained by a comment that lists cases, not the invariant
- `index.ts:1067` `failureMessage`: five stages in a fixed order, and which stage serves which runtime's message is unclear
- `index.ts:1879` `otlpKeysNotToInherit`: an invariant on reference equality that `inherited` must keep and nothing enforces
- `index.ts:1225` `ExportScheduler.flush`: three pieces of state and re-entry through `next`

Inherited architect, would restructure first:

- `index.ts:706` "Credentials on a span": about 30 units in 385 lines with no sub-banners or map from a README bullet to its function, five of them recursing into each other, and it also hosts the sender's header-name rule
- `index.ts:903` `redactedSearch`: three readings of one query and a recursive cycle held at once to say why a shape slipped into `url.full`
- `index.ts:202` `formatFunctions`: a module-level WeakMap keyed on confs and on options objects, written by `optionsFromSettings` and read by `confFromOptions`, so `clone()` passes a function through global state
- `index.ts:1837` `OTLP_TRANSPORT_KEYS`: "transport" names endpoint options here, encodings at `index.ts:1156`, and a destination in the glossary
- `index.ts:728` `Levels`: "level" names log level and percent-decoding depth in one file
- `index.ts:2256` `Log.inFlight`: differs only in case from `Queue.inflight` at `index.ts:1595` and means un-awaited fetches
- `index.ts:1723` `Queue.warnOnce`: shares a name with the module `warnOnce` at `index.ts:702` and keys on a different thing
- `index.ts:1835` "Resolving a Log's settings": about 20 functions and three module-level identity registries

## 2026-11-13T22:06:17Z, PR #360 at 238982e

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Junior A | 7 | 5.5 | 6 | 6 | 6 |
| Mid A | 7.5 | 6 | 6.5 | 6.5 | 6.5 |
| Maintainability senior | 7.5 | 6 | 6.5 | 6.5 | 6.5 |
| Inherited architect | 7.5 | 6 | 6.5 | 7 | 6.5 |
| Mean | 7.38 | 5.88 | 6.38 | 6.50 | 6.38 |

Junior A, hardest first:

- Overall, Self-sufficiency: `tracing/span-credentials.ts:282` `redactQueryPair`: a four-function recursion cycle with a depth cap and a memo, five checks whose order is load-bearing, and form-decoded and raw readings side by side; moving a check could not be shown safe
- Overall, Shape: `tracing/span-credentials.ts:151` `pairsInUserinfoRuns`: two closures change shared start and end, both `if`s can fire on one pair, and the caller runs it over three readings
- Locality, Overall: `log/settings.ts:147` `confFromOptions`: one formatter travels under six names through two WeakMaps and a getter-identity check across `settings.ts` and `entry-format.ts`
- Locality: `log/settings.ts:188` `copyKey`: must stay a plain assignment because `isDefaultQueueFor` compares headers by reference, a link only a comment states
- Shape: `tracing/span-credentials.ts:359` `redactedPath`: two cut indices, a loop bound that depends on one, and a whole-path fallback
- Overall: `otlp/export-scheduler.ts:44` `ExportScheduler.flush`: `running`, `pending` and `timer.retry` with a recursive `next`

Mid A, hardest first:

- Overall, Self-sufficiency: `tracing/span-credentials.ts:218` `redactedSearch`: three readings of one query feed a four-function recursive cycle; dropping one reading cannot be judged without the tests
- Overall: `tracing/span-credentials.ts:282` `redactQueryPair`: five ordered checks, and the comment states that the order matters but not why it suffices
- Locality, Overall: `log/settings.ts:169` `sourceFormatFunction`: a function formatter moves between `formatFunction`, `cloneFormatters`, `confFormatters` and an accessor, told apart by getter identity
- Locality: `log/settings.ts:88` `isDefaultQueueFor`: default-queue recognition rests on `otlpAdditionalHeaders` being the same reference, which `copyKey` has to keep
- Self-sufficiency: `tracing/fetch.ts:2` `warnOnceToStderr`: an import against the stated direction whose reason sits only in the decision log
- Overall: `otlp/export-scheduler.ts:44` `ExportScheduler.flush`: three interacting fields and re-entry through `next`

Maintainability senior, hardest first:

- Overall, Self-sufficiency: `tracing/span-credentials.ts:217` `redactedSearch`: a four-function cycle, three readings and five ordered steps held at once; a change fails open into an exported credential
- Locality, Overall: `log/settings.ts:135` `sourceFormatFunction`: formatter state in two identity-keyed WeakMaps across two files, with a getter comparison to tell a conf this copy built
- Locality: `log/settings.ts:66` `otlpKeysNotToInherit`: default-queue recognition rests on a reference check that a comment two functions away constrains
- Shape: `tracing/span-credentials.ts:359` `redactedPath`: three interacting cut indexes and a loop bound that changes with one
- Navigation, Self-sufficiency: `otlp/sender.ts:3` `isCredentialHeaderName`: an import against the stated direction with no note at the import
- Overall: `otlp/export-scheduler.ts:44` `ExportScheduler.flush`: `running`, `pending`, `timer.retry` and `ready`, re-entered from `next`

Inherited architect, would restructure first:

- Locality, Shape, Overall: `log/settings.ts:120` `ENTRY_FORMATTER_ALIAS`: nine concepts in one module, with the formatter alias split from `log/entry-format.ts:74` and kept apart by two WeakMaps
- Locality: `log/settings.ts:188` `copyKey`: a reference-identity constraint stated 100 lines from the rule that needs it
- Shape, Navigation: `otlp/sender.ts:3` `isCredentialHeaderName`: three imports run against the stated direction, none explained at its site
- Shape, Overall: `tracing/span-credentials.ts:213` the redaction cycle: 432 lines with a four-function recursion and three readings of each query, near the size where AGENTS says a module becomes a folder
- Navigation: `otlp/queue-items.ts:1` the queue's public types: found beside storage parsing and byte measurement, not in `queue.ts`

## 2026-11-13T22:09:10Z, PR #360 rerun at 238982e

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Junior A | 7 | 5 | 6 | 5.5 | 5.5 |
| Mid A | 7.5 | 6 | 7 | 6.5 | 6.5 |
| Maintainability senior | 7 | 6 | 6.5 | 6.5 | 6.5 |
| Inherited architect | 7.5 | 6.5 | 6.5 | 7 | 7 |
| Mean | 7.25 | 5.88 | 6.50 | 6.38 | 6.38 |

Junior A, hardest first:

- Overall, Self-sufficiency: `tracing/span-credentials.ts:282` `redactQueryPair`: five ordered checks inside a four-function cycle with a memo and a depth cap; reordering two could not be shown safe without the tests
- Overall, Shape: `tracing/span-credentials.ts:151` `pairsInUserinfoRuns`: two closures change shared start and end, both `if`s can fire on one pair, and the caller runs it over three readings
- Locality, Overall: `log/settings.ts:169` `sourceFormatFunction`: one formatter travels under six names through two WeakMaps and a getter-identity check across two files
- Locality: `log/settings.ts:188` `copyKey`: must stay a plain assignment because `isDefaultQueueFor` compares headers by reference
- Self-sufficiency: `tracing/fetch.ts:2` `warnOnceToStderr`: an import against the stated direction with no reason at the import
- Overall: `otlp/export-scheduler.ts:44` `ExportScheduler.flush`: `running`, `pending` and `timer.retry` interact

Mid A, hardest first:

- Overall, Self-sufficiency: `tracing/span-credentials.ts:282` `redactQueryPair`: five numbered checks, three readings and a depth memo held at once; the comment says the order matters but not why it suffices
- Locality, Overall: `log/settings.ts:143` `handedFormatFunction`: a function formatter travels through `cloneFormatters`, `confFormatters`, an accessor and `formatFunction`
- Locality: `log/settings.ts:88` `isDefaultQueueFor`: queue acceptance rests on the headers object being the same reference, guarded by a comment
- Self-sufficiency: `otlp/sender.ts:3` `isCredentialHeaderName`: an import against the stated direction explained only in the decision log
- Overall: `otlp/queue.ts:80` `Queue`: the constructor assigns `ready` before `scheduler`, an ordering nothing marks

Maintainability senior, hardest first:

- Overall, Self-sufficiency: `tracing/span-credentials.ts:217` the redaction cycle: check order and three readings are load-bearing, and by its own comment a green suite does not prove a change safe
- Overall, Shape: `tracing/span-credentials.ts:151` `pairsInUserinfoRuns`: closures change `start` and `end` out of sight, and the function runs three ways
- Locality, Overall: `log/settings.ts:169` `sourceFormatFunction`: the most hidden state in the project, in two side tables across two files
- Locality: `log/settings.ts:88` `isDefaultQueueFor`: the invariant lives in `copyKey` and breaks in another function
- Navigation, Shape: `tracing/span-credentials.ts:334` `pageHref`: a platform read in a module named for credential rules
- Self-sufficiency: `tracing/fetch.ts:1` the imports from `log/`: against the charter's direction, with no note at the import

Inherited architect, would restructure first:

- Shape, Overall: `tracing/span-credentials.ts:213` the redaction cycle: 432 lines and about 30 functions in a file that AGENTS says becomes a folder once it outgrows a module
- Shape, Self-sufficiency: `otlp/sender.ts:3` `isCredentialHeaderName`: three imports run against the declared layer order and none says why at its site
- Locality, Shape: `log/settings.ts:120` `ENTRY_FORMATTER_ALIAS`: formatter machinery in two files, under seven names
- Navigation: `otlp/queue-items.ts:7` `QueueConf`: the queue's public types sit under a name that says items
- Navigation: `primitives/failure-fields.ts:1` `failure-fields.ts`: wider than its name, field readers used on four paths
- Self-sufficiency: `log/entry-format.ts:23` the comment "A platform read sits at its caller": cites the decision log, and `processEnv` sits away from its caller

## 2026-11-13T22:59:24Z, PR #361 at 5d92ecc, against 5a8c1a9

Ruling: better

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Mid A | better | better | better | same | better |
| Inherited architect | better | better | better | same | better |

Mid A, decided by:

- Navigation, Shape: `credentials/span-values.ts:7` the credential-rule map: it names the file each rule lives in, and each file stays at or under 154 lines, where one 433-line module held every rule
- Locality, Shape: `otlp/queue-storage.ts:26` `StoredQueue`: storage state sits behind one class and an `items()` callback, where `Queue` mixed it with batching state
- Locality: `log/log.ts:43` `Log.constructor`: a clone's settings are passed directly, where a WeakMap keyed by the options object carried the formatter; the price is a hidden second parameter
- Navigation, Shape: `log/formatter-setting.ts:4` the formatter glossary: the glossary and every unit it names share one file, and `log/settings.ts` holds only inheritance and defaults
- Locality: `tracing/spans.ts:55` `endSpan`: one function ends a span from a typed `SpanFailure`, where `Log.end` and `tracedFetch` each did
- Locality: `credentials/query.ts:80` `PAIR_RULES`: the rule list encodes that the first rule to answer decides, and one reading object carries depth and memo through a three-function cycle

Inherited architect, decided by:

- Navigation, Shape, Overall: `credentials/span-values.ts:7` the credential-rule map: each rule names its file, the files import one way with no cycle, and a password in `url.full` leads to one file of 50 to 150 lines; reading one rule still jumps between `decodings.ts` and `text.ts`
- Locality, Overall: `log/log.ts:43` `Log.constructor`: `clone()` hands the settings straight to the constructor, where a module-level WeakMap moved a clone's formatter through hidden state; the cost is a public-looking second parameter
- Navigation, Locality: `log/formatter-setting.ts:4` the formatter glossary: formatter rules and the default queue each have a module named for them, where `settings.ts` mixed both with inheritance
- Shape, Locality: `credentials/query.ts:80` `PAIR_RULES`: an ordered table of rules whose comments say why the order matters, where five numbered checks carried two values through a four-function cycle
- Navigation, Shape: `otlp/queue-storage.ts:26` `StoredQueue`: dropped batches lead to `queue.ts` for the batch loop and `queue-storage.ts` for persistence; `restore` reaching a scheduler assigned later works only because the storage read is asynchronous, which a comment states
- Locality: `tracing/spans.ts:55` `endSpan`: one function sets the end time, the error status and `error.type`
- Locality: `log/console-output.ts:7` `writeConsoleEntry`: one function chooses the sink, where two console writers did
- Shape: `credentials/path.ts:13` `firstCredentialUrlSegment`: the scan is its own function and the cut one `const`

## 2026-11-14T14:19:33Z, item-135 at 78682e7

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Junior A | 7 | 5.5 | 6 | 6 | 6 |
| Mid A | 8 | 6.5 | 7 | 7 | 7 |
| Maintainability senior | 7 | 6 | 7 | 6.5 | 6.5 |
| Inherited architect | 7.5 | 6 | 6.5 | 7 | 6.5 |
| Mean | 7.38 | 6.00 | 6.63 | 6.63 | 6.50 |

Junior A, hardest first:

- Overall, Locality, Self-sufficiency: `credentials/query.ts:114` `redactedSearch`: a three-function cycle with a depth-keyed memo, three readings of one query and four order-sensitive rules; why rule 3 must precede rule 4 stays opaque
- Overall, Shape: `credentials/query-userinfo-runs.ts:26` `step`: a small state machine over `Run { lastAt, start }` with a `-1` sentinel, open and closed runs, and a special case tested first
- Locality, Shape: `log/formatter-setting.ts:48` `inheritedFormatter`: one formatter under five names in a WeakMap, told apart by getter identity
- Locality: `log/default-queue.ts:46` `isDefaultQueueFor`: recognition rests on a module-level WeakSet and the identity of the headers object, explained in one long paragraph
- Shape: `credentials/path.ts:36` `redactedPath`: two cut points, a skipped segment 0, and a whole-path fallback that can override the cut
- Overall: `otlp/export-scheduler.ts:43` `ExportScheduler.flush`: `running`, `pending` and `timer.retry` interact, and three calls had to be simulated by hand
- Navigation, Self-sufficiency: `tracing/fetch.ts:3` `warnOnceToStderr`: an import against the stated direction whose reason sits only in the decision log

Mid A, hardest first:

- Overall, Locality, Self-sufficiency: `credentials/query.ts:114` `redactedSearch`: a three-function cycle, a depth-keyed memo, three readings and order-sensitive pair rules, read only with README's credential bullets open beside it
- Overall, Shape: `credentials/query-userinfo-runs.ts:26` `step`: one pair can close a run and open another, and the comment's example had to be worked on paper
- Locality, Overall: `log/formatter-setting.ts:48` `inheritedFormatter`: "built by this copy of the library" is a getter-identity comparison, and the reason rests on pre-3.0.0 compatibility
- Locality: `log/default-queue.ts:46` `isDefaultQueueFor`: queue acceptance depends on a WeakSet and `===` of the headers object
- Shape: `credentials/path.ts:36` `redactedPath`: two candidate cuts, a url search bounded by the key's position and a whole-path fallback
- Overall: `otlp/export-scheduler.ts:44` `ExportScheduler.flush`: callers arriving mid-round join exactly one next round through `this.pending ??= this.running.then(next, next)`
- Self-sufficiency, Navigation: `tracing/fetch.ts:3` `warnOnceToStderr`: a runtime import from `log/` against AGENTS.md's direction, with no note at the import

Maintainability senior, hardest first:

- Overall, Locality, Self-sufficiency: `credentials/query.ts:80` `PAIR_RULES`: four ordered rules over three readings with a recursion through `readNestedUrl`; a wrong edit leaks a credential silently and the suite is the only oracle
- Overall, Shape: `credentials/query-userinfo-runs.ts:26` `step`: run state with a sentinel, run three times by `redactedSearch` with different decodings
- Locality, Shape: `log/formatter-setting.ts:48` `inheritedFormatter`: five names for one formatter, kept out of the conf in a WeakMap behind an accessor
- Locality: `log/default-queue.ts:46` `isDefaultQueueFor`: a consumer mutating `queue.conf.otlpAdditionalHeaders` changes whether a later child throws
- Locality: `log/settings.ts:75` `inherited`: `INHERITED_BY.entryFormatter` is empty yet a function formatter still reaches the child by a side path
- Shape: `credentials/path.ts:36` `redactedPath`: two interacting cut points and a whole-path fallback
- Overall: `otlp/export-scheduler.ts:44` `ExportScheduler.flush`: `running`, `pending`, `timer.retry` and `ready` interact
- Navigation, Self-sufficiency: `tracing/fetch.ts:3` `warnOnceToStderr`: imports from `log/` against the charter's direction, with no note at the import

Inherited architect, would restructure first:

- Locality, Shape, Overall: `log/formatter-setting.ts:48` `inheritedFormatter`: the `log/` conf pipeline is split four ways over `settings.ts`, `formatter-setting.ts`, `default-queue.ts` and `types.ts`, and a reader holds all four to answer what `log.conf` contains
- Overall, Shape, Self-sufficiency: `credentials/query-userinfo-runs.ts:26` `step`: its name does not say what it is, and it is understood only after `query.ts:114-132` and the README bullet
- Navigation, Shape: `tracing/fetch.ts:3` `warnOnceToStderr`: `tracing/` imports `log/` at three points, a value and two types, and nothing marks them as sanctioned
- Shape, Overall: `credentials/query.ts:114` `redactedSearch`: the raw, percent-decoded and form-decoded readings appear inline and again as `key`, `rawKey`, `rawValue` and `value`, with no name
- Navigation: `log/stderr-warnings.ts:25` `writeStderr`: the module name says warnings but it also writes error-level reports and holds a value printer
- Navigation: `credentials/span-values.ts:24` `traceableUrl`: it gates the scheme and redacts nothing, in a module of credential rules
- Navigation: `primitives/failure-fields.ts:2` `failure-fields.ts`: total field reads used by the sender, the storage and the span failure, under a name that says failure
- Overall: `otlp/export-scheduler.ts:44` `ExportScheduler.flush`: `running`/`pending` join with a retry timer that blocks new attempts

## 2026-11-14T15:48:02Z, PR #367 at 39d7c0a

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Junior A | 7.5 | 6.5 | 7 | 6.5 | 7 |
| Mid A | 7.5 | 6 | 6.5 | 6.5 | 6.5 |
| Maintainability senior | 8 | 7 | 7.5 | 7 | 7.5 |
| Inherited architect | 7.5 | 6.5 | 7 | 7 | 7 |
| Mean | 7.63 | 6.50 | 7.00 | 6.75 | 7.00 |

Junior A, hardest first:

- Overall, Locality, Self-sufficiency: `credentials/query.ts:114` `redactedSearch`: a three-function cycle with a depth-keyed memo, three readings and four ordered rules; `?//u:p=w@host` could not be predicted without a hand trace
- Overall, Shape: `credentials/query-userinfo-runs.ts:26` `step`: one pair can close a run and open another, with a whole-pair special case tested first
- Locality, Shape: `log/formatter-setting.ts:48` `inheritedFormatter`: getter identity as a provenance marker beside a WeakMap, one formatter under five names
- Locality: `log/settings.ts:75` `inherited`: the table, a skip set from another module and `ownsFormatter` decide what a child takes
- Shape, Self-sufficiency: `credentials/path.ts:36` `redactedPath`: index arithmetic with a -1 sentinel, needing README's path bullet open beside it
- Overall: `otlp/export-scheduler.ts:108` `transitionRound`: `state.next` re-enters `flush`, and the retry event arrives through `default:`
- Locality: `log/default-queue.ts:46` `isDefaultQueueFor`: five conditions, one comparing headers by reference
- Self-sufficiency: `tracing/fetch.ts:66` `fetchFailure`: cites a plan item for why its fallback differs

Mid A, hardest first:

- Overall, Locality, Shape: `credentials/query-userinfo-runs.ts:26` `step`: about six cases held at once, and its names (`Run`, `readInto`, `open`, `closed`) don't state the invariant
- Overall, Locality: `credentials/query.ts:114` `redactedSearch`: a cycle per nested url, a memo shared through `deeper`, order-dependent rules and four readings
- Self-sufficiency, Shape: `credentials/path.ts:36` `redactedPath`: two cut points, a skipped segment 0 and a whole-path fallback
- Locality: `log/formatter-setting.ts:48` `inheritedFormatter`: hidden state keyed on object identity whose effect shows in a child or clone
- Locality: `log/settings.ts:75` `inherited`: the skip set comes from `default-queue.ts`, and a clone merges context where a child doesn't
- Shape: `credentials/span-values.ts:44` `failureMessage`: four ordered redaction layers, rebuilding the known url then overwriting `pathname`
- Shape: `credentials/text.ts:29` `redactTextQueryKeys`: a `lastIndex` loop with a separate `copied` cursor
- Navigation: `credentials/span-values.ts:24` `traceableUrl`: decides what `log.fetch` traces, yet lives in the credentials folder
- Self-sufficiency: `tracing/fetch.ts:66` `fetchFailure`: points into the plan for its reason

Maintainability senior, hardest first:

- Overall, Locality: `credentials/query.ts:80` `PAIR_RULES`: order is semantic, rules mix raw and decoded readings, and why rule 2 asks "holds" where rule 3 asks "is" is unstated
- Overall: `credentials/query-userinfo-runs.ts:26` `step`: a -1 sentinel quietly handled by `Math.max` at :61, believed only after a hand trace
- Navigation, Shape: `log/formatter-setting.ts:48` `inheritedFormatter`: five names for one formatter, a WeakMap side table and getter identity
- Locality: `log/settings.ts:75` `inherited`: a conf pipeline split across three modules
- Overall: `otlp/export-scheduler.ts:108` `transitionRound`: `next` joins a mid-round flush, and `default:` is the retry event
- Shape: `credentials/path.ts:36` `redactedPath`: `-1` means three things across three variables
- Locality: `log/default-queue.ts:46` `isDefaultQueueFor`: a WeakSet plus headers identity, and a conf mutated after its defaults
- Self-sufficiency: `AGENTS.md:73` "Working here": the mutation-testing line points at a tool in the maintainer's home folder

Inherited architect, would restructure first:

- Shape, Navigation: `otlp/sender.ts:54` `mergeLogPayloads`: the sender holds payload merging, basic auth, partial-success parsing, status classification and plain-http warnings
- Locality, Shape: `log/formatter-setting.ts:48` `inheritedFormatter`: five names over three modules, a WeakMap and a non-enumerable accessor
- Navigation: `credentials/text.ts:16` `SENSITIVE_QUERY_KEY`: the query-key list sits in `text.ts`, and `query.ts` holds the whole-url rule used outside queries
- Shape, Overall: `credentials/query-userinfo-runs.ts:26` `step`: the module name says nothing until `step` is read
- Locality: `credentials/query.ts:80` `PAIR_RULES`: order-dependent rules in a cycle bounded only by depth and a memo
- Navigation: `credentials/span-values.ts:24` `traceableUrl`: the fetch filter skips `tracing/` and lives in credentials
- Navigation: `log/entry-format.ts:24` `colorsFromEnv`: an env read in the formatters module
- Self-sufficiency: `AGENTS.md:73` "Working here": the mutation step needs tooling that isn't in the repo

## 2026-11-14T15:50:57Z, PR #367 rerun at 39d7c0a

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Junior A | 7.5 | 6 | 6.5 | 6 | 6.5 |
| Mid A | 7.5 | 6 | 6.5 | 7 | 6.5 |
| Maintainability senior | 8 | 6.5 | 7.5 | 7 | 7 |
| Inherited architect | 8 | 7 | 7.5 | 8 | 7.5 |
| Mean | 7.75 | 6.38 | 7.00 | 7.00 | 6.88 |

Junior A, hardest first:

- Overall, Locality, Shape: `credentials/query.ts:80` `PAIR_RULES`: three functions recurse, rule order is load-bearing, and a query is read three ways before the rules run
- Overall, Locality: `credentials/query-userinfo-runs.ts:26` `step`: a `lastAt: -1` sentinel turned into "no pairs" by `Math.max`, and one pair closing a run and opening another
- Locality, Shape: `log/formatter-setting.ts:48` `inheritedFormatter`: five names, a WeakMap and getter identity as provenance
- Overall: `otlp/export-scheduler.ts:108` `transitionRound`: `default:` is the retry event, and `next` re-enters `flush`
- Self-sufficiency: `credentials/path.ts:36` `redactedPath`: three indices and a whole-path fallback, read with the README bullet open
- Locality: `log/default-queue.ts:46` `isDefaultQueueFor`: a WeakSet plus headers identity, action at a distance
- Self-sufficiency: `tracing/fetch.ts:66` `fetchFailure`: cites a plan item

Mid A, hardest first:

- Overall, Locality, Shape: `credentials/query.ts:114` `redactedSearch`: recursion per nested url, a depth-keyed memo, three readings unioned and first-rule-wins order
- Overall, Locality: `credentials/query-userinfo-runs.ts:26` `step`: the whole-pair special case made sense only after decoding the example by hand
- Shape: `credentials/path.ts:36` `redactedPath`: two cut points, an `opened` cap and a whole-path backstop
- Locality, Shape: `log/formatter-setting.ts:48` `inheritedFormatter`: one concept under five names in a module-level WeakMap
- Locality: `log/settings.ts:75` `inherited`: OTLP skip rules from another module, and the queue recognised by WeakSet and identity
- Overall: `otlp/export-scheduler.ts:108` `transitionRound`: state mutated in place, and `backoff()` called inside the round it changes
- Self-sufficiency: `AGENTS.md:73` "Working here": the mutation-testing line depends on a tool outside the repo

Maintainability senior, hardest first:

- Overall, Locality: `credentials/query.ts:80` `PAIR_RULES`: four rules, three readings and a depth cap held at once; a query's result needs a hand trace
- Overall: `credentials/query-userinfo-runs.ts:26` `step`: the guard `continued.open || !opensUserinfo(key)` and a pre-test patching a case `readInto` misses
- Shape: `log/formatter-setting.ts:4` "formatter names": one formatter under six names behind a non-enumerable accessor
- Locality: `log/settings.ts:75` `inherited`: child and clone tables, a two-source skip set and a live context merge
- Locality: `log/default-queue.ts:46` `isDefaultQueueFor`: why a shorthand may sit beside `otlpQueue` lives two hops away
- Shape: `credentials/path.ts:36` `redactedPath`: a listed-key cut and a scheme-url cut interact
- Self-sufficiency: `AGENTS.md:73` "Working here": the `mutate-changes` recipe is meaningless without the tool

Inherited architect, would restructure first:

- Navigation, Shape: `otlp/sender.ts:54` `mergeLogPayloads`: the sender also holds basic auth, endpoint validation, plain-http warnings and payload merging
- Shape: `log/formatter-setting.ts:4` "formatter names": six names for one formatter, with four conf shapes
- Locality: `credentials/query.ts:80` `PAIR_RULES`: order-dependent, and each new bypass adds a rule whose position matters
- Navigation: `log/default-queue.ts:24` `otlpKeysNotToInherit`: OTLP-key inheritance lives outside the inheritance table
- Navigation: `credentials/query.ts:37` `QueryReading`: "reading" names both a decoding and the nested-url walk state
- Navigation: `log/stderr-warnings.ts:25` `writeStderr`: the module name says warnings, yet it writes error-level reports
- Self-sufficiency: `tracing/fetch.ts:66` `fetchFailure`: sends the reader to the plan

## 2026-11-14T17:38:46Z, PR #368 at 798ca1b, against b143374

Ruling: better

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Mid A | better | better | better | better | better |
| Inherited architect | better | better | same | same | better |

Mid A, decided by:

- Navigation, Shape: `otlp/send/sender.ts:15` `OtlpSender`: the 279-line sender that mixed URI parsing, Basic auth, header checks, payload merging, status rules and partialSuccess parsing is split into `endpoint.ts`, `batch.ts` and `response.ts`, each named for its question, and `OtlpSender` is a 104-line send loop
- Navigation, Locality: `tracing/fetch.ts:152` `traceFetch`: the traced-or-untraced choice, the page href and the settle promise sit in one function, where `Log.fetch` and `tracedFetch` split them, and the platform fetch is passed in rather than read in three places
- Locality, Self-sufficiency: `tracing/spans.ts:70` `fetchErrorType`: both `error.type` fallbacks sit side by side with the reason they differ, where they lived in two modules and one pointed at a todo.md item
- Locality: `tracing/spans.ts:86` `spanEnd`: pure, returning the fields, with `Log.end` named as the one writer of `this.span`, where `endSpan` mutated its span and also enqueued it
- Locality, Shape: `otlp/queue/export-scheduler.ts:103` `transition`: one pure function covers every event in every state, where promise chains lived in the state; it costs 90 lines and two vocabularies of 8 events and 5 effects, a mild net gain
- Shape: `otlp/send/endpoint.ts:3` the imports of `queue/`: `send/` and `queue/` import each other, so the folder split gives no one-way boundary
- Self-sufficiency: `otlp/queue/export-scheduler.ts:81` `afterRound`: equivalent-mutant comments here, at `otlp/queue/queue.ts:232` and at `tracing/fetch.ts:139` describe the tests, not the code; they don't outweigh the removed todo.md reference

Inherited architect, decided by:

- Navigation, Shape: `otlp/send/endpoint.ts:43` `resolveEndpoint`: with `otlp/send/response.ts:21` `partialRejection` and `otlp/send/batch.ts:62` `encodeBatch`, a 3am question about an unauthorized drop or a partial rejection leads by file name to a 30-line `response.ts`, where all sat in one 279-line `otlp/sender.ts`
- Navigation, Locality: `tracing/fetch.ts:152` `traceFetch`: all of `log.fetch` lives in one function, where it was split between `Log.fetch` and `tracedFetch`, and `tracedFetch` read `globalThis.fetch` out of sight of `FetchTrace`
- Locality: `log/log.ts:76` `end`: the span is written in plain sight by `Object.assign`, with its reason, where `endSpan` and `tracedFetch` changed spans at a distance; the cost is that `spanEnd` and `exportSpan` must each be called
- Locality: `otlp/queue/export-scheduler.ts:103` `transition`: one pure switch holds every state change, and a joined flush is a named effect, where it was a promise in the state that called `flush()` again
- Shape: `otlp/queue/export-scheduler.ts:143` `ExportScheduler`: grew from 176 to 268 lines with 8 events, 5 effects and a `dispatch` that calls itself from its catch; `otlp/queue/queue-storage.ts:33` `saveTransition` puts the same pattern on a save loop that was clear before
- Shape: `otlp/queue/queue.ts:5` the imports of `send/`: the new folders import each other both ways, so the split says nothing about dependency direction
- Self-sufficiency: `tracing/spans.ts:68` `fetchErrorType`: both rules side by side with README citations, where `fetchFailure` pointed at a todo.md item; against that, mutation-testing notes at `otlp/queue/export-scheduler.ts:81`, `otlp/queue/queue.ts:232` and `tracing/fetch.ts:139` cost a re-read of each guard

## 2026-11-15T12:56:37Z, PR #386 at 998478e

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Junior A | 7 | 5.5 | 6 | 5.5 | 6 |
| Mid A | 7 | 5.5 | 6.5 | 6 | 6 |
| Maintainability senior | 7.5 | 6 | 6.5 | 6.5 | 6.5 |
| Inherited architect | 7.5 | 6.5 | 7 | 7.5 | 7 |
| Mean | 7.25 | 5.88 | 6.50 | 6.38 | 6.38 |

Junior A, hardest first:

- Overall, Locality, Self-sufficiency: `credentials/query-userinfo-runs.ts:57` `pairsInUserinfoRuns`: a run tracked across pairs under three readings, one pair closing and opening a run; why it is correct never came clear
- Overall, Locality: `credentials/query.ts:48` `readNestedUrl`: three functions in a cycle with a depth-keyed memo and OR'd conditions; a url's branch needs a hand trace
- Locality, Self-sufficiency: `log/conf.ts:209` `inherited`: several skip sets unioned, and a formatter held in a module WeakMap behind a shared accessor; the 2.x rules sit in the README
- Shape, Self-sufficiency: `credentials/path.ts:36` `redactedPath`: three indices, segment 0 as empty text and a whole-path fallback, needing README's path bullet open
- Overall: `otlp/queue/export-scheduler.ts:103` `transition`: the shell re-dispatches on a thrown effect, and `Queue.round` calls `backoff()` mid-round
- Shape: `credentials/span-values.ts:103` `redactedRecordedValue`: reuses a status-message function on attribute values behind a made-up base url

Mid A, hardest first:

- Overall, Locality, Self-sufficiency: `log/conf.ts:209` `inherited`: a skip set from two functions, a formatter under two keys and getter identity as provenance, in a strict six-step `resolveConf` order
- Overall, Locality: `credentials/query.ts:112` `redactedSearch`: a three-function cycle, a depth-plus-text memo and two readings of each pair
- Overall, Locality: `credentials/query-userinfo-runs.ts:36` `scanPair`: run, closed and going state at once, and a `ss//x@h` special case that cannot be derived
- Shape: `credentials/span-values.ts:44` `failureMessage`: also the general redactor for attributes, through `redactedAsUrl`
- Shape, Navigation: `log/console-output.ts:7` `writeConsoleEntry`: says it is the one console writer, while `consoleTransport` formats and writes on its own
- Locality: `log/default-queue.ts:18` `isDefaultQueueFor`: a subclass marker plus headers compared by identity

Maintainability senior, hardest first:

- Overall, Locality: `credentials/query.ts:48` `readNestedUrl`: four functions in a cycle with a memo, a depth cap and two readings; which OR'd conditions are needed stayed opaque
- Overall, Locality: `credentials/query-userinfo-runs.ts:36` `scanPair`: one pair can close a run and open another, and a comment admits two spots no test tells apart
- Locality: `log/conf.ts:209` `inherited`: three rule families feed one skip set, and spread and unspread confs differ
- Shape: `credentials/span-values.ts:45` `failureMessage`: named for a failure message, used as the general redactor
- Shape, Navigation: `log/log.ts:187` `deprecatedEntry`: the deprecated console path is split over three modules and repeats `consoleTransport`'s write
- Self-sufficiency: `credentials/path.ts:36` `redactedPath`: segment 0 and a -1 sentinel took two rereads

Inherited architect, would restructure first:

- Shape, Locality: `log/conf.ts:97` formatter alias: the 2.x compatibility layer is interleaved through six files in `log/`, about 13 concepts
- Navigation: `tracing/transport.ts:24` `Transport`: the public contract lives in a tracing file, which half the name tells
- Locality: `log/otlp-transport.ts:14` `inTransportNames`: rewrites queue messages by regex and a WeakMap of wrappers
- Navigation: `log/default-queue.ts:33` `attachDefaultQueue`: two queue-construction paths report to different sinks
- Self-sufficiency: `otlp/queue/export-scheduler.ts:81` comment: records what no test can kill, not what the code guarantees

## 2026-11-15T12:59:36Z, PR #386 rerun at 998478e

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Junior A | 7 | 5.5 | 6 | 6 | 6 |
| Mid A | 7.5 | 6 | 6.5 | 6 | 6.5 |
| Maintainability senior | 8 | 6.5 | 7 | 6.5 | 7 |
| Inherited architect | 7.5 | 6 | 6.5 | 7 | 6.5 |
| Mean | 7.50 | 6.00 | 6.50 | 6.38 | 6.50 |

Junior A, hardest first:

- Overall, Locality: `log/conf.ts:209` `inherited`: four sources decide what a child takes, with the formatter read through `functionFormatterOf` and held in a module WeakMap; a result could not be predicted
- Locality: `log/conf.ts:111` `ENTRY_FORMATTER_ALIAS`: a getter on the conf and the function in a WeakMap, which survives only while the caller doesn't spread
- Overall, Locality: `credentials/query-userinfo-runs.ts:36` `scanPair`: runs across `&` under three readings, each with its own idea of `@`
- Overall, Locality: `credentials/query.ts:79` `redactsKeyAndValue`: a recursion with a depth and a memo, and a key read alone and with its value
- Shape: `credentials/span-values.ts:103` `redactedRecordedValue`: calls `failureMessage` on a value that is no failure, behind a made-up base url
- Self-sufficiency: `credentials/path.ts:36` `redactedPath`: why `firstCredentialUrlSegment` re-reads the rest of the path on every segment stayed opaque

Mid A, hardest first:

- Overall, Locality, Self-sufficiency: `credentials/query-userinfo-runs.ts:36` `scanPair`: the comments describe a parser being imitated, not an invariant to check
- Overall, Locality: `credentials/query.ts:79` `redactsKeyAndValue`: four functions in a cycle, and which of four condition sets caught an input needed the README open
- Locality, Self-sufficiency: `log/conf.ts:209` `inherited`: five sources decide the skipped keys, and the order of `ownConf`, `inherited`, `withDefaults` and `attachFormatter` was rebuilt by hand
- Locality: `log/otlp-transport.ts:14` `inTransportNames`: rewrites messages whose wording lives in `otlp/send/endpoint.ts`, with nothing marking the dependency
- Shape: `credentials/span-values.ts:45` `failureMessage`: also the redactor for recorded attributes
- Shape: `credentials/text.ts:55` `holdsListedKey`: near-identical predicates over the readings that are hard to keep apart

Maintainability senior, hardest first:

- Overall, Locality, Self-sufficiency: `log/conf.ts:209` `inherited`: observable under strict semver, with the formatter state in a module WeakMap and a footprint budget shaping the code
- Overall, Locality: `credentials/query-userinfo-runs.ts:57` `pairsInUserinfoRuns`: a run scan repeated over three readings, understood only by tracing the README example by hand
- Locality: `credentials/query.ts:48` `readNestedUrl`: a depth check in two functions of a cycle, and whether both are needed stayed opaque
- Locality: `otlp/queue/export-scheduler.ts:179` `dispatch`: re-enters itself from `startRound` and its catch, with `joined` computed outside the machine
- Shape, Navigation: `log/console-output.ts:7` `writeConsoleEntry`: two console writers, and an import cycle through `conf.ts`, `default-queue.ts` and `stderr-lines.ts`
- Shape: `credentials/span-values.ts:103` `redactedRecordedValue`: reuses a failure redactor for values that are no failure

Inherited architect, would restructure first:

- Shape, Locality: `log/conf.ts:209` `inherited`: four rule sets meet in one skip set, and the 2.x layer sits in no folder 3.0.0 can delete
- Navigation: `log/log-transports.ts:12` `transportsOf`: the name doesn't predict the deprecated default transport built on every record
- Locality: `log/otlp-transport.ts:14` `inTransportNames`: rewording one message in `endpoint.ts` silently stops the rename
- Navigation: `log/console-output.ts:7` `writeConsoleEntry`: the comment says it is the one console writer, while `consoleTransport` writes on its own
- Navigation: `tracing/transport.ts:24` `Transport`: holds the contract for entries too, under a tracing folder
- Navigation: `credentials/span-values.ts:25` `parseHttpUrl`: the fetch filter lives in the credentials folder

## 2026-11-15T20:49:13Z, PR #388 at 5e92228, against f613041

Ruling: better

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Mid A | better | better | better | better | better |
| Inherited architect | better | better | better | same | better |

Mid A, decided by:

- Navigation, Locality, Shape: `log/log.ts:186` `transports`: `Log` only puts the list together; `deprecatedConsole` prints and `queueTransport` enqueues, where the base's `deprecatedEntry` did both inside the class
- Navigation, Shape, Self-sufficiency: `log/console-output.ts:9` `writeConsoleLine`: `consoleTransport`, the deprecated console and `writeStderr` all go through it, so "the one writer" is now true
- Locality, Shape: `log/console-output.ts:1` imports: the cycle through `conf.ts` for `resolveFormatter` is gone
- Navigation, Shape: `log/conf.ts:1` module: 297 lines to 197, inheritance and defaults only; what 3.0.0 deletes sits in `log/deprecated-options/`
- Locality: `tracing/fetch.ts:91` `sendTraced`: returns the outcome as a value where the base mutated four locals across a `try` and read them in a `finally`
- Shape: `opentelemetry-adapter/recorded-span.ts:43` `RecordedSpan` constructor: builds through the shared `newSpan`
- Self-sufficiency: `credentials/query-userinfo-runs.ts:19` `Scan`: the comments about surviving mutants are gone, and the rest describe behaviour

Inherited architect, decided by:

- Locality, Shape: `log/queue-transport.ts:7` `queueTransport`: one place turns an entry or a span into an OTLP payload, where the base had three
- Locality, Navigation: `log/console-output.ts:9` `writeConsoleLine`: one line writer taking a sink and a formatter; the base's `consoleTransport` repeated the routing
- Navigation, Shape: `log/deprecated-options/formatter-alias.ts:14` `ENTRY_FORMATTER_ALIAS`: everything 3.0.0 deletes sits in one folder that says so, though `inherited` in `log/conf.ts:136` still sends the reader there
- Shape: `log/deprecated-options/default-transports.ts:9` `transportsOf`: reads worse, since every `Log` and the adapter resolve transports through a folder named for deprecated options
- Navigation: `log/entry-format.ts:78` `resolveFormatter`: lives beside the formatters it picks from
- Shape: `opentelemetry-adapter/recorded-span.ts:43` `RecordedSpan` constructor: uses the shared `newSpan`

## 2026-11-15T22:01:34Z, PR #391 at 4f96af8

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Junior A | 7 | 5.5 | 6.5 | 6 | 6 |
| Mid A | 7.5 | 6 | 6.5 | 6.5 | 6.5 |
| Maintainability senior | 7.5 | 6 | 6.5 | 6.5 | 6.5 |
| Inherited architect | 7.5 | 6 | 7 | 7.5 | 7 |
| Mean | 7.38 | 5.88 | 6.63 | 6.63 | 6.50 |

Junior A, hardest first:

- Overall, Locality, Self-sufficiency: `credentials/query-userinfo-runs.ts:55` `pairsInUserinfoRuns`: a run open across pairs under three readings; why a key that opens a run is checked against the whole pair stayed opaque
- Overall, Locality: `credentials/query.ts:47` `readNestedUrl`: a cycle with a depth-keyed memo, the depth raised in `redactedSearch`; an output could not be predicted
- Overall, Locality: `log/conf.ts:121` `inherited`: three skip rules and the formatter pair, applied in an unexplained order
- Locality: `log/deprecated-options/formatter-alias.ts:14` `ENTRY_FORMATTER_ALIAS`: a non-enumerable accessor over a module WeakMap, with getter identity as provenance
- Overall: `otlp/queue/export-scheduler.ts:181` `dispatch`: `startRound` re-enters it and `joined` is read before the effects change `joiners`
- Shape: `credentials/span-values.ts:103` `redactedRecordedValue`: calls `failureMessage` on a value that is no failure

Mid A, hardest first:

- Overall, Locality: `credentials/query-userinfo-runs.ts:34` `scanPair`: run, lastAtSign, closed and going state under three readings, one pair closing and opening a run
- Overall, Locality: `credentials/query.ts:78` `redactsKeyAndValue`: the depth cap checked in two places and a key read alone and joined; which condition covers which README bullet stayed open
- Locality, Self-sufficiency: `log/conf.ts:121` `inherited`: the skip set built from three rules, then clone and child inheritance in a fixed order
- Locality: `log/deprecated-options/formatter-alias.ts:14` `ENTRY_FORMATTER_ALIAS`: hidden formatter state in a WeakMap behind an accessor
- Shape: `credentials/span-values.ts:85` `redactedAsUrl`: passes a url to `failureMessage` as the error
- Overall: `otlp/queue/export-scheduler.ts:181` `dispatch`: re-enters itself from its catch, and `backoff()` recomputes after dispatching

Maintainability senior, hardest first:

- Overall, Locality: `credentials/query-userinfo-runs.ts:34` `scanPair`: three readings feed one set of indexes, so a local-looking change can open a gap that one reading would have caught
- Overall, Locality: `credentials/query.ts:47` `readNestedUrl`: a four-function cycle; the depth rises only in `redactedSearch` while the cap is checked in two places
- Overall, Locality: `log/conf.ts:66` `ownConf`: the formatter lives under two keys, read through `functionFormatterOf` while every other key is read raw
- Locality: `log/conf.ts:157` `withDefaults`: the conf is mutated three more times after the defaults, and stays writable by the caller
- Shape: `credentials/span-values.ts:103` `redactedRecordedValue`: reuses a status-message redactor for any recorded value, with a base prefix put on and taken off twice
- Shape, Navigation: `log/deprecated-options/default-transports.ts:9` `transportsOf`: live dispatch, which the adapter imports, sits in the folder 3.0.0 cuts down

Inherited architect, would restructure first:

- Locality: `log/conf.ts:121` `inherited`: the `functionFormatters` WeakMap and a shared accessor mean `source.conf.entryFormatter` may be a getter that answers with a built-in
- Navigation: `log/deprecated-options/default-transports.ts:9` `transportsOf`: how a `Log` picks its destinations lives in a folder labelled deprecated
- Navigation: `tracing/transport.ts:24` `Transport`: the contract for entries sits in a tracing folder
- Shape, Navigation: `credentials/text.ts:16` `isListedQueryKey`: the query-key rule sits in a file named for free text
- Navigation: `credentials/span-values.ts:25` `parseHttpUrl`: the fetch filter lives in the credentials folder
- Locality: `log/otlp-transport.ts:14` `inTransportNames`: rewrites queue messages whose wording lives in `otlp/send/endpoint.ts`

## 2026-12-08T19:09:11Z, item-01a256c9-99f1-7242-b5d9-b649833bc1ca at 460e10d

| Seat | Navigation | Locality | Shape | Self-sufficiency | Overall |
|---|---|---|---|---|---|
| Junior A | 7.5 | 6 | 7 | 5.5 | 6.5 |
| Mid A | 7 | 5.5 | 6.5 | 6 | 6.5 |
| Maintainability senior | 8 | 6.5 | 7 | 6.5 | 7 |
| Inherited architect | 7 | 6 | 6.5 | 6.5 | 6.5 |
| Mean | 7.38 | 6.00 | 6.75 | 6.13 | 6.63 |

Junior A, hardest first:

- Overall, Self-sufficiency: `credentials/query.ts:63` `NestedQueryReader.pair`: seven key and four value conditions over two spellings, in a memoised four-function cycle; why a key is also read joined to its value is taken on trust
- Overall, Locality: `credentials/query-userinfo-runs.ts:16` `pairsInUserinfoRuns`: two closures move `start` and `lastAtSign`, the key read into the run before the check that may open one, all run three times
- Overall, Locality: `log/conf.ts:198` `resolveConf`: `INHERITED_BY`, three keep-out rules, `handedDown`'s formatter case and a clone inheriting twice, in an order only another file's comment states
- Locality: `log/deprecated-options/formatter-alias.ts:16` `ENTRY_FORMATTER_ALIAS`: the formatter in a module WeakMap behind a getter whose identity marks provenance, reached from `conf.ts` too
- Shape: `credentials/span-values.ts:89` `redactedRecordedValue`: a made-up base prepended and sliced off, the rules in an order whose reason isn't stated
- Locality: `otlp/queue/queue.ts:146` `round`: `retrying` and `batchBeingSent` set here and read by `trim` and `StoredQueue` through a closure, across three files
- Locality: `log/otlp-transport.ts:14` `inTransportNames`: rewrites the Queue's message text, so rewording it in `otlp/send/endpoint.ts` silently breaks the rename

Mid A, hardest first:

- Overall, Locality, Self-sufficiency: `credentials/query.ts:63` `NestedQueryReader.pair`: recursion through `part`, `readPart` and `search`, a per-level memo and two spellings held at once
- Overall, Locality: `credentials/query-userinfo-runs.ts:16` `pairsInUserinfoRuns`: closure state moved from two helpers, run three times with three rules for an `@`; stayed half-opaque
- Locality: `log/conf.ts:198` `resolveConf`: five inheritance steps in an unstated order; the warning-before-queue order is explained only in `default-changes-in-3.ts`
- Locality: `log/deprecated-options/formatter-alias.ts:16` `ENTRY_FORMATTER_ALIAS`: what `conf.entryFormatter` returns depends on state outside the conf
- Overall: `otlp/queue/export-scheduler.ts:191` `dispatch`: re-enters itself, reads `joined` before the effects, and `backoff()` recomputes a delay `sendFailed` stored
- Shape: `credentials/span-values.ts:26` `redactedText`: a fixed rule order with no word on what a swap breaks, and a fake base added and stripped
- Shape: `credentials/path.ts:17` `firstCutSegment`: three exit conditions interact with `redactedPath`'s userinfo fallback
- Shape, Locality: `log/otlp-transport.ts:14` `inTransportNames`: rewrites another module's wording, and only the first `on the Queue`

Maintainability senior, hardest first:

- Overall, Locality: `log/conf.ts:198` `resolveConf`: `INHERITED_BY`, three keep-out rules, double inheritance and `handedDown`'s formatter read, with the checks ordered around inheritance
- Overall, Locality: `log/deprecated-options/formatter-alias.ts:16` `ENTRY_FORMATTER_ALIAS`: a WeakMap keyed on each conf, getter identity as a mark, its invariants spread over three files
- Self-sufficiency: `credentials/query.ts:63` `NestedQueryReader.pair`: can't be checked without README → Credentials in a captured value open
- Overall: `otlp/queue/export-scheduler.ts:191` `ExportScheduler.dispatch`: re-entry, `joined` read before effects, `backoff()` agreeing with `sendFailed`
- Locality: `log/log.ts:189` `Log.transports`: the default list rebuilt per call from a writable `conf`, so writing `conf.otlpQueue` reroutes the next entry
- Locality: `log/deprecated-options/default-queue.ts:18` `isDefaultQueueFor`: a marker subclass and header identity, its rule split with `conf.ts:83` `keptOutByEndpoint`
- Shape: `credentials/span-values.ts:89` `redactedRecordedValue`: three functions and two prefix tricks to trace one value
- Locality: `otlp/queue/queue.ts:244` `Queue.trim`: sparing the retried batch rests on `retrying` set in `round`

Inherited architect, would restructure first:

- Overall, Locality: `log/conf.ts:198` `resolveConf`: four ordered steps with two `reject*` checks between them; the deprecated options' inheritance lives here, not in `deprecated-options/`
- Overall, Self-sufficiency: `credentials/query.ts:63` `NestedQueryReader.pair`: nine conditions across three readings
- Navigation: `credentials/span-values.ts:101` `redactedRecordedAttribute`: a second `url.full` path beside `credentials/url-full.ts:20` `buildUrlFull`, with different rules
- Navigation, Shape: `credentials/url-full.ts:7` `parseHttpUrl`: the gate on whether `log.fetch` traces sits in a file named for `url.full` assembly
- Locality, Shape: `log/otlp-transport.ts:14` `inTransportNames`: regex-rewrites the Queue's messages, so a reworded one silently stops being renamed
- Locality: `primitives/once-per-sink.ts:1` `warned`: whether a warning prints depends on every other `Log` sharing the sink
- Shape: `log/stderr-lines.ts:8` `writeStderr`: one of five `log/` files about writing a console line
- Navigation: `release-tooling/test-node.mjs:1`: test runners in a folder named for releases, apart from `e2e-tests/test-otlp.mjs`
