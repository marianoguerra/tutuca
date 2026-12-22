import { EventContext, eventData, reactionTo } from "../message.js";
import { Element, Text, textOf } from "../node.js";
import { Path } from "../path.js";
import { itemsOf, Target } from "../target.js";
import { cut, fit, graphemesOf, widthOf, widthOfGrapheme, wrap } from "./cells.js";

// Styles

// The namespace of what a terminal shows: the elements the target makes are of it too.
const TUI_NS = "tui";

const COLORS = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"];
const RGB = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

// The numbers for a color: `base` is 30 for the text, 40 for the background.
const colorCodes = (color, base) => {
	if (color === "gray") return [base + 60];
	if (COLORS.includes(color)) return [base + COLORS.indexOf(color)];
	if (Number.isInteger(color) && color >= 0 && color < 256) return [base + 8, 5, color];
	const rgb = typeof color === "string" ? RGB.exec(color) : null;
	if (rgb !== null) return [base + 8, 2, ...rgb.slice(1).map((hex) => Number.parseInt(hex, 16))];
	return [];
};

export class Style {
	constructor({
		color = null,
		background = null,
		bold = false,
		dim = false,
		italic = false,
		underline = false,
		inverse = false,
		strikethrough = false,
	} = {}) {
		this.color = color;
		this.background = background;
		this.bold = bold;
		this.dim = dim;
		this.italic = italic;
		this.underline = underline;
		this.inverse = inverse;
		this.strikethrough = strikethrough;
	}
	with(attrs) {
		const said = {};
		for (const name of Object.keys(this)) if (Object.hasOwn(attrs, name)) said[name] = attrs[name];
		return Object.keys(said).length === 0 ? this : new Style({ ...this, ...said });
	}
	get codes() {
		const codes = [];
		if (this.bold) codes.push(1);
		if (this.dim) codes.push(2);
		if (this.italic) codes.push(3);
		if (this.underline) codes.push(4);
		if (this.inverse) codes.push(7);
		if (this.strikethrough) codes.push(9);
		codes.push(...colorCodes(this.color, 30), ...colorCodes(this.background, 40));
		return codes.join(";");
	}
}

// The screen

const ESC = "\x1b";
const PLAIN = new Style();
// The cell after a character two cells wide: it is the character's, and shows nothing itself.
const COVERED = "";

const sgr = (codes) => `${ESC}[0${codes === "" ? "" : `;${codes}`}m`;

export class Screen {
	constructor(columns, rows) {
		this.columns = columns;
		this.rows = rows;
		this.cells = Array.from({ length: rows }, () =>
			Array.from({ length: columns }, () => ({ char: " ", style: PLAIN })),
		);
	}
	put(x, y, text, style, { left = 0, right = this.columns } = {}) {
		if (y < 0 || y >= this.rows) return;
		const from = Math.max(0, left);
		const to = Math.min(this.columns, right);
		let column = x;
		for (const grapheme of graphemesOf(text)) {
			const width = widthOfGrapheme(grapheme);
			if (width > 0 && column >= from && column + width <= to) this.set(column, y, grapheme, style);
			column += width;
		}
	}
	set(x, y, char, style) {
		const row = this.cells[y];
		const width = widthOfGrapheme(char);
		// A character two cells wide that is written over in part is gone: what is left of it
		// is a space.
		for (const at of [x, x + width - 1]) {
			if (row[at]?.char === COVERED) row[at - 1] = { char: " ", style: row[at - 1].style };
			if (row[at + 1]?.char === COVERED) row[at + 1] = { char: " ", style: row[at + 1].style };
		}
		row[x] = { char, style };
		if (width === 2) row[x + 1] = { char: COVERED, style };
	}
	toText() {
		return this.cells
			.map((row) =>
				row
					.map((cell) => cell.char)
					.join("")
					.trimEnd(),
			)
			.join("\n")
			.trimEnd();
	}
	// The cells of a row between two columns, as a terminal takes them: a style for each run of cells that share one.
	runOf(row, from, to) {
		let text = "";
		let codes = null;
		for (const cell of row.slice(from, to)) {
			if (cell.style.codes !== codes) {
				codes = cell.style.codes;
				text += sgr(codes);
			}
			text += cell.char;
		}
		return `${text}${ESC}[0m`;
	}
	toAnsi(before = null) {
		if (before === null || before.columns !== this.columns || before.rows !== this.rows)
			return `${ESC}[H${this.cells.map((row) => `${this.runOf(row, 0, this.columns)}${ESC}[K`).join("\r\n")}`;
		let text = "";
		this.cells.forEach((row, y) => {
			const changed = (x) =>
				row[x].char !== before.cells[y][x].char ||
				row[x].style.codes !== before.cells[y][x].style.codes;
			for (let x = 0; x < this.columns; x += 1) {
				if (!changed(x)) continue;
				// A run starts at a character, never at the cell it covers.
				const from = row[x].char === COVERED ? x - 1 : x;
				let to = x + 1;
				while (to < this.columns && (changed(to) || row[to].char === COVERED)) to += 1;
				text += `${ESC}[${y + 1};${from + 1}H${this.runOf(row, from, to)}`;
				x = to;
			}
		});
		return text;
	}
}

// What is painted where: a part of the screen, the rows of the layout it shows, and how the
// nodes the target marks look.
export class Region {
	constructor(screen, clip, shift, marks = {}) {
		this.screen = screen;
		// The cells it may write: { left, top, right, bottom }, on the screen.
		this.clip = clip;
		// The row of the layout at the screen's top: a node at row y is on the screen's y - shift.
		this.shift = shift;
		this.marks = marks;
	}
	get focused() {
		return this.marks.focused ?? null;
	}
	put(x, y, text, style) {
		const row = y - this.shift;
		if (row < this.clip.top || row >= this.clip.bottom) return;
		this.screen.put(x, row, text, style, this.clip);
	}
	// A part of this one, from a cell of the layout on, showing what is `scroll` rows further.
	within(x, y, width, height, scroll = 0) {
		const top = y - this.shift;
		const clip = {
			left: Math.max(this.clip.left, x),
			top: Math.max(this.clip.top, top),
			right: Math.min(this.clip.right, x + width),
			bottom: Math.min(this.clip.bottom, top + height),
		};
		return new Region(this.screen, clip, this.shift + scroll, this.marks);
	}
	restyle(x, y, width, height, attrs) {
		const { left, top, right, bottom } = this.clip;
		for (
			let row = Math.max(top, y - this.shift);
			row < Math.min(bottom, y + height - this.shift);
			row += 1
		)
			for (let column = Math.max(left, x); column < Math.min(right, x + width); column += 1) {
				const cell = this.screen.cells[row]?.[column];
				if (cell !== undefined) cell.style = cell.style.with(attrs);
			}
	}
	// How a node looks for what the target marks it as, over how it looks by itself.
	lookOf(node) {
		if (node === this.marks.dragged) return { dim: true };
		if (node === this.marks.over) return { underline: true };
		return null;
	}
}

// Laid nodes

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);
const clamp = (number, low, high) => Math.max(low, Math.min(number, high));
const isActivation = (event) => event.key === "Enter" || event.key === " ";

