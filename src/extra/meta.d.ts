import type { AnyComponentSpec } from "../component.js";
import { type Fields, type FieldValues } from "../schema.js";
import { StructType } from "./schema.js";
// What says something under a key: a component's spec, or a component of one.
export type MetaHolder = AnyComponentSpec | object;
export declare class MetaSchema<F extends Fields = Fields> {
	uri: string;
	type: StructType<F>;
	constructor(uri: string, type: StructType<F>);
	has(specOrComponent: MetaHolder): boolean;
	of(specOrComponent: MetaHolder): Readonly<FieldValues<F>>;
	problems(specOrComponent: MetaHolder): string[];
}
