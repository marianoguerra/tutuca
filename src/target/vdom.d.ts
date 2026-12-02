export type VNode = VText | VComment | VElement | VFragment;
declare abstract class VCharacters {
	text: string;
	constructor(text: unknown);
	abstract get kind(): string;
	get domCount(): number;
	abstract create(document: Document): ChildNode[];
	patch(_document: Document, domNodes: ChildNode[], old: VCharacters): ChildNode[];
}
export declare class VText extends VCharacters {
	get kind(): string;
	create(document: Document): ChildNode[];
}
export declare class VComment extends VCharacters {
	get kind(): string;
	create(document: Document): ChildNode[];
}
export type VAttrs = Record<string, unknown>;
export declare class VElement {
	tag: string;
	ns: string | null;
	attrs: VAttrs;
	children: VNode[];
	key: unknown;
	kind: string;
	constructor(tag: string, ns: string | null, attrs: VAttrs, children: VNode[], key?: unknown);
	get domCount(): number;
	create(document: Document): ChildNode[];
	patch(document: Document, domNodes: ChildNode[], old: VElement): ChildNode[];
}
export declare class VFragment {
	children: VNode[];
	key: unknown;
	constructor(children: VNode[], key?: unknown);
	get kind(): string;
	get domCount(): number;
	create(document: Document): ChildNode[];
	patch(document: Document, domNodes: ChildNode[], old: VFragment): ChildNode[];
}
export declare const mount: (document: Document, container: ParentNode, children: VNode[]) => void;
export declare const morph: (
	document: Document,
	container: ParentNode,
	oldChildren: VNode[],
	newChildren: VNode[],
) => void;
