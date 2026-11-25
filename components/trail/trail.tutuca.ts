// The trail's Probe (trail.js) and check.js's CheckingProbe as one pure-tutuca module: a place
// in the tree with what went through it, the inspector's and each agent's, and the Probe with
// one tool more, check_component. One module because extends names a component of its own
// module: CheckingProbe extends Probe, as check.js's probeWith(...) spreads trail.js's
// definition. In JS both are registered as "Probe" (check.js's checkingTrailComponents puts its
// own in Probe's place); here they are Probe and CheckingProbe.
//
// The nodes, the log and the other agents are the trail's, any JSON (unknown here, as t.any() in
// JS): the helpers below read their members with get, itemsOf and keysOf.
//
// Not here: the Trail (it holds components/agent's Agents, which aren't ported, and writes into
// their probes: settle, place, told), and nodesOf/checkAsks, which read live components on the
// page's side.
import { get, itemsOf, keysOf, toJson } from "tutuca/data";
import {
	button,
	code,
	div,
	each,
	field,
	h,
	header,
	li,
	ol,
	p,
	pre,
	send,
	sourceKey,
	span,
	when,
} from "tutuca/view";

// The most of a place's state an agent is told at once, and the entries a list has when no
// limit is given.
const MAX_STATE = 1500;
const LIMIT = 20;
const KINDS = ["event", "walk", "passed", "handled", "other"];
const GONE = "That place is no longer in the tree.";

export type Counts = {
	event: number;
	walk: number;
	passed: number;
	handled: number;
	other: number;
};
export type Chip = { text: string; tone: string; pressed: string };
export type Shown = { n: unknown; line: string; isOpen: boolean; detail: string };
export type Mail = { from: string; text: string };
type Kind = "event" | "walk" | "passed" | "handled" | "other" | "all";
type Where = "current" | "base" | null;
type Tool = {
	name: string;
	kind: string;
	target: string | null;
	description: string;
	params: string[];
	result: string | null;
};

// ---- reading the trail's JSON ---------------------------------------------------------------

/** A value in a template, as JavaScript writes it there. */
function text(u: unknown): string {
	return String(u);
}
/** A value as Array.prototype.join writes an item: null and undefined are "". */
function joined(items: readonly unknown[], sep: string): string {
	return items.map((u) => (u === null || u === undefined ? "" : String(u))).join(sep);
}
/** Whether JavaScript reads u as true. */
function truthy(u: unknown): boolean {
	if (u === undefined || u === null || u === false || u === 0 || u === "") return false;
	return !(typeof u === "number" && Number.isNaN(u));
}
/** u as an object key: what JavaScript reads nodes[u] at. */
function keyText(u: unknown): string {
	return typeof u === "string" ? u : String(u);
}
function nodeAt(nodes: unknown, key: string): unknown {
	return get(nodes, key);
}
function nodesIn(nodes: unknown): unknown[] {
	return keysOf(nodes).map((key) => get(nodes, key));
}
/** A node's label, or another member as text: "" when it isn't there. */
function member(u: unknown, key: string): string {
	const v = get(u, key);
	return v === undefined || v === null ? "" : text(v);
}

function countOf(counts: Readonly<Counts>, kind: string): number {
	if (kind === "event") return counts.event;
	if (kind === "walk") return counts.walk;
	if (kind === "passed") return counts.passed;
	if (kind === "handled") return counts.handled;
	return counts.other;
}
function kindText(kind: string): string {
	if (kind === "event") return "events here";
	if (kind === "walk") return "events walked through";
	if (kind === "passed") return "notifications passed through";
	if (kind === "handled") return "handled here";
	return "not delivered or failed";
}
/** How many entries of each kind the place key has (JS: countsOf(log)[key] ?? NO_COUNTS). */
function countsAt(log: unknown, key: unknown): Counts {
	const counts = { event: 0, walk: 0, passed: 0, handled: 0, other: 0 };
	for (const entry of itemsOf(log)) {
		if (keyText(get(entry, "key")) !== keyText(key)) continue;
		const kind = get(entry, "kind");
		if (kind === "event") counts.event += 1;
		else if (kind === "walk") counts.walk += 1;
		else if (kind === "passed") counts.passed += 1;
		else if (kind === "handled") counts.handled += 1;
		else if (kind === "other") counts.other += 1;
	}
	return counts;
}
function countsText(counts: Readonly<Counts>): string {
	return KINDS.map((kind) => `${countOf(counts, kind)} ${kindText(kind)}`).join(", ");
}
function countsShort(counts: Readonly<Counts>): string {
	return KINDS.map((kind) => String(countOf(counts, kind))).join("/");
}

