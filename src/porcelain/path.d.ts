import {
	AbstractPath,
	type AbstractStep,
	FieldStep,
	IndexStep,
	KeyStep,
	Path,
	type PathStep,
	SelectedItemStep,
} from "../path.js";
// A step written short: a field's name is the step to that field.
export type ToStep<S> = S extends string ? FieldStep<S> : S;
export type ToSteps<Ss extends readonly unknown[]> = {
	readonly [I in keyof Ss]: ToStep<Ss[I]>;
};
// Where something is: `path("cart", index("lines", 2))`.
export declare const path: <const Ss extends readonly (string | PathStep)[]>(
	...steps: Ss
) => Path<ToSteps<Ss> & readonly PathStep[]>;
// How to find something from a component: `abstractPath("tabs", selectedItem("tabs", "current"))`.
export declare const abstractPath: <const Ss extends readonly (string | AbstractStep)[]>(
	...steps: Ss
) => AbstractPath<ToSteps<Ss> & readonly AbstractStep[]>;
export declare const index: <F extends string>(field: F, at: number) => IndexStep<F>;
export declare const key: <F extends string>(field: F, at: string) => KeyStep<F>;
// The item of a collection that another field names now.
export declare const selectedItem: <F extends string, K extends string>(
	field: F,
	keyField: K,
) => SelectedItemStep<F, K>;
