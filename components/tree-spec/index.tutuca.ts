// The tree spec's components (index.js as a pure-tutuca module): the tree of instances as SVG,
// with an arrow for every message where its address leads, and the queue, the responses in
// flight, the script and the observations as HTML; an Explorer steps through a scenario's state
// graph. model.js (JS, the page's) turns the exported JSON into the fields these are made of.
import {
	button,
	defs,
	details,
	div,
	each,
	field,
	g,
	h,
	h2,
	h3,
	li,
	lookupBind,
	ol,
	p,
	path,
	pre,
	pushView,
	rect,
	render,
	renderEach,
	renderIt,
	section,
	send,
	seqItem,
	sourceKey,
	span,
	summary,
	svg,
	text,
	ul,
	when,
} from "tutuca/view";

// Geometry, in SVG units: a node's box (model.js's NODE_W and NODE_H).
const NODE_W = 128;
const NODE_H = 54;
const HALF_W = 64;
const HALF_H = 27;
const QUARTER_W = 32;
const QUARTER_H = 13.5;

// Colors by message mode and by how its address resolves.
const COLORS: { [mode: string]: string } = {
	send: "#2563eb",
	notify: "#9333ea",
	request: "#d97706",
	response: "#059669",
	misroute: "#dc2626",
	meant: "#9ca3af",
};
const MODES = ["send", "notify", "request", "response", "misroute", "meant"];

/** The color of a mode or a status. */
function colorOf(mode: string): string {
	return COLORS[mode] ?? "";
}

// ---- the tree, as SVG ---------------------------------------------------------------
export type Local = { name: string; value: string };
export type Edge = {
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	lx: number;
	ly: number;
	step: string;
	dash: string;
};

export interface InstanceNotifies {
	/** To the World: its box was clicked. */
	picked(id: number): void;
}

