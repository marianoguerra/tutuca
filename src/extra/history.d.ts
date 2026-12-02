// Going back and forth through what a root was: a Timeline of roots with a cursor, and a
// HistoryEngine that records one for a Sync and travels by applying a recorded root as a
// change from elsewhere, so the other engines (a storage, peers) follow.
import { Engine, type Link, type SyncChange } from "./sync.js";
export type Origin = "initial" | "change" | "external";
export declare class Entry<R = unknown> {
	root: R;
	at: number;
	origin: Origin;
	label: string;
	constructor(root: R, { at, origin, label }?: { at?: number; origin?: Origin; label?: string });
}
// Roots in order, and a cursor at the one shown.
export declare class Timeline<R = unknown> {
	max: number;
	entries: Entry<R>[];
	cursor: number;
	constructor({ max }?: { max?: number });
	get size(): number;
	get current(): Entry<R> | null;
	get atStart(): boolean;
	get atEnd(): boolean;
	begin(entry: Entry<R>): Entry<R>;
	record(entry: Entry<R>): Entry<R>;
	// The left entry of the two closest in time, sparing the first and the current; -1 when
	// every one is spared.
	closestLeft(): number;
	goto(index: number): Entry<R> | null;
	back(): Entry<R> | null;
	forward(): Entry<R> | null;
	toStart(): Entry<R> | null;
	toEnd(): Entry<R> | null;
}
export interface HistoryOptions<R = unknown> {
	max?: number;
	clock?: () => number;
	onChange?: (timeline: Timeline<R>) => void;
	label?: (change: SyncChange<R>) => string;
}
// Records the timeline of the root of the Sync it is attached to, and travels through it.
export declare class HistoryEngine extends Engine {
	timeline: Timeline;
	clock: () => number;
	onChange: (timeline: Timeline) => void;
	label: (change: SyncChange) => string;
	link: Link | null;
	constructor(options?: HistoryOptions);
	attach(link: Link): void;
	detach(): void;
	commit(change: SyncChange): void;
	travel(move: (timeline: Timeline) => Entry | null): Entry | null;
	goto(index: number): Entry | null;
	back(): Entry | null;
	forward(): Entry | null;
	toStart(): Entry | null;
	toEnd(): Entry | null;
}