export class Laid {
	constructor(element, path, parent, style) {
		this.element = element;
		this.path = path;
		this.parent = parent;
		this.style = style.with(element.attrs);
		this.children = [];
		this.x = 0;
		this.y = 0;
		this.width = 0;
		this.height = 0;
		// The ids of the components it is in, and which node it is, from one display to the next:
		// see TuiTarget.layOut.
		this.within = null;
		this.key = null;
		// Where in it the caret is, when it has the focus and one.
		this.caret = null;
	}
	get attrs() {
		return this.element.attrs;
	}
	get isFocusable() {
		return this.attrs.focusable === true;
	}
	get isDraggable() {
		return this.attrs.draggable === true;
	}
	get scrolls() {
		return false;
	}
	get holdsChildren() {
		return true;
	}
	measure() {}
	place(x, y, width) {
		this.x = x;
		this.y = y;
		this.width = Math.min(this.width, width);
	}
	paintIn(region) {
		this.paint(region);
		const look = region.lookOf(this);
		if (look !== null) region.restyle(this.x, this.y, this.width, this.height, look);
	}
	paint(_region) {}
	caretAt(_wanted) {
		return null;
	}
	eventData() {
		return {};
	}
	onKey(event, send) {
		if (!this.isFocusable || !isActivation(event)) return false;
		this.onClick(send, 0);
		return true;
	}
	onClick(send, _column) {
		send("click", {});
	}
	contains(x, y) {
		return x >= this.x && x < this.x + this.width && y >= this.y && y < this.y + this.height;
	}
	nodeAt(x, y) {
		return this.contains(x, y) ? (this.childAt(x, y) ?? this) : null;
	}
	childAt(x, y) {
		for (const child of this.children.toReversed()) {
			const found = child.nodeAt(x, y);
			if (found !== null) return found;
		}
		return null;
	}
	all() {
		return [this, ...this.children.flatMap((child) => child.all())];
	}
}

export class LaidText extends Laid {
	constructor(element, path, parent, style) {
		super(element, path, parent, style);
		// The lines it shows: its own, or what they are wrapped into.
		this.rows = [];
	}
	get holdsChildren() {
		return false;
	}
	get lines() {
		return textOf(this.element).split("\n");
	}
	get baseStyle() {
		return this.style;
	}
	measure() {
		this.rows = this.lines;
		this.width = Math.max(...this.rows.map(widthOf));
		this.height = this.rows.length;
	}
	place(x, y, width) {
		super.place(x, y, width);
		if (this.attrs.wrap !== true) return;
		this.rows = this.lines.flatMap((line) => wrap(line, this.width));
		this.height = this.rows.length;
	}
	paint(region) {
		const style = region.focused === this ? this.baseStyle.with({ inverse: true }) : this.baseStyle;
		this.rows.forEach((row, index) => {
			region.put(this.x, this.y + index, cut(row, this.width), style);
		});
	}
}

