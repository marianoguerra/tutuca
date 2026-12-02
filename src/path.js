export class PlaceStep {
	get(_value) {
		throw new Error(`${this.constructor.name} doesn't say how it reads`);
	}
	set(_draft, _newValue) {
		throw new Error(`${this.constructor.name} doesn't say how it writes`);
	}
	resolve(_value) {
		return this;
	}
	follow(walk) {
		walk.push(this.get(walk.value), walk.place?.append(this) ?? null);
	}
}

export class FieldStep extends PlaceStep {
	constructor(name) {
		super();
		this.name = name;
	}
	get(value) {
		return value?.[this.name];
	}
	set(draft, newValue) {
		draft[this.name] = newValue;
	}
	equals(other) {
		return other instanceof FieldStep && other.name === this.name;
	}
	toString() {
		return `.${this.name}`;
	}
}

export class EntryStep extends PlaceStep {
	constructor(key) {
		super();
		this.key = key;
	}
	get(value) {
		return value?.[this.key];
	}
	set(draft, newValue) {
		draft[this.key] = newValue;
	}
	equals(other) {
		return other instanceof EntryStep && other.key === this.key;
	}
	toString() {
		return `[${JSON.stringify(this.key)}]`;
	}
}

export class IndexStep extends PlaceStep {
	constructor(field, index) {
		super();
		this.field = field;
		this.index = index;
	}
	get(value) {
		return value?.[this.field]?.[this.index];
	}
	set(draft, newValue) {
		draft[this.field][this.index] = newValue;
	}
	equals(other) {
		return other instanceof IndexStep && other.field === this.field && other.index === this.index;
	}
	toString() {
		return `.${this.field}[${this.index}]`;
	}
}

export class KeyStep extends PlaceStep {
	constructor(field, key) {
		super();
		this.field = field;
		this.key = key;
	}
	get(value) {
		return value?.[this.field]?.[this.key];
	}
	set(draft, newValue) {
		draft[this.field][this.key] = newValue;
	}
	equals(other) {
		return other instanceof KeyStep && other.field === this.field && other.key === this.key;
	}
	toString() {
		return `.${this.field}{${JSON.stringify(this.key)}}`;
	}
}

export const stepOf = (collection, field, key) =>
	Array.isArray(collection) ? new IndexStep(field, key) : new KeyStep(field, key);

export class Walk {
	constructor(root) {
		this.values = [root];
		this.places = [new Path()];
	}
	get value() {
		return this.values.at(-1);
	}
	get place() {
		return this.places.at(-1);
	}
	push(value, place) {
		this.values.push(value);
		this.places.push(place);
	}
}

export class Path {
	constructor(steps = []) {
		for (const step of steps)
			if (step instanceof SelectedItemStep)
				throw new TypeError(`A Path is concrete: resolve ${step} with an AbstractPath first`);
		this.steps = steps;
	}
	get isRoot() {
		return this.steps.length === 0;
	}
	walk(root) {
		const walk = new Walk(root);
		for (const step of this.steps) step.follow(walk);
		return walk;
	}
	getIn(root) {
		return this.walk(root).value;
	}
	locate(root) {
		const place = this.walk(root).place;
		if (place === null) throw new Error(`${this} leads nowhere in this root`);
		return place;
	}
	setIn(draft, newValue) {
		const place = this.locate(draft);
		if (place.isRoot) return newValue;
		place.steps.at(-1).set(place.parent().getIn(draft), newValue);
		return draft;
	}
	append(step) {
		return new Path([...this.steps, step]);
	}
	parent() {
		return this.isRoot ? null : new Path(this.steps.slice(0, -1));
	}
	ancestors() {
		const paths = [];
		for (let path = this.parent(); path !== null; path = path.parent()) paths.push(path);
		return paths;
	}
	concat(other) {
		return new Path([...this.steps, ...other.steps]);
	}
	equals(other) {
		return (
			other instanceof Path &&
			other.steps.length === this.steps.length &&
			this.steps.every((step, i) => step.equals(other.steps[i]))
		);
	}
	toString() {
		return this.steps.join("") || "·";
	}
}

export class SelectedItemStep {
	constructor(field, keyField) {
		this.field = field;
		this.keyField = keyField;
	}
	resolve(value) {
		return stepOf(value[this.field], this.field, value[this.keyField]);
	}
	toString() {
		return `.${this.field}[.${this.keyField}]`;
	}
}

export class AbstractPath {
	constructor(steps = []) {
		this.steps = steps;
	}
	resolve(value) {
		const steps = [];
		for (const step of this.steps) {
			const concrete = step.resolve(value);
			steps.push(concrete);
			value = concrete.get(value);
		}
		return new Path(steps);
	}
	toString() {
		return this.steps.join("") || "·";
	}
}
