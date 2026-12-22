// Keeps a host's root the same as what is kept elsewhere: a storage, a remote, other clients.
import type { ComponentScope } from "../component.js";
import type { Host } from "../host.js";
import type { Op, OpData, PlainData } from "./sync-ops.js";
import { type Level, Levels, Plain } from "./sync-plain.js";
export declare class Engine {
	name: string;
	level: Level;
	constructor(name?: string, level?: Level);
	load(): PlainData | Promise<PlainData>;
	attach(_link: Link): void;
	prepare(_change: SyncChange): unknown;
	commit(_change: SyncChange, _prepared: unknown): void;
	detach(): void;
}
export declare class SyncChange<R = unknown> {
	prev: R;
	next: R;
	// The engine it came from, null for a change made here.
	source: Engine | null;
	opsByLevel: Map<Level, Op[]>;
	constructor(prev: R, next: R, source?: Engine | null);
	opsAt(plain: Plain): Op[];
}
export declare class Link<R = unknown> {
	sync: Sync<R>;
	engine: Engine;
	plain: Plain;
	constructor(sync: Sync<R>, engine: Engine);
	get root(): R;
	project(): PlainData;
	apply(change: (root: R) => R): void;
	applyOps(ops: readonly Op[]): void;
	// The ops between two trees of plain data.
	diff(before: PlainData, after: PlainData): Op[];
	applyPlain(data: PlainData): void;
	failed(error: unknown): void;
	rejected(ops: OpData[]): void;
	get report(): (migration: unknown) => void;
}
export interface SyncHandlers {
	failed: (report: { engine: Engine; error: unknown }) => void;
	rejected: (report: { engine: Engine; ops: OpData[] }) => void;
	// What came from another version of the app and was made to fit (extra/sync-versions).
	migrated: (report: { engine: Engine; migration: unknown }) => void;
}
// What makes the Plain of each engine's level.
export type MakePlain = (level: Level, levels: Levels) => Plain;
export interface SyncOptions {
	scope: ComponentScope;
	levels?: Levels;
	plain?: MakePlain;
	on?: Partial<SyncHandlers>;
}
export declare class Sync<R = unknown> {
	host: Host<R>;
	scope: ComponentScope;
	levels: Levels;
	plain: MakePlain;
	on: SyncHandlers;
	engines: Engine[];
	stops: (() => void)[];
	// The engine the change being made came from: it isn't told of it.
	source: Engine | null;
	// The changes made that engines are still to be told of, with what each prepared.
	changes: { change: SyncChange<R>; prepared: [Engine, unknown][] }[];
	isCommitting: boolean;
	// What engines asked to apply while they were being told of a change.
	deferred: (() => void)[];
	constructor(host: Host<R>, { scope, levels, plain, on }: SyncOptions);
	attach(...engines: Engine[]): void;
	detach(): void;
	prepare(prev: R, next: R): void;
	commit(): void;
	apply(source: Engine, change: (root: R) => R): void;
}
// What the engines keep, the shared over the local, and the level of what that has.
export declare const loadPlain: (
	engines: readonly Engine[],
) => Promise<{ stored: PlainData | null; level: Level }>;
export declare const loadRoot: <R>(
	engines: readonly Engine[],
	{
		scope,
		make,
		remake,
	}: {
		scope: ComponentScope;
		make: () => R;
		// How what is kept is made again: hydrated in scope, when not said.
		remake?: (stored: PlainData, level: Level) => R;
	},
) => Promise<R>;
// What of a Storage (localStorage, sessionStorage) is used.
export interface KeptText {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
}
export declare class StorageEngine extends Engine {
	storage: KeptText;
	key: string;
	link: Link | null;
	constructor(storage: KeptText, key: string, level?: Level);
	load(): PlainData;
	attach(link: Link): void;
	prepare(change: SyncChange): string;
	commit(_change: SyncChange, text: unknown): void;
	detach(): void;
}
