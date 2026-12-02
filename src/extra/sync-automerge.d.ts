// Keeps a host's root in an Automerge document: peers that sync the document (through
// automerge-repo, or by trading changes) merge what each of them changed.
import type { Type } from "../schema.js";
import { Engine, type Link, type SyncChange } from "./sync.js";
import type { Op, PlainData } from "./sync-ops.js";
// What of @automerge/automerge the engine and DocHandle use: the module is given, not imported.
export interface AutomergeModule {
	ImmutableString: new (value: string) => { val: string };
	isImmutableString(value: unknown): boolean;
	isCounter(value: unknown): boolean;
	init(): AutomergeDoc;
	change(doc: AutomergeDoc, callback: (doc: DocDraft) => void): AutomergeDoc;
	merge(doc: AutomergeDoc, other: AutomergeDoc): AutomergeDoc;
	applyChanges(doc: AutomergeDoc, changes: unknown[]): [AutomergeDoc, ...unknown[]];
	splice(
		doc: DocDraft,
		path: (string | number)[],
		index: number,
		remove: number,
		insert?: string,
	): void;
}
export type AutomergeDoc = object;
// A document as a change callback has it: changed by assigning to it.
export type DocDraft = Record<string, unknown>;
// What changed in a document: it before and after.
export interface PatchInfo {
	before: AutomergeDoc;
	after: AutomergeDoc;
	source?: string;
}
// What the engine uses of a handle: an automerge-repo DocHandle has it, and so has DocHandle.
export interface DocHandleLike {
	doc(): AutomergeDoc | undefined;
	change(callback: (doc: DocDraft) => void): void;
	on(event: "change", listener: (event: { doc: AutomergeDoc; patchInfo: PatchInfo }) => void): void;
	off(
		event: "change",
		listener: (event: { doc: AutomergeDoc; patchInfo: PatchInfo }) => void,
	): void;
}
export declare class DocPlain {
	automerge: AutomergeModule;
	made: WeakMap<object, PlainData>;
	constructor(automerge: AutomergeModule);
	of(value: unknown): PlainData;
}
export interface AutomergeEngineOptions {
	handle: DocHandleLike;
	automerge: AutomergeModule;
}
export declare class AutomergeEngine extends Engine {
	handle: DocHandleLike;
	automerge: AutomergeModule;
	plainOfDoc: DocPlain;
	link: Link | null;
	// The document load read: one that changed before attach is applied.
	loaded: AutomergeDoc | null;
	isWriting: boolean;
	onChange: (event: { patchInfo: PatchInfo }) => void;
	constructor({ handle, automerge }: AutomergeEngineOptions);
	hasRoot(doc: AutomergeDoc | undefined): boolean;
	load(): PlainData;
	attach(link: Link): void;
	prepare(change: SyncChange): Op[];
	commit(change: SyncChange, ops: unknown): void;
	detach(): void;
	received({ before, after }: PatchInfo): void;
	// Writes the ops that made next; from the first that doesn't fit, what makes it next.
	write(ops: readonly Op[], next: unknown): void;
	fits(doc: AutomergeDoc, op: Op): boolean;
	// plain, the projection of live, as the document holds it.
	toDoc(plain: PlainData, live: unknown, type: Type | null): unknown;
	writeOp(doc: AutomergeDoc, op: Op, next: unknown): void;
}
export declare class DocHandle implements DocHandleLike {
	automerge: AutomergeModule;
	value: AutomergeDoc;
	listeners: Set<(event: { doc: AutomergeDoc; patchInfo: PatchInfo }) => void>;
	constructor(automerge: AutomergeModule, doc?: AutomergeDoc);
	doc(): AutomergeDoc;
	update(make: (doc: AutomergeDoc) => AutomergeDoc): void;
	change(callback: (doc: DocDraft) => void): void;
	merge(other: AutomergeDoc): void;
	applyChanges(changes: unknown[]): void;
	on(event: string, listener: (event: { doc: AutomergeDoc; patchInfo: PatchInfo }) => void): void;
	off(event: string, listener: (event: { doc: AutomergeDoc; patchInfo: PatchInfo }) => void): void;
}
