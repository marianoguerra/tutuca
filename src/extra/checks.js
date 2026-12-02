import { isComponent } from "../component.js";
import { EntryStep, FieldStep, IndexStep, KeyStep, Path } from "../path.js";
import { infoOf } from "../record.js";
import { brokenInvariants, watch } from "./component.js";

// Something that doesn't hold: where the component is, its spec's name, and what is wrong.
// `reason` is "invalid" or "undeclared" for a field, "foreign-write" for a field a handler of
// another component changed, "invariant:<name>" for the component (`field` is null), a
// `ContractError`'s code for a message that broke its contract (`error` is that error), and
// "expects" for a message made expecting another shape than its receiver takes (`error` says
// the two).
export class Issue {
	constructor(path, component, field, reason, error = null) {
		this.path = path;
		this.component = component;
		this.field = field;
		this.reason = reason;
		this.error = error;
	}
	toString() {
		const where = this.field === null ? `${this.path}` : `${this.path} ${this.field}`;
		return `${this.component} at ${where}: ${this.reason}`;
	}
}

// An object written as one, as `schema`'s isPlainObject says: what a Date, a Map or an
// instance of a class holds isn't gone into.
const isPlainObject = (value) =>
	value !== null &&
	typeof value === "object" &&
	[Object.prototype, null].includes(Object.getPrototypeOf(value));

const collect = (value, prev, path, checking, issues) => {
	if (value === prev || value === null || typeof value !== "object") return;
	if (!isComponent(value)) {
		// Plain data: the components it holds are further in.
		if (!Array.isArray(value) && !isPlainObject(value)) return;
		for (const [key, item] of Array.isArray(value) ? value.entries() : Object.entries(value))
			collect(item, prev?.[key], path.append(new EntryStep(key)), checking, issues);
		return;
	}
	const { name, fields } = infoOf(value).spec;
	if (checking.fields)
		for (const field of Object.keys(value))
			if (!Object.hasOwn(fields, field)) issues.push(new Issue(path, name, field, "undeclared"));
	// A field held as it was is skipped only when the same spec held it: with none before, a
	// field that is missing is checked too, and another spec may not take what the last one did.
	const sameSpec = isComponent(prev) && infoOf(prev).spec === infoOf(value).spec;
	for (const [field, type] of Object.entries(fields)) {
		const held = value[field];
		const heldBefore = isComponent(prev) ? prev[field] : undefined;
		if (checking.fields && (!sameSpec || held !== heldBefore) && !type.is(held))
			issues.push(new Issue(path, name, field, "invalid"));
		if (held === heldBefore || held === null || typeof held !== "object") continue;
		if (isComponent(held))
			collect(held, heldBefore, path.append(new FieldStep(field)), checking, issues);
		else if (Array.isArray(held))
			for (const [index, item] of held.entries())
				collect(
					item,
					heldBefore?.[index],
					path.append(new IndexStep(field, index)),
					checking,
					issues,
				);
		else if (isPlainObject(held))
			for (const [key, item] of Object.entries(held))
				collect(item, heldBefore?.[key], path.append(new KeyStep(field, key)), checking, issues);
	}
	if (checking.invariants)
		for (const invariantName of brokenInvariants(value))
			issues.push(new Issue(path, name, null, `invariant:${invariantName}`));
};

// What doesn't hold in a tree: fields that aren't valid for their type or that the spec
// doesn't have, and invariants. What is shared with `prev` is skipped, so after a change only
// what it changed is looked at.
export const findInvalid = (root, prev = undefined, { fields = true, invariants = true } = {}) => {
	const issues = [];
	collect(root, prev, new Path(), { fields, invariants }, issues);
	return issues;
};

const idOf = (component) => infoOf(component).id;

// Every object in a value, itself among them.
const objectsIn = (value, found = []) => {
	if (value === null || typeof value !== "object" || found.includes(value)) return found;
	found.push(value);
	for (const held of Object.values(value)) objectsIn(held, found);
	return found;
};

const isObject = (value) => value !== null && typeof value === "object";
const entryStep = (key) => new EntryStep(key);

// Whether plain data changed from `before` to `after`, other than inside the components it
// holds: those are looked at as they are met, each at its own path. `stepFor` says the step to
// what it holds under a key: an entry's, unless it is a field of a component.
const dataChanged = (before, after, path, applied, writes, stepFor = entryStep) => {
	if (before === after) return false;
	if (isComponent(after)) {
		// Another component there: whoever holds it put it there.
		if (!isComponent(before) || idOf(before) !== idOf(after)) return true;
		collectWrites(before, after, path, applied, writes);
		return false;
	}
	if (!isObject(before) || !isObject(after)) return true;
	if (Array.isArray(before) !== Array.isArray(after)) return true;
	let changed = false;
	for (const key of Object.keys({ ...before, ...after })) {
		const step = stepFor(Array.isArray(after) ? Number(key) : key);
		if (dataChanged(before[key], after[key], path.append(step), applied, writes)) changed = true;
	}
	return changed;
};

