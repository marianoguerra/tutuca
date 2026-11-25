// Files as opaque handles: what the send args targetFiles() and droppedFiles() (view.js's
// EVENT_ARGS) give a handler. A FileRef says a file's name, size and type, and nothing else; a
// handler can only pass it on to an ask (ctx.ask("readText", [file])), and the ask's handler
// gets the File itself (filesIn). It never belongs in state: the state checks report a field
// that holds one (validate.js's "holds-file"), and pure-tutuca types it as a handle a state type
// can't name. tutuca-wasm's page glue makes them with the same functions.

const files = new WeakMap(); // FileRef -> its File.

export class FileRef {
	constructor(file) {
		this.name = String(file?.name ?? "");
		this.size = Number(file?.size ?? 0);
		this.type = String(file?.type ?? "");
		files.set(this, file);
		Object.freeze(this);
	}
}

export const isFileRef = (v) => v instanceof FileRef;
// The File a FileRef stands for, undefined for anything else.
export const fileOf = (ref) => files.get(ref);

const refsOf = (list) => Array.from(list ?? [], (file) => new FileRef(file));
// The files of the element with the binding (an <input type="file">), the event's target's
// without one: [] when it has none.
export const targetFiles = (event, node) => refsOf((node ?? event?.target)?.files);
// The files dropped (or pasted) with the event: [] when none were.
export const droppedFiles = (event) =>
	refsOf(event?.dataTransfer?.files ?? event?.clipboardData?.files);

// An ask's args with each FileRef, at any depth in its lists, its File: what the ask's handler
// gets.
export const filesIn = (args) => {
	if (isFileRef(args)) return fileOf(args);
	if (Array.isArray(args) && args.some((a) => isFileRef(a) || Array.isArray(a)))
		return args.map(filesIn);
	return args;
};

// Whether value holds a FileRef, in its lists and records (a component's own fields are checked
// as its own state).
export const holdsFileRef = (value, seen = new Set()) => {
	if (isFileRef(value)) return true;
	if (value === null || typeof value !== "object" || seen.has(value)) return false;
	seen.add(value);
	const proto = Object.getPrototypeOf(value);
	if (!Array.isArray(value) && proto !== Object.prototype && proto !== null) return false;
	for (const key of Object.keys(value)) if (holdsFileRef(value[key], seen)) return true;
	return false;
};