export type Instance = {
	kind: string;
	id: number;
	control: string;
	locals: Local[];
	slots: Slot[];
	x: number;
	y: number;
	selected: boolean;
	readonly left: number;
	readonly top: number;
	readonly title: string;
	readonly localsText: string;
	readonly stroke: string;
	readonly strokeWidth: number;
	readonly titleY: number;
	readonly localsY: number;
	readonly controlY: number;
	readonly hasControl: boolean;
	readonly edges: Edge[];
	find(id: number): Instance | null;
};
export const Instance = {
	defaults: {
		kind: "",
		id: 0,
		control: "",
		locals: [],
		slots: [],
		x: 0,
		y: 0,
		selected: false,
	},
	constraints: { id: { int: true, min: 0 } },
	queries: {
		get left(): number {
			return this.x - HALF_W;
		},
		get top(): number {
			return this.y - HALF_H;
		},
		get title(): string {
			return `${this.kind} #${this.id}`;
		},
		get localsText(): string {
			return this.locals.map((l) => `${l.name}=${l.value}`).join("  ");
		},
		get stroke(): string {
			return this.selected ? "#2563eb" : "#64748b";
		},
		get strokeWidth(): number {
			return this.selected ? 3 : 1.5;
		},
		get titleY(): number {
			return this.y - 6;
		},
		get localsY(): number {
			return this.y + 14;
		},
		get controlY(): number {
			return this.top - 6;
		},
		get hasControl(): boolean {
			return this.control !== "";
		},
		// One line from this node to each child, with the step it takes.
		get edges(): Edge[] {
			return this.slots.flatMap((slot) =>
				slot.items.map((item) => ({
					x1: this.x,
					y1: this.y + HALF_H,
					x2: item.x,
					y2: item.y - HALF_H,
					lx: (this.x + item.x) / 2 + 4,
					ly: (this.y + item.y) / 2,
					step: item.step,
					dash: item.cleared ? "4 3" : "",
				})),
			);
		},
		/** The instance with id in this subtree: this one or one below; null when none is. */
		find(id: number): Instance | null {
			if (this.id === id) return this;
			const found = this.slots.map((slot) => slot.find(id)).find((x) => x !== null);
			return found === undefined ? null : found;
		},
	},
	view: g(
		{ class: "ts-instance" },
		each(
			field("edges"),
			g(
				{},
				path({
					d: lookupBind("line"),
					stroke: "#94a3b8",
					"stroke-dasharray": field("dash"),
					fill: "none",
				}),
				text({ x: field("lx"), y: field("ly"), "font-size": "11", fill: "#475569" }, field("step")),
			),
			"edges",
		),
		g(
			{ class: "cursor-pointer", "on:click": send("pick") },
			rect({
				x: field("left"),
				y: field("top"),
				width: NODE_W,
				height: NODE_H,
				rx: 8,
				fill: "#ffffff",
				stroke: field("stroke"),
				"stroke-width": field("strokeWidth"),
			}),
			text(
				{
					x: field("x"),
					y: field("titleY"),
					"text-anchor": "middle",
					"font-size": "13",
					"font-weight": "bold",
				},
				field("title"),
			),
			text(
				{
					x: field("x"),
					y: field("localsY"),
					"text-anchor": "middle",
					"font-size": "11",
					fill: "#334155",
				},
				field("localsText"),
			),
			when(
				field("hasControl"),
				text(
					{
						x: field("x"),
						y: field("controlY"),
						"text-anchor": "middle",
						"font-size": "11",
						fill: "#9333ea",
					},
					"⟨",
					field("control"),
					"⟩",
				),
				null,
			),
		),
		each(field("slots"), renderIt()),
	),
	views: {
		// The details of the selected instance, as HTML.
		card: div(
			{ class: "flex flex-col gap-1" },
			h3(
				{ class: "font-bold" },
				field("title"),
				when(field("hasControl"), span({ class: "badge badge-sm ml-2" }, field("control")), null),
			),
			ul(
				{ class: "text-sm" },
				each(
					field("locals"),
					li(
						{},
						span({ class: "font-mono" }, field("name")),
						" = ",
						span({ class: "font-mono" }, field("value")),
					),
				),
			),
			ul({ class: "text-sm" }, each(field("slots"), renderIt("summary"))),
		),
	},
	on: {
		// A click on its box: the World selects it.
		pick: {
			run(next, [], ctx) {
				ctx.notify("picked", [this.id]);
			},
		},
		// The World's selection is id: it and its subtree mark whether they are it.
		markSelected: {
			pure: true,
			run(next, [id]: [number]) {
				next.selected = this.id === id;
				next.slots = this.slots.map((slot) => tutuca.apply(slot, "markSelected", id));
			},
		},
	},
	loops: {
		edges: {
			enrich(key: number, e: Edge) {
				return { line: `M ${e.x1} ${e.y1} L ${e.x2} ${e.y2}` };
			},
		},
	},
};

// A slot: a field, a list or a map of children.
export type Slot = {
	name: string;
	type: "field" | "list" | "map" | "none";
	items: Item[];
	readonly count: number;
	readonly cleared: number;
	find(id: number): Instance | null;
};
export const Slot = {
	defaults: { name: "", type: "field", items: [] },
	queries: {
		get count(): number {
			return this.items.filter((item) => !item.cleared).length;
		},
		get cleared(): number {
			return this.items.length - this.count;
		},
		/** The instance with id under this slot, or null. */
		find(id: number): Instance | null {
			const found = this.items.map((item) => item.find(id)).find((x) => x !== null);
			return found === undefined ? null : found;
		},
	},
	view: g({}, each(field("items"), renderIt())),
	on: {
		markSelected: {
			pure: true,
			run(next, [id]: [number]) {
				next.items = this.items.map((item) => tutuca.apply(item, "markSelected", id));
			},
		},
	},
	views: {
		summary: li(
			{},
			span({ class: "font-mono" }, field("name")),
			": ",
			field("type"),
			", ",
			field("count"),
			when(field("cleared"), span({}, " (", field("cleared"), " cleared)"), null),
		),
	},
};

