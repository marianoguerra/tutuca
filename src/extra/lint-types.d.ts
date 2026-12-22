import type { AnyComponentSpec, ComponentScope } from "../component.js";
import type { AbstractPath } from "../path.js";
import type { Type } from "../schema.js";
// What a value is an instance of, among classes.
export declare const isOneOf: (
	value: unknown,
	classes: readonly (abstract new (...args: never[]) => unknown)[],
) => boolean;
// A type is told by its kind.
export declare const isKind: (type: Type | null | undefined, kind: string) => boolean;
// Whether a type's values hold no component.
export declare const isPlain: (type: Type | null | undefined) => boolean;
// The kinds lint reads.
export declare const READ: string[];
// A type and every type in it, at any depth.
export declare const typesIn: (type: Type | null | undefined) => Type[];
export declare const hasOwn: (object: unknown, name: string) => boolean;
// Where an abstract path leads through the types of the fields, and what is wrong with it.
export interface Led {
	type: Type | undefined;
	problem: string | null;
}
// The types of components, as far as they say.
export declare class SpecTypes {
	scope: ComponentScope | null;
	constructor(scope?: ComponentScope | null);
	itemTypeOf(type: Type): Type | null;
	specOfType(type: Type): AnyComponentSpec | null | undefined;
	fieldsOfType(type: Type): Record<string, Type> | undefined;
	leadsTo(spec: AnyComponentSpec, abstractPath: AbstractPath | unknown): Led;
}
