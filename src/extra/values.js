// Values, from what the components say they take: a value of a type, an instance of a spec,
// each made from choices (`extra/choice`), so that the same choices make the same value, lower
// choices a simpler one, and every choice a small type has can be gone through.
import { Discard } from "./choice.js";
import { ContractError } from "./component.js";

const mapValues = (object, make) =>
	Object.fromEntries(Object.entries(object).map(([key, value]) => [key, make(value, key)]));

// What a type's checks say, read by their ids: schema's own types have none.
const checksOf = (type) => type.checks ?? [];
const hasCheck = (type, id) => checksOf(type).some((check) => check.id === id);
// The first arg of the first check of one of the ids; null when the type has none.
const argOf = (type, ids) =>
	checksOf(type).find((check) => ids.includes(check.id))?.args[0] ?? null;
// The bounds a number's checks say, both included: a strict one is left to be filtered.
const boundsOf = (type) => {
	let low = null;
	let high = null;
	const raise = (n) => {
		low = low === null ? n : Math.max(low, n);
	};
	const lower = (n) => {
		high = high === null ? n : Math.min(high, n);
	};
	for (const check of checksOf(type)) {
		const [arg] = check.args;
		if (check.id === "greaterThan" || check.id === "greaterThanOrEqualTo") raise(arg);
		if (check.id === "lessThan" || check.id === "lessThanOrEqualTo") lower(arg);
		if (check.id === "between") {
			raise(arg.minimum);
			lower(arg.maximum);
		}
	}
	return { low, high };
};

// The whole numbers from min to max in the order they are chosen in: the one nearest zero
// first, then those around it, one further each time.
const nearZero = (min, max, choices) => {
	const anchor = Math.min(Math.max(0, min), max);
	const chosen = choices.pick(max - min + 1);
	const [below, above] = [anchor - min, max - anchor];
	const paired = Math.min(below, above);
	if (chosen <= 2 * paired)
		return chosen % 2 === 1 ? anchor + (chosen + 1) / 2 : anchor - chosen / 2;
	const further = chosen - 2 * paired;
	return above > below ? anchor + paired + further : anchor - paired - further;
};

// What a size gives when nothing else is said: "small" is what can be gone through every
// way, "wide" what is tried at random.
const SIZES = {
	small: { maxDepth: 1, maxLength: 2, textLength: 2, numberRange: 1, letters: "ab", tries: 1 },
	wide: {
		maxDepth: 2,
		maxLength: 3,
		textLength: 8,
		numberRange: 1000,
		letters: "abc xyzABC019_-.é",
		tries: 20,
	},
};
export const VALUE_SIZES = Object.keys(SIZES);

// An instance of spec with the values, or null when they are what its invariants refuse: a
// complete spec makes none then.
const madeOrNull = (spec, values, scope) => {
	try {
		return spec.make(values, scope);
	} catch (error) {
		if (error instanceof ContractError) return null;
		throw error;
	}
};