function argsText(args: unknown): string {
	return itemsOf(args)
		.map((arg) => toJson(arg, 0))
		.join(", ");
}
/** What an entry was and what became of it. */
function entryText(entry: unknown): string {
	const call = `${text(get(entry, "name"))}(${argsText(get(entry, "args"))})`;
	const kind = get(entry, "kind");
	if (kind === "event") return `${text(get(entry, "eventType"))} → ${call}`;
	if (kind === "walk") {
		return `${text(get(entry, "eventType"))} at ${text(get(entry, "to"))} → ${call}, walking up`;
	}
	return `${text(get(entry, "mode"))} ${call} from ${text(get(entry, "from"))}: ${text(get(entry, "outcome"))}`;
}
function entryLine(entry: unknown): string {
	return `#${text(get(entry, "n"))} ${entryText(entry)}`;
}
/** An entry as it's shown in full: all of it but the key, which the place's label says better. */
function detailOf(entry: unknown, at: string | null): { [key: string]: unknown } {
	const out: { [key: string]: unknown } = {};
	if (at !== null) out["at"] = at;
	const first = ["n", "click", "kind", "mode", "name", "args"];
	for (const key of first) {
		const v = get(entry, key);
		if (v !== undefined) out[key] = v;
	}
	for (const key of keysOf(entry)) {
		if (key === "key" || first.includes(key)) continue;
		const v = get(entry, key);
		if (v !== undefined) out[key] = v;
	}
	return out;
}
function nameOf(node: unknown): string {
	const comp = get(node, "comp");
	return comp === "" ? member(node, "label") : `${member(node, "label")} (${text(comp)})`;
}
function listText(names: readonly unknown[]): string {
	return names.length === 0 ? "none" : joined(names, ", ");
}
function clip(s: string, max: number): string {
	return s.length <= max ? s : `${s.slice(0, max)}… (cut)`;
}
function isKind(entry: unknown, kind: string): boolean {
	return kind === "all" || get(entry, "kind") === kind;
}
/** The place of a probe that where says: the base's, else the current one's; null when gone. */
function placeAt(nodes: unknown, base: string, at: string, where: Where): unknown {
	return nodeAt(nodes, where === "base" ? base : at) ?? null;
}
function entriesAt(log: unknown, key: unknown): unknown[] {
	return itemsOf(log).filter((entry) => get(entry, "key") === key);
}
function labelOf(nodes: unknown, key: unknown): string {
	const label = get(nodeAt(nodes, keyText(key)), "label");
	return label === undefined || label === null ? "a place no longer in the tree" : text(label);
}
/** The key of the place whose path is written as label, or null. */
function keyOfLabel(nodes: unknown, label: string): string | null {
	const node = nodesIn(nodes).find((n) => get(n, "label") === label.trim());
	const key = get(node, "key");
	return key === undefined || key === null ? null : keyText(key);
}
function namesIn(list: unknown): unknown[] {
	return itemsOf(list).map((x) => get(x, "name"));
}
/** Whether the place's spec has a query or message (in list) named name. */
function specHas(node: unknown, list: string, name: string): boolean {
	return itemsOf(get(get(node, "spec"), list)).some((x) => get(x, "name") === name);
}
function errorText(error: unknown): string {
	return text(get(error, "message") ?? error);
}

// ---- the agent meta --------------------------------------------------------------------------

const PROMPT = `You stand on the component tree of a running web application. You have a base, the
place you were put at, which never changes, and a current place, which your tools move: up, down,
go_to a path, home to the base. Paths are written as here writes them: · is the root, .cart
.lines[0] the first of the cart's lines.

Every place keeps what went through it, as numbered entries of five kinds: event (a DOM event
whose path ended there), walk (an event further down, reading its path up through there), passed
(a notification that went up through there with no handler), handled (a message or notification
handled there) and other (one that failed or wasn't delivered). entries lists them, entry gives
one in full and trace everything its event did, at every place.

Every tool that reads a place, query and send take where: "current" (the default) or "base".
state is what the component holds; to read what it works out from that (a total, whether it's
empty), run one of its queries with query (spec says which it has and what they take). To
change something, send the component at a place one of its messages (spec says which it has);
send answers with what the message did and the state there after. A change you're asked for
without being told where is for your base: send it with where "base", wherever you are.

You may not be alone: agents lists the other agents on the tree, with their bases and where
they are, and tell sends one a message, which it reads as "Message from <name>: …" once it's done
with what it's doing. Before you change a place another agent is based at or is working on, tell
it what you're about to do. Answer a message that asks you something with tell; one that asks
nothing needs no answer.`;