export class LaidButton extends LaidText {
	get isFocusable() {
		return this.attrs.disabled !== true;
	}
	get lines() {
		return [`[${textOf(this.element)}]`];
	}
	get baseStyle() {
		return this.isFocusable ? this.style : this.style.with({ dim: true });
	}
	onClick(send, column) {
		if (this.isFocusable) super.onClick(send, column);
	}
}

export class LaidCheckbox extends LaidText {
	get isFocusable() {
		return true;
	}
	get isChecked() {
		return this.attrs.checked === true;
	}
	get lines() {
		const label = textOf(this.element);
		return [`[${this.isChecked ? "x" : " "}]${label === "" ? "" : ` ${label}`}`];
	}
	eventData() {
		return { checked: this.isChecked };
	}
	onClick(send, _column) {
		send("change", { checked: !this.isChecked });
	}
}

export class LaidInput extends Laid {
	constructor(element, path, parent, style) {
		super(element, path, parent, style);
		// The first character it shows, as last painted: where a click lands is counted from it.
		this.from = 0;
	}
	get isFocusable() {
		return true;
	}
	get holdsChildren() {
		return false;
	}
	get value() {
		return String(this.attrs.value ?? "");
	}
	get graphemes() {
		return graphemesOf(this.value);
	}
	caretAt(wanted) {
		const length = this.graphemes.length;
		return wanted === null ? length : clamp(wanted, 0, length);
	}
	measure() {
		this.width = this.attrs.width ?? 24;
		this.height = 1;
	}
	eventData() {
		return { value: this.value };
	}
	// The first character shown: from the start, unless the caret would be past the end.
	firstShown(graphemes, caret) {
		const caretWidth = widthOfGrapheme(graphemes[caret] ?? " ");
		let from = 0;
		while (from < caret && widthOf(graphemes.slice(from, caret).join("")) + caretWidth > this.width)
			from += 1;
		return from;
	}
	paint(region) {
		const field = this.style.with({ underline: true });
		const focused = region.focused === this;
		region.put(this.x, this.y, " ".repeat(this.width), field);
		if (this.value === "" && !focused) {
			region.put(
				this.x,
				this.y,
				cut(String(this.attrs.placeholder ?? ""), this.width),
				field.with({ dim: true }),
			);
			return;
		}
		const graphemes = this.graphemes;
		const caret = focused ? this.caret : graphemes.length;
		this.from = this.firstShown(graphemes, caret);
		region.put(this.x, this.y, fit(graphemes.slice(this.from), this.width).join(""), field);
		if (!focused) return;
		const column = this.x + widthOf(graphemes.slice(this.from, caret).join(""));
		region.put(column, this.y, graphemes[caret] ?? " ", this.style.with({ inverse: true }));
	}
	onKey(event, send) {
		const graphemes = this.graphemes;
		const at = this.caret ?? graphemes.length;
		const edit = (next, caret) => {
			this.caret = caret;
			const value = next.join("");
			if (value !== this.value) send("input", { value });
		};
		const { key } = event;
		if (key === "ArrowLeft") this.caret = Math.max(0, at - 1);
		else if (key === "ArrowRight") this.caret = Math.min(graphemes.length, at + 1);
		else if (key === "Home") this.caret = 0;
		else if (key === "End") this.caret = graphemes.length;
		else if (key === "Backspace")
			edit(
				[...graphemes.slice(0, Math.max(0, at - 1)), ...graphemes.slice(at)],
				Math.max(0, at - 1),
			);
		else if (key === "Delete") edit([...graphemes.slice(0, at), ...graphemes.slice(at + 1)], at);
		else if (graphemesOf(key).length === 1 && !event.ctrl && !event.alt && !event.meta)
			edit([...graphemes.slice(0, at), key, ...graphemes.slice(at)], at + 1);
		else return false;
		return true;
	}
	// A click puts the caret on the character clicked, or after the last one.
	onClick(_send, column) {
		const graphemes = this.graphemes;
		let caret = this.from;
		let used = 0;
		while (caret < graphemes.length && used + widthOfGrapheme(graphemes[caret]) <= column) {
			used += widthOfGrapheme(graphemes[caret]);
			caret += 1;
		}
		this.caret = caret;
	}
}

const BORDER = {
	topLeft: "┌",
	topRight: "┐",
	bottomLeft: "└",
	bottomRight: "┘",
	across: "─",
	down: "│",
	thumb: "┃",
};

