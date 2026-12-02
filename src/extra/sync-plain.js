// A tree of components as plain data, each component with a ref, and back.
import { infoOf, isRecord, update } from "../record.js";
import { applyOps, DeleteOp, isObject, OpConflictError, setOwn, valueAt } from "./sync-ops.js";

// From the one that goes furthest: to everyone, kept on this device, kept nowhere.
const LEVELS = ["shared", "local", "none"];

// Under this key a field's type says how far the field goes: `Schema.String.annotate({
// "tutuca/sync": "local" })`. It is a key of the type's annotations, so a type of
// `extra/schema` says it, and so does an Effect schema, the same way.
export const SYNC = "tutuca/sync";

// How far each field goes. A field says it where it is declared, as an annotation of its type
// (`SYNC`); `set` says it apart, for a spec whose types say nothing or for an app that keeps a
// component otherwise, and is over what the type says.
export class Levels {
	constructor() {
		this.bySpec = new Map();
	}
	set(spec, fields) {
		for (const [field, level] of Object.entries(fields)) {
			if (!Object.hasOwn(spec.fields, field)) throw new Error(`${spec.name} has no field ${field}`);
			if (!LEVELS.includes(level)) throw new Error(`${spec.name}.${field}: no level ${level}`);
		}
		this.bySpec.set(spec, fields);
		return this;
	}
	of(spec, field) {
		const fields = this.bySpec.get(spec) ?? {};
		if (Object.hasOwn(fields, field)) return fields[field];
		const said = Object.hasOwn(spec.fields, field)
			? spec.fields[field].annotations?.[SYNC]
			: undefined;
		if (said === undefined) return "shared";
		if (!LEVELS.includes(said)) throw new Error(`${spec.name}.${field}: no level ${said}`);
		return said;
	}
	syncsAt(spec, field, level) {
		return LEVELS.indexOf(this.of(spec, field)) <= LEVELS.indexOf(level);
	}
}

const isPlainObject = (value) =>
	isObject(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const refOf = (plain) => (isObject(plain) && Object.hasOwn(plain, "$") ? plain.$ : undefined);

// The type of what is at key in a value of type: an item of a list or a map, a field of a
// struct, the same through a NullOr; null for any other type.
export const typeAt = (type, key) => {
	if (type?.kind === "NullOr") return typeAt(type.of, key);
	if (type?.kind === "Array" || type?.kind === "Record") return type.of;
	if (type?.kind === "Struct") return Object.hasOwn(type.fields, key) ? type.fields[key] : null;
	return null;
};
// What is at path in a root of components, read through their fields, the type it has there,
// as the fields of the components on the way say, and the scope of the last component on the
// way, where what its type makes is made (null when there is none): { value, type, scope }.
export const typedAt = (root, path) => {
	let value = root;
	let type = null;
	let scope = null;
	for (const key of path) {
		if (isRecord(value)) {
			const info = infoOf(value);
			type = Object.hasOwn(info.spec.fields, key) ? info.spec.fields[key] : null;
			scope = info.scope;
		} else type = typeAt(type, key);
		value = value?.[key];
	}
	return { value, type, scope };
};

export const hydrate = (plain, scope) => {
	if (Array.isArray(plain)) return plain.map((item) => hydrate(item, scope));
	if (!isObject(plain)) return plain;
	const values = {};
	for (const [key, value] of Object.entries(plain))
		if (key !== "$" || typeof plain.$ !== "string") setOwn(values, key, hydrate(value, scope));
	return typeof plain.$ === "string" ? scope.remakeRef(plain.$, values) : values;
};

export const overlay = (base, over) => {
	if (Array.isArray(base) && Array.isArray(over)) {
		if (base.length !== over.length) return over;
		if (base.some((item, i) => refOf(item) !== refOf(over[i]))) return over;
		return over.map((item, i) => overlay(base[i], item));
	}
	if (!isObject(base) || !isObject(over) || refOf(base) !== refOf(over)) return over;
	const out = {};
	for (const [key, value] of Object.entries(over))
		setOwn(out, key, Object.hasOwn(base, key) ? overlay(base[key], value) : value);
	// What a component has only in base is a field over's level doesn't see; a map's is a key removed.
	if (refOf(over) !== undefined)
		for (const [key, value] of Object.entries(base))
			if (!Object.hasOwn(over, key)) setOwn(out, key, value);
	return out;
};

export class Plain {
	constructor(level = "shared", levels = new Levels()) {
		if (!LEVELS.includes(level)) throw new Error(`No level ${level}`);
		this.level = level;
		this.levels = levels;
	}
	fieldsOf(spec) {
		return Object.keys(spec.fields).filter((field) => this.levels.syncsAt(spec, field, this.level));
	}
	project(value, path = []) {
		const no = (why) =>
			new TypeError(`${path.join("/") || "The root"} ${why}: it can't be written down`);
		if (value === null || typeof value === "string" || typeof value === "boolean") return value;
		if (typeof value === "number") {
			if (!Number.isFinite(value)) throw no(`is ${value}`);
			return value;
		}
		if (Array.isArray(value)) return value.map((item, i) => this.project(item, [...path, i]));
		if (isRecord(value)) {
			const { spec, scope } = infoOf(value);
			const ref = scope?.refFor?.(spec) ?? null;
			if (ref === null) throw no(`is a ${spec.name} made in no scope that finds it`);
			const plain = { $: ref };
			for (const field of this.fieldsOf(spec))
				plain[field] = this.project(value[field], [...path, field]);
			return plain;
		}
		if (!isPlainObject(value))
			throw no(`is ${value === undefined ? "undefined" : "no plain data"}`);
		if (Object.hasOwn(value, "$")) throw no("has the key $, which says a component's ref");
		const plain = {};
		for (const [key, item] of Object.entries(value))
			setOwn(plain, key, this.project(item, [...path, key]));
		return plain;
	}
	// What an op's value is once in the tree: made into components, and into what its field holds.
	adopt(value, path, root, scope) {
		const made = hydrate(value, scope);
		if (path.length === 0) {
			if (!isRecord(made)) throw new OpConflictError("The root is a component");
			return made;
		}
		// What a field holds, or what is in what it holds: made as its type says, in the scope
		// of the component it is in.
		const { type, scope: at } = typedAt(root, path);
		if (type === null) return made;
		return type.make(made, at ?? scope);
	}
	// Each component on an op's path is gone into by a field this level sees.
	checkPath(root, op) {
		let value = root;
		for (const key of op.path) {
			if (isRecord(value)) {
				const { spec } = infoOf(value);
				if (!this.fieldsOf(spec).includes(key))
					throw new OpConflictError(`${op}: ${spec.name} has no field ${String(key)}`);
			}
			value = valueAt(value, [key]);
		}
	}
	// The root with the ops applied. report is for a plain that makes what comes fit
	// (extra/sync-versions), which tells it what that did: this one takes the ops as they are,
	// and tells it nothing.
	applyTo(root, ops, scope, _report = null) {
		const adopt = (value, path, at) => this.adopt(value, path, at, scope);
		let next = root;
		for (const op of ops) {
			this.checkPath(next, op);
			// A field is set, never taken away.
			if (op instanceof DeleteOp && isRecord(valueAt(next, op.parentPath)))
				throw new OpConflictError(`${op}: a component keeps its fields`);
			if (op.path.length === 0) next = applyOps(next, [op], adopt);
			else
				next = update(next, (draft) => {
					applyOps(draft, [op], adopt);
				});
		}
		return next;
	}
}
