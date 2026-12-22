export class Scope {
	constructor(name, parent = null) {
		this.name = name;
		this.parent = parent;
		this.sections = new Map();
		this.children = new Map();
	}
	child(name) {
		if (typeof name !== "string" || name === "" || name.includes("/"))
			throw new Error(`A scope's name is text without "/": ${String(name)}`);
		if (!this.children.has(name)) this.children.set(name, new this.constructor(name, this));
		return this.children.get(name);
	}
	descend(names) {
		let scope = this;
		for (const name of names) scope = scope.child(name);
		return scope;
	}
	chain() {
		const scopes = [];
		for (let scope = this; scope !== null; scope = scope.parent) scopes.push(scope);
		return scopes;
	}
	get root() {
		return this.chain().at(-1);
	}
	get names() {
		return this.chain()
			.slice(0, -1)
			.map((scope) => scope.name)
			.reverse();
	}
	toString() {
		return this.chain()
			.map((scope) => scope.name)
			.reverse()
			.join("/");
	}
	register(section, name, value) {
		if (!this.sections.has(section)) this.sections.set(section, new Map());
		const entries = this.sections.get(section);
		if (entries.has(name))
			throw new Error(`${section}: ${name} is already registered in ${this.name}`);
		entries.set(name, value);
		return value;
	}
	// Takes out of this scope what was registered in it: only that very value, so that whoever
	// undoes what it did doesn't undo what another did after. Whether it was there.
	unregister(section, name, value) {
		const entries = this.sections.get(section);
		return entries?.get(name) === value && entries.delete(name);
	}
	find(section, name) {
		for (const scope of this.chain()) {
			const entries = scope.sections.get(section);
			if (entries?.has(name)) return entries.get(name);
		}
		return null;
	}
}
