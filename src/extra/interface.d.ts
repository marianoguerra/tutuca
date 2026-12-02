import { type AnyComponent, type AnyComponentSpec } from "../component.js";
import type { Type as CoreType } from "../schema.js";
import { type Implementable } from "./component.js";
import { Type, type TypeOptions } from "./schema.js";
export interface QueryTypes {
	args?: readonly CoreType[] | null;
	returns?: CoreType | null;
}
export interface InterfaceSections {
	messages?: Record<string, CoreType | null>;
	pure?: Record<string, CoreType | null>;
	queries?: Record<string, QueryTypes>;
	notifies?: Record<string, CoreType | null>;
}
export declare class Interface implements Implementable {
	name: string;
	messages: Record<string, CoreType | null>;
	pure: Record<string, CoreType | null>;
	queries: Record<string, QueryTypes>;
	notifies: Record<string, CoreType | null>;
	constructor(name: string, { messages, pure, queries, notifies }?: InterfaceSections);
	// What a spec lacks to implement it, as sentences: none when it lacks nothing.
	problems(spec: AnyComponentSpec): string[];
	isImplementedBy(value: unknown): value is AnyComponent;
	toString(): string;
}
export declare class ImplementsType extends Type<AnyComponent> {
	face: Interface;
	constructor(face: Interface, options?: TypeOptions<AnyComponent>);
	get kind(): "Implements";
	kindSaid(): string;
	accepts(value: unknown): boolean;
	ownDefault(): AnyComponent;
}
