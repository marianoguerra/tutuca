// Changes to plain data, each at a path of keys and indexes, and what applies them.
// An op that doesn't fit what it is applied to: it was made against something else.
export declare class OpConflictError extends Error {}
export type PlainData =
	| null
	| string
	| number
	| boolean
	| PlainData[]
	| {
			[key: string]: PlainData;
	  };
// What holds its values by key: not a list.
export declare const isObject: (value: unknown) => value is Record<string, unknown>;
export type PathKey = string | number;
export type OpPath = readonly PathKey[];
export type Adopt = (value: PlainData, path: OpPath, root: unknown) => unknown;
export type OpData =
	| {
			op: "set";
			path: OpPath;
			value: PlainData;
	  }
	| {
			op: "delete";
			path: OpPath;
	  }
	| {
			op: "insert";
			path: OpPath;
			index: number;
			values: PlainData[];
	  }
	| {
			op: "remove";
			path: OpPath;
			index: number;
			count: number;
	  }
	| {
			op: "text";
			path: OpPath;
			index: number;
			remove: number;
			insert: string;
	  };
export declare const setOwn: <T extends object>(obj: T, key: PathKey, value: unknown) => T;
export declare const valueAt: (root: unknown, path: OpPath) => unknown;
export declare class Op {
	path: OpPath;
	constructor(path: OpPath);
	get parentPath(): OpPath;
	// The last step of its path: undefined for an op on the root.
	get key(): PathKey | undefined;
	fits(_root: unknown): string | null;
	apply(_root: unknown, _adopt: Adopt): unknown;
	toData(): OpData;
	toString(): string;
}
export declare class SetOp extends Op {
	value: PlainData;
	constructor(path: OpPath, value: PlainData);
	fits(root: unknown): string | null;
	apply(root: unknown, adopt: Adopt): unknown;
	toData(): OpData;
}
export declare class DeleteOp extends Op {
	fits(root: unknown): string | null;
	apply(root: unknown): unknown;
	toData(): OpData;
}
export declare class InsertOp extends Op {
	index: number;
	values: PlainData[];
	constructor(path: OpPath, index: number, values: PlainData[]);
	fits(root: unknown): string | null;
	apply(root: unknown, adopt: Adopt): unknown;
	toData(): OpData;
}
export declare class RemoveOp extends Op {
	index: number;
	count: number;
	constructor(path: OpPath, index: number, count: number);
	fits(root: unknown): string | null;
	apply(root: unknown): unknown;
	toData(): OpData;
}
export declare class TextOp extends Op {
	index: number;
	remove: number;
	insert: string;
	constructor(path: OpPath, index: number, remove: number, insert: string);
	fits(root: unknown): string | null;
	// Why the edit can't be made in text: null when it can.
	fitsText(text: string): string | null;
	spliced(text: string): string;
	apply(root: unknown): unknown;
	toData(): OpData;
}
// What comes from elsewhere is whatever was sent: it is checked when it is applied.
export declare const opFromData: (data: unknown) => Op;
export declare const applyOps: <R>(root: R, ops: readonly Op[], adopt?: Adopt) => R;
export declare const textSplice: (
	a: string,
	b: string,
) => {
	index: number;
	remove: number;
	insert: string;
};
