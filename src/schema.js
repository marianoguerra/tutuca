export class Type {
	// Which kind of type it is, in a word: what whoever reads a type tells it by. One that
	// doesn't say is of a kind of its own, named as its class is.
	get kind() {
		return this.constructor.name;
	}
	is(_value) {
		throw new Error(`${this.constructor.name} doesn't say which values are valid`);
	}
	makeDefault(_scope = null) {
		throw new Error(`${this.constructor.name} has no default`);
	}
	make(value, scope = null) {
		return this.is(value) ? value : this.makeDefault(scope);
	}
}

export class StringType extends Type {
	get kind() {
		return "String";
	}
	is(value) {
		return typeof value === "string";
	}
	makeDefault() {
		return "";
	}
}

export class NumberType extends Type {
	get kind() {
		return "Number";
	}
	is(value) {
		return typeof value === "number";
	}
	makeDefault() {
		return 0;
	}
}

export class BooleanType extends Type {
	get kind() {
		return "Boolean";
	}
	is(value) {
		return typeof value === "boolean";
	}
	makeDefault() {
		return false;
	}
}

export class ArrayType extends Type {
	constructor(of) {
		super();
		this.of = of;
	}
	get kind() {
		return "Array";
	}
	is(value) {
		return Array.isArray(value) && value.every((item) => this.of.is(item));
	}
	makeDefault() {
		return [];
	}
}

// An object written as one, `{ ... }` (or made with Object.create(null)): not an array, not
// an instance of a class, and not a Date or a Map.
export const isPlainObject = (value) =>
	value !== null &&
	typeof value === "object" &&
	[Object.prototype, null].includes(Object.getPrototypeOf(value));

// A plain object with any keys, each holding a value of one type.
export class RecordType extends Type {
	constructor(of) {
		super();
		this.of = of;
	}
	get kind() {
		return "Record";
	}
	is(value) {
		return isPlainObject(value) && Object.values(value).every((item) => this.of.is(item));
	}
	makeDefault() {
		return {};
	}
}
