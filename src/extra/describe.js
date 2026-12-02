// What a spec says, with no state: everything it says of itself, read in one place, by
// whoever shows it, checks it or makes values for it.
import { signatureOf } from "./schema.js";

const typeSaid = (type) => (type === null || type === undefined ? "?" : signatureOf(type));

// Text that is the same for two specs that hold the same and take the same: the name, the type
// of each field, and the type of the args of each message, by their signatures. What a spec
// does with them isn't part of it, nor what is said about it.
const shapeOf = (spec) => {
	const fields = Object.entries(spec.fields)
		.map(([name, type]) => `${name}:${typeSaid(type)}`)
		.sort();
	const messages = Object.keys(spec.on)
		.map((name) => `${name}:${typeSaid(spec.messages?.[name])}`)
		.sort();
	return `${spec.name}{${fields.join(",")}}(${messages.join(",")})`;
};

// A short text of a longer one, the same for the same text: FNV-1a, in hex.
const hashOf = (text) => {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i += 1) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(16).padStart(8, "0");
};

// What says whether two versions of a component hold and take the same: the same for two
// specs of the same name, fields and messages, whatever else differs. It is what stored data
// can be kept with, to know later whether it was written by a component of this shape.
export const fingerprintOf = (spec) => hashOf(shapeOf(spec));

// What a spec says, with no state:
// - `name`, and `annotations`: what is said about it;
// - `model`: the type of each field;
// - `messages`: each `{ name, pure, replace, args, emits }`: which can be applied, which put
//   another component in its place, the type of its args and what it may send;
// - `notifies`: every name it says it notifies with and every one its handlers say they may,
//   and `notifyTypes`: the type of the args of each it says;
// - `queries`: each `{ name, args, returns }`;
// - `uses`: each `{ key, kind, name, optional, ... }`, with what it expects (`extra/uses`);
// - `invariants`: their names; `implements`: what it says it implements;
// - `fingerprint`: `fingerprintOf(spec)`.
// A type nobody said is null, and a list nobody said anything for is empty. It takes
// `component`'s spec too, which says less.
export const describe = (spec) => ({
	name: spec.name,
	annotations: spec.annotations ?? {},
	implements: spec.implements ?? [],
	model: { ...spec.fields },
	messages: Object.entries(spec.on).map(([messageName, handler]) => ({
		name: messageName,
		pure: typeof handler.applyTo === "function",
		replace: handler.isReplace === true,
		args: spec.messages?.[messageName] ?? null,
		emits: handler.emits ?? null,
	})),
	notifies: [
		...new Set([
			...Object.keys(spec.notifies ?? {}),
			...[
				...Object.values(spec.on),
				...Object.values(spec.answers ?? {}).flatMap((byOutcome) => Object.values(byOutcome)),
			].flatMap((handler) => handler.mayEmit?.("notify") ?? []),
		]),
	],
	notifyTypes: { ...(spec.notifies ?? {}) },
	queries: Object.keys(spec.queries).map((queryName) => ({
		name: queryName,
		args: spec.queryTypes?.[queryName]?.args ?? null,
		returns: spec.queryTypes?.[queryName]?.returns ?? null,
	})),
	uses: Object.entries(spec.uses ?? {}).map(([key, use]) => use.said(key)),
	invariants: Object.keys(spec.invariants ?? {}),
	fingerprint: fingerprintOf(spec),
});
