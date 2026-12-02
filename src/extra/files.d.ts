// A file as a handle: its name, size and type, and nothing of what is in it. It is what a
// message carries; whoever answers an ask it was passed to gets the File with `fileOf`.
export declare class FileRef {
	readonly name: string;
	readonly size: number;
	readonly type: string;
	constructor(file: File);
}
export declare const fileOf: (fileRef: FileRef) => File | undefined;
// What these read of the context a DOM target resolves arguments in (its `DomEventContext`).
export interface FilesContext {
	domEvent?: Partial<
		Pick<DragEvent, "dataTransfer"> & Pick<ClipboardEvent, "clipboardData">
	> | null;
	domElement?: {
		files?: ArrayLike<File> | null;
	} | null;
}
export declare class TargetFiles {
	resolve(context: FilesContext): FileRef[];
}
export declare class DroppedFiles {
	resolve(context: FilesContext): FileRef[];
}
