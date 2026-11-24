// The traces view (traces.js as a pure-tutuca module): the trail's log by what caused what, as
// spans.js reads it, under the tour. A list of traces, one per event, and the picked one as a
// waterfall: a row per span, indented under the span that sent it, with a bar from when it
// started to when everything it caused was done, the part its own transaction took solid.
//
// The log and the nodes are the trail's, any JSON (unknown here): entryOf reads an entry's
// members, and tracesOf is spans.js's, the tree walk that orders the spans a stack.
import { get, itemsOf, toJson } from "tutuca/data";
import {
	button,
	code,
	div,
	each,
	field,
	li,
	ol,
	p,
	pre,
	send,
	sourceKey,
	span,
	when,
} from "tutuca/view";

const EVENT_SPAN = "event";
const NONE: unknown[] = [];
const PATH_SPAN = "path";

// ---- the log, as spans.js reads it -------------------------------------------------------
/** An entry of the trail's log, its members read as spans.js reads them. */
type Entry = {
	click: unknown;
	kind: unknown;
	seq: number | null;
	cause: unknown;
	eventType: unknown;
	name: unknown;
	args: unknown;
	from: unknown;
	to: unknown;
	key: unknown;
	mode: unknown;
	outcome: unknown;
	n: unknown;
	watch: unknown;
	emitted: unknown;
	unhandled: unknown;
	error: unknown;
};
function entryOf(u: unknown): Entry {
	const seq = get(u, "seq");
	return {
		click: get(u, "click"),
		kind: get(u, "kind"),
		seq: typeof seq === "number" ? seq : null,
		cause: get(u, "cause"),
		eventType: get(u, "eventType"),
		name: get(u, "name"),
		args: get(u, "args"),
		from: get(u, "from"),
		to: get(u, "to"),
		key: get(u, "key"),
		mode: get(u, "mode"),
		outcome: get(u, "outcome"),
		n: get(u, "n"),
		watch: get(u, "watch"),
		emitted: get(u, "emitted"),
		unhandled: get(u, "unhandled"),
		error: get(u, "error"),
	};
}

/** A value in a template, as JavaScript writes it there. */
function text(u: unknown): string {
	if (typeof u === "string") return u;
	if (typeof u === "number" || typeof u === "boolean") return String(u);
	if (u === null) return "null";
	if (u === undefined) return "undefined";
	return toJson(u, 0);
}
/** a ?? b. */
function or(a: unknown, b: unknown): unknown {
	return a === null || a === undefined ? b : a;
}
/** A key, as indexing an object with it reads it. */
function keyText(u: unknown): string {
	return text(u);
}

// What a span's status is for each outcome a transition has.
function statusOf(outcome: unknown): string {
	if (outcome === "handled" || outcome === "passed" || outcome === "asked") return "ok";
	if (outcome === "unhandled") return "unset";
	if (
		outcome === "failed" ||
		outcome === "stale" ||
		outcome === "orphaned" ||
		outcome === "lost" ||
		outcome === "dropped"
	)
		return "error";
	return "unset";
}
const WORST = ["ok", "unset", "error"];
function worst(a: string, b: string): string {
	return WORST.indexOf(a) >= WORST.indexOf(b) ? a : b;
}

function callText(name: unknown, args: unknown): string {
	return `${text(name)}(${itemsOf(or(args, NONE))
		.map((arg) => toJson(arg, 0))
		.join(", ")})`;
}

export type SpanEvent = { name: string; attributes: { [key: string]: unknown } };
export type Span = {
	id: string;
	parent: string | null;
	depth: number;
	name: string;
	mode: string;
	key: unknown;
	place: unknown;
	comp: unknown;
	status: string;
	note: unknown;
	watch: unknown;
	start: number;
	selfEnd: number;
	end: number;
	attributes: { [key: string]: unknown };
	events: SpanEvent[];
};
export type Trace = { id: unknown; title: string; status: string; ticks: number; spans: Span[] };

function placeOf(nodes: unknown, key: unknown): unknown {
	return get(nodes, keyText(key));
}

