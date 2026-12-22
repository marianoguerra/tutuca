// A target whose views say what a component is as markdown: the tree is an mdast tree, kept in
// `target.mdast`, and printed as markdown text, kept in `target.text`.
import type { Element, PathNode, Text } from "../node.js";
import { Target } from "../target.js";

type Node = Element | Text | PathNode;
// An mdast node: its type, its fields, and the nodes it holds.
export interface MdNode {
	type: string;
	children?: MdNode[];
	value?: string;
	[field: string]: unknown;
}
export declare class MdError extends Error {
	location: number[];
	constructor(why: string, location?: number[]);
}
type Place = "flow" | "phrasing" | null;
// A kind of mdast node: its type, where it may be, the fields its attrs give, and how it prints.
export declare class MdKind {
	type: string;
	place: Place;
	fields: string[];
	print: (node: MdNode, printer: MdPrinter) => string;
	constructor(
		type: string,
		options: {
			place?: Place;
			fields?: string[];
			print: (node: MdNode, printer: MdPrinter) => string;
		},
	);
	mayBeIn(parent: ParentKind | null): boolean;
	fieldsOf(element: Element, location: number[]): MdNode;
	lower(element: Element, location: number[], lowering: MdLowering): MdNode;
}
// One that holds others.
export declare class ParentKind extends MdKind {
	holds: "flow" | "phrasing" | string[];
	constructor(
		type: string,
		options: {
			holds: "flow" | "phrasing" | string[];
			place?: Place;
			fields?: string[];
			print: (node: MdNode, printer: MdPrinter) => string;
		},
	);
	lower(element: Element, location: number[], lowering: MdLowering): MdNode;
}
export declare class LiteralKind extends MdKind {
	lower(element: Element, location: number[], lowering: MdLowering): MdNode;
}
// One with no content.
export declare class VoidKind extends MdKind {
	lower(element: Element, location: number[]): MdNode;
}
export declare const kindOf: (type: string) => MdKind | null;
// The going from a tree of elements to an mdast tree.
export declare class MdLowering {
	lower(node: Node, parent: ParentKind | null, location: number[]): MdNode[];
	childrenOf(children: readonly Node[], parent: ParentKind | null, location: number[]): MdNode[];
	textOf(children: readonly Node[], location: number[]): string;
}
export declare const toMdast: (tree: Node) => MdNode;
// Printing mdast as markdown.
export declare class MdPrinter {
	print(node: MdNode): string;
	blocks(nodes: readonly MdNode[]): string;
	line(nodes: readonly MdNode[]): string;
	isOneLine: boolean;
	inCell: boolean;
	oneLine(nodes: readonly MdNode[], { inCell }?: { inCell?: boolean }): string;
	unbroken(text: string): string;
	codeOf(text: string): string;
	escape(text: string): string;
}
export declare const toMarkdown: (mdast: MdNode) => string;
export declare class MdTarget extends Target {
	mdast: MdNode | null;
	text: string;
	constructor(name?: string);
	display(tree: Node): void;
}
// The tags of mdast, and the attrs of each, for porcelain/tags' md.
export type MdTags = {
	root: Record<string, never>;
	paragraph: Record<string, never>;
	heading: { depth?: 1 | 2 | 3 | 4 | 5 | 6 };
	thematicBreak: Record<string, never>;
	blockquote: Record<string, never>;
	list: { ordered?: boolean; start?: number; spread?: boolean };
	listItem: { checked?: boolean | null; spread?: boolean };
	code: { lang?: string; meta?: string; value?: string };
	html: { value?: string };
	definition: { identifier: string; label?: string; url: string; title?: string };
	table: { align?: ("left" | "right" | "center" | null)[] };
	tableRow: Record<string, never>;
	tableCell: Record<string, never>;
	text: { value?: string };
	emphasis: Record<string, never>;
	strong: Record<string, never>;
	delete: Record<string, never>;
	inlineCode: { value?: string };
	break: Record<string, never>;
	link: { url: string; title?: string };
	image: { url: string; alt?: string; title?: string };
};
