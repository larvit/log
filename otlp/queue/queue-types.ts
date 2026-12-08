import type { Clock } from "../../primitives/clock.ts";
import type { Metadata } from "../../primitives/metadata.ts";
import type { OtlpPayload } from "../payloads.ts";

// What Log exports through. Queue is the shipped implementation; any { enqueue, flush } will do.
export type OtlpQueue = {
	enqueue: (payload: OtlpPayload) => void;
	flush: () => Promise<void>;
};

// localStorage and React Native's AsyncStorage satisfy this as they are.
export type QueueStorage = {
	getItem: (key: string) => Promise<string | null | undefined> | string | null | undefined;
	removeItem: (key: string) => Promise<void> | void;
	setItem: (key: string, value: string) => Promise<void> | void;
};

export type QueueConf = {
	acceptPlainHttpCredentials?: boolean;
	batchDelayMs?: number;
	clock?: Clock;

	// What the queue sends with. Unset, the global fetch, read at each send.
	fetch?: typeof fetch;
	key?: string;
	maxBatchBytes?: number;
	maxItems?: number;
	otlpAdditionalHeaders?: Record<string, string>;
	otlpHttpBaseURI: string;
	otlpProtocol?: "http/json" | "http/protobuf";
	report?: (msg: string, metadata: Metadata) => void;
	retryDelayMs?: number;
	storage?: QueueStorage;
};

// The keys queue.conf makes read-only: the sender reads them once, and the store is loaded once.
type ReadOnceKey = "acceptPlainHttpCredentials" | "key" | "otlpHttpBaseURI" | "otlpProtocol" | "storage";

export type ResolvedQueueConf = Omit<QueueConf, ReadOnceKey>
	& Readonly<Pick<QueueConf, "storage"> & Required<Pick<QueueConf, Exclude<ReadOnceKey, "storage">>>>
	& Required<Pick<QueueConf, "batchDelayMs" | "clock" | "maxBatchBytes" | "maxItems" | "report" | "retryDelayMs">>;

// A queue's protocol when its conf sets none, which a Log also reads to recognise its own default queue.
export const DEFAULT_OTLP_PROTOCOL = "http/json";