// What a task's entry says happened in it, as span events.
function eventsOf(entry: Readonly<Entry>): SpanEvent[] {
	const events: SpanEvent[] = [];
	for (const e of itemsOf(or(entry.emitted, NONE))) {
		events.push({
			name: `emitted ${text(get(e, "kind"))} ${text(get(e, "name"))}`,
			attributes: { "tutuca.args": or(get(e, "args"), NONE) },
		});
	}
	for (const unhandled of itemsOf(or(entry.unhandled, NONE))) {
		events.push({ name: "unhandled", attributes: { "tutuca.message": unhandled } });
	}
	const error = entry.error;
	if (error !== null && error !== undefined) {
		events.push({
			name: "exception",
			attributes: {
				"exception.type": or(get(error, "name"), "Error"),
				"exception.message": or(get(error, "message"), text(error)),
			},
		});
	}
	return events;
}

function taskSpan(entry: Readonly<Entry>, nodes: unknown, start: number): Span {
	const attributes: { [key: string]: unknown } = {
		"tutuca.mode": entry.mode,
		"tutuca.from": entry.from,
		"tutuca.to": entry.to,
		"tutuca.args": entry.args,
		"tutuca.outcome": entry.outcome,
		"tutuca.entry": or(entry.n, null),
	};
	if (entry.watch !== null && entry.watch !== undefined) attributes["tutuca.watch"] = entry.watch;
	const node = placeOf(nodes, entry.key);
	return {
		id: text(entry.seq),
		parent: entry.cause === null ? EVENT_SPAN : text(entry.cause),
		depth: 0,
		name: `${text(entry.mode)} ${text(entry.name)}`,
		mode: text(entry.mode),
		key: entry.key,
		place: or(get(node, "label"), entry.to),
		comp: or(get(node, "comp"), ""),
		status: statusOf(entry.outcome),
		note: entry.outcome,
		watch: or(entry.watch, null),
		start,
		selfEnd: start + 1,
		end: start + 1,
		attributes,
		events: eventsOf(entry),
	};
}

// The trace of entries, the ones of one click, in the order they were recorded; null when the
// entry it starts with is no longer in the log.
function traceOf(id: unknown, entries: readonly Entry[], nodes: unknown): Trace | null {
	const found = entries.find((entry) => entry.kind === "event");
	const tasks = entries.filter((entry) => entry.seq !== null);
	tasks.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
	const first = found ?? tasks[0];
	if (first === undefined) return null;
	// An event's trace starts with the event; a message an agent sent has none.
	if (found === undefined && first.eventType !== "agent") return null;
	const event = found ?? first;

	const places = entries.filter((entry) => entry.kind === "event" || entry.kind === "walk");
	const firstNode = placeOf(nodes, first.key);
	const root: Span = {
		id: EVENT_SPAN,
		parent: null,
		depth: 0,
		name:
			found === undefined
				? `${text(first.from)} sends ${callText(first.name, first.args)}`
				: `${text(event.eventType)} → ${callText(event.name, event.args)}`,
		mode: "event",
		key: first.key,
		place: or(get(firstNode, "label"), first.to),
		comp: or(get(firstNode, "comp"), ""),
		status: "ok",
		note: "",
		watch: null,
		start: 0,
		selfEnd: 0,
		end: 0,
		attributes: {
			"tutuca.event": first.eventType,
			"tutuca.to": first.to,
			"tutuca.args": first.args,
		},
		events: [],
	};
	const spans: Span[] = [root];
	if (places.length > 0) {
		const eventNode = placeOf(nodes, event.key);
		spans.push({
			id: PATH_SPAN,
			parent: EVENT_SPAN,
			depth: 0,
			name: "read path",
			mode: "path",
			key: event.key,
			place: or(get(eventNode, "label"), event.to),
			comp: or(get(eventNode, "comp"), ""),
			status: "ok",
			note: `${places.length} ${places.length === 1 ? "place" : "places"}`,
			watch: null,
			start: 0,
			selfEnd: places.length,
			end: places.length,
			attributes: { "tutuca.to": event.to },
			// Innermost first, as the markers are read.
			events: places.map((entry) => ({
				name: "read",
				attributes: { "tutuca.place": or(get(placeOf(nodes, entry.key), "label"), "") },
			})),
		});
	}
	tasks.forEach((entry, i) => {
		spans.push(taskSpan(entry, nodes, places.length + i));
	});

	// A span whose sender isn't among them (it went nowhere, or was cut) hangs from the event.
	const ids = spans.map((s) => s.id);
	for (const s of spans) {
		if (s.parent !== null && !ids.includes(s.parent)) s.parent = EVENT_SPAN;
	}
	// The ones a task caused ran after it: from the last back, each end reaches its sender's.
	for (const s of spans.slice().reverse()) {
		const parent = spans.findLast((x) => x.id === s.parent);
		if (parent !== undefined) parent.end = Math.max(parent.end, s.end);
	}
	// The event is over when everything it led to is.
	root.end = Math.max(root.end, 1);
	root.selfEnd = root.end;

	// In the order a tree is read: each span, then what it caused; a stack, a span a turn.
	const ordered: Span[] = [];
	const stack: number[][] = [[0, 0]];
	for (const _ of spans) {
		const top = stack.pop();
		if (top === undefined) continue;
		const s = spans[top[0] ?? 0];
		const depth = top[1] ?? 0;
		if (s === undefined) continue;
		ordered.push({
			id: s.id,
			parent: s.parent,
			name: s.name,
			mode: s.mode,
			key: s.key,
			place: s.place,
			comp: s.comp,
			status: s.status,
			note: s.note,
			watch: s.watch,
			start: s.start,
			selfEnd: s.selfEnd,
			end: s.end,
			attributes: s.attributes,
			events: s.events,
			depth,
		});
		const children = spans
			.map((child, i) => (child.parent === s.id ? i : -1))
			.filter((i) => i >= 0)
			.reverse();
		for (const i of children) stack.push([i, depth + 1]);
	}
	return {
		id,
		title: root.name,
		status: ordered.reduce((status, s) => worst(status, s.status), "ok"),
		ticks: root.end,
		spans: ordered,
	};
}

