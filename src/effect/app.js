// A page's app whose asks are answered by Effect services: `porcelain/app`'s, given a `Layer`.
// Who answers an ask is a service the layer provides, a function of the ask's args that gives
// an `Effect` of what comes of it. Tutuca's host, tasks and turns are as they are: to them an
// answerer is still a function of the args that gives a promise.
import { Cause, Effect, Exit, Layer, ManagedRuntime, Option } from "effect";
import { answer as writtenAnswer, app as writtenApp } from "../porcelain/app.js";
import { infoOf } from "../record.js";

// Who answers an ask, as a `Layer` that provides its service. It is given the function that
// answers (`(args) => Effect`), or an `Effect` that gives it, which may read other services:
// they become what the layer needs.
export const answer = (ask, answering) => {
	if (ask?.service === undefined)
		throw new TypeError("answer takes an ask made here, and who answers it");
	return Effect.isEffect(answering)
		? Layer.effect(ask.service, answering)
		: Layer.succeed(ask.service, answering);
};

// What an ask that came out in error gives: the error it failed with, when it failed with
// one, and else what it died of.
const failureOf = (exit) => {
	const failed = Exit.findErrorOption(exit);
	return Option.isSome(failed) ? failed.value : Cause.squash(exit.cause);
};

// The function a scope takes to answer an ask, of a runtime that has its service. The signal
// Tutuca gives whoever answers (aborted when the answer is no longer wanted: the ask was
// given up, or timed out) interrupts the fiber.
export const answererOf =
	(runtime, ask) =>
	(args, { signal }) =>
		runtime
			.runPromiseExit(
				Effect.flatMap(ask.service, (answering) => answering(args)),
				{ signal },
			)
			.then((exit) => {
				if (Exit.isSuccess(exit)) return exit.value;
				throw failureOf(exit);
			});

// The asks the specs know that are answered by a service: those made by this layer's `ask`.
export const askedBy = (specs) => {
	const asks = new Map();
	for (const spec of specs.flat())
		for (const ask of Object.values(spec.asks ?? {}))
			if (ask.service !== undefined) asks.set(ask.name, ask);
	return [...asks.values()];
};

// `porcelain/app`, given a `layer`: a runtime is made of it, and each ask the specs know that
// a service answers is answered, in the scope the root was made in, by running that service
// there. An ask the scope already says who answers, or that `asks` does, is left to them.
// It gives what `porcelain/app` gives and the `runtime`, and its `stop()` disposes the runtime
// besides: what the layer acquired is released.
export const app = ({ layer = Layer.empty, asks = [], specs = [], root, ...rest }) => {
	const runtime = ManagedRuntime.make(layer);
	let made;
	try {
		const scope = infoOf(root)?.scope ?? null;
		const said = new Set(asks.map((answerer) => answerer.ask.name));
		const served = askedBy(specs)
			.filter((ask) => !said.has(ask.name) && (scope?.askHandlerFor(ask) ?? null) === null)
			.map((ask) => writtenAnswer(ask, answererOf(runtime, ask)));
		made = writtenApp({ ...rest, root, specs, asks: [...asks, ...served] });
	} catch (error) {
		// No app to stop: what the layer acquired is released here.
		void runtime.dispose();
		throw error;
	}
	const stop = async () => {
		made.stop();
		await runtime.dispose();
	};
	return { ...made, runtime, stop };
};
