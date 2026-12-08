function bytesToHex(bytes: Uint8Array): string {
	return Array.from(bytes).map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export function platformRandomBytes(size: number): Uint8Array {
	const bytes = new Uint8Array(size);
	const webcrypto = globalThis.crypto;

	if (webcrypto && typeof webcrypto.getRandomValues === "function") {
		webcrypto.getRandomValues(bytes);
	} else {
		// Fallback for runtimes without Web Crypto (eg. default Node 18 without the global flag)
		for (let i = 0; i < size; i++) {
			bytes[i] = Math.floor(Math.random() * 256);
		}
	}

	return bytes;
}

export function spanIdFrom(randomBytes: (size: number) => Uint8Array): string {
	return bytesToHex(randomBytes(8));
}

export function traceIdFrom(randomBytes: (size: number) => Uint8Array): string {
	return bytesToHex(randomBytes(16));
}

export function generateSpanId(): string {
	return spanIdFrom(platformRandomBytes);
}

export function generateTraceId(): string {
	return traceIdFrom(platformRandomBytes);
}

export function formatTraceparent(traceId: string, spanId: string, sampled: boolean = true): string {
	return `00-${traceId}-${spanId}-${sampled ? "01" : "00"}`;
}

// Parses a W3C `traceparent`. Untrusted input: returns null (never throws) for any malformed,
// version-ff or all-zero value, so the caller cleanly starts a fresh trace instead of continuing.
// W3C Trace Context makes the four fields lowercase hex. A version from 01 to fe may carry more
// fields after a dash, which its "Versioning of traceparent" says to skip.
export function parseTraceparent(header: string): { flags: string, sampled: boolean, spanId: string, traceId: string } | null {
	const match = /^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})(-.*)?$/.exec(header.trim());

	if (!match) {
		return null;
	}

	const [, version, traceId, spanId, flags, laterVersionFields] = match;

	// The spec makes version ff and all-zero ids invalid, and ends version 00 at its flags.
	if (version === "ff" || (version === "00" && laterVersionFields !== undefined) || /^0+$/.test(traceId) || /^0+$/.test(spanId)) {
		return null;
	}

	return { flags, sampled: (parseInt(flags, 16) & 1) === 1, spanId, traceId };
}

// W3C Trace Context's `list-member`: a key, or a tenant@system key, then a value of printable ASCII
// without `,` or `=` that doesn't end in a space.
const TRACESTATE_MEMBER = /^([a-z][_0-9a-z\-*/]{0,255}|[a-z0-9][_0-9a-z\-*/]{0,240}@[a-z][_0-9a-z\-*/]{0,13})=[ -+\--<>-~]{0,255}[!-+\--<>-~]$/;

// The members of a W3C `tracestate` to hand on, unchanged and in their order; "" where none is valid.
// Untrusted input, so it never throws. docs/decisions.md says where the two limits come from.
export function parseTracestate(header: string): string {
	const kept: string[] = [];

	for (const part of header.split(",")) {
		const member = part.trim();

		if (kept.length < 32 && TRACESTATE_MEMBER.test(member) && [...kept, member].join(",").length <= 512) {
			kept.push(member);
		}
	}

	return kept.join(",");
}