// Whether a field of a component changed, other than inside the components it holds: what an
// array or a record in a field holds is at the field's own steps.
const fieldChanged = (before, after, path, field, applied, writes) => {
	const [held, heldAfter] = [before[field], after[field]];
	if (isComponent(heldAfter) || !isObject(held) || !isObject(heldAfter))
		return dataChanged(held, heldAfter, path.append(new FieldStep(field)), applied, writes);
	const stepFor = (key) =>
		typeof key === "number" ? new IndexStep(field, key) : new KeyStep(field, key);
	return dataChanged(held, heldAfter, path, applied, writes, stepFor);
};

// A component that is the same one before and after: each of its fields that changed is a
// write, unless a message was applied to it.
const collectWrites = (before, after, path, applied, writes) => {
	const isOwn = applied.includes(idOf(after));
	for (const field of Object.keys(infoOf(after).spec.fields))
		if (fieldChanged(before, after, path, field, applied, writes) && !isOwn)
			writes.push({
				component: after,
				issue: new Issue(path, infoOf(after).specName, field, "foreign-write"),
			});
};

// The fields of other components a handler changed: `path` is where the component it handled
// for is, `prev` and `next` the root before and after, and `applied` the ids of the components
// a pure message was applied to meanwhile. A component's fields are its own handlers' to
// change, and its pure messages', applied by whoever holds it; a component above changes what
// it holds by putting another in its place, or by applying a message to it.
// - A component put, taken out or replaced changes the field that holds it: its holder's.
// - One that is the same (by id) and changed with nothing applied to it was written.
// - One that was already in `prev` as it is now (what an undo puts back) was put, not written.
export const findForeignWrites = (prev, next, path, applied = []) => {
	const [before, after] = [path.getIn(prev), path.getIn(next)];
	if (!isComponent(before) || !isComponent(after) || before === after) return [];
	const writes = [];
	for (const field of Object.keys(infoOf(after).spec.fields))
		fieldChanged(before, after, path, field, applied, writes);
	if (writes.length === 0) return [];
	const there = objectsIn(before);
	return writes.filter(({ component }) => !there.includes(component)).map(({ issue }) => issue);
};

// A host's root and its messages, checked as it runs: every `Issue` is given to `on.issue`.
// Fields are checked at each change. Invariants wait for the end of the turn: a message may
// leave one broken for the messages it caused to mend. And a delivered message that broke its
// `Contract` isn't thrown, as it is with no one checking: it is an issue. And what a handler of
// one of `extra/component`'s kinds changed in a component that isn't its own is one too.
export class Checks {
	constructor(host, { on = {} } = {}) {
		this.host = host;
		this.issue = on.issue ?? (() => {});
		this.settled = undefined; // The root at the end of the last turn; none yet.
		// What the last handler did: where, the root it gave, and the ids of the components it
		// applied a message to.
		this.handled = null;
		this.detachers = [
			watch(host, {
				handled: (path, _before, after, applied) => {
					this.handled = { path, after, applied };
				},
				broken: (error, path) =>
					this.report([new Issue(path, error.component, null, error.code, error)]),
				// A message whose sender expected another shape than its receiver takes: it ran, its
				// args being valid for both, and the two sides don't agree.
				mismatch: (path, messageName, expected, taken) => {
					const component = infoOf(path.getIn(host.root))?.specName ?? null;
					const error = new Error(
						`${messageName} was made expecting ${expected}, and it takes ${taken}`,
					);
					this.report([new Issue(path, component, null, "expects", error)]);
				},
			}),
			host.state.before((next, prev) => {
				this.report(findInvalid(next, prev, { invariants: false }));
				this.report(this.foreignWrites(next, prev));
			}),
			host.afterTurn((root) => this.settle(root)),
		];
		this.report(findInvalid(host.root, undefined, { invariants: false }));
		this.settle(host.root);
	}
	settle(root) {
		this.report(findInvalid(root, this.settled, { fields: false }));
		this.settled = root;
	}
	// The foreign writes of the change that gives `next`, when a handler made it.
	foreignWrites(next, prev) {
		const { handled } = this;
		this.handled = null;
		if (handled === null || handled.after !== next) return [];
		return findForeignWrites(prev, next, handled.path, handled.applied);
	}
	report(issues) {
		for (const issue of issues) this.issue(issue);
	}
	detach() {
		for (const detach of this.detachers) detach();
		this.detachers = [];
	}
}
