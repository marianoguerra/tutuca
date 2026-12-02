// What comes from another version of the app, made to fit this one: plain data stored or sent
// by an older or a newer one, ops from a peer that runs one, and the root of the code before an
// edit. A field a component doesn't declare is dropped, a value its type refuses takes the
// type's default, a field the data lacks takes its own, and a component this app doesn't have
// is kept as it came. What was done is said, as a Migration.
import { ComponentSpec } from "../component.js";
import { infoOf, isRecord, update } from "../record.js";
import { StringType as CoreStringType } from "../schema.js";
import { AnyType } from "./schema.js";
import { loadRoot } from "./sync.js";
import {
	applyOps,
	isObject,
	OpConflictError,
	opFromData,
	SetOp,
	setOwn,
	TextOp,
	valueAt,
} from "./sync-ops.js";
import { Plain, typeAt, typedAt } from "./sync-plain.js";

const isPlainComponent = (value) =>
	isObject(value) && Object.hasOwn(value, "$") && typeof value.$ === "string";
// A component as plain data: its ref, and what it holds under its other keys.
const withRef = (ref, data) => {
	const plain = { $: ref };
	for (const [key, item] of Object.entries(data)) setOwn(plain, key, item);
	return plain;
};

// What was done to make something fit: paths of fields the data lacked, now at their default
// (added); values their type refused, { path, before, after } (reset); paths of fields the
// components don't declare, and of ops that had nowhere to go (dropped); components this app
// doesn't have, { path, ref }, kept as they came (unknown).
export class Migration {
	constructor() {
		this.added = [];
		this.reset = [];
		this.dropped = [];
		this.unknown = [];
	}
	get isEmpty() {
		return this.added.length + this.reset.length + this.dropped.length + this.unknown.length === 0;
	}
}

// A component another version of the app has, or a peer defined, and this one doesn't: its
// ref and its fields as they came, so that it is written back as it came and what peers change
// in it still lands. Once its ref is one this app has, it is made the real one.
export const UnknownComponent = new ComponentSpec("UnknownComponent", {
	fields: { ref: new CoreStringType(), data: new AnyType({ annotations: { default: {} } }) },
});
export const isUnknown = (value) => isRecord(value) && infoOf(value).isOf(UnknownComponent);

// The spec a ref names and the scope it is in; null when this app has none of that name.
export const specOfRef = (scope, ref) => {
	try {
		return scope.findRef(ref);
	} catch {
		return null;
	}
};

// One making of plain data into what this app's components take, saying what it did.
export class Fitting {
	constructor(scope, plain, migration = new Migration()) {
		this.scope = scope;
		this.plain = plain;
		this.migration = migration;
	}
	// value as a field of type takes it: its default when it can't be, made in scope, that of
	// the component the field is in.
	field(value, type, path, scope = this.scope) {
		const made = this.value(value, type, path, scope);
		if (type === null || type.is(made)) return made;
		const after = type.make(undefined, scope);
		this.migration.reset.push({ path, before: value, after: this.plain.project(after, path) });
		return after;
	}
	value(value, type, path, scope = this.scope) {
		if (isPlainComponent(value)) return this.component(value, path);
		if (Array.isArray(value))
			return value.map((item, i) => this.field(item, typeAt(type, i), [...path, i], scope));
		if (!isObject(value)) return value;
		const out = {};
		for (const [key, item] of Object.entries(value))
			setOwn(out, key, this.field(item, typeAt(type, key), [...path, key], scope));
		return out;
	}
	// The spec a ref names here and its scope: null when there is none. A subclass may look
	// further than the scope.
	find(ref) {
		return specOfRef(this.scope, ref);
	}
	component(value, path) {
		const found = this.find(value.$);
		const data = {};
		for (const [key, item] of Object.entries(value)) if (key !== "$") setOwn(data, key, item);
		if (found === null) {
			this.migration.unknown.push({ path, ref: value.$ });
			return UnknownComponent.make({ ref: value.$, data: structuredClone(data) });
		}
		const { spec, scope } = found;
		const values = {};
		for (const [key, item] of Object.entries(data)) {
			if (Object.hasOwn(spec.fields, key))
				values[key] = this.field(item, spec.fields[key], [...path, key], scope);
			else this.migration.dropped.push([...path, key]);
		}
		for (const field of this.plain.fieldsOf(spec))
			if (!Object.hasOwn(data, field)) this.migration.added.push([...path, field]);
		return spec.remake(values, scope);
	}
}