export class LaidBox extends Laid {
	constructor(element, path, parent, style) {
		super(element, path, parent, style);
		// How tall what is in it is, and, when it scrolls, how many rows of it are above it.
		this.contentHeight = 0;
		this.scroll = 0;
	}
	get isRow() {
		return this.attrs.direction === "row";
	}
	get scrolls() {
		return this.attrs.overflow === "scroll" && this.attrs.height !== undefined;
	}
	get gap() {
		return this.attrs.gap ?? 0;
	}
	get gaps() {
		return this.gap * Math.max(0, this.children.length - 1);
	}
	get inset() {
		return (this.attrs.padding ?? 0) + (this.attrs.border === true ? 1 : 0);
	}
	get innerHeight() {
		return this.height - 2 * this.inset;
	}
	measure() {
		for (const child of this.children) child.measure();
		const widths = this.children.map((child) => child.width);
		const heights = this.children.map((child) => child.height);
		const across = this.isRow ? sum(widths) + this.gaps : Math.max(0, ...widths);
		const down = this.isRow ? Math.max(0, ...heights) : sum(heights) + this.gaps;
		this.width = this.attrs.width ?? across + 2 * this.inset;
		this.height = this.attrs.height ?? down + 2 * this.inset;
	}
	place(x, y, width) {
		this.x = x;
		this.y = y;
		// All it may take: in a column that is the column's width, so borders line up; in a row
		// it is what the box wanted, and what it was grown or shrunk by.
		this.width = this.attrs.width ?? width;
		const inner = Math.max(0, this.width - 2 * this.inset);
		if (this.isRow) this.placeRow(inner);
		else this.placeColumn(inner);
		// What is in it may be taller than measured, now that it knows how wide it is.
		this.height = this.attrs.height ?? this.contentHeight + 2 * this.inset;
		this.scrollTo(this.scroll);
	}
	placeColumn(inner) {
		let top = this.y + this.inset;
		for (const child of this.children) {
			child.place(this.x + this.inset, top, inner);
			top += child.height + this.gap;
		}
		this.contentHeight = Math.max(0, top - this.gap - this.y - this.inset);
	}
	placeRow(inner) {
		const wanted = sum(this.children.map((child) => child.width)) + this.gaps;
		const growing = this.children.filter((child) => child.attrs.grow !== undefined);
		// What is left, shared by those that grow; or what is missing, taken from them.
		const share = growing.length === 0 ? 0 : Math.trunc((inner - wanted) / growing.length);
		const widths = this.children.map((child) =>
			Math.max(0, child.width + (growing.includes(child) ? share : 0)),
		);
		const placeAll = (downOf) => {
			let left = this.x + this.inset;
			this.children.forEach((child, index) => {
				child.place(left, this.y + this.inset + downOf(child), widths[index]);
				left += widths[index] + this.gap;
			});
		};
		placeAll(() => 0);
		this.contentHeight = Math.max(0, ...this.children.map((child) => child.height));
		// With `align: "end"` each is at the bottom of the row, once it is known how tall it is.
		if (this.attrs.align !== "end") return;
		const room =
			this.attrs.height === undefined ? this.contentHeight : this.attrs.height - 2 * this.inset;
		placeAll((child) => room - child.height);
	}
	scrollTo(rows) {
		this.scroll = this.scrolls
			? clamp(rows, 0, Math.max(0, this.contentHeight - this.innerHeight))
			: 0;
	}
	paint(region) {
		if (this.attrs.border === true) this.paintBorder(region);
		const { inset } = this;
		const inside = this.scrolls
			? region.within(
					this.x + inset,
					this.y + inset,
					this.width - 2 * inset,
					this.innerHeight,
					this.scroll,
				)
			: region;
		for (const child of this.children) child.paintIn(inside);
	}
	paintBorder(region) {
		const { x, y, width, height, style } = this;
		const across = BORDER.across.repeat(Math.max(0, width - 2));
		region.put(x, y, BORDER.topLeft + across + BORDER.topRight, style);
		for (let row = 1; row < height - 1; row += 1) {
			region.put(x, y + row, BORDER.down, style);
			region.put(x + width - 1, y + row, BORDER.down, style);
		}
		region.put(x, y + height - 1, BORDER.bottomLeft + across + BORDER.bottomRight, style);
		if (this.attrs.title !== undefined)
			region.put(x + 2, y, cut(` ${this.attrs.title} `, Math.max(0, width - 4)), style);
		if (this.scrolls && this.contentHeight > this.innerHeight) this.paintThumb(region);
	}
	// On the right border, where the rows shown are among all of them.
	paintThumb(region) {
		const room = this.height - 2;
		const size = clamp(Math.round((room * this.innerHeight) / this.contentHeight), 1, room);
		const most = this.contentHeight - this.innerHeight;
		const top = Math.round((this.scroll * (room - size)) / most);
		for (let row = 0; row < size; row += 1)
			region.put(this.x + this.width - 1, this.y + 1 + top + row, BORDER.thumb, this.style);
	}
	childAt(x, y) {
		if (!this.scrolls) return super.childAt(x, y);
		const top = this.y + this.inset;
		if (y < top || y >= top + this.innerHeight) return null;
		return super.childAt(x, y + this.scroll);
	}
}

// The target

// A notch of the wheel, in rows.
const WHEEL_ROWS = 3;
// Where the pointer is, said of a cell: its middle. A cell is a box a column wide and a row tall,
// as a node is one of cells: so the pointer is past a node's middle on its lower half.
const pointerOn = (x, y) => ({ x: x + 0.5, y: y + 0.5 });

