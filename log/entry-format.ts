import type { EntryFormatter, EntryFormatterConf, LogConf } from "./types.js";
import type { LogLevel } from "../primitives/levels.js";
import { processEnv } from "../primitives/process-env.js";

export function msgJsonFormatter(conf: EntryFormatterConf) {
	// New object: never mutate the caller's metadata. Framework keys win over metadata.
	return JSON.stringify({
		...conf.metadata,
		logLevel: conf.logLevel,
		msg: conf.msg,
		time: new Date(conf.msTimestamp ?? Date.now()).toISOString(),
	});
}

const TEXT_LEVEL_TAGS: Record<LogLevel, { ansi: number, tag: string }> = {
	debug: { ansi: 35, tag: "deb" },
	error: { ansi: 31, tag: "err" },
	info: { ansi: 32, tag: "inf" },
	silly: { ansi: 37, tag: "sil" },
	verbose: { ansi: 34, tag: "ver" },
	warn: { ansi: 33, tag: "war" },
};

// NO_COLOR wins over FORCE_COLOR; FORCE_COLOR=0 and =false disable, as in Node's tty.hasColors.
export function colorsFromEnv(env: unknown): boolean | undefined {
	if (typeof env !== "object" || env === null) return undefined;

	try {
		if (Reflect.get(env, "NO_COLOR")) return false;

		const forceColor: unknown = Reflect.get(env, "FORCE_COLOR");

		if (forceColor === undefined) return undefined;

		return forceColor !== "0" && forceColor !== "false";
	} catch {
		// A permission-gated env may throw on read.
		return undefined;
	}
}

export function msgTextFormatter(conf: EntryFormatterConf) {
	const level = TEXT_LEVEL_TAGS[conf.logLevel];

	if (!level) {
		throw new Error(`Invalid conf.logLevel: "${conf.logLevel}"`);
	}

	const levelOut = conf.colors === false ? level.tag : `\x1b[1;${level.ansi}m${level.tag}\x1b[0m`;
	const date = new Date(conf.msTimestamp ?? Date.now());
	let str = `${date.toISOString()} [${levelOut}] ${conf.msg}`;
	const metadataStr = JSON.stringify(conf.metadata ?? {});
	if (metadataStr !== "{}") {
		str += ` ${metadataStr}`;
	}

	return str;
}

// Where neither env var decides, 3.0.0 turns colour on only for a TTY. This is the warning for a Log or a consoleTransport
// whose colour would go off, or undefined where the env or a TTY keeps it as it is. A browser has no stdout, so it gets
// the warning.
export function colorsDefaultWarning(env: unknown, isTTY: unknown): string | undefined {
	if (colorsFromEnv(env) !== undefined || isTTY === true) return undefined;

	return "@larvit/log: colors is unset and stdout is no TTY or has none, so text entries carry colour codes, which 3.0.0 turns off here; to decide now, pass transports with consoleTransport({ colors }), or set NO_COLOR or FORCE_COLOR";
}

// `colors` where the code set none: the process env's choice, or else on.
export function defaultColors(): boolean {
	return colorsFromEnv(processEnv()) ?? true;
}

// The built-in formatter a format word names: anything but "json" writes text. A conf's `format`
// holds only a word before 3.0.0, so a function there writes text as well.
export function builtInFormatter(format: unknown): EntryFormatter {
	return format === "json" ? msgJsonFormatter : msgTextFormatter;
}

// The formatter consoleTransport's `format` names: a function is its own.
export function formatterOf(format: "json" | "text" | EntryFormatter | undefined): EntryFormatter {
	return typeof format === "function" ? format : builtInFormatter(format);
}

// The formatter a conf writes with. A Log's own conf always reads one from entryFormatter; the built-in
// that format names serves a conf built by hand.
export function resolveFormatter(conf: LogConf): EntryFormatter {
	return conf.entryFormatter ?? builtInFormatter(conf.format);
}
