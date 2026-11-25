// What breaks a component's spec, as issues: the ways a call's args and a handled message don't
// fit the message's spec, the invariants an instance breaks, and the fields of a state that
// don't match their types. contract.js throws them for a call; dev mode (dev/checks.js) reports
// them for what a host ran.
import { holdsFileRef } from "./files.js";
import { isComponent, scopeOf, specOf } from "./spec.js";

// Whether fn returns truthy without throwing.
function holds(fn) {
	try {
		return Boolean(fn());
	} catch {
		return false;
	}
}
// The names of the invariants instance breaks; a throwing invariant counts as broken.
export const brokenInvariants = (instance) => {
	const { invariants } = specOf(instance);
	return Object.keys(invariants).filter((name) => !holds(() => invariants[name].call(instance)));
};
// The ways args don't match types: "args" for their count, "arg:<i>" for one's type. The
// first required must be given; those after may be left out (or be undefined).
export const argIssues = (types, args, scope, owner, required = types?.length) => {
	if (types === undefined) return [];
	if (args.length < required || args.length > types.length) return ["args"];
	const issues = [];
	types.forEach((type, i) => {
		if (i >= required && args[i] === undefined) return;
		if (!type.isValid(args[i], scope, owner)) issues.push(`arg:${i}`);
	});
	return issues;
};
// Whether a message's pre and post conditions hold; one it doesn't have holds. A throwing one
// doesn't. info is what the handler's ctx says about the message ({} outside a handler).
export const preHolds = (handler, prev, args, info) =>
	handler.pre === undefined || holds(() => handler.pre.call(prev, prev, args, info));
export const postHolds = (handler, prev, next, args, info) =>
	handler.post === undefined || holds(() => handler.post.call(prev, prev, next, args, info));
// The ways a message to prev can't be run, before it runs: "args", "arg:<i>", "sourceKey" (with
// info from a handler's ctx) and "pre". A handler with any isn't run (tree-binding.js), as apply
// doesn't run a pure message that has them (contract.js).
export const callIssues = (handler, prev, args, info) => {
	const scope = scopeOf(prev);
	const issues = argIssues(handler.args, args, scope, prev, handler.required);
	if (
		handler.sourceKey !== undefined &&
		info.sourceKey !== undefined &&
		!handler.sourceKey.isValid(info.sourceKey, scope, prev)
	) {
		issues.push("sourceKey");
	}
	if (!preHolds(handler, prev, args, info)) issues.push("pre");
	return issues;
};
// The ways a handled message broke its spec: "args", "arg:<i>", "sourceKey", "pre", "post"
// and "emits:<kind>:<name>". prev and next are the component before and after the handler,
// info is { sourceKey, emitted } from the MessageContext it ran in.
export const messageIssues = (handler, prev, next, args, info) => {
	const scope = scopeOf(prev);
	const issues = argIssues(handler.args, args, scope, prev, handler.required);
	const { sourceKey, emitted } = info;
	if (handler.sourceKey !== undefined && !handler.sourceKey.isValid(sourceKey, scope, prev)) {
		issues.push("sourceKey");
	}
	if (!preHolds(handler, prev, args, info)) issues.push("pre");
	if (!postHolds(handler, prev, next, args, info)) issues.push("post");
	if (handler.emits !== undefined) {
		for (const { kind, name } of emitted) {
			if (!handler.emits[kind]?.includes(name)) issues.push(`emits:${kind}:${name}`);
		}
	}
	return issues;
};

// What's invalid in a state: the fields of the components in value that don't match their type, as
// { path, component, field, value, reason }. Broken invariants report the component
// itself with field null and reason "invariant:<name>". Subtrees shared with prev are
// skipped, so after a task only what it changed is walked. check picks what to report.
export const findInvalid = (value, prev, check = { fields: true, invariants: true }) =>
	collectInvalid(value, prev, check, [], []);
const collectInvalid = (value, prev, check, issues, path) => {
	if (value === prev || value === null || typeof value !== "object") return issues;
	const prevAt = (key) => (prev !== null && typeof prev === "object" ? prev[key] : undefined);
	if (!isComponent(value)) {
		for (const key of Object.keys(value)) {
			collectInvalid(value[key], prevAt(key), check, issues, [...path, key]);
		}
		return issues;
	}
	const { name: component, fields } = specOf(value);
	const scope = scopeOf(value);
	const report = (field, reason) =>
		issues.push({ path: [...path, field], component, field, value: value[field], reason });
	for (const field of check.fields ? Object.keys(value) : []) {
		if (!Object.hasOwn(fields, field)) report(field, "undeclared");
	}
	for (const field in fields) {
		// A file's handle is only passed on to an ask (files.js), never kept.
		if (check.fields && holdsFileRef(value[field])) report(field, "holds-file");
		else if (check.fields && !fields[field].isValid(value[field], scope, value))
			report(field, "invalid");
		collectInvalid(value[field], prevAt(field), check, issues, [...path, field]);
	}
	for (const name of check.invariants ? brokenInvariants(value) : []) {
		issues.push({ path, component, field: null, value, reason: `invariant:${name}` });
	}
	return issues;
};