// What an event's arguments are resolved in: the event as plain data (`event`, all an
// `EventArg` reads), and the laid node reacting, for an argument that reads what the data
// leaves out: where the nodes in it are. It is read while the event happens, and stays here.
export class TuiEventContext extends EventContext {
	// rectOf(node): where a laid node is on the screen, as the target says.
	constructor(event, laid, rectOf = null) {
		super(event);
		this.laid = laid;
		this.rectOf = rectOf;
	}
	// Where the nodes in the reacting one that can be dragged as a dragtype are on the screen,
	// in order: what `DropAmong` counts.
	boundsOf(dragtype) {
		if (this.rectOf === null) return [];
		return this.laid
			.all()
			.filter((node) => node.attrs.dragtype === dragtype)
			.map((node) => this.rectOf(node));
	}
}

export class TuiTarget extends Target {
	constructor({ columns = 80, rows = 24, write = null, name = "tui" } = {}) {
		super(name);
		this.ns = TUI_NS;
		this.columns = columns;
		this.rows = rows;
		this.write = write;
		// The class that lays out each tag. A tag not here is laid out as a box.
		this.elements = {
			__proto__: null,
			box: LaidBox,
			text: LaidText,
			button: LaidButton,
			checkbox: LaidCheckbox,
			input: LaidInput,
		};
		// The laid nodes of the tree showing, from the top.
		this.root = null;
		this.screen = new Screen(columns, rows);
		// The screen last written: what the terminal shows, so only what changed is written.
		this.written = null;
		// Which node has the focus: its key, and where it was among those that can have it, for
		// when it is gone. The caret is the focused node's, and caretKey the node it was in.
		this.focusKey = null;
		this.focusIndex = 0;
		this.caret = null;
		this.caretKey = null;
		// The row of the tree at the top of the screen, and the focus last brought into view.
		this.scrollTop = 0;
		this.shownFocusKey = null;
		// How far each box that scrolls is scrolled, by its key.
		this.scrolls = {};
		// While the mouse button is held: the node that can be dragged where it was pressed.
		this.pressed = null;
		// The drag under way (null when nothing is being dragged), the key of what is dragged
		// and of where it would be dropped.
		this.drag = null;
		this.draggedKey = null;
		this.overKey = null;
	}
	get text() {
		return this.screen.toText();
	}
	// A tree to show: the node whose `focused` attr is true takes the focus, as on a page.
	display(tree) {
		this.layOut(tree);
		this.findFocus(this.focusables.find((node) => node.attrs.focused === true) ?? null);
		this.paint();
	}
	// The tree that is showing, again: the focus stays where it was moved to.
	redraw() {
		if (this.tree === null) return;
		this.layOut(this.tree);
		this.findFocus(null);
		this.paint();
	}
	resize(columns, rows) {
		this.columns = columns;
		this.rows = rows;
		this.written = null;
		this.redraw();
	}

	// Build and lay out

	layOut(tree) {
		// Whatever the tree is, it is laid out in a box as wide as the screen.
		this.root = this.build(
			new Element("box", {}, {}, [tree], TUI_NS),
			new Path(),
			null,
			new Style(),
		);
		// A node is known, from one display to the next, by the components it is in, its tag, and
		// its key or which of the nodes of that tag in them it is: so it is the same one when its
		// component is elsewhere in a list, and when what is beside it comes and goes.
		const seen = new Map();
		for (const node of this.root.all()) {
			const { tag, attrs } = node.element;
			const at = `${node.within} ${tag}${attrs.key == null ? "" : ` k${attrs.key}`}`;
			seen.set(at, (seen.get(at) ?? 0) + 1);
			node.key = `${at} ${seen.get(at)}`;
			if (node.scrolls) node.scroll = this.scrolls[node.key] ?? 0;
		}
		this.root.measure();
		this.root.place(0, 0, this.columns);
	}
	build(element, path, parent, style, within = "t") {
		const LaidClass = this.elements[element.tag] ?? LaidBox;
		const node = new LaidClass(element, path, parent, style);
		node.within = within;
		if (node.holdsChildren)
			node.children = this.buildAll(element.children, path, node, node.style, within);
		return node;
	}
	buildAll(treeNodes, path, parent, style, within = "t") {
		return itemsOf(treeNodes, path, within).map(({ node, path, within }) =>
			this.build(
				node instanceof Text ? new Element("text", {}, {}, [node], TUI_NS) : node,
				path,
				parent,
				style,
				within,
			),
		);
	}
	nodeOf(key) {
		return key === null || this.root === null
			? null
			: (this.root.all().find((node) => node.key === key) ?? null);
	}
	nodeAt(x, y) {
		return this.root?.nodeAt(x, y + this.scrollTop) ?? null;
	}

	// Focus

