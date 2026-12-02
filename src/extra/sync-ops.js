// Changes to plain data, each at a path of keys and indexes, and what applies them.

// An op that doesn't fit what it is applied to: it was made against something else.
export class OpConflictError extends Error {}

// obj[key] = value as an own property, "__proto__" included: a map's key is data.
export const setOwn = (obj, key, value) => {
	if (key === "__proto__")
		Object.defineProperty(obj, key, {
			value,
			enumerable: true,
			writable: true,
			configurable: true,
		});
	else obj[key] = value;
	return obj;
};

const isContainer = (value) => value !== null && typeof value === "object";
// What holds its values by key: a component, a map, a component as plain data. Not a list.
export const isObject = (value) => isContainer(value) && !Array.isArray(value);
const isCount = (n) => Number.isInteger(n) && n >= 0;
const holds = (container, key) =>
	Array.isArray(container)
		? isCount(key) && key < container.length
		: typeof key === "string" && Object.hasOwn(container, key);

// The value at a path, through own keys only; undefined where there is none.
export const valueAt = (root, path) => {
	let value = root;
	for (const key of path) {
		if (!isContainer(value) || !holds(value, key)) return undefined;
		value = value[key];
	}
	return value;
};

const pathText = (path) => (path.length === 0 ? "the root" : path.join("/"));
const NOT_A_LIST = "what is there isn't a list";

export class Op {
	constructor(path) {
		this.path = path;
	}
	get parentPath() {
		return this.path.slice(0, -1);
	}
	get key() {
		return this.path.at(-1);
	}
	fits(_root) {
		throw new Error(`${this.constructor.name} doesn't say what it fits`);
	}
	apply(_root, _adopt) {
		throw new Error(`${this.constructor.name} doesn't say what it changes`);
	}
	toData() {
		throw new Error(`${this.constructor.name} doesn't say what it is as data`);
	}
	toString() {
		return `${this.toData().op} at ${pathText(this.path)}`;
	}
}

export class SetOp extends Op {
	constructor(path, value) {
		super(path);
		this.value = value;
	}
	fits(root) {
		if (this.path.length === 0) return null;
		const parent = valueAt(root, this.parentPath);
		if (!isContainer(parent))
			return `there is nothing to set it in at ${pathText(this.parentPath)}`;
		if (Array.isArray(parent))
			return holds(parent, this.key) ? null : `index ${String(this.key)} is out of range`;
		return typeof this.key === "string" ? null : `key ${String(this.key)} isn't text`;
	}
	apply(root, adopt) {
		const value = adopt(this.value, this.path, root);
		if (this.path.length === 0) return value;
		setOwn(valueAt(root, this.parentPath), this.key, value);
		return root;
	}
	toData() {
		return { op: "set", path: this.path, value: this.value };
	}
}

export class DeleteOp extends Op {
	fits(root) {
		const parent = valueAt(root, this.parentPath);
		if (this.path.length === 0 || !isContainer(parent) || Array.isArray(parent))
			return "it isn't a key of a map";
		return holds(parent, this.key) ? null : "there is no such key";
	}
	apply(root) {
		delete valueAt(root, this.parentPath)[this.key];
		return root;
	}
	toData() {
		return { op: "delete", path: this.path };
	}
}

export class InsertOp extends Op {
	constructor(path, index, values) {
		super(path);
		this.index = index;
		this.values = values;
	}
	fits(root) {
		const list = valueAt(root, this.path);
		if (!Array.isArray(list)) return NOT_A_LIST;
		if (!Array.isArray(this.values)) return "it has no values";
		return isCount(this.index) && this.index <= list.length
			? null
			: `index ${String(this.index)} is out of range`;
	}
	apply(root, adopt) {
		const values = this.values.map((value, i) =>
			adopt(value, [...this.path, this.index + i], root),
		);
		valueAt(root, this.path).splice(this.index, 0, ...values);
		return root;
	}
	toData() {
		return { op: "insert", path: this.path, index: this.index, values: this.values };
	}
}

export class RemoveOp extends Op {
	constructor(path, index, count) {
		super(path);
		this.index = index;
		this.count = count;
	}
	fits(root) {
		const list = valueAt(root, this.path);
		if (!Array.isArray(list)) return NOT_A_LIST;
		return isCount(this.index) && isCount(this.count) && this.index + this.count <= list.length
			? null
			: `index ${String(this.index)} is out of range`;
	}
	apply(root) {
		valueAt(root, this.path).splice(this.index, this.count);
		return root;
	}
	toData() {
		return { op: "remove", path: this.path, index: this.index, count: this.count };
	}
}

export class TextOp extends Op {
	constructor(path, index, remove, insert) {
		super(path);
		this.index = index;
		this.remove = remove;
		this.insert = insert;
	}
	fits(root) {
		const text = valueAt(root, this.path);
		if (this.path.length === 0 || typeof text !== "string") return "what is there isn't text";
		return this.fitsText(text);
	}
	// Why the edit can't be made in text: null when it can.
	fitsText(text) {
		if (typeof this.insert !== "string") return "it has no text to put in";
		return isCount(this.index) && isCount(this.remove) && this.index + this.remove <= text.length
			? null
			: `index ${String(this.index)} is out of range`;
	}
	// text with the edit made.
	spliced(text) {
		return text.slice(0, this.index) + this.insert + text.slice(this.index + this.remove);
	}
	apply(root) {
		const after = this.spliced(valueAt(root, this.path));
		setOwn(valueAt(root, this.parentPath), this.key, after);
		return root;
	}
	toData() {
		const { path, index, remove, insert } = this;
		return { op: "text", path, index, remove, insert };
	}
}

export const opFromData = (data) => {
	if (!isContainer(data) || !Array.isArray(data.path))
		throw new OpConflictError("An op has a path");
	const { path } = data;
	if (data.op === "set") return new SetOp(path, data.value);
	if (data.op === "delete") return new DeleteOp(path);
	if (data.op === "insert") return new InsertOp(path, data.index, data.values);
	if (data.op === "remove") return new RemoveOp(path, data.index, data.count);
	if (data.op === "text") return new TextOp(path, data.index, data.remove, data.insert);
	throw new OpConflictError(`No op is called ${String(data.op)}`);
};

export const applyOps = (root, ops, adopt = (value) => structuredClone(value)) => {
	for (const op of ops) {
		const reason = op.fits(root);
		if (reason !== null) throw new OpConflictError(`${op}: ${reason}`);
		root = op.apply(root, adopt);
	}
	return root;
};

const isHighSurrogate = (text, i) => {
	const code = text.charCodeAt(i);
	return code >= 0xd800 && code <= 0xdbff;
};

export const textSplice = (a, b) => {
	let start = 0;
	const max = Math.min(a.length, b.length);
	while (start < max && a[start] === b[start]) start++;
	// Not between the two halves of a surrogate pair.
	if (start > 0 && isHighSurrogate(a, start - 1)) start--;
	let end = 0;
	while (end < max - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
	if (end > 0 && isHighSurrogate(a, a.length - end - 1)) end--;
	return { index: start, remove: a.length - start - end, insert: b.slice(start, b.length - end) };
};
