import { Type as CoreType, isPlainObject } from "../schema.js";

// What make throws when nothing valid can be made: a value that has to be given, not a bug.
export class NoDefaultError extends Error {}

// What narrows a type: a test a valid value also passes, said as data. It has a name (`id`)
// and what it was made with (`args`), so two checks that say the same are the same to whoever
// compares types. It is only given values of its type's kind.
export class Check {
	constructor(args = []) {
		this.args = args;
	}
	get id() {
		throw new Error(`${this.constructor.name} doesn't say its id`);
	}
	test(_value) {
		throw new Error(`${this.constructor.name} doesn't say which values pass`);
	}
	// Values a default may be pulled to, to pass: a number of 1 or more may start at 1.
	suggests() {
		return [];
	}
	signature() {
		if (this.args.length === 0) return this.id;
		return `${this.id}(${this.args.map((arg) => JSON.stringify(arg)).join(",")})`;
	}
}

// Of a string or an array: how long it is at least.
export class MinLength extends Check {
	constructor(length) {
		super([length]);
	}
	get id() {
		return "minLength";
	}
	test(value) {
		return value.length >= this.args[0];
	}
}

export class MaxLength extends Check {
	constructor(length) {
		super([length]);
	}
	get id() {
		return "maxLength";
	}
	test(value) {
		return value.length <= this.args[0];
	}
}

// Of a record: how many keys it has at least.
export class MinProperties extends Check {
	constructor(length) {
		super([length]);
	}
	get id() {
		return "minProperties";
	}
	test(value) {
		return Object.keys(value).length >= this.args[0];
	}
}

export class MaxProperties extends Check {
	constructor(length) {
		super([length]);
	}
	get id() {
		return "maxProperties";
	}
	test(value) {
		return Object.keys(value).length <= this.args[0];
	}
}

export class Pattern extends Check {
	constructor(pattern) {
		// Not global or sticky: a pattern that remembers where it matched last answers differently each time.
		super([new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ""))]);
	}
	get id() {
		return "pattern";
	}
	test(value) {
		return this.args[0].test(value);
	}
	signature() {
		return `pattern(${this.args[0]})`;
	}
}

// A number that isn't NaN or an infinity.
export class Finite extends Check {
	get id() {
		return "finite";
	}
	test(value) {
		return Number.isFinite(value);
	}
}

// A whole number.
export class Int extends Check {
	get id() {
		return "int";
	}
	test(value) {
		return Number.isInteger(value);
	}
}

export class GreaterThan extends Check {
	constructor(minimum) {
		super([minimum]);
	}
	get id() {
		return "greaterThan";
	}
	test(value) {
		return value > this.args[0];
	}
	suggests() {
		return [Math.floor(this.args[0]) + 1];
	}
}

export class GreaterThanOrEqualTo extends Check {
	constructor(minimum) {
		super([minimum]);
	}
	get id() {
		return "greaterThanOrEqualTo";
	}
	test(value) {
		return value >= this.args[0];
	}
	suggests() {
		return [this.args[0]];
	}
}

export class LessThan extends Check {
	constructor(maximum) {
		super([maximum]);
	}
	get id() {
		return "lessThan";
	}
	test(value) {
		return value < this.args[0];
	}
	suggests() {
		return [Math.ceil(this.args[0]) - 1];
	}
}

export class LessThanOrEqualTo extends Check {
	constructor(maximum) {
		super([maximum]);
	}
	get id() {
		return "lessThanOrEqualTo";
	}
	test(value) {
		return value <= this.args[0];
	}
	suggests() {
		return [this.args[0]];
	}
}

// Within two bounds, both included.
export class Between extends Check {
	constructor({ minimum, maximum }) {
		super([{ minimum, maximum }]);
	}
	get id() {
		return "between";
	}
	test(value) {
		return value >= this.args[0].minimum && value <= this.args[0].maximum;
	}
	suggests() {
		return [this.args[0].minimum, this.args[0].maximum];
	}
}