// A Plain that makes what comes fit (Fitting), writes an UnknownComponent back as it came, and
// says what it did to the report a Link gives it.
export class FittingPlain extends Plain {
	constructor(level, levels) {
		super(level, levels);
		this.migration = null; // That of the ops being applied.
	}
	project(value, path = []) {
		if (!isUnknown(value)) return super.project(value, path);
		return withRef(value.ref, structuredClone(value.data));
	}
	adopt(value, path, root, scope) {
		const fitting = new Fitting(scope, this, this.migration ?? new Migration());
		const at = path.length === 0 ? { type: null, scope: null } : typedAt(root, path);
		const made = fitting.field(value, at.type, path, at.scope ?? scope);
		if (path.length === 0 && (!isRecord(made) || isUnknown(made)))
			throw new OpConflictError("The root is a component of this app");
		return made;
	}
	applyTo(root, ops, scope, report = null) {
		this.migration = new Migration();
		try {
			let next = root;
			for (const op of ops) next = this.applyOne(next, op, scope);
			if (!this.migration.isEmpty) report?.(this.migration);
			return next;
		} finally {
			this.migration = null;
		}
	}
	applyOne(root, op, scope) {
		let value = root;
		for (let i = 0; i < op.path.length; i++) {
			if (isUnknown(value)) return this.applyIntoUnknown(root, op, i, value, scope);
			if (isRecord(value) && !this.fieldsOf(infoOf(value).spec).includes(op.path[i])) {
				// A field this version doesn't have: it stays where peers that have it keep it.
				this.migration.dropped.push(op.path);
				return root;
			}
			value = valueAt(value, [op.path[i]]);
		}
		const next = super.applyTo(root, [op], scope);
		if (!(op instanceof TextOp)) return next;
		// An edit that leaves a string its type refuses: the type's default.
		const { type, scope: at } = typedAt(next, op.path);
		const text = valueAt(next, op.path);
		if (type === null || type.is(text)) return next;
		const after = type.make(undefined, at ?? scope);
		this.migration.reset.push({ path: op.path, before: text, after });
		return update(next, (draft) => {
			setOwn(valueAt(draft, op.parentPath), op.key, after);
		});
	}
	// An op into what an UnknownComponent at path[0..at) keeps: applied to its data, and the
	// component set again, made the real one if this app now has its ref.
	applyIntoUnknown(root, op, at, unknown, scope) {
		const data = structuredClone(unknown.data);
		try {
			applyOps(data, [opFromData({ ...op.toData(), path: op.path.slice(at) })]);
		} catch (error) {
			if (!(error instanceof OpConflictError)) throw error;
			this.migration.dropped.push(op.path);
			return root;
		}
		const set = new SetOp(op.path.slice(0, at), withRef(unknown.ref, data));
		return this.applyOne(root, set, scope);
	}
}

// The root plain data means to this version of the app: { root, migration }. fitting is what
// makes it fit, for whoever finds components where the scope has none.
export const rebuild = (
	data,
	scope,
	plain = new FittingPlain("none"),
	fitting = new Fitting(scope, plain),
) => {
	if (!isPlainComponent(data)) throw new OpConflictError("The root is a component");
	const root = fitting.field(data, null, []);
	if (isUnknown(root)) throw new OpConflictError(`No component named ${data.$} is the root here`);
	return { root, migration: fitting.migration };
};

// The root of the code before an edit, made with the components after it: the fields it had
// keep their values, what isn't valid any more takes its default.
// fitting is what writes it down (its plain) and makes it again, for whoever does either
// otherwise.
export const carry = (previous, scope, fitting = new Fitting(scope, new FittingPlain("none"))) =>
	rebuild(fitting.plain.project(previous), scope, fitting.plain, fitting);

// loadRoot's root, made to fit (rebuild): onMigrated(migration) is told what that did.
export const loadFitted = (engines, { scope, make, levels, onMigrated = () => {} }) =>
	loadRoot(engines, {
		scope,
		make,
		remake: (stored, level) => {
			const { root, migration } = rebuild(stored, scope, new FittingPlain(level, levels));
			if (!migration.isEmpty) onMigrated(migration);
			return root;
		},
	});
// What a Sync takes as its plain: one that makes what comes fit.
export const fittingPlain = (level, levels) => new FittingPlain(level, levels);
