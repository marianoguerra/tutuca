// A page's app whose asks are answered by Effect services.
import type { Effect, Layer, ManagedRuntime } from "effect";
import type { AnyAsk } from "../ask.js";
import type { AskHandler } from "../component.js";
import type { App, AppOptions } from "../porcelain/app.js";
import type { AnyInstance } from "../record.js";
import type { Answering, AskService, Requiring, ServedAsk } from "./component.js";

// Who answers an ask, as a `Layer` that provides its service. It is given the function that
// answers, or an `Effect` that gives it, which may read other services: they become what the
// layer needs.
export declare function answer<N extends string, A, R, E, Rq = never, E2 = never, Rq2 = never>(
	ask: ServedAsk<N, A, R, E>,
	answering: Effect.Effect<Answering<A, R, E, Rq>, E2, Rq2>,
): Layer.Layer<AskService<N>, E2, Rq | Rq2>;
export declare function answer<N extends string, A, R, E, Rq = never>(
	ask: ServedAsk<N, A, R, E>,
	answering: Answering<A, R, E, Rq>,
): Layer.Layer<AskService<N>, never, Rq>;
// The function a scope takes to answer an ask, of a runtime that has its service.
export declare const answererOf: (
	// biome-ignore lint/suspicious/noExplicitAny: a runtime of any services
	runtime: ManagedRuntime.ManagedRuntime<any, any>,
	ask: AnyAsk,
) => AskHandler<unknown, Promise<unknown>>;
// The asks the specs know that are answered by a service.
export declare const askedBy: (specs: readonly (object | readonly object[])[]) => AnyAsk[];
// The services the specs need: those of the asks their declarations use.
export type RequirementsOf<Specs> = Specs extends readonly (infer S)[]
	? S extends Requiring<infer R>
		? Exclude<R, undefined>
		: never
	: never;
// What `app` takes here: `porcelain/app`'s, and the layer that provides what the specs need.
// Left out, when they need nothing.
export type ServedAppOptions<R extends AnyInstance, Specs extends readonly object[]> = Omit<
	AppOptions<R>,
	"specs"
> & {
	specs?: Specs;
} & ([RequirementsOf<Specs>] extends [never]
		? { layer?: Layer.Layer<never, unknown, never> }
		: { layer: Layer.Layer<RequirementsOf<Specs>, unknown, never> });
// `porcelain/app`, given a `layer`: each ask the specs know that a service answers is
// answered by running that service. It gives what `porcelain/app` gives and the `runtime`, and
// its `stop()` disposes the runtime besides.
export declare const app: <R extends AnyInstance, const Specs extends readonly object[] = []>(
	options: ServedAppOptions<R, Specs>,
) => Omit<App<R>, "stop"> & {
	// biome-ignore lint/suspicious/noExplicitAny: a runtime of the layer's services
	runtime: ManagedRuntime.ManagedRuntime<any, any>;
	stop: () => Promise<void>;
};
