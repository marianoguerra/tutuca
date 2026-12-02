// A tree of components as plain data, each component with a ref, and back.
import type { ComponentScope } from "../component.js";
import { type AnyRecordSpec } from "../record.js";
import type { Type } from "../schema.js";
import { type Op, type OpPath, type PlainData } from "./sync-ops.js";
import type { Migration } from "./sync-versions.js";
// From the one that goes furthest: to everyone, kept on this device, kept nowhere.
export type Level = "shared" | "local" | "none";
export type FieldLevels<S extends AnyRecordSpec> = {
	[K in keyof S["fields"]]?: Level;
};
// Under this key a field's type says how far the field goes.
export declare const SYNC: "tutuca/sync";
// How far each field goes. A field says it as an annotation of its type (`SYNC`); `set` says
// it apart, and is over what the type says.
export declare class Levels {
	bySpec: Map<AnyRecordSpec, Record<string, Level>>;
	constructor();
	set<S extends AnyRecordSpec>(spec: S, fields: FieldLevels<S>): this;
	of(spec: AnyRecordSpec, field: string): Level;
	syncsAt(spec: AnyRecordSpec, field: string, level: Level): boolean;
}
// The type of what is at key in a value of type: an item of a list or a map, a field of a
// struct, the same through a NullOr; null for any other type.
export declare const typeAt: (type: Type | null, key: string | number) => Type | null;
// What is at path in a root of components, the type it has there, and the scope of the last
// component on the way, where what that type makes is made.
export declare const typedAt: (
	root: unknown,
	path: OpPath,
) => { value: unknown; type: Type | null; scope: ComponentScope | null };
export declare const hydrate: (plain: PlainData, scope: ComponentScope) => unknown;
export declare const overlay: (base: PlainData, over: PlainData) => PlainData;
export declare class Plain {
	level: Level;
	levels: Levels;
	constructor(level?: Level, levels?: Levels);
	fieldsOf(spec: AnyRecordSpec): string[];
	project(value: unknown, path?: OpPath): PlainData;
	adopt(value: PlainData, path: OpPath, root: unknown, scope: ComponentScope): unknown;
	// Throws an OpConflictError when op goes into a field of a component this level doesn't see.
	checkPath(root: unknown, op: Op): void;
	// report is told what making the ops fit did, by a plain that does (extra/sync-versions).
	applyTo<R>(
		root: R,
		ops: readonly Op[],
		scope: ComponentScope,
		report?: ((migration: Migration) => void) | null,
	): R;
}
