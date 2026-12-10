// A vocabulary: classes that hold only data and each other, each said once (its name and the
// type of each field), so that any of them goes to plain data and back, and to a component
// that shows it and back, with nothing written per class.
import { ComponentScope } from "../component.js";
import { infoOf, isRecord } from "../record.js";
import { AnyComponentType, Change, ComponentSpec } from "./component.js";
import { AnyType, ArrayType, NullOrType, Type } from "./schema.js";
import { hydrate, Plain } from "./sync-plain.js";

// The type of a field that holds something of a class of the vocabulary (or of one that
// extends it).
export class IsAType extends Type {
	constructor(base, options = {}) {
		super(options);
		this.base = base;
	}
	get kind() {
		return "IsA";
	}
	kindSaid() {
		return `IsA(${this.base.name})`;
	}
	accepts(value) {
		return value instanceof this.base;
	}
}

// How fields are said, short: any data, something of a class, a list, or that or null.
export const DATA = new AnyType();
export const isA = (base) => new IsAType(base);
export const listOf = (type) => new ArrayType(type);
export const orNull = (type) => new NullOrType(type);

// A class of the vocabulary: its name, written for it under `$`, the type of each of its fields
// in the order they are written down, and how one is made from its fields when `new` has to be
// called (`make`): by default it is made with the fields as they are, and no constructor runs.
// `inherited` says that what extends the class and has no kind of its own is written as it.
export class Kind {
	constructor(name, cls, fields, { make = null, inherited = false } = {}) {
		// Said, not read from the class: a bundler that minifies renames classes.
		if (typeof name !== "string" || name === "") throw new TypeError("A kind says its name");
		for (const [field, type] of Object.entries(fields))
			if (!(type instanceof Type)) throw new TypeError(`${name}.${field}: its type is a Type`);
		this.name = name;
		this.cls = cls;
		this.fields = fields;
		this.inherited = inherited;
		this.make = make ?? ((values) => Object.assign(Object.create(cls.prototype), values));
	}
}

const isPlain = (value) =>
	value !== null &&
	typeof value === "object" &&
	[Object.prototype, null].includes(Object.getPrototypeOf(value));

// Whether two pieces of plain data say the same.
export const sameData = (a, b) => {
	if (a === b) return true;
	if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
	if (Array.isArray(a) !== Array.isArray(b)) return false;
	const keys = Object.keys(a);
	return (
		keys.length === Object.keys(b).length &&
		keys.every((key) => Object.hasOwn(b, key) && sameData(a[key], b[key]))
	);
};

// A component as plain data, wherever it was made: its spec's ref in its scope (its name, made
// in none) under `$`, and every field.
const recordSaid = (record, say) => {
	const { spec, scope } = infoOf(record);
	const plain = { $: scope?.refFor?.(spec) ?? spec.name };
	for (const field of Object.keys(spec.fields)) plain[field] = say(record[field]);
	return plain;
};

// The type of a field of the component of a kind: a component where the class holds one of
// the vocabulary, and the same type elsewhere.
const fieldOfSpec = (type) => {
	if (type instanceof IsAType) return new AnyComponentType();
	if (type instanceof NullOrType) return new NullOrType(fieldOfSpec(type.of));
	if (type instanceof ArrayType) return new ArrayType(fieldOfSpec(type.of));
	return type;
};