/** The traces of log (the trail's), the newest first. */
function tracesOf(log: unknown, nodes: unknown): Trace[] {
	const entries = itemsOf(log).map((u) => entryOf(u));
	const clicks: unknown[] = [];
	for (const entry of entries) if (!clicks.includes(entry.click)) clicks.push(entry.click);
	const traces: Trace[] = [];
	for (const click of clicks) {
		const trace = traceOf(
			click,
			entries.filter((entry) => entry.click === click),
			nodes,
		);
		if (trace !== null) traces.push(trace);
	}
	return traces.reverse();
}

// ---- looks --------------------------------------------------------------------------------
function percentOf(n: number, of: number): string {
	return `${((100 * n) / of).toFixed(2)}%`;
}

function spansText(n: number): string {
	return `${n} ${n === 1 ? "span" : "spans"}`;
}

// A span's colour: its status when that says something went wrong, else its mode's. Each is
// the bar of its own transaction, the bar until all it caused was done and what it says.
type Tone = { self: string; extent: string; text: string };
function toneOf(mode: string, status: string): Tone {
	const name = status === "ok" ? mode : status;
	if (name === "event")
		return { self: "bg-primary", extent: "bg-primary/30", text: "text-primary" };
	if (name === "path" || name === "unset")
		return { self: "bg-warning", extent: "bg-warning/30", text: "text-warning" };
	if (name === "notify")
		return { self: "bg-secondary", extent: "bg-secondary/30", text: "text-secondary" };
	if (name === "error") return { self: "bg-error", extent: "bg-error/30", text: "text-error" };
	return { self: "bg-success", extent: "bg-success/30", text: "text-success" };
}
// A trace's status, as the dot before what it says of itself.
function dotOf(status: string): unknown {
	if (status === "ok") return "status status-success";
	if (status === "unset") return "status status-warning";
	if (status === "error") return "status status-error";
	return undefined;
}
// tr-trace, tr-span, tr-now and tr-detail style nothing: they say what a node is.
const TRACE =
	"tr-trace flex flex-col w-full px-2 py-1 border border-base-300 rounded-md text-left cursor-pointer";
const TRACE_SHOWN = "bg-primary/10";
const SPAN =
	"tr-span grid grid-cols-[minmax(0,5fr)_minmax(4rem,4fr)_minmax(0,2fr)] gap-2 items-center px-1.5 py-0.5 rounded text-left cursor-pointer";