// Each is agentTool(name, kind, params, description, { target, result }) in JS.
const TOOLS: Tool[] = [
	{
		name: "here",
		kind: "query",
		target: null,
		description:
			"Who and where you are: your base, the place you're at with its state and counts, what's above and below, who else is there.",
		params: [],
		result: null,
	},
	{
		name: "spec",
		kind: "query",
		target: null,
		description:
			"The specification of the component at a place: its fields, messages, queries, what it notifies, its views, and the components a handler there can make (makes).",
		params: ["where"],
		result: null,
	},
	{
		name: "state",
		kind: "query",
		target: null,
		description: "The whole state of the component at a place.",
		params: ["where"],
		result: null,
	},
	{
		name: "entries",
		kind: "query",
		target: null,
		description:
			"The newest entries of a kind at a place, a line each. kind: event, walk, passed, handled, other or all. limit: how many, 20 when null.",
		params: ["kind", "limit", "where"],
		result: null,
	},
	{
		name: "entry",
		kind: "query",
		target: null,
		description: "An entry in full, by its number (#n).",
		params: ["n"],
		result: null,
	},
	{
		name: "trace",
		kind: "query",
		target: null,
		description: "Everything the event or sent message of entry #n did, at every place, in order.",
		params: ["n"],
		result: null,
	},
	{
		name: "busiest",
		kind: "query",
		target: null,
		description: "The five places with most entries of a kind (or all), with their paths.",
		params: ["kind"],
		result: null,
	},
	{
		name: "agents",
		kind: "query",
		target: null,
		description: "The other agents on the tree, and where each is.",
		params: [],
		result: null,
	},
	{
		name: "tell",
		kind: "message",
		target: null,
		description:
			"Send another agent, by its name, a message: it reads it once it's done with what it's doing.",
		params: ["name", "text"],
		result: "told",
	},
	{
		name: "up",
		kind: "message",
		target: null,
		description: "Move to the place above.",
		params: [],
		result: null,
	},
	{
		name: "down",
		kind: "message",
		target: null,
		description: "Move to a place below, by its number in here.",
		params: ["child"],
		result: null,
	},
	{
		name: "go_to",
		kind: "message",
		target: "goTo",
		description: "Move to a place by its path.",
		params: ["path"],
		result: null,
	},
	{
		name: "home",
		kind: "message",
		target: null,
		description: "Move back to your base.",
		params: [],
		result: null,
	},
	{
		name: "query",
		kind: "message",
		target: "runQuery",
		description:
			"Run one of the queries of the component at a place, with args as an array ([] for one that takes none), and answer what it returns. Changes nothing.",
		params: ["name", "args", "where"],
		result: "answered",
	},
	{
		name: "send",
		kind: "message",
		target: "sendMessage",
		description:
			"Send the component at a place one of its messages, with args as an array. Changes the application.",
		params: ["name", "args", "where"],
		result: "sent",
	},
];

// ---- the Probe -------------------------------------------------------------------------------

export interface ProbeNotifies {
	moved(): void;
	told(to: string, from: string, text: string): void;
	record(entries: unknown[]): void;
}
export interface ProbeAsks {
	queryApp(key: string, name: string, args: unknown[]): unknown;
	sendToApp(key: string, name: string, args: unknown[], from: string): unknown;
}

