// A field that may be null and is holds nothing to go over.
const entriesOf = (collection) =>
	Array.isArray(collection) ? [...collection.entries()] : Object.entries(collection ?? {});

export class Loop {
	constructor(opts = {}) {
		this.of = opts.of ?? null;
		this.prepare = opts.prepare ?? (() => null);
		this.iter = opts.iter ?? null;
		this.filter = opts.filter ?? (() => true);
		this.identity = opts.identity ?? (() => null);
		this.enrich = opts.enrich ?? (() => ({}));
	}
	entries(component, collection) {
		const prepared = this.prepare(component, collection);
		const filtering = this.iter === null;
		const walked = filtering ? entriesOf(collection) : this.iter(component, collection, prepared);
		const entries = [];
		for (const [key, value] of walked) {
			if (filtering && this.filter(component, value, key, prepared) !== true) continue;
			const extra = this.enrich(component, value, key, prepared);
			const identity = this.identity(component, value, key, prepared);
			entries.push({ key, value, locals: { ...extra, value, key }, identity });
		}
		return entries;
	}
}