// One place in a slot: an instance, or the tombstone a cleared item leaves (M3).
export type Item = {
	key: string;
	step: string;
	cleared: boolean;
	node: Instance | null;
	x: number;
	y: number;
	readonly left: number;
	readonly top: number;
	find(id: number): Instance | null;
};
export const Item = {
	defaults: { key: "", step: "", cleared: false, node: null, x: 0, y: 0 },
	queries: {
		get left(): number {
			return this.x - QUARTER_W;
		},
		get top(): number {
			return this.y - QUARTER_H;
		},
		/** The instance with id at this place or under it, or null. */
		find(id: number): Instance | null {
			return this.node === null ? null : this.node.find(id);
		},
	},
	view: when(
		field("cleared"),
		g(
			{},
			rect({
				x: field("left"),
				y: field("top"),
				width: HALF_W,
				height: HALF_H,
				rx: 6,
				fill: "#f1f5f9",
				stroke: "#94a3b8",
				"stroke-dasharray": "4 3",
			}),
			text(
				{
					x: field("x"),
					y: field("y"),
					dy: 4,
					"text-anchor": "middle",
					"font-size": "11",
					fill: "#64748b",
				},
				"cleared",
			),
		),
		render(field("node")),
	),
	on: {
		markSelected: {
			pure: true,
			run(next, [id]: [number]) {
				if (this.node !== null) next.node = tutuca.apply(this.node, "markSelected", id);
			},
		},
	},
};

// ---- messages and observations, as HTML ---------------------------------------------
// A message's note's class, by its status.
const NOTE_CLASS: { [status: string]: string } = {
	ok: "text-success",
	host: "text-success",
	misroute: "text-error font-bold",
	stale: "text-warning",
	orphaned: "text-warning",
};

export interface MessageNotifies {
	/** To the World: the message pointed at, by its index; -1 when none is. */
	focused(index: number): void;
}

export type Message = {
	index: number;
	mode: "send" | "notify" | "request" | "response";
	name: string;
	args: string;
	request: number;
	urgent: boolean;
	result: string;
	from: string;
	to: string;
	hop: boolean;
	note: string;
	status: "ok" | "host" | "misroute" | "stale" | "orphaned";
	readonly color: string;
	readonly label: string;
	readonly call: string;
	readonly route: string;
	readonly noteClass: string;
	readonly border: string;
};
export const Message = {
	meta: {
		"https://tutuca.dev/meta/classes": {
			classes: "text-success text-success text-error font-bold text-warning text-warning",
		},
	},
	defaults: {
		index: 0,
		mode: "send",
		name: "",
		args: "",
		request: 0,
		urgent: false,
		result: "",
		from: "",
		to: "",
		hop: false,
		note: "",
		status: "ok",
	},
	constraints: { index: { int: true, min: 0 }, request: { int: true, min: -1 } },
	queries: {
		get color(): string {
			return colorOf(this.mode);
		},
		get label(): string {
			const id = this.request === -1 ? "" : ` ${this.request}`;
			return `${this.mode}${id}`;
		},
		get call(): string {
			return this.result === "" ? `${this.name}(${this.args})` : `${this.name} → ${this.result}`;
		},
		get route(): string {
			return this.hop ? `${this.from} ↑ (last hop ${this.to})` : `${this.from} → ${this.to}`;
		},
		get noteClass(): string {
			return NOTE_CLASS[this.status] ?? "";
		},
		get border(): string {
			return `border-left: 4px solid ${colorOf(this.mode)}`;
		},
	},
	view: li(
		{
			class: "bg-base-100 px-3 py-1 text-sm",
			style: field("border"),
			"on:mouseenter": send("focus"),
			"on:mouseleave": send("blur"),
		},
		div(
			{ class: "flex items-center gap-2" },
			span({ class: "badge badge-sm w-24 shrink-0" }, field("label")),
			span({ class: "font-mono" }, field("call")),
			when(field("urgent"), span({ class: "badge badge-sm badge-warning" }, "urgent"), null),
		),
		div({ class: "font-mono text-xs opacity-70" }, field("route")),
		div({ class: field("noteClass") }, field("note")),
	),
	on: {
		focus: {
			run(next, [], ctx) {
				ctx.notify("focused", [this.index]);
			},
		},
		blur: {
			run(next, [], ctx) {
				ctx.notify("focused", [-1]);
			},
		},
	},
};

