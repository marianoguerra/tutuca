// What the types of a component's fields say of where something leads: what lint reads of a
// component without running it.
import { ComponentType } from "../component.js";
import {
	AbstractPath,
	EntryStep,
	FieldStep,
	IndexStep,
	KeyStep,
	SelectedItemStep,
} from "../path.js";

export const isOneOf = (value, classes) => classes.some((cls) => value instanceof cls);

// A type is told by its kind: schema's and extra/schema's of a kind are the same to lint.
export const isKind = (type, kind) => type?.kind === kind;

const isCollectionType = (type) => isKind(type, "Array") || isKind(type, "Record");

// What a type that may be absent holds when it is there.
const heldBy = (type) => (isKind(type, "NullOr") ? type.of : type);

// The kinds whose values hold no component: an event on such an item is its holder's.
const PLAIN = ["String", "Number", "Boolean", "Literals", "Struct", "Array", "Record"];

export const isPlain = (type) => PLAIN.includes(type?.kind);

// The kinds lint reads: those, what may be absent or one of several, any, and components.
export const READ = [
	...PLAIN,
	"Any",
	"NullOr",
	"Union",
	"Component",
	"NamedComponent",
	"AnyComponent",
	"Implements",
];

// A type and every type in it, at any depth: what it is of, its members, its fields'.
export const typesIn = (type) =>
	type === null || type === undefined
		? []
		: [
				type,
				...[type.of, ...(type.members ?? []), ...Object.values(type.fields ?? {})].flatMap(typesIn),
			];

export const hasOwn = (object, name) =>
	object !== null && typeof object === "object" && Object.hasOwn(object, name);

// The types of components, as far as they say: `scope` is where the names of components are
// looked up, and null when nobody says.
export class SpecTypes {
	constructor(scope = null) {
		this.scope = scope;
	}
	// The type a type's items are of, through a NullOr: null when it is no array and no record.
	// A struct has fields, not items: what a view goes over is a list or a map
	// (`extra/sync-plain`'s typeAt, which goes into anything by key, takes its fields too).
	itemTypeOf(type) {
		const held = heldBy(type);
		return isCollectionType(held) ? held.of : null;
	}
	// The spec of the components a type holds: undefined when the views don't say (any
	// component, a name with no scope to look in), null when it holds none.
	specOfType(type) {
		const held = heldBy(type);
		if (isKind(held, "Component")) return held.spec;
		if (isKind(held, "NamedComponent"))
			return this.scope?.find("components", held.name) ?? undefined;
		return isPlain(held) ? null : undefined;
	}
	// The fields of what a type holds: undefined when the views don't say.
	fieldsOfType(type) {
		if (isKind(type, "Struct")) return type.fields;
		const spec = this.specOfType(type);
		if (spec === undefined) return undefined;
		return spec === null ? {} : spec.fields;
	}
	// Where an abstract path leads from a component of a spec, through the types of the fields:
	// `{ type, problem }`. `type` is undefined past what the types don't say; `problem` is a
	// sentence when a step leads nowhere.
	leadsTo(spec, abstractPath) {
		// Lost: a step leads nowhere. Unsaid: the types don't say what is past it.
		const lost = (problem) => ({ type: undefined, problem });
		const unsaid = lost(null);
		if (!(abstractPath instanceof AbstractPath))
			return lost("it is an AbstractPath, which says where in the component");
		let type = new ComponentType(spec);
		let where = spec.name;
		for (const step of abstractPath.steps) {
			type = heldBy(type);
			if (step instanceof EntryStep) {
				const itemType = this.itemTypeOf(type);
				if (itemType === null && isPlain(type)) return lost(`${where} has no items`);
				if (itemType === null) return unsaid;
				type = itemType;
				where = `an item of ${where}`;
				continue;
			}
			const fieldName = step instanceof FieldStep ? step.name : step.field;
			const isKnown = isOneOf(step, [FieldStep, IndexStep, KeyStep, SelectedItemStep]);
			const fields = this.fieldsOfType(type);
			// A step of a later module (what is provided), or a value the types don't say.
			if (!isKnown || fields === undefined) return unsaid;
			if (!hasOwn(fields, fieldName)) {
				const known = Object.keys(fields);
				const has = known.length === 0 ? "it has none" : `it has ${known.join(", ")}`;
				return lost(`${where} has no field ${fieldName} (${has})`);
			}
			const holder = where;
			type = fields[fieldName];
			where = fieldName;
			if (step instanceof FieldStep) continue;
			const held = heldBy(type);
			if (step instanceof IndexStep && !isKind(held, "Array") && isPlain(held))
				return lost(`${fieldName} isn't an array to take item ${step.index} of`);
			if (step instanceof KeyStep && !isKind(held, "Record") && isPlain(held))
				return lost(`${fieldName} isn't a record to take ${JSON.stringify(step.key)} of`);
			if (step instanceof SelectedItemStep && !hasOwn(fields, step.keyField))
				return lost(`${holder} has no field ${step.keyField} to say which item`);
			const itemType = this.itemTypeOf(held);
			if (itemType === null && isPlain(held)) return lost(`${fieldName} has no items`);
			if (itemType === null) return unsaid;
			type = itemType;
			where = `an item of ${fieldName}`;
		}
		return { type, problem: null };
	}
}
