// Types of modules this one doesn't use: a type import runs nothing.
import type { Answer } from "./ask.js";
import type { Message } from "./message.js";
import type { Path } from "./path.js";
import type { HandlerContext } from "./tasks.js";
export declare class Delivery {
	root: unknown;
	handled: boolean;
	constructor(root: unknown, handled: boolean);
}
export declare const deliverMessage: (
	root: unknown,
	path: Path,
	message: Message,
	context: HandlerContext,
) => Delivery;
export declare const componentPathAt: (root: unknown, path: Path) => Path;
export declare const deliverAnswer: (
	root: unknown,
	path: Path,
	answer: Answer,
	context: HandlerContext,
) => Delivery;
export declare class Address {
	path: Path;
	id: number;
	constructor(path: Path, id: number);
	static of(root: unknown, path: Path): Address | null;
	leadsTo(root: unknown): boolean;
	// The path to it in this root, wherever it moved to; null when it is no longer there.
	find(root: unknown): Path | null;
	toString(): string;
}
