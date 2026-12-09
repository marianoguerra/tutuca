import type { ComponentScope, ComponentSpec } from "../component.js";
import type { Type } from "../schema.js";
import type { Choices } from "./choice.js";

export type ValueSize = "small" | "wide";
export declare const VALUE_SIZES: ValueSize[];
export interface ValuesOptions {
	// Where the components are, and what they're made in.
	scope: ComponentScope;
	// What the rest are when they aren't said: "small" can be gone through every way.
	size?: ValueSize;
	maxDepth?: number;
	maxLength?: number;
	textLength?: number;
	numberRange?: number;
	letters?: string;
	tries?: number;
}
// Values, from what the components say they take, each made from choices.
export declare class Values {
	scope: ComponentScope;
	size: ValueSize;
	maxDepth: number;
	maxLength: number;
	textLength: number;
	numberRange: number;
	letters: string;
	tries: number;
	constructor(options: ValuesOptions);
	get specs(): ComponentSpec[];
	specNamed(name: string): ComponentSpec;
	lengths(type: Type, most: number, depth: number): { min: number; max: number };
	text(choices: Choices, min: number, max: number): string;
	// A value type is valid for.
	value(type: Type, choices: Choices, depth?: number): unknown;
	unfiltered(type: Type, choices: Choices, depth: number): unknown;
	// An instance of spec made in the scope, whose invariants hold.
	instance(spec: ComponentSpec, choices: Choices, depth?: number): unknown;
}
