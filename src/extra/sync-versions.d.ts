// What comes from another version of the app, made to fit this one: plain data stored or sent
// by an older or a newer one, ops from a peer that runs one, and the root of the code before an
// edit. What was done is said, as a Migration.
import type { AnyComponentSpec, ComponentScope } from "../component.js";
import type { Type } from "../schema.js";
import type { Engine } from "./sync.js";
import type { Op, PlainData } from "./sync-ops.js";
import { type Level, Levels, Plain } from "./sync-plain.js";

type Key = string | number;
export interface Reset {
	path: Key[];
	before: unknown;
	after: unknown;
}
// What was done to make something fit.
export declare class Migration {
	added: Key[][];
	reset: Reset[];
	dropped: Key[][];
	unknown: { path: Key[]; ref: string }[];
	constructor();
	get isEmpty(): boolean;
}
// A component this app doesn't have: its ref and its fields as they came.
export declare const UnknownComponent: AnyComponentSpec;
export declare const isUnknown: (value: unknown) => boolean;
export declare const specOfRef: (
	scope: ComponentScope,
	ref: string,
) => { spec: AnyComponentSpec; scope: ComponentScope } | null;
export declare class Fitting {
	scope: ComponentScope;
	plain: Plain;
	migration: Migration;
	constructor(scope: ComponentScope, plain: Plain, migration?: Migration);
	// value as a field of type takes it: its default, made in scope, when it can't be.
	field(value: PlainData, type: Type | null, path: Key[], scope?: ComponentScope): unknown;
	value(value: PlainData, type: Type | null, path: Key[], scope?: ComponentScope): unknown;
	// The spec a ref names here and its scope: null when there is none.
	find(ref: string): { spec: AnyComponentSpec; scope: ComponentScope } | null;
	// A component as plain data: its ref under `$`, and its fields beside it.
	component(value: { $: string; [field: string]: PlainData }, path: Key[]): unknown;
}
// A Plain that makes what comes fit, and says what it did to the report a Link gives it.
export declare class FittingPlain extends Plain {
	// That of the ops being applied.
	migration: Migration | null;
	constructor(level?: Level, levels?: Levels);
	project(value: unknown, path?: Key[]): PlainData;
	adopt(value: PlainData, path: Key[], root: unknown, scope: ComponentScope): unknown;
	applyTo<R>(
		root: R,
		ops: readonly Op[],
		scope: ComponentScope,
		report?: ((migration: Migration) => void) | null,
	): R;
	applyOne<R>(root: R, op: Op, scope: ComponentScope): R;
	applyIntoUnknown<R>(root: R, op: Op, at: number, unknown: unknown, scope: ComponentScope): R;
}
// The root plain data means to this version of the app. fitting is what makes it fit: one of
// scope and plain, when not said.
export declare const rebuild: <R = unknown>(
	data: PlainData,
	scope: ComponentScope,
	plain?: Plain,
	fitting?: Fitting,
) => { root: R; migration: Migration };
// The root of the code before an edit, made with the components after it. fitting is what
// writes it down (its plain) and makes it again: one of scope, when not said.
export declare const carry: <R = unknown>(
	previous: unknown,
	scope: ComponentScope,
	fitting?: Fitting,
) => { root: R; migration: Migration };
// loadRoot's root, made to fit: onMigrated is told what that did.
export declare const loadFitted: <R>(
	engines: readonly Engine[],
	options: {
		scope: ComponentScope;
		make: () => R;
		levels?: Levels;
		onMigrated?: (migration: Migration) => void;
	},
) => Promise<R>;
export declare const fittingPlain: (level: Level, levels: Levels) => FittingPlain;
