// An Effect `Schema` as the type Tutuca has for it.
import type { Schema } from "effect";
import type { AnyComponentSpec } from "../component.js";
import type { AnyComponentType, ComponentType, NamedComponentType } from "../extra/component.js";
import type { ImplementsType, Interface } from "../extra/interface.js";
import {
	type ArrayType,
	type RecordType,
	type StructType,
	Type,
	type TypeOptions,
} from "../extra/schema.js";
import type { Type as CoreType } from "../schema.js";

// The type of a schema `toType` has no type for: valid for what the schema is valid for.
export declare class SchemaType<T = unknown> extends Type<T> {
	schema: Schema.Top;
	accepted: (value: unknown) => boolean;
	identifier: string;
	constructor(schema: Schema.Top, options?: TypeOptions<T>);
	get kind(): "Schema";
	signature(): string;
	accepts(value: unknown): boolean;
	ownDefault(): T;
}
// A schema that says the Tutuca type it is of: what `Component` and `Implements` give.
export interface Typed<Ty extends CoreType>
	extends Schema.declare<Ty extends CoreType<infer V> ? V : never> {
	// Nothing at run time: what keeps Ty part of the type.
	readonly "~tutuca/type": Ty;
}
// The Tutuca type a schema is of, as a type: a struct, an array and a record keep what they
// hold, so that what reads a model follows into them; any other is a type of what it holds.
export type Lower<S> =
	S extends Typed<infer Ty>
		? Ty
		: S extends Schema.Struct<infer Fs>
			? StructType<{ [K in keyof Fs]: Lower<Fs[K]> }>
			: S extends Schema.$Array<infer E extends Schema.Top>
				? ArrayType<E["Type"]>
				: S extends Schema.$Record<Schema.Record.Key, infer V extends Schema.Top>
					? RecordType<V["Type"]>
					: S extends Schema.Top
						? CoreType<S["Type"]>
						: S extends CoreType
							? S
							: never;
// The Tutuca type of an Effect schema. The same schema gives the same type. What Tutuca has
// no type for, at any depth, makes the whole of what holds it a `SchemaType`.
export declare const toType: <S extends Schema.Top>(schema: S) => Lower<S>;
// The schema a type was made from; null for a type that wasn't made from one.
export declare const schemaOf: (type: CoreType) => Schema.Top | null;
// A schema or a type as a type: what is written with either is taken.
export declare const asType: <S>(said: S) => Lower<S>;
// A component, as a schema: of a spec, of whatever spec its scope has under a name, or of any.
export declare function Component(): Typed<AnyComponentType>;
export declare function Component(name: string): Typed<NamedComponentType>;
export declare function Component<S extends AnyComponentSpec>(spec: S): Typed<ComponentType<S>>;
// A component that implements an interface, as a schema.
export declare const Implements: (face: Interface) => Typed<ImplementsType>;

// What Tutuca reads of a schema's annotations, said to Effect: a key of one's own is typed.
declare module "effect/Schema" {
	namespace Annotations {
		interface Annotations {
			// How far a field of the schema goes when its component is kept or sent
			// (`extra/sync-plain`): to everyone, kept on this device, kept nowhere.
			readonly "tutuca/sync"?: "shared" | "local" | "none";
		}
	}
}
