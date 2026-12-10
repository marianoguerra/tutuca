import { type Attrs, Element, type PathNode, Text } from "../node.js";
import type { MdTags } from "../target/md.js";
import type { TuiTags } from "../target/tui.js";
import { type ViewExpression } from "../view.js";
// A child as it is in the element: a list is its items, a string or a number a `Text`.
export type Flat<C> = C extends readonly (infer U)[] ? Flat<U> : C;
export type ChildOf<C> = Flat<C> extends infer F ? (F extends string | number ? Text : F) : never;
// The keys of attrs that say what the element reacts to: "on:click", "on:keydown+enter".
export type OnKey = `on:${string}`;
export type AttrsFor<TA> = {
	readonly [K in keyof TA]?: TA[K] | ViewExpression;
};
export type NoOtherAttrs<A, TA> = string extends keyof TA
	? unknown
	: {
			[K in Exclude<keyof A, keyof TA | "on" | OnKey>]: never;
		};
// What a first argument is when it isn't the attrs: a child. A plain object never is one.
export type NotAttrs =
	| string
	| number
	| boolean
	| null
	| undefined
	| readonly unknown[]
	| ViewExpression
	| Text
	// biome-ignore lint/suspicious/noExplicitAny: an element or a path node of any children
	| Element<any, any, any>
	// biome-ignore lint/suspicious/noExplicitAny: an element or a path node of any children
	| PathNode<any>;
export type TagFunction<TA = Attrs> = {
	<
		Cs extends readonly unknown[],
		A extends AttrsFor<TA> & {
			readonly [K in OnKey]?: unknown;
		} = Record<never, never>,
		O extends Record<string, unknown> = Record<string, never>,
	>(
		attrsAndEvents: A & {
			on?: O;
		} & NoOtherAttrs<A, TA>,
		...children: Cs
	): Element<
		ChildOf<Cs[number]>,
		O[keyof O] | A[Extract<keyof A, OnKey>],
		A[Exclude<keyof A, "on" | OnKey>]
	>;
	// The attrs left out: all it is given are children.
	<F extends NotAttrs, Cs extends readonly unknown[]>(
		first: F,
		...children: Cs
	): Element<ChildOf<F | Cs[number]>, never, never>;
	(): Element<never, never, never>;
};
export type Tags = Record<string, object>;
export type OpenTags<Names> = {
	[T in keyof Names]: Attrs;
};
// A kind of tree, by the namespace of its elements, and a function for each of its tags:
// `const { ul, li } = html.tags`. A tag function takes the attrs, which may be left out, and
// the children, lists of them too. Under the attrs, `on` holds what the element reacts to by
// type of event, and so does each `"on:type"`: `"on:keydown+enter+prevent": send`.
export declare class Dialect<T extends Tags = Record<string, Attrs>> {
	name: string;
	ns: string | null;
	tags: {
		readonly [K in keyof T]: TagFunction<T[K]>;
	};
	constructor(name: string, ns: string | null);
	tagFunction<TA = Attrs>(tag: string): TagFunction<TA>;
}
export declare const html: Dialect<OpenTags<HTMLElementTagNameMap>>;
export declare const svg: Dialect<OpenTags<SVGElementTagNameMap>>;
export declare const mathml: Dialect<OpenTags<MathMLElementTagNameMap>>;
export declare const tui: Dialect<TuiTags>;
// mdast's, for target/md.
export declare const md: Dialect<MdTags>;
// The dialect of a namespace: what views for a target whose elements are of it are written in.
// HTML's for null; one of those here for its namespace; a dialect made for any other, kept.
export declare const dialectOf: (ns: string | null) => Dialect;
