import { Path } from "../path.js";
export declare class PathTree {
	path: Path;
	value: unknown;
	children: PathTree[];
	constructor(path: Path, value: unknown, children?: PathTree[]);
	get component(): string | null;
	all(): PathTree[];
	// The place a path leads to, when the tree shows it.
	at(path: Path): PathTree | null;
	lines(depth?: number): string[];
	toString(): string;
}
// The places a static tree shows, as its `PathNode`s say them: the root, and under each place
// those shown from inside it.
export declare const pathTree: (tree: unknown, root: unknown) => PathTree;
