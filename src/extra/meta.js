import { infoOf } from "../record.js";
import { isPlainObject } from "../schema.js";
import { NoDefaultError, StructType, signatureOf } from "./schema.js";

const deepFreeze = (value) => {
	if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
		Object.freeze(value);
		for (const item of Object.values(value)) deepFreeze(item);
	}
	return value;
};

// A value as it is read: what a struct's keys left out start with is filled in, at any depth.
// A key with no default stays out, and what isn't of the type's kind stays as it is, for
// `problems` to say.
const filled = (type, value) => {
	if (value === null || value === undefined) return value;
	if (type.kind === "NullOr") return filled(type.of, value);
	if (type.kind === "Array" && Array.isArray(value))
		return value.map((item) => filled(type.of, item));
	if (type.kind === "Record" && isPlainObject(value))
		return Object.fromEntries(
			Object.entries(value).map(([key, item]) => [key, filled(type.of, item)]),
		);
	if (type.kind !== "Struct" || !isPlainObject(value)) return value;
	const result = {};
	for (const [key, fieldType] of Object.entries(type.fields)) {
		if (Object.hasOwn(value, key)) result[key] = filled(fieldType, value[key]);
		else
			try {
				result[key] = fieldType.make(undefined);
			} catch (error) {
				if (!(error instanceof NoDefaultError)) throw error;
			}
	}
	for (const key of Object.keys(value)) if (!Object.hasOwn(result, key)) result[key] = value[key];
	return result;
};

const specOf = (specOrComponent) => infoOf(specOrComponent)?.spec ?? specOrComponent;

// What components may say under a key of their `meta`: the key, a URI, and the shape of what
// is said there. The same schema is what a component is checked with and what its host reads
// it with.
export class MetaSchema {
	constructor(uri, type) {
		if (typeof uri !== "string" || !URL.canParse(uri))
			throw new TypeError(`A MetaSchema's key is a URI: ${String(uri)}`);
		if (!(type instanceof StructType))
			throw new TypeError(`MetaSchema ${uri}: what is said under it is a StructType`);
		this.uri = uri;
		this.type = type;
	}
	has(specOrComponent) {
		return specOf(specOrComponent).metaFor(this.uri) !== null;
	}
	// What it says under the key, with what it leaves out as the schema starts it. A component
	// that says nothing there gives what the schema starts with.
	of(specOrComponent) {
		return deepFreeze(filled(this.type, specOf(specOrComponent).metaFor(this.uri) ?? {}));
	}
	// What is wrong with what it says under the key, as sentences: none when it says nothing.
	problems(specOrComponent) {
		const spec = specOf(specOrComponent);
		const given = spec.metaFor(this.uri);
		if (given === null) return [];
		const about = `${spec.name}'s meta ${this.uri}`;
		if (!isPlainObject(given)) return [`${about} is an object with the schema's keys`];
		const value = filled(this.type, given);
		const problems = [];
		for (const key of Object.keys(value))
			if (!Object.hasOwn(this.type.fields, key)) problems.push(`${about} has no key ${key}`);
		for (const [key, fieldType] of Object.entries(this.type.fields)) {
			if (!Object.hasOwn(value, key)) problems.push(`${about} lacks ${key}, which has no default`);
			else if (!fieldType.is(value[key]))
				problems.push(`${about}: ${key} isn't a ${signatureOf(fieldType)}`);
		}
		return problems;
	}
}