	get focusables() {
		return this.root === null ? [] : this.root.all().filter((node) => node.isFocusable);
	}
	get focused() {
		return this.focusables.find((node) => node.key === this.focusKey) ?? null;
	}
	// The focus is the node that is wanted, or the one that had it, or the one where that was.
	findFocus(wanted) {
		const focusables = this.focusables;
		const fallback = focusables[Math.min(this.focusIndex, focusables.length - 1)] ?? null;
		const focused = wanted ?? this.focused ?? fallback;
		this.focusKey = focused?.key ?? null;
		this.focusIndex = Math.max(0, focusables.indexOf(focused));
		if (focused === null) return;
		// The caret stays where it was in the node it was in; in another it starts at the end.
		focused.caret = focused.caretAt(this.caretKey === this.focusKey ? this.caret : null);
		this.caret = focused.caret;
		this.caretKey = this.focusKey;
	}
	focus(node) {
		const before = this.focused;
		if (node === before) return;
		this.focusKey = node.key;
		this.focusIndex = this.focusables.indexOf(node);
		if (before !== null) this.send(before, "blur", {});
		this.redraw();
	}
	moveFocus(direction) {
		const focusables = this.focusables;
		if (focusables.length === 0) return;
		const next = (this.focusIndex + direction + focusables.length) % focusables.length;
		this.focus(focusables[next]);
	}

	// Paint

	paint() {
		const focused = this.focused;
		// A focus that changed is brought into view. Otherwise the screen stays where it is.
		if (focused !== null && this.focusKey !== this.shownFocusKey) this.reveal(focused);
		this.shownFocusKey = this.focusKey;
		this.scrollTop = clamp(this.scrollTop, 0, Math.max(0, this.root.height - this.rows));
		this.screen = new Screen(this.columns, this.rows);
		const whole = { left: 0, top: 0, right: this.columns, bottom: this.rows };
		const marks = {
			focused,
			dragged: this.nodeOf(this.draggedKey),
			over: this.nodeOf(this.overKey),
		};
		this.root.paintIn(new Region(this.screen, whole, this.scrollTop, marks));
		if (this.write === null) return;
		const text = this.screen.toAnsi(this.written);
		this.written = this.screen;
		if (text !== "") this.write(text);
	}
	// Scrolls each box around a node, from the nearest out, and then the screen, so that the
	// node is in view.
	reveal(node) {
		let top = node.y;
		let bottom = node.y + node.height;
		for (let box = node.parent; box !== null; box = box.parent) {
			if (!box.scrolls) continue;
			const inner = box.y + box.inset;
			box.scrollTo(Math.min(Math.max(box.scroll, bottom - inner - box.innerHeight), top - inner));
			this.scrolls[box.key] = box.scroll;
			top = clamp(top - box.scroll, inner, inner + box.innerHeight);
			bottom = clamp(bottom - box.scroll, inner, inner + box.innerHeight);
		}
		this.scrollTop = Math.min(this.scrollTop, top);
		this.scrollTop = Math.max(this.scrollTop, bottom - this.rows);
	}
	scroll(rows) {
		this.scrollTop += rows;
		this.paint();
	}
	scrollBox(box, rows) {
		box.scrollTo(box.scroll + rows);
		this.scrolls[box.key] = box.scroll;
		this.paint();
	}
	// The nearest box that scrolls, from a node up.
	scrollerOf(node) {
		return this.nearest(node, (current) => current.scrolls);
	}
	// Where a node is on the screen.
	rectOf(node) {
		let top = node.y - this.scrollTop;
		for (let box = node.parent; box !== null; box = box.parent) if (box.scrolls) top -= box.scroll;
		return { left: node.x, top, width: node.width, height: node.height };
	}

	// Events