/** A place in the tree, with what went through it: the inspector's, and each agent's. */
export type Probe = {
	/** The place it's at, by its key (regions.js's pathKey); "" for none yet. */
	at: string;
	/** An agent's: the place it was put at. */
	base: string;
	/** An agent's name and mark, the profile it has and what that tells it. */
	name: string;
	icon: string;
	profile: string;
	brief: string;
	/** The other agents: [{ name, icon, profile, base, at, atKey }]. */
	others: unknown;
	/** What other agents told it and it hasn't read yet, the oldest first. */
	inbox: Mail[];
	/** What became of the last message it sent another agent. */
	lastTold: string;
	/** What became of the last message it sent. */
	lastSent: string;
	/** What the last query it ran returned. */
	lastAnswer: string;
	/** nodesOf's. */
	nodes: unknown;
	/** Every entry of the trail. */
	log: unknown;
	/** The kind whose entries are listed; "" for none. */
	kind: string;
	/** The entry shown in full, by its n; -1 for none. */
	open: number;
	readonly node: unknown;
	readonly hasNode: boolean;
	readonly isEmpty: boolean;
	readonly isGone: boolean;
	readonly label: string;
	readonly comp: string;
	readonly counts: Counts;
	readonly chips: Chip[];
	readonly hasKind: boolean;
	readonly shown: Shown[];
	readonly hasShown: boolean;
	readonly instructions: string;
	readonly told: string;
	readonly mail: string;
	readonly sent: string;
	readonly answered: string;
	readonly here: string;
	readonly agents: string;
	spec(where: Where): string;
	state(where: Where): string;
	entries(kind: Kind, limit: number | null, where: Where): string;
	entry(n: number): string;
	trace(n: number): string;
	busiest(kind: Kind): string;
};
export const Probe = {
	meta: {
		"https://tutuca.dev/meta/agent": {
			prompt: PROMPT,
			summary: "here",
			instructions: "instructions",
			// Reading a place, moving and telling others take a step each: more than the 12 an
			// agent gets by default.
			maxSteps: 50,
			tools: TOOLS,
		},
	},
	defaults: {
		at: "",
		base: "",
		name: "",
		icon: "",
		profile: "",
		brief: "",
		others: [],
		inbox: [],
		lastTold: "",
		lastSent: "",
		lastAnswer: "",
		nodes: {},
		log: [],
		kind: "",
		open: -1,
	},
	queries: {
		get node(): unknown {
			return nodeAt(this.nodes, this.at) ?? null;
		},
		get hasNode(): boolean {
			return this.node !== null;
		},
		get isEmpty(): boolean {
			return this.at === "";
		},
		get isGone(): boolean {
			return this.at !== "" && this.node === null;
		},
		get label(): string {
			return member(this.node, "label");
		},
		get comp(): string {
			return member(this.node, "comp");
		},
		get counts(): Counts {
			return countsAt(this.log, this.at);
		},
		get chips(): Chip[] {
			return KINDS.map((kind) => {
				const n = countOf(this.counts, kind);
				return {
					text: `${n} ${kindText(kind)}`,
					tone: `trail-chip pt-count-${kind}${n === 0 ? " pt-zero" : ""}`,
					pressed: kind === this.kind ? "true" : "false",
				};
			});
		},
		get hasKind(): boolean {
			return this.kind !== "";
		},
		/** The entries of the open kind, newest first. */
		get shown(): Shown[] {
			const found = entriesAt(this.log, this.at).filter(
				(entry) => get(entry, "kind") === this.kind,
			);
			return found
				.map((entry) => {
					const n = get(entry, "n");
					return {
						n,
						line: entryLine(entry),
						isOpen: n === this.open,
						detail: toJson(detailOf(entry, null), 2),
					};
				})
				.reverse();
		},
		get hasShown(): boolean {
			return this.shown.length > 0;
		},
		/** What its profile tells it, in every system prompt. */
		get instructions(): string {
			return this.brief;
		},
		/** What answers its tell tool. */
		get told(): string {
			return this.lastTold;
		},
		/** What it was told and hasn't read, as its agent reads it; "" for nothing. */
		get mail(): string {
			return this.inbox.map((m) => `Message from ${m.from}: ${m.text}`).join("\n\n");
		},
		/** What answers its send tool. */
		get sent(): string {
			return this.lastSent;
		},
		/** What answers its query tool. */
		get answered(): string {
			return this.lastAnswer;
		},
		/** Where it is, for the agent: in every system prompt, and what answers a move. */
		get here(): string {
			const who = this.name === "" ? "" : `You are ${this.name}, a ${this.profile}.`;
			const node = this.node;
			if (node === null) {
				return [who, this.at === "" ? "You aren't anywhere yet." : GONE]
					.filter((line) => line !== "")
					.join("\n");
			}
			const where =
				this.base === "" || this.base === this.at
					? `You are at ${this.base === "" ? "" : "your base, "}${nameOf(node)}.`
					: `Your base is ${labelOf(this.nodes, this.base)}. You are now at ${nameOf(node)}.`;
			const parent = nodeAt(this.nodes, keyText(get(node, "parent"))) ?? null;
			const children = itemsOf(get(node, "children"))
				.map((key) => nodeAt(this.nodes, keyText(key)))
				.filter((child) => truthy(child));
			const below = children.map(
				(child, i) =>
					`  ${i + 1}. ${nameOf(child)}: ${countsShort(countsAt(this.log, get(child, "key")))}`,
			);
			const beside = itemsOf(this.others).filter((other) => get(other, "atKey") === this.at);
			const state = get(node, "state");
			const spec = get(node, "spec");
			const lines = [
				who,
				where,
				`State: ${state === null ? "none, no component is rendered here" : clip(toJson(state, 0), MAX_STATE)}`,
				spec === null
					? ""
					: `Messages: ${listText(namesIn(get(spec, "messages")))}. Queries: ${listText(namesIn(get(spec, "queries")))}. Notifies: ${listText(itemsOf(get(spec, "notifies")))}.`,
				`Here: ${countsText(this.counts)}.`,
				parent === null ? "Up: nothing, this is the root." : `Up: ${nameOf(parent)}.`,
				below.length === 0
					? "Down: nothing."
					: `Down, each with its counts as ${KINDS.join("/")}:\n${below.join("\n")}`,
				beside.length === 0 ? "" : `Also here: ${joined(namesIn(beside), ", ")}.`,
			];
			return lines.filter((line) => line !== "").join("\n");
		},
		spec(where: Where): string {
			const node = placeAt(this.nodes, this.base, this.at, where);
			if (node === null) return GONE;
			const spec = get(node, "spec");
			if (spec === null) return `${member(node, "label")} renders no component.`;
			const out: { [key: string]: unknown } = {};
			out["at"] = get(node, "label");
			for (const key of keysOf(spec)) out[key] = get(spec, key);
			const makes = get(node, "makes");
			if (makes !== undefined) out["makes"] = makes;
			return toJson(out, 2);
		},
		state(where: Where): string {
			const node = placeAt(this.nodes, this.base, this.at, where);
			if (node === null) return GONE;
			const state = get(node, "state");
			if (state === null) return `${member(node, "label")} renders no component.`;
			return toJson(state, 2);
		},
		entries(kind: Kind, limit: number | null, where: Where): string {
			const node = placeAt(this.nodes, this.base, this.at, where);
			if (node === null) return GONE;
			const found = entriesAt(this.log, get(node, "key")).filter((entry) => isKind(entry, kind));
			if (found.length === 0) return `No ${text(kind)} entries at ${member(node, "label")}.`;
			const lines = found.slice(-(limit ?? LIMIT)).map((entry) => entryLine(entry));
			const more = found.length - lines.length;
			return more > 0 ? `${lines.join("\n")}\n(${more} older ones not shown)` : lines.join("\n");
		},
		entry(n: number): string {
			const entry = itemsOf(this.log).find((e) => get(e, "n") === n);
			if (entry === undefined) return `There's no entry #${n}.`;
			return toJson(detailOf(entry, labelOf(this.nodes, get(entry, "key"))), 2);
		},
		trace(n: number): string {
			const entry = itemsOf(this.log).find((e) => get(e, "n") === n);
			if (entry === undefined) return `There's no entry #${n}.`;
			return itemsOf(this.log)
				.filter((e) => get(e, "click") === get(entry, "click"))
				.map(
					(e) => `#${text(get(e, "n"))} at ${labelOf(this.nodes, get(e, "key"))}: ${entryText(e)}`,
				)
				.join("\n");
		},
		busiest(kind: Kind): string {
			// The places in the order they first have an entry, as an object's keys are.
			const keys: string[] = [];
			const totals: number[] = [];
			for (const entry of itemsOf(this.log)) {
				if (!isKind(entry, kind)) continue;
				const key = keyText(get(entry, "key"));
				const i = keys.indexOf(key);
				if (i === -1) {
					keys.push(key);
					totals.push(1);
				} else totals[i] = (totals[i] ?? 0) + 1;
			}
			const top = keys
				.map((key, i) => ({ key, total: totals[i] ?? 0 }))
				.filter((t) => nodeAt(this.nodes, t.key) !== undefined)
				.sort((a, b) => b.total - a.total)
				.slice(0, 5);
			if (top.length === 0) return `No ${text(kind)} entries anywhere.`;
			return top.map((t) => `${t.total} at ${nameOf(nodeAt(this.nodes, t.key))}`).join("\n");
		},
		get agents(): string {
			const others = itemsOf(this.others);
			if (others.length === 0) return "There are no other agents.";
			return others
				.map(
					(o) =>
						`${text(get(o, "name"))}, a ${text(get(o, "profile"))}: based at ${text(get(o, "base"))}, now at ${text(get(o, "at"))}`,
				)
				.join("\n");
		},
	},
	view: div(
		{ class: "trail-probe" },
		when(
			field("isEmpty"),
			p({ class: "trail-hint" }, "Click a row to see what went through it."),
			"",
		),
		when(field("isGone"), p({ class: "trail-hint" }, "This place is no longer in the tree."), ""),
		when(
			field("hasNode"),
			div(
				{ class: "trail-place" },
				header(
					{ class: "trail-head" },
					span({ class: "trail-label" }, field("label")),
					span({ class: "pt-comp" }, field("comp")),
				),
				div(
					{ class: "trail-chips" },
					each(
						field("chips"),
						button(
							{
								class: field("tone"),
								type: "button",
								"aria-pressed": field("pressed"),
								"on:click": send("pickKind", sourceKey()),
							},
							field("text"),
						),
					),
				),
				when(
					field("hasKind"),
					when(
						field("hasShown"),
						ol(
							{ class: "trail-entries" },
							each(
								field("shown"),
								li(
									{ class: "trail-entry" },
									// h("button"), not button: JS's says its type after its class.
									h(
										"button",
										{
											class: "trail-line",
											type: "button",
											"aria-expanded": when(field("isOpen"), "true", "false"),
											"on:click": send("toggle", sourceKey()),
										},
										field("line"),
									),
									when(
										field("isOpen"),
										pre({ class: "trail-detail" }, code({}, field("detail"))),
										"",
									),
								),
							),
						),
						p({ class: "trail-hint" }, "None so far."),
					),
					"",
				),
			),
			"",
		),
	),
	on: {
		/** A chip: lists its kind's entries, or closes the list when it's the open one. */
		pickKind: {
			changes: ["kind", "open"],
			constraints: { index: { int: true, min: 0 } },
			run(next, [index]: [number]) {
				const kind = KINDS[index] ?? "";
				next.kind = kind === this.kind ? "" : kind;
				next.open = -1;
			},
		},
		/** An entry's line: shows it in full, or closes it. */
		toggle: {
			changes: ["open"],
			constraints: { index: { int: true, min: 0 } },
			run(next, [index]: [number]) {
				const found = this.shown[index];
				const n = found === undefined ? -1 : found.n;
				const open = typeof n === "number" ? n : -1;
				next.open = open === this.open ? -1 : open;
			},
		},
		up: {
			changes: ["at", "open"],
			pre(prev, []: []) {
				return prev.hasNode && nodeAt(prev.nodes, keyText(get(prev.node, "parent"))) !== undefined;
			},
			why(prev, []: []): string {
				return prev.hasNode ? "This is the root: there's nothing above it." : GONE;
			},
			run(next, [], ctx) {
				next.at = keyText(get(this.node, "parent"));
				next.open = -1;
				ctx.notify("moved", []);
			},
		},
		down: {
			changes: ["at", "open"],
			constraints: { child: { int: true, min: 1 } },
			pre(prev, [child]: [number]) {
				return prev.hasNode && child <= itemsOf(get(prev.node, "children")).length;
			},
			why(prev, [child]: [number]): string {
				return prev.hasNode
					? `There's no place ${child} below: there are ${itemsOf(get(prev.node, "children")).length}.`
					: GONE;
			},
			run(next, [child]: [number], ctx) {
				next.at = keyText(itemsOf(get(this.node, "children"))[child - 1]);
				next.open = -1;
				ctx.notify("moved", []);
			},
		},
		goTo: {
			changes: ["at", "open"],
			constraints: { path: { minLength: 1 } },
			pre(prev, [path]: [string]) {
				return keyOfLabel(prev.nodes, path) !== null;
			},
			why(prev, [path]: [string]): string {
				const labels = nodesIn(prev.nodes).map((node) => get(node, "label"));
				const near = labels.filter(
					(label) => typeof label === "string" && label.includes(path.trim()),
				);
				const some = (near.length > 0 ? near : labels).slice(0, 12);
				return `There's no place ${path}. ${near.length > 0 ? "Did you mean" : "There are"}: ${joined(some, ", ")}`;
			},
			run(next, [path]: [string], ctx) {
				next.at = keyOfLabel(this.nodes, path) ?? "";
				next.open = -1;
				ctx.notify("moved", []);
			},
		},
		home: {
			changes: ["at", "open"],
			pre(prev, []: []) {
				return nodeAt(prev.nodes, prev.base) !== undefined;
			},
			why: "Your base is no longer in the tree.",
			run(next, [], ctx) {
				next.at = this.base;
				next.open = -1;
				ctx.notify("moved", []);
			},
		},
		/** A message for another agent, which the trail leaves in its inbox. */
		tell: {
			changes: ["lastTold"],
			constraints: { name: { minLength: 1 }, words: { minLength: 1 } },
			pre(prev, [name, words]: [string, string]) {
				return itemsOf(prev.others).some((other) => get(other, "name") === name);
			},
			why(prev, [name, words]: [string, string]): string {
				const others = itemsOf(prev.others);
				if (name === prev.name) return "That's you: tell another agent.";
				if (others.length === 0) return "There are no other agents to tell.";
				return `There's no agent ${name}. There are: ${joined(namesIn(others), ", ")}.`;
			},
			run(next, [name, words]: [string, string], ctx) {
				next.lastTold = `Told ${name}. It reads it once it's done with what it's doing; what it answers, if anything, comes to you as a message.`;
				ctx.notify("told", [name, this.name, words]);
			},
		},
		/** Its agent read what was in the inbox. */
		takeMail: {
			pure: true,
			changes: ["inbox"],
			run(next, []: []) {
				next.inbox = [];
			},
		},
		/** A query of the component at the place where says: the host runs it on the app and
		 * answers with what it returned. */
		runQuery: {
			changes: ["lastAnswer"],
			constraints: { name: { minLength: 1 } },
			pre(prev, [name, args, where]: [string, unknown[], Where]) {
				return specHas(placeAt(prev.nodes, prev.base, prev.at, where), "queries", name);
			},
			why(prev, [name, args, where]: [string, unknown[], Where]): string {
				const node = placeAt(prev.nodes, prev.base, prev.at, where);
				if (node === null) return GONE;
				const spec = get(node, "spec");
				if (spec === null) return `There's no component at ${member(node, "label")} to query.`;
				return `${text(get(spec, "component"))} at ${member(node, "label")} has no query ${name}; it has: ${listText(namesIn(get(spec, "queries")))}.`;
			},
			run(next, [name, args, where]: [string, unknown[], Where], ctx) {
				next.lastAnswer = "";
				const key = get(placeAt(this.nodes, this.base, this.at, where), "key");
				ctx.ask("queryApp", [key, name, args]);
			},
		},
		/** A message for the component at the place where says: the host runs it on the app and
		 * answers with what it did. */
		sendMessage: {
			changes: ["lastSent"],
			constraints: { name: { minLength: 1 } },
			pre(prev, [name, args, where]: [string, unknown[], Where]) {
				return specHas(placeAt(prev.nodes, prev.base, prev.at, where), "messages", name);
			},
			why(prev, [name, args, where]: [string, unknown[], Where]): string {
				const node = placeAt(prev.nodes, prev.base, prev.at, where);
				if (node === null) return GONE;
				const spec = get(node, "spec");
				if (spec === null) return `There's no component at ${member(node, "label")} to send it to.`;
				return `${text(get(spec, "component"))} at ${member(node, "label")} has no message ${name}; it has: ${listText(namesIn(get(spec, "messages")))}.`;
			},
			run(next, [name, args, where]: [string, unknown[], Where], ctx) {
				next.lastSent = "";
				const key = get(placeAt(this.nodes, this.base, this.at, where), "key");
				ctx.ask("sendToApp", [key, name, args, this.name]);
			},
		},
	},
	answers: {
		/** { value, error }: what the query returned, or why it didn't run. */
		queryApp: {
			ok(next, [result]: [unknown]) {
				const error = get(result, "error");
				next.lastAnswer = truthy(error)
					? `It didn't run: ${text(error)}`
					: clip(toJson(get(result, "value") ?? null, 0), MAX_STATE);
			},
			error(next, [error]: [unknown]) {
				next.lastAnswer = `It didn't run: ${errorText(error)}`;
			},
			unhandled(next, []: []) {
				next.lastAnswer = "It didn't run: this page can't run the application's queries.";
			},
		},
		/** { entries, state, error }: what the message left at each place it went (trace.js's
		 * sentEntriesOf), the state where it was sent after, or why it wasn't sent. */
		sendToApp: {
			ok(next, [result]: [unknown], ctx) {
				const error = get(result, "error");
				if (truthy(error)) {
					next.lastSent = `It wasn't sent: ${text(error)}`;
					return;
				}
				const entries = itemsOf(get(result, "entries"));
				next.lastSent = [
					"Sent. What it did, in order:",
					...entries.map((entry) => `  at ${text(get(entry, "to"))}: ${entryText(entry)}`),
					`State there now: ${clip(toJson(get(result, "state") ?? null, 0), MAX_STATE)}`,
				].join("\n");
				if (entries.length > 0) ctx.notify("record", [entries]);
			},
			error(next, [error]: [unknown]) {
				next.lastSent = `It wasn't sent: ${errorText(error)}`;
			},
			unhandled(next, []: []) {
				next.lastSent = "It wasn't sent: this page can't send messages to the application.";
			},
		},
	},
};

