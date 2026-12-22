import { freeze, immerable, isDraft, produce } from "../deps/immer.js";

export const tutucaSym = Symbol("Tutuca");

let nextId = 1;

export class RecordInfo {
	constructor(id, spec, scope) {
		this.id = id;
		this.spec = spec;
		this.scope = scope;
		Object.freeze(this);
	}
	get specName() {
		return this.spec.name;
	}
	isOf(spec) {
		return this.spec === spec;
	}
	sameAs(other) {
		return other instanceof RecordInfo && other.id === this.id;
	}
	lookup(section, name) {
		return this.scope === null ? null : this.scope.find(section, name);
	}
}

export const infoOf = (value) => value?.[tutucaSym];
export const isRecord = (value) => infoOf(value) instanceof RecordInfo;

export class RecordSpec {
	constructor(name, fields, methods = {}) {
		for (const field of Object.keys(fields))
			if (Object.hasOwn(methods, field))
				throw new Error(`${name}: ${field} is both a field and a method`);
		this.name = name;
		this.fields = fields;
		this.methods = methods;
		const props = Object.getOwnPropertyDescriptors(methods);
		this.proto = Object.defineProperties({ [immerable]: true }, props);
	}
	make(values = {}, scope = null) {
		const info = new RecordInfo(nextId++, this, scope);
		// Enumerable, so the copy immer makes on update carries it along.
		const props = { [tutucaSym]: { value: info, enumerable: true } };
		const instance = Object.create(this.proto, props);
		for (const [field, type] of Object.entries(this.fields))
			instance[field] = type.make(values[field], scope);
		// And the lists and maps in it, as `update` leaves them: what was given is no longer
		// whoever gave it's to change.
		return freeze(instance, true);
	}
}

// A draft is changed as it is, in the change it is part of: producing from one gives a copy
// apart, and leaves the draft as it was.
export const update = (instance, change) => {
	if (isDraft(instance)) {
		change(instance);
		return instance;
	}
	return produce(instance, (draft) => {
		change(draft);
	});
};
