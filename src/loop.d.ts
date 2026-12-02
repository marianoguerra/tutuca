// A type of a module that comes later: a type import runs nothing.
import type { CollectionSource } from "./view.js";

// biome-ignore lint/suspicious/noExplicitAny: said by whoever writes the loop, not here
type Given = any;
export type Collection<T = unknown> = readonly T[] | Readonly<Record<string, T>>;
export type CollectionKey = number | string;
export type LoopSource<C = Given> = (keyof C & string) | CollectionSource;
export interface LoopHooks<C, T, K extends CollectionKey, S> {
	// The component isn't read from this: it is read from where the loop is written.
	of?: NoInfer<LoopSource<C>> | null;
	prepare?: ((component: C, collection: Collection<T>) => S) | null;
	iter?:
		| ((component: C, collection: Collection<T>, prepared: S) => Iterable<readonly [K, T]>)
		| null;
	filter?: ((component: C, item: T, key: K, prepared: S) => boolean) | null;
	identity?: ((component: C, item: T, key: K, prepared: S) => unknown) | null;
	enrich?: ((component: C, item: T, key: K, prepared: S) => Record<string, unknown>) | null;
}
export interface LoopEntry<T = unknown, K extends CollectionKey = CollectionKey> {
	key: K;
	value: T;
	locals: Record<string, unknown>;
	identity: unknown;
}
export declare class Loop<C = Given, T = Given, K extends CollectionKey = Given, S = Given> {
	of: LoopSource<C> | null;
	prepare: (component: C, collection: Collection<T>) => S;
	iter:
		| ((component: C, collection: Collection<T>, prepared: S) => Iterable<readonly [K, T]>)
		| null;
	filter: (component: C, item: T, key: K, prepared: S) => boolean;
	identity: (component: C, item: T, key: K, prepared: S) => unknown;
	enrich: (component: C, item: T, key: K, prepared: S) => Record<string, unknown>;
	constructor(opts?: LoopHooks<C, T, K, S>);
	entries(component: C, collection: Collection<T>): LoopEntry<T, K>[];
}
