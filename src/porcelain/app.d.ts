import type { AnyAsk, Ask } from "../ask.js";
import type { AskHandler } from "../component.js";
import { Host } from "../extra/host.js";
import type { HostOptions } from "../host.js";
import type { AnyInstance } from "../record.js";
import { DomTarget } from "../target/dom.js";
import type { Target } from "../target.js";
export interface AppOptions<R extends AnyInstance> extends HostOptions {
	root: R;
	container: globalThis.Element;
	specs?: readonly object[];
	// Gives the target the views of specs written without them: `target.define(spec, views)`.
	views?: ((target: Target) => void) | null;
	// Who answers each ask, in the scope the root was made in.
	asks?: readonly Answerer[];
	// Whether what didn't change is kept from one display to the next. True unless said.
	cache?: boolean;
}
// Who answers an ask, said to be given to `app`.
export declare class Answerer<A = unknown, R = unknown> {
	ask: AnyAsk;
	handler: AskHandler<A, R>;
	constructor(ask: AnyAsk, handler: AskHandler<A, R>);
}
// The answerer gives what the ask says comes of it, at once or when a promise settles.
export declare const answer: <A, R>(
	ask: Ask<A, R, unknown>,
	handler: AskHandler<A, R | Promise<R>>,
) => Answerer<A, R | Promise<R>>;
// Says, in the scope a root was made in, who answers each ask: what `app` does with `asks`.
// A root made in no scope has nowhere to say it, and it is refused.
// It gives what takes them out of the scope again.
export declare const registerAnswerers: (
	root: unknown,
	answerers: readonly Answerer[],
) => () => void;
// What an app is shown on in a page: a DOM target with its views, that keeps what didn't change.
export declare const pageTarget: (
	container: globalThis.Element,
	options?: {
		specs?: readonly object[];
		views?: ((target: Target) => void) | null;
		cache?: boolean;
	},
) => DomTarget;
// How time passes in a page: calls back in a while, and gives how it is told not to.
export declare const waitWithTimeout: (milliseconds: number, callback: () => void) => () => void;
// What `app` gives: the host, its target, and what stops the one and detaches the other.
export interface App<R extends AnyInstance = AnyInstance> {
	host: Host<R>;
	target: DomTarget;
	stop(): void;
}
// A page's app: a host and a DOM target, joined as every page joins them.
export declare const app: <R extends AnyInstance>(options: AppOptions<R>) => App<R>;
