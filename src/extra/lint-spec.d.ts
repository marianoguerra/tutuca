import type { AnyComponentSpec, ComponentScope } from "../component.js";
import type { Type } from "../schema.js";
import type { SpecTypes } from "./lint-types.js";
// What says what is wrong with what a spec says of itself: a `MetaSchema`.
export interface Problematic {
	problems(spec: AnyComponentSpec): string[];
}
// Tells of each thing wrong in a component, whatever views it has.
export type ReportSpec = (level: "error" | "warning", code: string, message: string) => void;
export declare class SpecLint {
	types: SpecTypes;
	scope: ComponentScope | null;
	metas: readonly Problematic[];
	report: ReportSpec;
	spec: AnyComponentSpec | null;
	constructor(given: {
		types: SpecTypes;
		metas?: readonly Problematic[];
		report: ReportSpec;
	});
	lint(spec: AnyComponentSpec): void;
	// What it uses is met in the scope: someone answers the asks, and the components it names
	// are there and are what it expects. Without a scope nothing is reported.
	lintUses(spec: AnyComponentSpec): void;
	lintFieldType(name: string, type: Type): void;
	// What a component it holds says it notifies with is what this takes under that name.
	lintNotified(spec: AnyComponentSpec, name: string, type: Type): void;
	// A type lint can't read into: of a kind it doesn't know, at any depth.
	lintOpaque(name: string, type: Type): void;
	lintHandler(label: string, handler: unknown): void;
	lintPure(label: string, run: (...args: never[]) => unknown): void;
	lintWorldReads(label: string, run: (...args: never[]) => unknown): void;
}
