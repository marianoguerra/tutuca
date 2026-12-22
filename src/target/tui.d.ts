import { EventContext, type EventData, type Reaction } from "../message.js";
import { Element, type TreeNode } from "../node.js";
import { Path } from "../path.js";
import type { Drag } from "../target.js";
import { Target } from "../target.js";
// One of the terminal's eight, "gray", a number of its 256, or "#rrggbb".
export type Color = string | number;
export interface StyleOptions {
	color?: Color | null;
	background?: Color | null;
	bold?: boolean;
	dim?: boolean;
	italic?: boolean;
	underline?: boolean;
	inverse?: boolean;
	strikethrough?: boolean;
}
export declare class Style {
	color: Color | null;
	background: Color | null;
	bold: boolean;
	dim: boolean;
	italic: boolean;
	underline: boolean;
	inverse: boolean;
	strikethrough: boolean;
	constructor({
		color,
		background,
		bold,
		dim,
		italic,
		underline,
		inverse,
		strikethrough,
	}?: StyleOptions);
	with(attrs: StyleOptions): Style;
	get codes(): string;
}
// One cell: a grapheme and its style. The cell after a grapheme two cells wide has "".
export interface Cell {
	char: string;
	style: Style;
}
// The columns a write may reach, from left up to right.
export interface Columns {
	left?: number;
	right?: number;
}
export declare class Screen {
	columns: number;
	rows: number;
	cells: Cell[][];
	constructor(columns: number, rows: number);
	put(x: number, y: number, text: string, style: Style, { left, right }?: Columns): void;
	set(x: number, y: number, char: string, style: Style): void;
	toText(): string;
	runOf(row: readonly Cell[], from: number, to: number): string;
	toAnsi(before?: Screen | null): string;
}
export interface Clip {
	left: number;
	top: number;
	right: number;
	bottom: number;
}
// What the target marks: which node has the focus, which is dragged, where it would be dropped.
export interface Marks {
	focused?: Laid | null;
	dragged?: Laid | null;
	over?: Laid | null;
}
export declare class Region {
	screen: Screen;
	clip: Clip;
	shift: number;
	marks: Marks;
	constructor(screen: Screen, clip: Clip, shift: number, marks?: Marks);
	get focused(): Laid | null;
	put(x: number, y: number, text: string, style: Style): void;
	within(x: number, y: number, width: number, height: number, scroll?: number): Region;
	restyle(x: number, y: number, width: number, height: number, attrs: StyleOptions): void;
	lookOf(node: Laid): StyleOptions | null;
}
// Laid nodes
export interface TextAttrs extends StyleOptions {
	focusable?: boolean;
	focused?: boolean;
	// Broken into lines as wide as it is given, rather than cut.
	wrap?: boolean;
	// Can be dragged, and says what it is.
	draggable?: boolean;
	dragtype?: string;
	// In a row: takes what is left of it.
	grow?: unknown;
	// Read by whoever styles a page, and by nothing here.
	class?: string;
}
export interface BoxAttrs extends TextAttrs {
	direction?: "column" | "row";
	gap?: number;
	padding?: number;
	border?: boolean;
	title?: string;
	width?: number;
	height?: number;
	align?: "start" | "end";
	// With a height: shows what fits of what it has, scrolled.
	overflow?: "visible" | "scroll";
}
export interface ButtonAttrs extends TextAttrs {
	disabled?: boolean;
}
export interface CheckboxAttrs extends TextAttrs {
	checked?: boolean;
}
export interface InputAttrs extends TextAttrs {
	value?: unknown;
	placeholder?: unknown;
	width?: number;
}
export type TuiTags = {
	box: BoxAttrs;
	text: TextAttrs;
	button: ButtonAttrs;
	checkbox: CheckboxAttrs;
	input: InputAttrs;
};
export type TuiAttrs = BoxAttrs & ButtonAttrs & CheckboxAttrs & InputAttrs;
export interface KeyEvent {
	key: string;
	ctrl?: boolean;
	alt?: boolean;
	shift?: boolean;
	meta?: boolean;
}
export type SendEvent = (type: string, data: EventData) => void;
export declare class Laid {
	element: Element;
	path: Path;
	parent: Laid | null;
	style: Style;
	children: Laid[];
	x: number;
	y: number;
	width: number;
	height: number;
	within: string | null;
	key: string | null;
	caret: number | null;
	constructor(element: Element, path: Path, parent: Laid | null, style: Style);
	get attrs(): TuiAttrs;
	get isFocusable(): boolean;
	get isDraggable(): boolean;
	get scrolls(): boolean;
	get holdsChildren(): boolean;
	measure(): void;
	place(x: number, y: number, width: number): void;
	paintIn(region: Region): void;
	paint(_region: Region): void;
	caretAt(_wanted: number | null): number | null;
	eventData(): EventData;
	onKey(event: KeyEvent, send: SendEvent): boolean;
	onClick(send: SendEvent, _column: number): void;
	contains(x: number, y: number): boolean;
	nodeAt(x: number, y: number): Laid | null;
	childAt(x: number, y: number): Laid | null;
	all(): Laid[];
}
export declare class LaidText extends Laid {
	rows: string[];
	get holdsChildren(): boolean;
	get lines(): string[];
	get baseStyle(): Style;
	measure(): void;
	place(x: number, y: number, width: number): void;
	paint(region: Region): void;
}
export declare class LaidButton extends LaidText {
	get isFocusable(): boolean;
	get lines(): string[];
	get baseStyle(): Style;
}
export declare class LaidCheckbox extends LaidText {
	get isFocusable(): boolean;
	get isChecked(): boolean;
	get lines(): string[];
	eventData(): EventData;
	onClick(send: SendEvent, _column: number): void;
}
export declare class LaidInput extends Laid {
	// The first character it shows, as last painted.
	from: number;
	get isFocusable(): boolean;
	get holdsChildren(): boolean;
	get value(): string;
	get graphemes(): string[];
	caretAt(wanted: number | null): number;
	measure(): void;
	eventData(): EventData;
	firstShown(graphemes: readonly string[], caret: number): number;
	paint(region: Region): void;
	onKey(event: KeyEvent, send: SendEvent): boolean;
	onClick(_send: SendEvent, column: number): void;
}
export declare class LaidBox extends Laid {
	contentHeight: number;
	scroll: number;
	get isRow(): boolean;
	get scrolls(): boolean;
	get gap(): number;
	get gaps(): number;
	get inset(): number;
	get innerHeight(): number;
	measure(): void;
	place(x: number, y: number, width: number): void;
	placeColumn(inner: number): void;
	placeRow(inner: number): void;
	scrollTo(rows: number): void;
	paint(region: Region): void;
	paintBorder(region: Region): void;
	paintThumb(region: Region): void;
	childAt(x: number, y: number): Laid | null;
}
// The target
export type LaidClass = new (
	element: Element,
	path: Path,
	parent: Laid | null,
	style: Style,
) => Laid;
export interface TuiTargetOptions {
	columns?: number;
	rows?: number;
	write?: ((text: string) => void) | null;
	name?: string;
}
// Where a laid node is on the screen.
export interface Rect {
	left: number;
	top: number;
	width: number;
	height: number;
}
export declare class TuiEventContext extends EventContext {
	laid: Laid;
	rectOf: ((node: Laid) => Rect) | null;
	constructor(event: EventData, laid: Laid, rectOf?: ((node: Laid) => Rect) | null);
	// Where the nodes in the reacting one of a dragtype are on the screen, in order.
	boundsOf(dragtype: string): Rect[];
}
export declare class TuiTarget extends Target {
	columns: number;
	rows: number;
	write: ((text: string) => void) | null;
	elements: Record<string, LaidClass>;
	root: Laid | null;
	screen: Screen;
	written: Screen | null;
	focusKey: string | null;
	focusIndex: number;
	caret: number | null;
	caretKey: string | null;
	scrollTop: number;
	shownFocusKey: string | null;
	scrolls: Record<string, number>;
	pressed: { key: string | null; draggableKey: string | null; x: number; y: number } | null;
	drag: Drag | null;
	draggedKey: string | null;
	overKey: string | null;
	constructor({ columns, rows, write, name }?: TuiTargetOptions);
	get text(): string;
	display(tree: TreeNode): void;
	redraw(): void;
	resize(columns: number, rows: number): void;
	// Build and lay out
	layOut(tree: TreeNode): void;
	build(element: Element, path: Path, parent: Laid | null, style: Style, within?: string): Laid;
	buildAll(
		treeNodes: readonly TreeNode[],
		path: Path,
		parent: Laid,
		style: Style,
		within?: string,
	): Laid[];
	nodeOf(key: string | null): Laid | null;
	nodeAt(x: number, y: number): Laid | null;
	// Focus
	get focusables(): Laid[];
	get focused(): Laid | null;
	findFocus(wanted: Laid | null): void;
	focus(node: Laid): void;
	moveFocus(direction: number): void;
	// Paint
	paint(): void;
	reveal(node: Laid): void;
	scroll(rows: number): void;
	scrollBox(box: LaidBox, rows: number): void;
	scrollerOf(node: Laid | null): LaidBox | null;
	rectOf(node: Laid): Rect;
	// Events
	send(node: Laid, type: string, data: EventData): Reaction | null;
	senderOf(node: Laid): SendEvent;
	settle(node: Laid): void;
	key({ key, ctrl, alt, shift, meta }: KeyEvent): void;
	page(direction: number): void;
	nearest(node: Laid | null, is: (node: Laid) => boolean): Laid | null;
	mouseDown(x: number, y: number): void;
	click(x: number, y: number): void;
	dropTargetOf(node: Laid | null): Laid | null;
	mouseMove(x: number, y: number): void;
	mouseUp(x: number, y: number): void;
	wheel(x: number, y: number, rows: number): void;
	input(data: string): void;
}
// A terminal
export declare class Mouse {
	x: number;
	y: number;
	constructor(x: number, y: number);
	happenOn(_target: TuiTarget): void;
}
export declare class MouseDown extends Mouse {
	happenOn(target: TuiTarget): void;
}
export declare class MouseMove extends Mouse {
	happenOn(target: TuiTarget): void;
}
export declare class MouseUp extends Mouse {
	happenOn(target: TuiTarget): void;
}
export declare class Wheel extends Mouse {
	rows: number;
	constructor(x: number, y: number, rows: number);
	happenOn(target: TuiTarget): void;
}
export declare const eventsOf: (data: string) => (KeyEvent | Mouse)[];
export interface TerminalInput {
	on(event: "data", listener: (data: unknown) => void): unknown;
	off(event: "data", listener: (data: unknown) => void): unknown;
	setRawMode?(mode: boolean): unknown;
	setEncoding?(encoding: "utf8"): unknown;
	resume?(): unknown;
	pause?(): unknown;
}
export interface TerminalOutput {
	write(text: string): unknown;
	columns?: number;
	rows?: number;
	on?(event: "resize", listener: () => void): unknown;
	off?(event: "resize", listener: () => void): unknown;
}
export declare const attachTerminal: (
	target: TuiTarget,
	input: TerminalInput,
	output: TerminalOutput,
	quit: () => void,
) => () => void;