	send(node, type, data) {
		const event = { type, ctrl: false, alt: false, shift: false, meta: false, ...data };
		for (let current = node; current !== null; current = current.parent) {
			const reaction = reactionTo(current.element.events[type], event);
			if (reaction === null) continue;
			// data again, last: what the event says (a checkbox's `checked` to be) is over what
			// the node has now.
			const context = new TuiEventContext(
				eventData({
					drag: this.drag,
					...event,
					...current.eventData(),
					rect: this.rectOf(current),
					...data,
				}),
				current,
				(node) => this.rectOf(node),
			);
			this.emit(current.path, reaction.resolve(context));
			return reaction;
		}
		return null;
	}
	// How a node sends the events it makes: with its caret, if it has one, kept first.
	senderOf(node) {
		return (type, data) => {
			if (node.caret !== null) this.caret = node.caret;
			this.send(node, type, data);
		};
	}
	// After a node did something with a key or a click: when no display came of it, the
	// caret may have moved, and is shown.
	settle(node) {
		if (node.caret !== null) this.caret = node.caret;
		if (this.focused === node) this.paint();
	}
	key({ key, ctrl = false, alt = false, shift = false, meta = false }) {
		const event = { key, ctrl, alt, shift, meta };
		const before = this.focused;
		if (before !== null && this.send(before, "keydown", event)?.prevent === true) return;
		if (key === "Tab") return this.moveFocus(shift ? -1 : 1);
		if (key === "PageDown" || key === "PageUp") return this.page(key === "PageDown" ? 1 : -1);
		// The message may have changed the tree: the node is the one that has the focus now.
		const focused = this.focused;
		if (focused?.onKey(event, this.senderOf(focused)) === true) return this.settle(focused);
		if (key === "ArrowDown") this.moveFocus(1);
		else if (key === "ArrowUp") this.moveFocus(-1);
	}
	// A page down, or up: of the box that scrolls around the focus, or of the screen.
	page(direction) {
		const box = this.scrollerOf(this.focused);
		if (box !== null) this.scrollBox(box, direction * Math.max(1, box.innerHeight - 1));
		else this.scroll(direction * Math.max(1, this.rows - 1));
	}
	// The nearest node, from one up, that is so.
	nearest(node, is) {
		for (let current = node; current !== null; current = current.parent)
			if (is(current)) return current;
		return null;
	}
	// A press of the first button: what is there, or the nearest one around it that can have
	// the focus, takes it.
	mouseDown(x, y) {
		const hit = this.nodeAt(x, y);
		if (hit === null) return;
		const draggable = this.nearest(hit, (node) => node.isDraggable);
		this.pressed = { key: hit.key, draggableKey: draggable?.key ?? null, x, y };
		const focusable = this.nearest(hit, (node) => node.isFocusable);
		if (focusable !== null) this.focus(focusable);
	}
	// A click is a press and a let go on the same node, with no drag between.
	click(x, y) {
		this.mouseDown(x, y);
		this.mouseUp(x, y);
	}
	// Where something can be dropped: the nearest node that reacts to `drop`.
	dropTargetOf(node) {
		return this.nearest(
			node,
			(current) => reactionTo(current.element.events.drop, { type: "drop" }) !== null,
		);
	}
	mouseMove(x, y) {
		if (this.pressed === null) return;
		if (this.drag === null) {
			const dragged = this.nodeOf(this.pressed.draggableKey);
			if (dragged === null || (x === this.pressed.x && y === this.pressed.y)) return;
			this.drag = this.dragOf(dragged.path, dragged.attrs.dragtype);
			this.draggedKey = dragged.key;
			this.send(dragged, "dragstart", { pointer: pointerOn(x, y) });
		}
		this.overKey = this.dropTargetOf(this.nodeAt(x, y))?.key ?? null;
		this.paint();
	}
	mouseUp(x, y) {
		const pressed = this.pressed;
		this.pressed = null;
		if (this.drag === null) {
			const hit = this.nodeAt(x, y);
			if (pressed === null || hit === null || hit.key !== pressed.key) return;
			const clicked = this.nearest(hit, (node) => node.isFocusable) ?? hit;
			clicked.onClick(this.senderOf(clicked), x - clicked.x);
			this.settle(clicked);
			return;
		}
		const over = this.dropTargetOf(this.nodeAt(x, y));
		if (over !== null) this.send(over, "drop", { pointer: pointerOn(x, y) });
		const dragged = this.nodeOf(this.draggedKey);
		if (dragged !== null) this.send(dragged, "dragend", {});
		this.drag = null;
		this.draggedKey = null;
		this.overKey = null;
		this.paint();
	}
	wheel(x, y, rows) {
		const box = this.scrollerOf(this.nodeAt(x, y));
		if (box !== null) this.scrollBox(box, rows);
		else this.scroll(rows);
	}
	input(data) {
		for (const event of eventsOf(data)) {
			if (event instanceof Mouse) event.happenOn(this);
			else this.key(event);
		}
	}
}

// A terminal

// What the mouse did, on a cell counted from 0.
export class Mouse {
	constructor(x, y) {
		this.x = x;
		this.y = y;
	}
	happenOn(_target) {}
}
// The first button pressed.
export class MouseDown extends Mouse {
	happenOn(target) {
		target.mouseDown(this.x, this.y);
	}
}
// The mouse moved with the first button held.
export class MouseMove extends Mouse {
	happenOn(target) {
		target.mouseMove(this.x, this.y);
	}
}
// The first button let go.
export class MouseUp extends Mouse {
	happenOn(target) {
		target.mouseUp(this.x, this.y);
	}
}
// The wheel turned: rows down, or up when they are less than 0.
export class Wheel extends Mouse {
	constructor(x, y, rows) {
		super(x, y);
		this.rows = rows;
	}
	happenOn(target) {
		target.wheel(this.x, this.y, this.rows);
	}
}

