const fileOfRef = new WeakMap();

// A file as a handle: its name, size and type, and nothing of what is in it. It is what a
// message carries; whoever answers an ask it was passed to gets the File with `fileOf`.
export class FileRef {
	constructor(file) {
		this.name = String(file?.name ?? "");
		this.size = Number(file?.size ?? 0);
		this.type = String(file?.type ?? "");
		fileOfRef.set(this, file);
		Object.freeze(this);
	}
}

export const fileOf = (fileRef) => fileOfRef.get(fileRef);

const refsOf = (files) => Array.from(files ?? [], (file) => new FileRef(file));

// A message argument, like `EventArg`: the files of the reacting element, an
// `<input type="file">`. `[]` when it has none.
export class TargetFiles {
	resolve(context) {
		return refsOf(context.domElement?.files);
	}
}

// A message argument: the files dropped, or pasted, with the event. `[]` when none were.
export class DroppedFiles {
	resolve(context) {
		const { domEvent } = context;
		return refsOf(domEvent?.dataTransfer?.files ?? domEvent?.clipboardData?.files);
	}
}
