// components/json-schema/infer.js as a pure-tutuca module of helpers: a JSON Schema that an
// example value matches (types, properties, required keys and string formats), with array
// items merged into one schema across the elements. The inverse of read.js.
//
// inferSchema and merge call themselves on parts of their arguments (pure-js's structural
// recursion). One call of JS's merge isn't on a part: a schema without anyOf merged into a
// schema without anyOf whose type is of the same kind, but not one the cases before handle
// (two booleans that differ in other keywords), which JS recurses on with the same two schemas
// until the stack runs out. inferSchema makes no such pair; here it is the union of the two.
import { get, itemsOf, keysOf, kindOf, matches, toJson } from "tutuca/data";

type Out = { [key: string]: unknown };

const DATE_TIME = "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(:\\d{2}(\\.\\d+)?)?(Z|[+-]\\d{2}:?\\d{2})?$";
const DATE = "^\\d{4}-\\d{2}-\\d{2}$";
const EMAIL = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$";
// JS's /^[a-z][a-z0-9+.-]*:\/\/\S+$/i.
const URI = "^[a-zA-Z][a-zA-Z0-9+.-]*://\\S+$";

function formatOf(s: string): string | null {
	if (matches(s, DATE_TIME)) return "date-time";
	if (matches(s, DATE)) return "date";
	if (matches(s, EMAIL)) return "email";
	if (matches(s, URI)) return "uri";
	return null;
}

/** A schema the example value matches. */
export function inferSchema(value: unknown): unknown {
	const kind = kindOf(value);
	if (kind === "null") return { type: "null" };
	if (kind === "list") {
		const items = itemsOf(value);
		if (items.length === 0) return { type: "array" };
		return { type: "array", items: mergeAll(items.map((item) => inferSchema(item))) };
	}
	if (typeof value === "boolean") return { type: "boolean" };
	if (typeof value === "number") return { type: Number.isInteger(value) ? "integer" : "number" };
	if (typeof value === "string") {
		const format = formatOf(value);
		return format === null ? { type: "string" } : { type: "string", format };
	}
	const properties: Out = {};
	for (const key of keysOf(value)) properties[key] = inferSchema(get(value, key));
	return { type: "object", properties, required: Object.keys(properties) };
}

function isNumeric(type: unknown): boolean {
	return type === "integer" || type === "number";
}
function sameKind(x: unknown, y: unknown): boolean {
	return x === y || (isNumeric(x) && isNumeric(y));
}
/** The index of the branch of the same kind as s, -1 when there's none. */
function branchOf(branches: Readonly<unknown[]>, s: unknown): number {
	return branches.findIndex(
		(x) => kindOf(x) === "object" && sameKind(get(x, "type"), get(s, "type")),
	);
}
/** One schema for two that describe values of the same place. */
function merge(a: unknown, b: unknown): unknown {
	if (toJson(a, 0) === toJson(b, 0)) return a;
	const typeA = get(a, "type");
	const typeB = get(b, "type");
	if (isNumeric(typeA) && isNumeric(typeB)) return { type: "number" };
	if (typeA === "string" && typeB === "string") return { type: "string" }; // Formats differ.
	if (typeA === "array" && typeB === "array") {
		const itemsA = get(a, "items");
		const itemsB = get(b, "items");
		if (itemsA === undefined) return b;
		if (itemsB === undefined) return a;
		return { type: "array", items: merge(itemsA, itemsB) };
	}
	if (typeA === "object" && typeB === "object") {
		const propsA = get(a, "properties");
		const propsB = get(b, "properties");
		const properties: Out = {};
		const keysA = keysOf(propsA);
		for (const key of keysA) properties[key] = get(propsA, key);
		for (const key of keysOf(propsB)) {
			const s = get(propsB, key);
			properties[key] = keysA.includes(key) ? merge(get(propsA, key), s) : s;
		}
		const inB = itemsOf(get(b, "required"));
		const required = itemsOf(get(a, "required")).filter((key) => inB.includes(key));
		return { type: "object", properties, required };
	}
	// Different types: a union, merging into the branch of the same type when there is one.
	const anyA = get(a, "anyOf");
	const anyB = get(b, "anyOf");
	const listA = kindOf(anyA) === "list";
	const branches: unknown[] = listA ? [...itemsOf(anyA)] : [a];
	if (kindOf(anyB) === "list") {
		for (const s of itemsOf(anyB)) {
			const i = branchOf(branches, s);
			if (i === -1) branches.push(s);
			else branches[i] = merge(branches[i], s);
		}
	} else {
		const i = branchOf(branches, b);
		const mine = itemsOf(anyA)[i];
		if (i === -1) branches.push(b);
		else if (listA && mine !== undefined) branches[i] = merge(mine, b);
		else branches.push(b);
	}
	return branches.length === 1 ? branches[0] : { anyOf: branches };
}
function mergeAll(schemas: Readonly<unknown[]>): unknown {
	let merged = schemas[0];
	for (const s of schemas.slice(1)) merged = merge(merged, s);
	return merged;
}

/** The schema as a document: $schema and title first. */
export function schemaDocument(schema: unknown, title: string): unknown {
	const out: Out = { $schema: "https://json-schema.org/draft/2020-12/schema" };
	if (title !== "") out["title"] = title;
	for (const key of keysOf(schema)) out[key] = get(schema, key);
	return out;
}