export class Vocabulary {
	constructor(kinds = []) {
		this.kinds = new Map(); // name → Kind
		this.byClass = new Map(); // class → Kind
		this.made = null; // The scope of its components, made when asked for.
		for (const kind of kinds) this.add(kind);
	}
	add(kind) {
		if (this.kinds.has(kind.name)) throw new Error(`The kind ${kind.name} is already said`);
		this.kinds.set(kind.name, kind);
		this.byClass.set(kind.cls, kind);
		this.made = null;
		return this;
	}
	// A vocabulary of these kinds and more.
	with(kinds) {
		return new Vocabulary([...this.kinds.values(), ...kinds]);
	}
	// The kind something is written as: its class's, or that of a class it extends that says
	// so. Null for what isn't of the vocabulary.
	kindOf(value) {
		if (value === null || typeof value !== "object") return null;
		const own = this.byClass.get(value.constructor);
		if (own !== undefined) return own;
		for (const kind of this.kinds.values())
			if (kind.inherited && value instanceof kind.cls) return kind;
		return null;
	}
	// Anything of the vocabulary as plain data: `{ $: "Fires", locator: { $: "ByRole", … }, … }`.
	// Data is itself, a component is written with its ref, and what is neither is refused.
	said(value, path = []) {
		const at = () => path.join(".") || "it";
		if (value === undefined) return null;
		if (value === null || typeof value === "string" || typeof value === "boolean") return value;
		if (typeof value === "number") {
			if (!Number.isFinite(value))
				throw new TypeError(`${at()} is ${value}: it can't be written down`);
			return value;
		}
		if (Array.isArray(value)) return value.map((item, i) => this.said(item, [...path, i]));
		if (isRecord(value)) return recordSaid(value, (held) => this.said(held, path));
		const kind = this.kindOf(value);
		if (kind !== null) {
			const plain = { $: kind.name };
			for (const field of Object.keys(kind.fields))
				plain[field] = this.said(value[field], [...path, field]);
			return plain;
		}
		if (!isPlain(value))
			throw new TypeError(
				`${at()} is a ${value?.constructor?.name ?? typeof value}, which is of no kind: it can't be written down`,
			);
		if (Object.hasOwn(value, "$")) throw new TypeError(`${at()} has the key $, which says a kind`);
		const plain = {};
		for (const [key, item] of Object.entries(value)) plain[key] = this.said(item, [...path, key]);
		return plain;
	}
	// What plain data says, made again. `scope` is where a component that isn't of the
	// vocabulary is made. A kind nobody said, and a field that isn't of its type, are refused.
	read(plain, { scope = null } = {}, path = []) {
		const at = () => path.join(".") || "it";
		if (Array.isArray(plain))
			return plain.map((item, i) => this.read(item, { scope }, [...path, i]));
		if (plain === null || typeof plain !== "object") return plain;
		if (typeof plain.$ !== "string") {
			const values = {};
			for (const [key, item] of Object.entries(plain))
				values[key] = this.read(item, { scope }, [...path, key]);
			return values;
		}
		const kind = this.kinds.get(plain.$) ?? null;
		if (kind === null) {
			if (scope === null) throw new Error(`${at()} is a ${plain.$}, which is no kind`);
			return hydrate(plain, scope);
		}
		const values = {};
		for (const [field, type] of Object.entries(kind.fields)) {
			const value = this.read(plain[field] ?? null, { scope }, [...path, field]);
			if (!type.is(value))
				throw new TypeError(`${at()}: the ${field} of a ${kind.name} isn't what it takes`);
			values[field] = value;
		}
		return kind.make(values);
	}
	// Whether two things of the vocabulary say the same.
	same(a, b) {
		return sameData(this.said(a), this.said(b));
	}
	// The scope of its components: one spec for each kind, of its name, with its fields. Each
	// takes `set`, `{ field, value }`, which is how one is edited.
	get scope() {
		if (this.made !== null) return this.made;
		const scope = new ComponentScope("vocabulary");
		for (const kind of this.kinds.values()) {
			const fields = {};
			for (const [field, type] of Object.entries(kind.fields)) fields[field] = fieldOfSpec(type);
			scope.registerComponent(
				new ComponentSpec(kind.name, {
					fields,
					on: {
						set: new Change((draft, { field, value }) => {
							if (!Object.hasOwn(fields, field)) throw new Error(`A ${kind.name} has no ${field}`);
							draft[field] = value;
						}),
					},
				}),
			);
		}
		this.made = scope;
		return scope;
	}
	// Something of the vocabulary as a component, which shows it and by which it is edited.
	// `scope` is where a component it holds that isn't of the vocabulary is made (the card a
	// message carries), as `read` takes it.
	toComponent(value, { scope = null } = {}) {
		return this.shown(this.said(value), scope);
	}
	shown(plain, scope) {
		if (Array.isArray(plain)) return plain.map((item) => this.shown(item, scope));
		if (plain === null || typeof plain !== "object") return plain;
		if (typeof plain.$ === "string" && !this.kinds.has(plain.$)) {
			if (scope === null) throw new Error(`A ${plain.$} is no kind, and no scope says what it is`);
			return hydrate(plain, scope);
		}
		const values = {};
		for (const [key, item] of Object.entries(plain))
			if (key !== "$" || typeof plain.$ !== "string") values[key] = this.shown(item, scope);
		return typeof plain.$ === "string" ? this.scope.remakeRef(plain.$, values) : values;
	}
	// What such a component says now, as what it is a component of.
	fromComponent(component, { scope = null } = {}) {
		return this.read(new Plain("none").project(component), { scope });
	}
}