// What happened, as the model observes it; bad marks what breaks a property.
export type Observation = { kind: string; text: string; bad: boolean };
export const Observation = {
	defaults: { kind: "", text: "", bad: false },
	view: li({}, span({ class: "badge badge-xs mr-2 w-20 shrink-0" }, field("kind")), field("text")),
	views: {
		fresh: li(
			{ class: "font-bold" },
			span({ class: "badge badge-xs badge-primary mr-2 w-20 shrink-0" }, field("kind")),
			field("text"),
		),
		bad: li(
			{ class: "font-bold text-error" },
			span({ class: "badge badge-xs badge-error mr-2 w-20 shrink-0" }, field("kind")),
			field("text"),
		),
	},
};

// ---- a state --------------------------------------------------------------------------
/** A titled section of the side column. */
function panel(title: string, body: unknown): unknown {
	return section(
		{ class: "rounded-box bg-base-200 p-3" },
		h3({ class: "mb-2 font-bold" }, title),
		body,
	);
}

export type Arrow = { d: string; status: string; msg: number };
export type Marker = { id: string; color: string; label: string; swatch: string };

export type World = {
	policy: "by-path" | "by-path-checked" | "by-identity" | "anchored";
	gran: "turn" | "per-hop";
	tree: Instance;
	hostX: number;
	hostY: number;
	width: number;
	height: number;
	queue: Message[];
	inflight: Message[];
	arrows: Arrow[];
	script: string[];
	obs: Observation[];
	quiescent: boolean;
	selected: number;
	focused: number;
	seen: number;
	readonly viewBox: string;
	readonly hostLeft: number;
	readonly hostTop: number;
	readonly hostEdge: string;
	readonly selectedNode: Instance | null;
	readonly hasSelection: boolean;
	readonly markers: Marker[];
};
export const World = {
	defaults: {
		policy: "by-path",
		gran: "turn",
		hostX: 0,
		hostY: 0,
		width: 300,
		height: 200,
		queue: [],
		inflight: [],
		arrows: [],
		script: [],
		obs: [],
		quiescent: false,
		selected: -1,
		focused: -1,
		seen: 0,
	},
	constraints: {
		width: { min: 1 },
		height: { min: 1 },
		selected: { int: true, min: -1 },
		focused: { int: true, min: -1 },
		seen: { int: true, min: 0 },
	},
	queries: {
		get viewBox(): string {
			return `0 0 ${this.width} ${this.height}`;
		},
		get hostLeft(): number {
			return this.hostX - HALF_W;
		},
		get hostTop(): number {
			return this.hostY - HALF_H;
		},
		get hostEdge(): string {
			return `M ${this.hostX} ${this.hostY + HALF_H} L ${this.tree.x} ${this.tree.y - HALF_H}`;
		},
		get selectedNode(): Instance | null {
			return this.tree.find(this.selected);
		},
		get hasSelection(): boolean {
			return this.selectedNode !== null;
		},
		// The arrowheads and the legend, one per color.
		get markers(): Marker[] {
			return MODES.map((mode) => ({
				id: `ts-arrow-${mode}`,
				color: colorOf(mode),
				label: mode === "meant" ? "where the address was meant to go" : mode,
				swatch: `color: ${colorOf(mode)}`,
			}));
		},
	},
	view: div(
		{ class: "grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" },
		div(
			{ class: "flex flex-col gap-2" },
			div(
				{ class: "flex flex-wrap gap-2 text-sm" },
				span({ class: "badge" }, "policy: ", field("policy")),
				span({ class: "badge" }, "granularity: ", field("gran")),
				when(
					field("quiescent"),
					span({ class: "badge badge-success" }, "nothing left to happen"),
					null,
				),
			),
			svg(
				{
					class: "h-auto max-w-full rounded-box border border-base-300 bg-base-100",
					width: field("width"),
					viewBox: field("viewBox"),
					xmlns: "http://www.w3.org/2000/svg",
				},
				defs(
					{},
					each(
						field("markers"),
						h(
							"marker",
							{
								id: field("id"),
								viewBox: "0 0 10 10",
								refX: "9",
								refY: "5",
								markerWidth: "7",
								markerHeight: "7",
								orient: "auto-start-reverse",
							},
							path({ d: "M 0 0 L 10 5 L 0 10 z", fill: field("color") }),
						),
					),
				),
				g(
					{},
					path({ d: field("hostEdge"), stroke: "#94a3b8", fill: "none" }),
					rect({
						x: field("hostLeft"),
						y: field("hostTop"),
						width: NODE_W,
						height: NODE_H,
						rx: 8,
						fill: "#f8fafc",
						stroke: "#0f172a",
					}),
					text(
						{
							x: field("hostX"),
							y: field("hostY"),
							dy: 5,
							"text-anchor": "middle",
							"font-weight": "bold",
						},
						"host",
					),
				),
				render(field("tree")),
				each(
					field("arrows"),
					path({
						d: field("d"),
						fill: "none",
						stroke: lookupBind("color"),
						"stroke-width": lookupBind("width"),
						"stroke-dasharray": lookupBind("dash"),
						"marker-end": lookupBind("marker"),
						opacity: lookupBind("opacity"),
					}),
					"arrows",
				),
			),
			div(
				{ class: "flex flex-wrap gap-3 text-xs" },
				each(
					field("markers"),
					span(
						{ class: "flex items-center gap-1" },
						span({ style: field("swatch") }, "■"),
						field("label"),
					),
				),
			),
		),
		div(
			{ class: "flex flex-col gap-3" },
			panel(
				"Selected",
				when(
					field("hasSelection"),
					render(field("selectedNode"), "card"),
					p({ class: "text-sm opacity-70" }, "Click a component in the tree to see its state."),
				),
			),
			panel("Queue", ol({ class: "flex flex-col gap-1" }, renderEach(field("queue")))),
			panel("In flight", ul({ class: "flex flex-col gap-1" }, renderEach(field("inflight")))),
			panel(
				"Script",
				ul({ class: "font-mono text-sm" }, each(field("script"), li({}, lookupBind("value")))),
			),
			panel(
				"Observations",
				ol(
					{ class: "flex flex-col gap-0.5 text-sm" },
					each(field("obs"), pushView(lookupBind("view"), renderIt()), "obs"),
				),
			),
		),
	),
	loops: {
		arrows: {
			enrich(key: number, a: Arrow) {
				const focused = this.focused === -1 || this.focused === a.msg;
				return {
					color: colorOf(a.status),
					marker: `url(#ts-arrow-${a.status})`,
					dash: a.status === "meant" ? "5 4" : "",
					width: this.focused === a.msg ? 3 : 2,
					opacity: focused ? 1 : 0.2,
				};
			},
		},
		obs: {
			enrich(key: number, value: Observation) {
				return { view: value.bad ? "bad" : key >= this.seen ? "fresh" : "main" };
			},
		},
	},
	on: {
		// How many of its observations are old news.
		markSeen: {
			pure: true,
			constraints: { seen: { int: true, min: 0 } },
			run(next, [seen]: [number]) {
				next.seen = seen;
			},
		},
		// From the instance clicked: select it, or unselect it when it was.
		picked: {
			run(next, [id]: [number], ctx) {
				ctx.stopNext();
				const selected = this.selected === id ? -1 : id;
				next.selected = selected;
				next.tree = tutuca.apply(this.tree, "markSelected", selected);
			},
		},
		focused: {
			run(next, [index]: [number], ctx) {
				ctx.stopNext();
				next.focused = index;
			},
		},
	},
};

