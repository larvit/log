import { colorsDefaultWarning } from "../entry-format.js";
import { leavesColorsToDefault } from "../console-transport.js";
import type { LogConf } from "../types.js";
import { parseTraceparent } from "../../tracing/traceparent.js";

// The warnings for what 3.0.0 changes where a Log's options say nothing: its text colour follows stdout's TTY flag,
// and an instance with a queue must name its span. `conf` is the options after inheritance, before any default.
// The colour is the Log's own where it has no `transports` list, and each consoleTransport's in a list. A Log at "none"
// writes no entry, so no colour.
export function defaultChangeWarnings(conf: LogConf, env: unknown, isTTY: unknown): string[] {
	const warnings: string[] = [];
	const colorsUnset = conf.transports ? conf.transports.some(leavesColorsToDefault) : conf.colors === undefined && conf.format !== "json";
	const colorWarning = colorsUnset && conf.logLevel !== "none" ? colorsDefaultWarning(env, isTTY) : undefined;

	if (colorWarning) {
		warnings.push(colorWarning);
	}

	// 3.0.0 rejects a child or clone of an OTLP instance that has no spanName, so the root Log built from only
	// `otlpHttpBaseURI` stays quiet here, and its children and clones warn. A child that inherits a parent's spanName
	// stays quiet too, until 3.0.0 stops that inheritance.
	if (conf.otlpQueue && !conf.spanName) {
		warnings.push("@larvit/log: spanName is unset on an instance that has an OTLP queue, so its span is named \"unnamed-span\"; 3.0.0 throws there, so set spanName");
	}

	// Neither key is inherited, so both are the caller's own options. 3.0.0 ignores a malformed traceparent too, so one
	// doesn't change anything there and doesn't warn.
	if (conf.parentLog && conf.traceparent && parseTraceparent(conf.traceparent)) {
		warnings.push("@larvit/log: traceparent is ignored beside parentLog, so the span nests under the parent's, and 3.0.0 nests it under traceparent instead; to join that trace now, call clone({ traceparent }) on the parent in place of parentLog, or leave traceparent out to keep the parent's span");
	}

	return warnings;
}