export class Values {
	// scope: where the components are, and what they're made in. size: "small" or "wide", what
	// the rest are when they aren't said.
	constructor({ scope, size = "wide", ...given }) {
		if (!Object.hasOwn(SIZES, size)) throw new Error(`No size ${size}: small or wide`);
		const unknown = Object.keys(given).filter((name) => !Object.hasOwn(SIZES.wide, name));
		if (unknown.length > 0) throw new TypeError(`Values takes no ${unknown.join(", ")}`);
		this.scope = scope;
		this.size = size;
		Object.assign(this, SIZES[size], given);
	}
	// The components its scope has, by name.
	get specs() {
		const specs = [...(this.scope.sections.get("components")?.values() ?? [])];
		return specs.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
	}
	specNamed(name) {
		const spec = this.scope.find("components", name);
		if (spec === null) throw new Error(`No component named ${name} in ${this.scope}`);
		return spec;
	}
	// How long an array, a record or a text may be: as its checks say, and no longer than most
	// (as short as may be past maxDepth, so that what holds itself ends).
	lengths(type, most, depth) {
		const min = argOf(type, ["minLength", "minProperties"]) ?? 0;
		const said = argOf(type, ["maxLength", "maxProperties"]) ?? most;
		const max = depth >= this.maxDepth ? min : Math.max(min, Math.min(said, most));
		return { min, max };
	}
	text(choices, min, max) {
		const length = choices.int(min, max);
		let text = "";
		for (let i = 0; i < length; i += 1) text += choices.of([...this.letters]);
		return text;
	}
	// A value type is valid for. What its checks narrow it by that making can't follow is met
	// by making again, a few times, and then the run is given up.
	value(type, choices, depth = 0) {
		for (let tried = 0; tried < this.tries; tried += 1) {
			const made = this.unfiltered(type, choices, depth);
			if (type.is(made)) return made;
		}
		throw new Discard(`no valid ${type.kind} was made`);
	}
	// A type is told by its kind, so schema's and extra/schema's of a kind are made alike:
	// what narrows one is read from its checks, and `value` filters by the rest.
	unfiltered(type, choices, depth) {
		switch (type.kind) {
			case "NullOr":
				return choices.bool() ? this.value(type.of, choices, depth) : null;
			case "Literals":
				return choices.of(type.literals);
			case "Union":
				return this.value(choices.of(type.members), choices, depth);
			case "Struct":
				return mapValues(type.fields, (field) => this.value(field, choices, depth));
			case "Any":
				return choices.of([null, false, true, 0, 1, "", "a", [], {}]);
			case "String": {
				const pattern = argOf(type, ["pattern"]);
				const { min, max } = this.lengths(type, this.textLength, 0);
				if (pattern === null) return this.text(choices, min, max);
				// A pattern is met by trying texts of the letters it is written with.
				const letters = [...new Set([...String(pattern.source ?? pattern)])].filter((letter) =>
					/[\w @.-]/.test(letter),
				);
				const from = letters.length === 0 ? [...this.letters] : letters;
				let text = "";
				for (let i = choices.int(min, Math.max(min, this.textLength)); i > 0; i -= 1)
					text += choices.of(from);
				return text;
			}
			case "Number": {
				const { low, high } = boundsOf(type);
				const range = this.numberRange;
				const min = low ?? Math.min(-range, (high ?? 0) - range);
				const max = high ?? Math.max(range, min + range);
				// No whole number is between them: what is made is a part of the way from one to the other.
				if (Math.ceil(min) > Math.floor(max)) {
					if (hasCheck(type, "int")) throw new Discard(`no whole number is from ${min} to ${max}`);
					return min + (max - min) * choices.of([0.5, 0, 1, 0.25, 0.75]);
				}
				const whole = nearZero(Math.ceil(min), Math.floor(max), choices);
				// schema's own number has no checks to say it is whole: whole ones are made for it.
				if (hasCheck(type, "int") || type.checks === undefined) return whole;
				return Math.min(max, Math.max(min, whole + choices.of([0, 0.5, 0.25, 0.1])));
			}
			case "Boolean":
				return choices.bool();
			case "Array": {
				const { min, max } = this.lengths(type, this.maxLength, depth);
				const made = [];
				for (let i = choices.int(min, max); i > 0; i -= 1)
					made.push(this.value(type.of, choices, depth + 1));
				return made;
			}
			case "Record": {
				const { min, max } = this.lengths(type, this.maxLength, depth);
				const made = {};
				const keys = ["a", "b", "c", "d", "e", "f"];
				for (let i = choices.int(min, Math.min(max, keys.length)); i > 0; i -= 1)
					made[keys[Object.keys(made).length]] = this.value(type.of, choices, depth + 1);
				return made;
			}
			case "Component":
				return this.instance(type.spec, choices, depth + 1);
			case "NamedComponent":
				return this.instance(this.specNamed(type.name), choices, depth + 1);
			case "AnyComponent":
				return this.instance(choices.of(this.specs), choices, depth + 1);
			case "Implements": {
				const specs = this.specs.filter((spec) => (spec.implements ?? []).includes(type.face));
				if (specs.length === 0)
					throw new Error(`No component of the scope implements ${type.face.name}`);
				return this.instance(choices.of(specs), choices, depth + 1);
			}
			default:
				throw new Error(`No values are made for a ${type.kind}`);
		}
	}
	// An instance of spec made in the scope, each field valid, whose invariants hold. Past
	// maxDepth it is made with its defaults, so that what holds itself ends.
	instance(spec, choices, depth = 0) {
		if (depth > this.maxDepth) return spec.make({}, this.scope);
		for (let tried = 0; tried < this.tries; tried += 1) {
			const values = mapValues(spec.fields, (type) => this.value(type, choices, depth));
			const made = madeOrNull(spec, values, this.scope);
			if (made !== null) return made;
		}
		throw new Discard(`no ${spec.name} whose invariants hold was made`);
	}
}