// ---- the program and the explorer ------------------------------------------------------
export type Program = { kinds: string[]; host: string; policy: string; gran: string };
export const Program = {
	defaults: { kinds: [], host: "", policy: "", gran: "" },
	view: details(
		{ class: "rounded-box bg-base-200 p-3" },
		summary({ class: "cursor-pointer font-bold" }, "The program"),
		div(
			{ class: "mt-2 grid gap-2 md:grid-cols-2" },
			each(
				field("kinds"),
				pre({ class: "overflow-x-auto rounded bg-base-100 p-2 text-xs" }, lookupBind("value")),
			),
			pre({ class: "overflow-x-auto rounded bg-base-100 p-2 text-xs" }, field("host")),
		),
	),
};

const RULE_HINT: { [rule: string]: string } = {
	env: "an event happens",
	"env-choice": "an event happens",
	respond: "a response arrives",
	run: "the head of the queue runs",
};

export type Choice = { from: number; to: number; rule: string; label: string };

export type Explorer = {
	name: string;
	tier: string;
	title: string;
	blurb: string;
	program: Program;
	states: World[];
	edges: Choice[];
	current: number;
	trail: number[];
	readonly choices: Choice[];
	readonly done: boolean;
	readonly steps: number;
	readonly atStart: boolean;
};
export const Explorer = {
	defaults: { name: "", tier: "", title: "", blurb: "", edges: [], current: 0, trail: [] },
	constraints: { states: { minLength: 1 }, current: { keyOf: "states" } },
	queries: {
		get choices(): Choice[] {
			return this.edges.filter((e) => e.from === this.current);
		},
		get done(): boolean {
			return this.choices.length === 0;
		},
		get steps(): number {
			return this.trail.length;
		},
		get atStart(): boolean {
			return this.trail.length === 0;
		},
	},
	view: div(
		{ class: "flex flex-col gap-4" },
		div(
			{},
			h2(
				{ class: "text-xl font-bold" },
				span({ class: "badge mr-2" }, field("tier")),
				field("title"),
			),
			p({ class: "max-w-3xl" }, field("blurb")),
		),
		render(field("program")),
		section(
			{ class: "flex flex-col gap-2 rounded-box border border-base-300 p-3" },
			div(
				{ class: "flex flex-wrap items-center gap-2" },
				span({ class: "font-bold" }, "Step ", field("steps"), ": what happens next?"),
				button(
					{ class: "btn btn-sm", "on:click": send("back"), disabled: field("atStart") },
					"← Back",
				),
				button(
					{ class: "btn btn-sm", "on:click": send("restart"), disabled: field("atStart") },
					"Restart",
				),
			),
			when(
				field("done"),
				p(
					{ class: "text-sm opacity-70" },
					"Nothing more can happen: no events left, nothing queued or in flight.",
				),
				div(
					{ class: "flex flex-wrap gap-2" },
					each(
						field("choices"),
						button(
							{
								class: "btn btn-sm btn-outline",
								title: lookupBind("hint"),
								"on:click": send("go", sourceKey()),
							},
							field("label"),
						),
						"choices",
					),
				),
			),
		),
		render(seqItem("states", "current")),
	),
	loops: {
		choices: {
			enrich(key: number, value: Choice) {
				return { hint: RULE_HINT[value.rule] ?? value.rule };
			},
		},
	},
	on: {
		// The choice at that index in choices: move to the state it leads to.
		go: {
			constraints: { choice: { int: true, min: 0 } },
			run(next, [choice]: [number]) {
				const edge = this.choices[choice];
				if (edge === undefined) return;
				const to = edge.to;
				const target = this.states[to];
				const here = this.states[this.current];
				next.trail.push(this.current);
				next.current = to;
				// What was observed before this step is old news in the next state.
				if (target !== undefined && here !== undefined)
					next.states[to] = tutuca.apply(target, "markSeen", here.obs.length);
			},
		},
		back: {
			run(next, []: []) {
				const prev = next.trail.pop();
				if (prev !== undefined) next.current = prev;
			},
		},
		restart: {
			run(next, []: []) {
				next.current = 0;
				next.trail = [];
			},
		},
	},
};