// A filter with no identifier is told from another by which function it is: each gets a
// number the first time.
let nextFilterNumber = 1;
const filterNumbers = new WeakMap();
const numberOf = (test) => {
	if (!filterNumbers.has(test)) filterNumbers.set(test, nextFilterNumber++);
	return filterNumbers.get(test);
};

// A check of one's own: a function of a value. A value passes when it gives true or nothing,
// and doesn't when it gives false or says what is wrong in words. With an `identifier` it is
// the same check wherever it is written; with none, only where it is the same function.
export class Filter extends Check {
	constructor(predicate, { identifier = null } = {}) {
		if (typeof predicate !== "function") throw new TypeError("A Filter is a function of a value");
		super([]);
		this.predicate = predicate;
		this.identifier = identifier;
	}
	get id() {
		return this.identifier ?? `filter#${numberOf(this.predicate)}`;
	}
	test(value) {
		const said = this.predicate(value);
		return said === true || said === undefined;
	}
}

// A type's kind with what narrows it: `Number{int,greaterThanOrEqualTo(0)}`. What it is
// annotated with isn't part of it.
const said = (kind, checks) =>
	checks.length === 0 ? kind : `${kind}{${checks.map((check) => check.signature()).join(",")}}`;

// Text that is the same for two types when they are valid for the same values: what an
// interface compares. A type says its own with `signature()`; schema's are said here.
export const signatureOf = (type) => {
	const own = type.signature;
	if (typeof own === "function") return own.call(type);
	// A type that holds one type (schema's Array and Record), or is of a spec (component's).
	if (type.of !== undefined) return `${type.kind}(${signatureOf(type.of)})`;
	return type.spec === undefined ? type.kind : `${type.kind}(${type.spec.name})`;
};

// Every type takes checks, which narrow it, and annotations, which say things about it:
// `default` (what it starts with instead of its own), `title`, `description`, `examples`.
export class Type extends CoreType {
	constructor({ checks = [], annotations = {}, ...unknown } = {}) {
		super();
		const names = Object.keys(unknown);
		if (names.length > 0)
			throw new TypeError(`${this.constructor.name} takes no ${names.join(", ")}`);
		this.checks = this.checked(checks);
		this.annotations = Object.freeze({ ...annotations });
	}
	// The same type with something of it said anew: a type isn't changed once made.
	with(changes) {
		return Object.assign(Object.create(Object.getPrototypeOf(this)), this, changes);
	}
	// The checks it is given, each of which is a `Check`.
	checked(checks) {
		for (const check of checks)
			if (!(check instanceof Check))
				throw new TypeError(`${this.constructor.name}: a check is a Check, not a ${typeof check}`);
		return checks;
	}
	// The same type, narrowed by more checks.
	check(...checks) {
		return this.with({ checks: [...this.checks, ...this.checked(checks)] });
	}
	// The same type, with more said about it.
	annotate(annotations) {
		return this.with({ annotations: Object.freeze({ ...this.annotations, ...annotations }) });
	}
	// Whether the value is of the type's kind.
	accepts(_value) {
		throw new Error(`${this.constructor.name} doesn't say which values are valid`);
	}
	// What the type starts with when it is annotated with no default.
	ownDefault(_scope = null) {
		throw new NoDefaultError(`${this.constructor.name} has no default`);
	}
	// Its kind, with what it is of: its signature before what narrows it.
	kindSaid() {
		return this.kind;
	}
	// What `signatureOf` gives for it: its kind and what narrows it.
	signature() {
		return said(this.kindSaid(), this.checks);
	}
	is(value) {
		return (
			value !== undefined && this.accepts(value) && this.checks.every((check) => check.test(value))
		);
	}
	makeDefault(scope = null) {
		const given = this.annotations.default;
		return given === undefined ? this.ownDefault(scope) : given;
	}
	// A default the checks refuse, like [] for a MinLength of 1, makes the value required.
	make(value, scope = null) {
		if (this.is(value)) return value;
		const made = this.makeDefault(scope);
		if (!this.is(made))
			throw new NoDefaultError(`${this.constructor.name} has no valid default: give it a value`);
		return made;
	}
}

export class AnyType extends Type {
	get kind() {
		return "Any";
	}
	accepts(_value) {
		return true;
	}
	ownDefault() {
		return null;
	}
}

