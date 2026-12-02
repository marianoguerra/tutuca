// An engine that sends each change's ops to a remote, which puts everyone's in one order.
import { Engine, type Link, type SyncChange } from "./sync.js";
import { type Op, type OpData, type PlainData } from "./sync-ops.js";
import type { Level } from "./sync-plain.js";
// What a client sends: its ops, and the version they were made against.
export interface Batch {
	clientId: string;
	seq: number;
	base: number;
	ops: OpData[];
}
// What the remote sends everyone for a batch: it, with the version it made, or that it was refused.
export type RemoteMessage =
	| {
			type: "batch";
			clientId: string;
			seq: number;
			version: number;
			ops: OpData[];
	  }
	| {
			type: "reject";
			clientId: string;
			seq: number;
	  };
export interface Stored {
	version: number;
	value: PlainData;
}
// The way to the remote. Each direction's messages arrive in the order they were sent.
export interface Transport {
	push(batch: Batch): void;
	subscribe(callback: (message: RemoteMessage) => void): () => void;
	load(): Stored | null | Promise<Stored | null>;
}
export type Later = (run: () => void) => void;
export interface RemoteEngineOptions {
	transport: Transport;
	level?: Level;
	clientId?: string;
	later?: Later;
}
export declare class RemoteEngine extends Engine {
	transport: Transport;
	clientId: string;
	later: Later;
	link: Link | null;
	unsubscribe: (() => void) | null;
	// The last version the remote confirmed.
	acked: number;
	// What the remote has at acked, with the batch in flight applied.
	copy: PlainData;
	// The batch pushed and not confirmed yet.
	inflight: Batch | null;
	// The ops of the changes since the last push.
	pending: Op[];
	seq: number;
	isFlushAsked: boolean;
	// A resync is going on: what arrives meanwhile is held, and nothing is pushed.
	isResyncing: boolean;
	// What arrived during a resync, or between load and attach.
	held: RemoteMessage[];
	constructor({ transport, level, clientId, later }: RemoteEngineOptions);
	load(): Promise<PlainData>;
	attach(link: Link): void;
	prepare(change: SyncChange): Op[];
	commit(_change: SyncChange, ops: unknown): void;
	detach(): void;
	askFlush(): void;
	pushRoot(): void;
	flush(): void;
	resync(): void;
	// What a resync does with what it loaded; discarded is the batch that wasn't confirmed.
	resynced(stored: Stored | null, discarded: OpData[]): void;
	receive(message: RemoteMessage): void;
}
export interface RelayOptions {
	version?: number;
	value?: PlainData;
	save?: (stored: Stored) => void;
}
export declare class Relay {
	version: number;
	value: PlainData;
	save: (stored: Stored) => void;
	constructor({ version, value, save }?: RelayOptions);
	load(): Stored | null;
	receive(batch: Batch): RemoteMessage;
}
export declare class MemoryTransport implements Transport {
	remote: MemoryRemote;
	constructor(remote: MemoryRemote);
	push(batch: Batch): void;
	subscribe(callback: (message: RemoteMessage) => void): () => void;
	load(): Promise<Stored | null>;
}
export declare class MemoryRemote {
	relay: Relay;
	subscribers: Set<(message: RemoteMessage) => void>;
	later: Later;
	constructor({
		later,
		...options
	}?: RelayOptions & {
		later?: Later;
	});
	connect(): MemoryTransport;
}