// What a terminal sends for the keys that aren't a character.
const SEQUENCES = {
	"\r": { key: "Enter" },
	"\n": { key: "Enter" },
	"\t": { key: "Tab" },
	"\x7f": { key: "Backspace" },
	"\b": { key: "Backspace" },
	[`${ESC}[A`]: { key: "ArrowUp" },
	[`${ESC}[B`]: { key: "ArrowDown" },
	[`${ESC}[C`]: { key: "ArrowRight" },
	[`${ESC}[D`]: { key: "ArrowLeft" },
	[`${ESC}[H`]: { key: "Home" },
	[`${ESC}[F`]: { key: "End" },
	[`${ESC}OA`]: { key: "ArrowUp" },
	[`${ESC}OB`]: { key: "ArrowDown" },
	[`${ESC}OC`]: { key: "ArrowRight" },
	[`${ESC}OD`]: { key: "ArrowLeft" },
	[`${ESC}OH`]: { key: "Home" },
	[`${ESC}OF`]: { key: "End" },
	[`${ESC}[1~`]: { key: "Home" },
	[`${ESC}[4~`]: { key: "End" },
	[`${ESC}[Z`]: { key: "Tab", shift: true },
	[`${ESC}[3~`]: { key: "Delete" },
	[`${ESC}[5~`]: { key: "PageUp" },
	[`${ESC}[6~`]: { key: "PageDown" },
};
// The mouse (SGR reports): what it did, and on which cell, counted from 1. Pressed or moved
// is M, let go is m. Of the button's number, 32 says it moved, 64 that it is the wheel (66 and 67
// are the one that turns sideways), 128 that it is one of those past the third.
// Sticky: each is tried where the data is read up to.
const MOUSE = new RegExp(`${ESC}\\[<(\\d+);(\\d+);(\\d+)([Mm])`, "y");
const ESCAPE_SEQUENCE = new RegExp(`${ESC}(?:\\[[0-9;<]*[A-Za-z~]|O[A-Za-z])`, "y");

const mouseEvent = (button, x, y, isPress) => {
	if ((button & 128) !== 0) return null;
	if ((button & 64) !== 0 && (button & 2) !== 0) return null;
	if ((button & 64) !== 0) return new Wheel(x, y, (button & 1) === 0 ? -WHEEL_ROWS : WHEEL_ROWS);
	if ((button & 3) !== 0) return null;
	if (!isPress) return new MouseUp(x, y);
	return (button & 32) !== 0 ? new MouseMove(x, y) : new MouseDown(x, y);
};

export const eventsOf = (data) => {
	const events = [];
	// A key is what a person sees as one character, however many code points it takes: the
	// data is cut in those once, and a sequence read meanwhile skips those it took.
	let at = 0;
	let start = 0;
	for (const grapheme of graphemesOf(data)) {
		const end = start + grapheme.length;
		start = end;
		while (at < end) {
			MOUSE.lastIndex = at;
			ESCAPE_SEQUENCE.lastIndex = at;
			const mouse = MOUSE.exec(data);
			const sequence = mouse === null ? ESCAPE_SEQUENCE.exec(data) : null;
			if (mouse !== null) {
				const [whole, button, x, y, pressed] = mouse;
				const event = mouseEvent(Number(button), Number(x) - 1, Number(y) - 1, pressed === "M");
				if (event !== null) events.push(event);
				at += whole.length;
			} else if (sequence !== null) {
				if (sequence[0] in SEQUENCES) events.push(SEQUENCES[sequence[0]]);
				at += sequence[0].length;
			} else {
				// What is left of the grapheme: all of it, unless a sequence took its start.
				const char = data.slice(at, end);
				at = end;
				const code = char.codePointAt(0);
				if (char in SEQUENCES) events.push(SEQUENCES[char]);
				else if (char === ESC) events.push({ key: "Escape" });
				// Ctrl with a letter is sent as the letter's place in the alphabet. The other control
				// characters are no key.
				else if (code >= 1 && code < 27)
					events.push({ key: String.fromCodePoint(code + 96), ctrl: true });
				else if (code >= 32 && code !== 0x7f) events.push({ key: char });
			}
		}
	}
	return events;
};

// The terminal's other screen, no cursor, the mouse reported (presses, moves while a button is
// held, as SGR); and back.
const TAKE = `${ESC}[?1049h${ESC}[?25l${ESC}[?1000h${ESC}[?1002h${ESC}[?1006h`;
const GIVE_BACK = `${ESC}[?1006l${ESC}[?1002l${ESC}[?1000l${ESC}[?25h${ESC}[?1049l`;

export const attachTerminal = (target, input, output, quit) => {
	// A terminal that doesn't say its size (it is 0 by 0) leaves the target the size it has.
	const resize = () => target.resize(output.columns || target.columns, output.rows || target.rows);
	const onData = (data) => {
		// What came before it in the same data is done first: they were typed in that order.
		const [typed, ...after] = String(data).split("\x03");
		if (typed !== "") target.input(typed);
		if (after.length > 0) quit();
	};
	input.setRawMode?.(true);
	input.setEncoding?.("utf8");
	input.resume?.();
	input.on("data", onData);
	output.on?.("resize", resize);
	output.write(TAKE);
	target.write = (text) => output.write(text);
	resize();
	return () => {
		target.write = null;
		target.written = null;
		input.off("data", onData);
		output.off?.("resize", resize);
		input.setRawMode?.(false);
		input.pause?.();
		output.write(GIVE_BACK);
	};
};
