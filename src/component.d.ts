// Types of modules that come later: a type import runs nothing.
import type { AnswerHandler, AnyAsk, Ask } from "./ask.js";
import type { Handles } from "./handler.js";
import type { Loop } from "./loop.js";
import type { AbstractPath, AbstractPathFor } from "./path.js";
import {
	type AnyInstance,
	type Draft,
	type Instance,
	type InstanceOf,
	type NoMethods,
	RecordSpec,
	type ValuesFor,
} from "./record.js";
import { type Fields, Type } from "./schema.js";
import { Scope } from "./scope.js";

// biome-ignore lint/suspicious/noExplicitAny: said by whoever writes the spec, not here
type Given = any;
export type ComponentInstance<F extends Fields, M extends object = NoMethods> = Instance<
	F,
	M,
	ComponentSpec<F, M>
>;
// A component's queries, by name: one that takes nothing is read as a field is, one that takes
// something is called.
export type Queries = Record<string, unknown>;
export type NoQueries = Record<never, never>;
export type Reads<Q> = {
	readonly [K in keyof Q]: Q[K] extends () => infer R ? R : Q[K];
};
export type Meta = Readonly<Record<string, unknown>>;
export interface ComponentSections<
	F extends Fields,
	M extends object,
	On = Handlers,
	Q extends object = NoQueries,
> {
	fields?: F;
	methods?: M & ThisType<ComponentInstance<F, M>>;
	queries?: Q & ThisType<ComponentInstance<F, M & Reads<Q>>>;
	init?: ((draft: Draft<Made<F, M>>, scope: ComponentScope | null) => void) | null;
	meta?: Meta;
	on?: On & Record<string, Handles>;
	loops?: Record<string, Loop<ComponentInstance<F, M>>>;
	locals?: Record<string, (component: Made<F, M>) => Record<string, unknown>>;
	// Each abstract path leads somewhere in the component: its steps name fields it has.
	provides?: Record<string, AbstractPathFor<Made<F, M>>>;
	answers?: AnswerHandler<Made<F, M>>[];
}
type Made<F extends Fields, M extends object> = NoInfer<ComponentInstance<F, M>>;
// biome-ignore lint/suspicious/noExplicitAny: any fields, any methods, any handlers, any queries
export type AnyComponentSpec = ComponentSpec<any, any, any, any>;
export type AnyComponent = AnyInstance<AnyComponentSpec>;
export type Handlers = Record<string, unknown>;
export type ArgsOf<H> =
	H extends Handles<infer A>
		? ArgsSaid<A>
		: H extends (draft: never, args: infer A, ...rest: never[]) => unknown
			? ArgsSaid<A>
			: Record<string, unknown>;
type ArgsSaid<A> = unknown extends A
	? Record<string, unknown>
	: A extends Record<string, unknown>
		? A
		: Record<string, unknown>;
export type MessageOf<S> =
	S extends ComponentSpec<Given, Given, infer On>
		? {
				[N in keyof On & string]: {
					name: N;
					args: ArgsOf<On[N]>;
				};
			}[keyof On & string]
		: never;
export type MessageNames<S> =
	S extends ComponentSpec<Given, Given, infer On>
		? string extends keyof On
			? string
			: keyof On & string
		: string;
export type MessageFor<V> = [NonNullable<V>] extends [AnyInstance<infer S>]
	? [MessageOf<S>] extends [never]
		? AnyMessage
		: MessageOf<S>
	: AnyMessage;
type AnyMessage = {
	name: string;
	args: Record<string, unknown>;
};
export declare class ComponentSpec<
	F extends Fields = Fields,
	M extends object = NoMethods,
	On = Handlers,
	Q extends object = NoQueries,
> extends RecordSpec<F, M & Reads<Q>> {
	// Nothing at run time: what keeps On part of the type.
	readonly handlers?: On;
	queries: Record<string, (...args: Given[]) => unknown>;
	init: ((draft: Draft<ComponentInstance<F, M>>, scope: ComponentScope | null) => void) | null;
	meta: Meta;
	on: Record<string, Handles>;
	loops: Record<string, Loop<ComponentInstance<F, M>>>;
	locals: Record<string, (component: ComponentInstance<F, M>) => Record<string, unknown>>;
	provides: Record<string, AbstractPath>;
	answers: Record<string, Record<string, Handles>>;
	constructor(
		name: string,
		{
			fields,
			methods,
			queries,
			init,
			meta,
			on,
			loops,
			locals,
			provides,
			answers,
		}?: ComponentSections<F, M, On, Q>,
	);
	make(values?: ValuesFor<F>, scope?: ComponentScope | null): Instance<F, M & Reads<Q>, this>;
	remake(values?: ValuesFor<F>, scope?: ComponentScope | null): Instance<F, M & Reads<Q>, this>;
	usesIn(_context: object): Readonly<Record<string, unknown>>;
	queryFor(queryName: string): ((...args: Given[]) => unknown) | null;
	metaFor(key: string): unknown;
	handlerFor(messageName: string): Handles | null;
	loopFor(loopName: string): Loop<ComponentInstance<F, M>>;
	localsFor(localsName: string): (component: ComponentInstance<F, M>) => Record<string, unknown>;
	providesFor(name: string): AbstractPath | null;
	answerHandlerFor(askName: string, outcome: string): Handles | null;
}
export declare const isComponent: (value: unknown) => value is AnyComponent;
export declare const canQuery: (component: unknown, queryName: string) => boolean;
// What a query gives: what is read, or what the function returns.
export type Answered<C, K> = K extends keyof C
	? C[K] extends (...args: Given[]) => infer R
		? R
		: C[K]
	: unknown;
export declare const query: <C, K extends string>(
	component: C,
	queryName: K,
	...args: unknown[]
) => Answered<C, K>;
export declare class ComponentType<S extends AnyComponentSpec> extends Type<InstanceOf<S>> {
	spec: S;
	constructor(spec: S);
	get kind(): "Component";
	is(value: unknown): value is InstanceOf<S>;
	makeDefault(scope?: ComponentScope | null): InstanceOf<S>;
}
export declare class AnyComponentType extends Type<AnyComponent> {
	get kind(): "AnyComponent";
	is(value: unknown): value is AnyComponent;
	makeDefault(): AnyComponent;
}
export type AskHandler<A = Given, R = unknown> = (
	args: A,
	options: {
		signal: AbortSignal;
	},
) => R | PromiseLike<R>;
export type ValuesOf<S> = S extends RecordSpec<infer F, Given> ? ValuesFor<F> : never;
export type ScopeSections = {
	components: AnyComponentSpec;
	asks: AskHandler;
};
export declare class ComponentScope extends Scope<ScopeSections> {
	registerComponent<S extends AnyComponentSpec>(spec: S): S;
	make<S extends AnyComponentSpec>(spec: S, values?: ValuesOf<S>): InstanceOf<S>;
	make(name: string, values?: Record<string, unknown>): AnyComponent;
	refFor(spec: AnyComponentSpec): string | null;
	findRef(ref: string): { scope: ComponentScope; spec: AnyComponentSpec };
	makeRef(ref: string, values?: Record<string, unknown>): AnyComponent;
	remakeRef(ref: string, values?: Record<string, unknown>): AnyComponent;
	registerAskHandler<A, R>(ask: Ask<A, R>, handler: AskHandler<A, R>): AskHandler<A, R>;
	askHandlerFor(ask: AnyAsk): AskHandler | null;
}