// ---- check.js's Probe ------------------------------------------------------------------------

const CHECK_PROMPT = `You can also grow the application with components of your own. A component is a
pure-tutuca module: TypeScript that exports a type and a const of the same name. The type says
its fields (and its queries, as readonly members); the const its defaults, its handlers (on),
its queries and its view. A handler reads this and changes next; it can't change this. For
example:

import { button, div, field, send, span } from "tutuca/view";
export type Card = { title: string; count: number };
export const Card = {
	defaults: { title: "Card", count: 0 },
	on: { inc: { run(next) { next.count += 1; } } },
	view: div(span(field("title")), button({ "on:click": send("inc") }, field("count"))),
};

Components are defined where a component that defines them is: a Shelf (its define and add
messages), a component editor (its setSource, register and addToCanvas messages). Go to it,
check_component the source until it checks, then send it the source to define, then ask it to
add one by name. spec says what a place can make (makes). To change a component you defined,
define it again under the same name: the ones there move onto the new definition and keep their
state. A field the old one didn't have needs a default.`;

const CHECK_TOOL: Tool = {
	name: "check_component",
	kind: "message",
	target: "checkComponentAt",
	description:
		"Check a pure-tutuca component module's source against the scope of the component at a place, defining nothing: answers whether it checks, the components it defines, which it would give a new definition, and every error and warning with its line, column and how to fix it.",
	params: ["source", "where"],
	result: "checked",
};

