// Keeps a host's root in an Automerge document: peers that sync the document (through
// automerge-repo, or by trading changes) merge what each of them changed.
import { infoOf, isRecord } from "../record.js";
import { Engine } from "./sync.js";
import { diff } from "./sync-diff.js";
import { DeleteOp, InsertOp, RemoveOp, SetOp, setOwn, TextOp, valueAt } from "./sync-ops.js";
import { typeAt, typedAt } from "./sync-plain.js";

const copy = (value) => structuredClone(value);

// What a document holds, as plain data. Automerge keeps what a change didn't touch as the
// same object, so the plain data of what wasn't touched is the same object too: the diff of
// two documents walks only what changed.
export class DocPlain {
	constructor(automerge) {
		this.automerge = automerge;
		this.made = new WeakMap();
	}
	of(value) {
		const A = this.automerge;
		if (A.isImmutableString(value)) return value.val;
		if (A.isCounter(value)) return value.value;
		if (value === null || typeof value !== "object") return value;
		if (this.made.has(value)) return this.made.get(value);
		const plain = Array.isArray(value) ? value.map((item) => this.of(item)) : {};
		if (!Array.isArray(value))
			for (const key of Object.keys(value)) setOwn(plain, key, this.of(value[key]));
		this.made.set(value, plain);
		return plain;
	}
}

// Text people type is a StringType: it merges letter by letter. Every other string (an enum,
// a ref, a key of a map of any) is set whole.
const isTextType = (type) =>
	type?.kind === "NullOr" ? isTextType(type.of) : type?.kind === "String";

