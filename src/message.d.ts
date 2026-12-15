export type Args = Record<string, unknown>;
// What a message's args are expected to look like, to this module: something that says
// whether a value is one (a `schema` type).
export interface Expects {
	is(value: unknown): boolean;
}
// A name and named arguments. `expects` is what whoever made it says its args look like: null
// when nothing is said.
export declare class Message<N extends string = string, A extends Args = Args> {
	name: N;
	args: A;
	expects: Expects | null;
	constructor(name: N, args?: A, expects?: Expects | null);
}
// What every event says when the target has nothing to say of it.
export declare const EVENT_DEFAULTS: Readonly<{
	type: null;
	key: null;
	ctrl: false;
	alt: false;
	shift: false;
	meta: false;
	value: null;
	checked: null;
	pointer: null;
	rect: null;
	drag: null;
}>;
// An event as data: what a target says of it, over the defaults.
export declare const eventData: <E extends EventData>(data: E) => EventData & E;
export declare class EventContext<E extends EventData = EventData> {
	event: E;
	constructor(event: E);
}
export declare class EventArg<K extends string = string> {
	name: K;
	constructor(name: K);
	resolve<E extends EventData>(context: EventContext<E>): E[K];
}
export type Resolved<V> = V extends {
	resolve(context: never): infer T;
}
	? T
	: V;
export type ResolvedArgs<A extends Args> = {
	[K in keyof A]: Resolved<A[K]>;
};
export interface EventData {
	type?: string;
	key?: string | undefined;
	ctrl?: boolean;
	alt?: boolean;
	shift?: boolean;
	meta?: boolean;
	[name: string]: unknown;
}
export type HeldKey = "ctrl" | "alt" | "shift" | "meta";
export declare class AbstractMessage<
	N extends string = string,
	A extends Args = Args,
	C = EventContext,
> {
	name: N;
	args: A;
	expects: Expects | null;
	constructor(name: N, args?: A, expects?: Expects | null);
	takes(_event: EventData): boolean;
	resolve(context: C): Message<N, ResolvedArgs<A>>;
}
export interface ReactionOptions {
	key?: string | null;
	held?: readonly HeldKey[];
	prevent?: boolean;
	stop?: boolean;
}
export declare class Reaction<N extends string = string, A extends Args = Args, C = EventContext> {
	message: AbstractMessage<N, A, C>;
	key: string | null;
	held: readonly HeldKey[];
	prevent: boolean;
	stop: boolean;
	constructor(message: AbstractMessage<N, A, C>, { key, held, prevent, stop }?: ReactionOptions);
	takes(event: EventData): boolean;
	resolve(context: C): Message<N, ResolvedArgs<A>>;
}
// biome-ignore lint/suspicious/noExplicitAny: any name, any args
export type Reacting<C = EventContext> = AbstractMessage<any, any, C> | Reaction<any, any, C>;
export type Reactions<C = EventContext> = Reacting<C> | readonly Reacting<C>[];
export declare const reactionTo: <C = EventContext>(
	reactions: Reactions<C> | undefined | null,
	event: EventData,
) => Reaction<string, Args, C> | null;