export interface CheckingProbeNotifies {
	moved(): void;
	told(to: string, from: string, text: string): void;
	record(entries: unknown[]): void;
}
export interface CheckingProbeAsks {
	queryApp(key: string, name: string, args: unknown[]): unknown;
	sendToApp(key: string, name: string, args: unknown[], from: string): unknown;
	checkApp(key: string, source: string): unknown;
}

/** The Probe with one tool more, check_component: check.js's probeWith(...). */
export type CheckingProbe = {
	at: string;
	base: string;
	name: string;
	icon: string;
	profile: string;
	brief: string;
	others: unknown;
	inbox: Mail[];
	lastTold: string;
	lastSent: string;
	lastAnswer: string;
	nodes: unknown;
	log: unknown;
	kind: string;
	open: number;
	/** What the last check said. */
	lastCheck: string;
	readonly node: unknown;
	readonly hasNode: boolean;
	readonly isEmpty: boolean;
	readonly isGone: boolean;
	readonly label: string;
	readonly comp: string;
	readonly counts: Counts;
	readonly chips: Chip[];
	readonly hasKind: boolean;
	readonly shown: Shown[];
	readonly hasShown: boolean;
	readonly instructions: string;
	readonly told: string;
	readonly mail: string;
	readonly sent: string;
	readonly answered: string;
	readonly here: string;
	readonly agents: string;
	readonly checked: string;
	spec(where: Where): string;
	state(where: Where): string;
	entries(kind: Kind, limit: number | null, where: Where): string;
	entry(n: number): string;
	trace(n: number): string;
	busiest(kind: Kind): string;
};
export const CheckingProbe = {
	extends: "Probe",
	// Its own agent meta (a meta URI is merged whole): the tour's prompt and tools, then its own.
	meta: {
		"https://tutuca.dev/meta/agent": {
			prompt: `${PROMPT}\n\n${CHECK_PROMPT}`,
			summary: "here",
			instructions: "instructions",
			maxSteps: 50,
			tools: [...TOOLS, CHECK_TOOL],
		},
	},
	defaults: { lastCheck: "" },
	queries: {
		/** What answers its check_component tool. */
		get checked(): string {
			return this.lastCheck;
		},
	},
	on: {
		checkComponentAt: {
			changes: ["lastCheck"],
			constraints: { source: { minLength: 1 } },
			pre(prev, [source, where]: [string, Where]) {
				const spec = get(placeAt(prev.nodes, prev.base, prev.at, where), "spec");
				return spec !== null && spec !== undefined;
			},
			why(prev, [source, where]: [string, Where]): string {
				const node = placeAt(prev.nodes, prev.base, prev.at, where);
				return node === null
					? GONE
					: `There's no component at ${member(node, "label")} to check it in.`;
			},
			run(next, [source, where]: [string, Where], ctx) {
				next.lastCheck = "";
				const key = get(placeAt(this.nodes, this.base, this.at, where), "key");
				ctx.ask("checkApp", [key, source]);
			},
		},
	},
	answers: {
		/** The report's text, or { error }. */
		checkApp: {
			ok(next, [result]: [unknown]) {
				const error = get(result, "error");
				next.lastCheck = truthy(error)
					? `It wasn't checked: ${text(error)}`
					: text(get(result, "text"));
			},
			error(next, [error]: [unknown]) {
				next.lastCheck = `It wasn't checked: ${errorText(error)}`;
			},
			unhandled(next, []: []) {
				next.lastCheck = "It wasn't checked: this page can't check components.";
			},
		},
	},
};