export class StringType extends Type {
	get kind() {
		return "String";
	}
	accepts(value) {
		return typeof value === "string";
	}
	ownDefault() {
		return "";
	}
}

export class NumberType extends Type {
	get kind() {
		return "Number";
	}
	accepts(value) {
		return typeof value === "number";
	}
	// Zero, or the first value its checks suggest that passes them all: a number of 1 or more
	// starts at 1.
	ownDefault() {
		const passes = (value) => this.checks.every((check) => check.test(value));
		const candidates = [0, ...this.checks.flatMap((check) => check.suggests())];
		return candidates.find(passes) ?? 0;
	}
}

export class BooleanType extends Type {
	get kind() {
		return "Boolean";
	}
	accepts(value) {
		return typeof value === "boolean";
	}
	ownDefault() {
		return false;
	}
}

// One of the values it is given.
export class LiteralsType extends Type {
	constructor(literals, options = {}) {
		super(options);
		if (literals.length === 0) throw new TypeError("A LiteralsType needs the values it takes");
		this.literals = literals;
	}
	get kind() {
		return "Literals";
	}
	kindSaid() {
		return `Literals(${JSON.stringify(this.literals)})`;
	}
	accepts(value) {
		return this.literals.includes(value);
	}
	ownDefault() {
		return this.literals[0];
	}
}

// Null, or a value of another type: being absent is a type, not something every type allows.
export class NullOrType extends Type {
	constructor(of, options = {}) {
		super(options);
		this.of = of;
	}
	get kind() {
		return "NullOr";
	}
	kindSaid() {
		return `NullOr(${signatureOf(this.of)})`;
	}
	accepts(value) {
		return value === null || this.of.is(value);
	}
	ownDefault() {
		return null;
	}
}

// A value of any of several types.
export class UnionType extends Type {
	constructor(members, options = {}) {
		super(options);
		if (members.length === 0) throw new TypeError("A UnionType needs the types it is one of");
		this.members = members;
	}
	get kind() {
		return "Union";
	}
	kindSaid() {
		return `Union(${this.members.map(signatureOf).join("|")})`;
	}
	accepts(value) {
		return this.members.some((type) => type.is(value));
	}
	ownDefault(scope = null) {
		return this.members[0].make(undefined, scope);
	}
}

export class ArrayType extends Type {
	constructor(of, options = {}) {
		super(options);
		this.of = of;
	}
	get kind() {
		return "Array";
	}
	kindSaid() {
		return `Array(${signatureOf(this.of)})`;
	}
	accepts(value) {
		return Array.isArray(value) && value.every((item) => this.of.is(item));
	}
	ownDefault() {
		return [];
	}
}

// A plain object with any keys, each holding a value of one type.
export class RecordType extends Type {
	constructor(of, options = {}) {
		super(options);
		this.of = of;
	}
	get kind() {
		return "Record";
	}
	kindSaid() {
		return `Record(${signatureOf(this.of)})`;
	}
	accepts(value) {
		return isPlainObject(value) && Object.values(value).every((item) => this.of.is(item));
	}
	ownDefault() {
		return {};
	}
}

// A plain object with exactly the keys it names, each of its type.
export class StructType extends Type {
	constructor(fields, options = {}) {
		super(options);
		this.fields = fields;
	}
	get kind() {
		return "Struct";
	}
	kindSaid() {
		const fields = Object.entries(this.fields).map(
			([name, type]) => `${name}:${signatureOf(type)}`,
		);
		return `Struct(${fields.join(",")})`;
	}
	accepts(value) {
		if (!isPlainObject(value)) return false;
		const names = Object.keys(this.fields);
		if (Object.keys(value).length !== names.length) return false;
		return names.every((name) => Object.hasOwn(value, name) && this.fields[name].is(value[name]));
	}
	// Each field is made as a field of a record is, so a field with no valid default has none here.
	ownDefault(scope = null) {
		const value = {};
		for (const [name, type] of Object.entries(this.fields))
			value[name] = type.make(undefined, scope);
		return value;
	}
}
