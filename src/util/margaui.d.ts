import { type ViewExpression } from "../view.js";
import { type Viewed, type WalkedElement, Walker } from "./walk.js";
export declare class ClassNames extends Walker {
	classNames: Set<string>;
	dynamic: ViewExpression[];
	inClass: boolean;
	constructor(classNames?: Set<string>);
	within(inClass: boolean, part: unknown): void;
	attr(_element: WalkedElement, name: string, value: unknown): void;
	event(_element: WalkedElement, _type: string, value: unknown): void;
	child(_element: WalkedElement, child: unknown): void;
	constant(value: unknown): void;
	viewExpression(viewExpression: ViewExpression): void;
}
export declare const isClassAttr: (name: string) => boolean;
export declare const classNamesOf: (target: Viewed, extra?: readonly string[]) => string[];
export interface Defining extends Viewed {
	onDefine(callback: (spec: unknown, views: Record<string, unknown>) => void): () => void;
}
export declare class MargauiStyles {
	compile: (classNames: string[]) => string | Promise<string>;
	style: {
		textContent: string | null;
	};
	later: (run: () => void) => void;
	classNames: Set<string>;
	css: string;
	isCompiled: boolean;
	waiting: {
		resolve: () => void;
		reject: (error: unknown) => void;
	} | null;
	compiled: Promise<void>;
	ready: Promise<void>;
	constructor(
		compile: (classNames: string[]) => string | Promise<string>,
		style: {
			textContent: string | null;
		},
		options?: {
			extra?: readonly string[];
			later?: (run: () => void) => void;
		},
	);
	take(views: Record<string, unknown>): boolean;
	watch(target: Defining): () => void;
	request(): void;
	run(): void;
}
