import type { Collection, CollectionKey } from "./loop.js";
import { Path, type PathStep, type Walk } from "./path.js";
import { type ViewContext, ViewExpression } from "./view.js";
export declare class ProvidedStep implements PathStep {
	name: string;
	key: string | number | null;
	constructor(name: string, key?: string | number | null);
	follow(walk: Walk): void;
	equals(other: unknown): boolean;
	toString(): string;
}
export declare const providedAt: (root: unknown, path: Path, name: string) => unknown;
export type ProvidedValues = Readonly<Record<string, unknown>>;
export declare const providedAlong: (
	provided: ProvidedValues,
	value: unknown,
	steps: readonly PathStep[],
) => ProvidedValues;
export declare class Provided extends ViewExpression<unknown, unknown, never> {
	name: string;
	fallback: unknown;
	constructor(name: string, fallback?: unknown);
	eval(context: ViewContext): unknown;
	collectionIn(context: ViewContext): Collection;
	stepFor(_collection: Collection, key: CollectionKey): ProvidedStep;
	placeIn(context: ViewContext): {
		value: unknown;
		steps: ProvidedStep[];
	};
}