const SPAN_NOW = "tr-now bg-primary/15";
const SPAN_OPEN = "bg-base-content/10";
const SPAN_REST = "hover:bg-base-content/10";
const BAR = "absolute inset-y-0 min-w-0.5 rounded-sm";
const NOTE = "text-xs";

export type ListItem = { text: string; about: string; tone: string; dot: unknown; pressed: string };
export type Row = {
	key: unknown;
	rowClass: string;
	extentClass: string;
	selfClass: string;
	noteClass: string;
	indent: string;
	name: string;
	place: unknown;
	comp: unknown;
	hasComp: boolean;
	note: unknown;
	hasNote: boolean;
	watch: string;
	hasWatch: boolean;
	extent: string;
	self: string;
	title: string;
	expanded: string;
};

export type Traces = {
	log: unknown[];
	nodes: unknown;
	trace: number;
	open: string;
	nowTrace: number;
	nowSpan: string;
	readonly traces: Trace[];
	readonly current: Trace | null;
	readonly hasTraces: boolean;
	readonly list: ListItem[];
	readonly rows: Row[];
	readonly hasDetail: boolean;
	readonly detail: string;
};
export const Traces = {
	meta: {
		"https://tutuca.dev/meta/classes": {
			classes: `${TRACE} ${TRACE_SHOWN} ${SPAN} ${SPAN_NOW} ${SPAN_OPEN} ${SPAN_REST} ${BAR} ${NOTE} bg-success bg-success/30 text-success bg-primary bg-primary/30 text-primary bg-warning bg-warning/30 text-warning bg-secondary bg-secondary/30 text-secondary bg-warning bg-warning/30 text-warning bg-error bg-error/30 text-error status status-success status status-warning status status-error`,
		},
	},
	defaults: { log: [], nodes: {}, trace: -1, open: "", nowTrace: -1, nowSpan: "" },
	queries: {
		get traces(): Trace[] {
			return tracesOf(this.log, this.nodes);
		},
		get current(): Trace | null {
			const traces = this.traces;
			return traces.find((trace) => trace.id === this.trace) ?? traces[0] ?? null;
		},
		get hasTraces(): boolean {
			return this.traces.length > 0;
		},
		get list(): ListItem[] {
			const current = this.current;
			const shown = current === null ? -1 : current.id;
			return this.traces.map((trace) => ({
				text: `#${text(trace.id)} ${trace.title}`,
				about: `${spansText(trace.spans.length)} · ${trace.status}`,
				tone: trace.id === shown ? `${TRACE} ${TRACE_SHOWN}` : TRACE,
				dot: dotOf(trace.status),
				pressed: trace.id === shown ? "true" : "false",
			}));
		},
		get rows(): Row[] {
			const trace = this.current;
			if (trace === null) return [];
			const isNow = trace.id === this.nowTrace;
			return trace.spans.map((s) => {
				const tone = toneOf(s.mode, s.status);
				// One background: the step's span, the open one, or the one pointed at.
				const state =
					isNow && s.id === this.nowSpan ? SPAN_NOW : s.id === this.open ? SPAN_OPEN : SPAN_REST;
				return {
					key: s.key,
					rowClass: `${SPAN} ${state}`,
					extentClass: `${BAR} ${tone.extent}`,
					selfClass: `${BAR} ${tone.self}`,
					noteClass: `${NOTE} ${tone.text}`,
					indent: `padding-left: ${s.depth}rem`,
					name: s.name,
					place: s.place,
					comp: s.comp,
					hasComp: s.comp !== "",
					note: s.note,
					hasNote: s.note !== "",
					watch: s.watch === null ? "" : `watch ${text(s.watch)}`,
					hasWatch: s.watch !== null,
					extent: `left: ${percentOf(s.start, trace.ticks)}; width: ${percentOf(s.end - s.start, trace.ticks)}`,
					self: `left: ${percentOf(s.start, trace.ticks)}; width: ${percentOf(s.selfEnd - s.start, trace.ticks)}`,
					title: `ticks ${s.start} to ${s.end}, its own until ${s.selfEnd}`,
					expanded: s.id === this.open ? "true" : "false",
				};
			});
		},
		get hasDetail(): boolean {
			return this.detail !== "";
		},
		// A span as OpenTelemetry names its parts, times in ticks.
		get detail(): string {
			const trace = this.current;
			if (trace === null) return "";
			const s = trace.spans.find((x) => x.id === this.open);
			if (s === undefined) return "";
			return toJson(
				{
					trace_id: trace.id,
					span_id: s.id,
					parent_span_id: s.parent,
					name: s.name,
					start_tick: s.start,
					self_end_tick: s.selfEnd,
					end_tick: s.end,
					status: { code: s.status.toUpperCase(), message: s.note },
					resource: { "tutuca.place": s.place },
					scope: { name: s.comp },
					attributes: s.attributes,
					events: s.events,
				},
				2,
			);
		},
	},
	view: div(
		{ class: "p-4 pt-3 text-sm" },
		when(
			field("hasTraces"),
			div(
				{
					class:
						"grid grid-cols-[minmax(12rem,1fr)_minmax(0,3fr)] max-md:grid-cols-1 gap-4 items-start",
				},
				ol(
					{ class: "flex flex-col gap-1 max-h-72 overflow-y-auto" },
					each(
						field("list"),
						li(
							button(
								{
									class: field("tone"),
									type: "button",
									"aria-pressed": field("pressed"),
									"on:click": send("pickTrace", sourceKey()),
								},
								span({ class: "font-mono wrap-anywhere" }, field("text")),
								span(
									{ class: "flex items-center gap-1.5 text-xs text-base-content/65" },
									span({ class: field("dot") }),
									field("about"),
								),
							),
						),
					),
				),
				div(
					{ class: "flex flex-col gap-0.5 min-w-0" },
					each(
						field("rows"),
						button(
							{
								class: field("rowClass"),
								type: "button",
								"data-step": field("key"),
								"aria-expanded": field("expanded"),
								"on:click": send("toggleSpan", sourceKey()),
							},
							span(
								{ class: "flex flex-wrap gap-1.5 items-baseline min-w-0", style: field("indent") },
								span({ class: "font-mono font-bold" }, field("name")),
								span({ class: "font-mono opacity-70" }, field("place")),
								when(field("hasComp"), span({ class: "font-bold" }, field("comp")), ""),
							),
							span(
								{ class: "relative h-3.5 rounded-sm bg-base-content/5", title: field("title") },
								span({ class: field("extentClass"), style: field("extent") }),
								span({ class: field("selfClass"), style: field("self") }),
							),
							span(
								{ class: "flex gap-1.5 justify-end items-center" },
								when(
									field("hasWatch"),
									span({ class: "badge badge-outline badge-xs" }, field("watch")),
									"",
								),
								when(field("hasNote"), span({ class: field("noteClass") }, field("note")), ""),
							),
						),
					),
					when(
						field("hasDetail"),
						pre(
							{
								class:
									"tr-detail mt-2 px-2.5 py-1.5 border border-base-300 rounded text-xs overflow-x-auto",
							},
							code(field("detail")),
						),
						"",
					),
				),
			),
			p(
				{ class: "text-sm opacity-65" },
				"No traces yet: click something in the app, and what it leads to is a trace here.",
			),
		),
	),
	on: {
		// log and nodes: the trail's, as they are now.
		show: {
			run(next, [log, nodes]: [unknown[], unknown]) {
				next.log = log;
				next.nodes = nodes;
			},
		},
		// A trace in the list, by its place in it.
		pickTrace: {
			constraints: { index: { int: true, min: 0 } },
			run(next, [index]: [number]) {
				const trace = this.traces[index];
				next.trace = trace !== undefined && typeof trace.id === "number" ? trace.id : -1;
				next.open = "";
			},
		},
		// A span's row: shows it in full, or closes it.
		toggleSpan: {
			constraints: { index: { int: true, min: 0 } },
			run(next, [index]: [number]) {
				const current = this.current;
				const s = current === null ? undefined : current.spans[index];
				const id = s === undefined ? "" : s.id;
				next.open = id === this.open ? "" : id;
			},
		},
		// The step the pager is on: the event's trace, by its click, and the span it's about. A
		// new event's trace is the one shown.
		at: {
			run(next, [trace, spanId]: [number, string]) {
				if (trace !== this.nowTrace) {
					next.trace = trace;
					next.open = "";
				}
				next.nowTrace = trace;
				next.nowSpan = spanId;
			},
		},
	},
};
