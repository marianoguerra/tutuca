import { isComponent } from "./component.js";
import { EntryStep, Path } from "./path.js";
import { infoOf } from "./record.js";
import { ViewExpression } from "./view.js";

const providesFor = (value, name) =>
	isComponent(value) ? infoOf(value).spec.providesFor(name) : null;

const providerIndex = (values, name) => {
	let reader = values.length - 1;
	while (reader >= 0 && !isComponent(values[reader])) reader -= 1;
	for (let at = reader - 1; at >= 0; at -= 1) if (providesFor(values[at], name) !== null) return at;
	return -1;
};

export class ProvidedStep {
	constructor(name, key = null) {
		this.name = name;
		this.key = key;
	}
	follow(walk) {
		const at = providerIndex(walk.values, this.name);
		if (at === -1) {
			walk.push(undefined, null);
			return;
		}
		const provider = walk.values[at];
		const inProvider = providesFor(provider, this.name).resolve(provider);
		let value = inProvider.getIn(provider);
		let place = walk.places[at]?.concat(inProvider) ?? null;
		if (this.key !== null) {
			value = value?.[this.key];
			place = place?.append(new EntryStep(this.key)) ?? null;
		}
		walk.push(value, place);
	}
	equals(other) {
		return other instanceof ProvidedStep && other.name === this.name && other.key === this.key;
	}
	toString() {
		return `⟨${this.name}⟩${this.key === null ? "" : `[${JSON.stringify(this.key)}]`}`;
	}
}

export const providedAt = (root, path, name) => {
	const walk = path.append(new ProvidedStep(name)).walk(root);
	if (walk.place === null) throw new Error(`No component above ${path} provides ${name}`);
	return walk.value;
};

export const providedAlong = (provided, value, steps) => {
	let below = provided;
	// What the steps pass: value, and what each step but the last leads to.
	for (const passed of new Path(steps.slice(0, -1)).walk(value).values) {
		if (!isComponent(passed)) continue;
		const { provides } = infoOf(passed).spec;
		for (const [name, abstractPath] of Object.entries(provides)) {
			if (below === provided) below = { ...provided };
			below[name] = abstractPath.resolve(passed).getIn(passed);
		}
	}
	return below;
};

const NONE = Symbol("no default");

export class Provided extends ViewExpression {
	constructor(name, fallback = NONE) {
		super();
		this.name = name;
		this.fallback = fallback;
	}
	eval(context) {
		const entry = context.lookupProvided(this.name);
		if (entry !== null) return entry.value;
		if (this.fallback !== NONE) return this.fallback;
		throw new Error(`No component above provides ${this.name}`);
	}
	collectionIn(context) {
		const entry = context.lookupProvided(this.name);
		if (entry === null) throw new Error(`No component above provides ${this.name}, to render from`);
		return entry.value;
	}
	stepFor(_collection, key) {
		return new ProvidedStep(this.name, key);
	}
	placeIn(context) {
		return { value: this.collectionIn(context), steps: [new ProvidedStep(this.name)] };
	}
}