export class AutomergeEngine extends Engine {
	// handle: an automerge-repo DocHandle, or a DocHandle of here. automerge: the module.
	constructor({ handle, automerge }) {
		super("automerge", "shared");
		this.handle = handle;
		this.automerge = automerge;
		this.plainOfDoc = new DocPlain(automerge);
		this.link = null;
		this.loaded = null; // The document load read: one that changed before attach is applied.
		this.isWriting = false;
		this.onChange = (event) => this.received(event.patchInfo);
	}
	hasRoot(doc) {
		return doc !== undefined && doc !== null && Object.hasOwn(doc, "$");
	}
	load() {
		const doc = this.handle.doc();
		if (!this.hasRoot(doc)) return null;
		this.loaded = doc;
		return copy(this.plainOfDoc.of(doc));
	}
	attach(link) {
		this.link = link;
		const doc = this.handle.doc();
		// An empty document starts from this root; one that changed since load brings it.
		if (!this.hasRoot(doc)) this.write([new SetOp([], link.project())], link.root);
		else if (doc !== this.loaded) link.applyPlain(this.plainOfDoc.of(doc));
		this.loaded = null;
		this.handle.on("change", this.onChange);
	}
	prepare(change) {
		return change.opsAt(this.link.plain);
	}
	commit(change, ops) {
		if (ops.length > 0) this.write(ops, change.next);
	}
	detach() {
		this.handle.off("change", this.onChange);
		this.link = null;
	}
	// What a peer changed, as the ops between the document before and after it.
	received({ before, after }) {
		if (this.isWriting || this.link === null) return;
		const { link } = this;
		try {
			const ops = diff(this.plainOfDoc.of(before), this.plainOfDoc.of(after), link.plain, copy);
			if (ops.length > 0) link.applyOps(ops);
		} catch (error) {
			// The root and the document parted ways: the root is brought to the whole document.
			link.failed(error);
			try {
				link.applyPlain(this.plainOfDoc.of(after));
			} catch (resyncError) {
				link.failed(resyncError);
			}
		}
	}
	// Writes the ops that made next. From the first that doesn't fit the document (another
	// version of the app wrote it, or it moved meanwhile), what is written is what it takes for
	// the document to be next.
	write(ops, next) {
		this.isWriting = true;
		try {
			this.handle.change((doc) => {
				for (const op of ops) {
					if (this.fits(doc, op)) {
						this.writeOp(doc, op, next);
						continue;
					}
					const plain = new DocPlain(this.automerge).of(doc);
					const target = this.link.plain.project(next);
					for (const fit of diff(plain, target, this.link.plain, copy))
						this.writeOp(doc, fit, next);
					break;
				}
			});
		} finally {
			this.isWriting = false;
		}
	}
	fits(doc, op) {
		// A string set whole is an ImmutableString: an edit of it is written as a new one, when
		// it would fit its text.
		const at = op instanceof TextOp ? valueAt(doc, op.path) : undefined;
		if (this.automerge.isImmutableString(at)) return op.fitsText(at.val) === null;
		return op.fits(doc) === null;
	}
	// plain, the projection of live, as the document holds it: strings are text where the type
	// says so, and the fields of a component are typed by its spec.
	toDoc(plain, live, type) {
		const A = this.automerge;
		if (typeof plain === "string") return isTextType(type) ? plain : new A.ImmutableString(plain);
		if (plain === null || typeof plain !== "object") return plain;
		if (Array.isArray(plain))
			return plain.map((item, i) => this.toDoc(item, live?.[i], typeAt(type, i)));
		const spec = isRecord(live) ? infoOf(live).spec : null;
		const out = {};
		for (const key of Object.keys(plain)) {
			const fieldType = spec !== null && Object.hasOwn(spec.fields, key) ? spec.fields[key] : null;
			const at = spec === null ? typeAt(type, key) : fieldType;
			setOwn(out, key, this.toDoc(plain[key], live?.[key], at));
		}
		return out;
	}
	writeOp(doc, op, next) {
		const A = this.automerge;
		const toDoc = (plain, path) => {
			const { value, type } = typedAt(next, path);
			return this.toDoc(plain, value, type);
		};
		const parent = () => valueAt(doc, op.parentPath);
		if (op instanceof SetOp) {
			const value = toDoc(op.value, op.path);
			if (op.path.length > 0) parent()[op.key] = value;
			else {
				for (const key of Object.keys(doc)) delete doc[key];
				for (const key of Object.keys(value)) doc[key] = value[key];
			}
		} else if (op instanceof DeleteOp) delete parent()[op.key];
		else if (op instanceof InsertOp) {
			const values = op.values.map((v, i) => toDoc(v, [...op.path, op.index + i]));
			valueAt(doc, op.path).insertAt(op.index, ...values);
		} else if (op instanceof RemoveOp) valueAt(doc, op.path).deleteAt(op.index, op.count);
		else if (op instanceof TextOp) {
			const text = valueAt(doc, op.path);
			if (typeof text === "string") A.splice(doc, op.path, op.index, op.remove, op.insert);
			else {
				parent()[op.key] = toDoc(op.spliced(text.val), op.path);
			}
		} else throw new Error(`${op} can't be written in a document`);
	}
}

// A document with no repo: changed here, and merged with what peers changed.
export class DocHandle {
	constructor(automerge, doc = automerge.init()) {
		this.automerge = automerge;
		this.value = doc;
		this.listeners = new Set();
	}
	doc() {
		return this.value;
	}
	update(make) {
		const before = this.value;
		const after = make(before);
		if (after === before) return;
		this.value = after;
		const patchInfo = { before, after, source: "change" };
		for (const listener of [...this.listeners]) listener({ doc: after, patchInfo });
	}
	change(callback) {
		this.update((doc) => this.automerge.change(doc, callback));
	}
	// Brings in what another document has: a peer's, or this one's in another place.
	merge(other) {
		this.update((doc) => this.automerge.merge(doc, other));
	}
	applyChanges(changes) {
		this.update((doc) => this.automerge.applyChanges(doc, changes)[0]);
	}
	on(event, listener) {
		if (event === "change") this.listeners.add(listener);
	}
	off(event, listener) {
		if (event === "change") this.listeners.delete(listener);
	}
}
