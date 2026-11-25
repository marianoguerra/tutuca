// components/llm/transcript.js as a pure-tutuca module: a conversation with a model as pi-ai
// keeps it (user messages, the model's messages with their text and tool calls, and tool
// results), shown as it reads. Each message's rows are entries beside them, a tool call's
// arguments a JSON tree (components/json's JsonRoot, made by its pure load).
//
// What JS reads by reflection (specOf(e).name, e.kind of an entry that may be a group), the
// port reads with tutuca/data's nameOf and fieldsOf; a group's and an entry's setResult, of
// different args, are applied by name (tutuca.applyNamed).
import { fieldsOf, get, itemsOf, nameOf, parseJsonResult, toJson } from "tutuca/data";
import { button, div, field, h, p, pre, render, renderEach, send, span, when } from "tutuca/view";
import type { JsonRoot } from "../json/index.tutuca.ts";

/** A message's text: a string, or its text blocks' texts, a line each. */
function textOf(content: unknown): string {
	if (typeof content === "string") return content;
	return itemsOf(content)
		.filter((b) => get(b, "type") === "text")
		.map((b) => {
			const text = get(b, "text");
			return text === undefined || text === null ? "" : String(text);
		})
		.join("\n");
}
function pretty(v: unknown): string {
	return toJson(v === undefined || v === null ? {} : v, 2);
}
/** Results that are JSON read better indented. */
function prettyText(text: string): string {
	const parsed = parseJsonResult(text);
	if (parsed.err !== undefined) return text;
	const kind = typeof parsed.ok;
	return kind === "object" && parsed.ok !== null ? toJson(parsed.ok, 2) : text;
}
function truthy(v: unknown): boolean {
	return !(v === undefined || v === null || v === false || v === 0 || v === "" || Number.isNaN(v));
}

// Every entry is a card as wide as the transcript; its border's color says what it is.
const ROW = "w-full rounded-box border bg-base-100 px-3 py-2 text-sm";
const STYLE: { [kind: string]: string } = {
	user: `${ROW} border-primary/60`,
	assistant: `${ROW} border-base-300`,
	call: `${ROW} border-info/60`,
	result: `${ROW} border-success/60`,
	error: `${ROW} border-error/60`,
	group: `${ROW} border-info/60`,
};
/** Every class an entry's or a group's card can have. */
const STYLE_CLASSES = [
	`${ROW} border-primary/60`,
	`${ROW} border-base-300`,
	`${ROW} border-info/60`,
	`${ROW} border-success/60`,
	`${ROW} border-error/60`,
	`${ROW} border-info/60`,
].join(" ");
function styleOf(kind: EntryKind): string {
	if (kind === "user") return STYLE["user"] ?? "";
	if (kind === "assistant") return STYLE["assistant"] ?? "";
	if (kind === "call") return STYLE["call"] ?? "";
	if (kind === "result") return STYLE["result"] ?? "";
	return STYLE["error"] ?? "";
}
const TOGGLE = "btn btn-ghost btn-xs ml-auto h-5 min-h-0 px-1";

export type EntryKind = "user" | "assistant" | "call" | "result" | "error";
export type CallStatus = "none" | "running" | "ok" | "failed";
/** A row a message shows as: one for its text, one per tool call. */
export type Row = {
	key: string;
	kind: EntryKind;
	label: string;
	text: string;
	mono: boolean;
	cls: string;
	/** A call's arguments (hasArgs) and the id its result answers. */
	hasArgs: boolean;
	args: unknown;
	callId: string;
	/** Whether it's a tool's result, and whether that failed. */
	isResult: boolean;
	isError: boolean;
};
function row(i: number, kind: EntryKind, label: string, text: string, mono: boolean): Row {
	return {
		key: `${i}`,
		kind,
		label,
		text,
		mono,
		cls: styleOf(kind) ?? "",
		hasArgs: false,
		args: null,
		callId: "",
		isResult: false,
		isError: false,
	};
}
/** The rows the messages show as. */
export function transcriptRows(messages: readonly unknown[]): Row[] {
	return messages.flatMap((m, i) => {
		const role = get(m, "role");
		if (role === "user") return [row(i, "user", "User", textOf(get(m, "content")), false)];
		if (role === "toolResult") {
			const failed = truthy(get(m, "isError"));
			const label = `${failed ? "✗" : "✓"} ${String(get(m, "toolName"))}`;
			const text = prettyText(textOf(get(m, "content")));
			const r = row(i, failed ? "error" : "result", label, text, true);
			const id = get(m, "toolCallId");
			r.callId = id === undefined || id === null ? "" : String(id);
			r.isResult = true;
			r.isError = failed;
			return [r];
		}
		if (role === "assistant") {
			const rows: Row[] = [];
			for (const b of itemsOf(get(m, "content"))) {
				const type = get(b, "type");
				const text = get(b, "text");
				if (type === "text" && typeof text === "string" && text.trim() !== "")
					rows.push(row(i, "assistant", "Assistant", text, false));
				if (type === "toolCall") {
					const args = get(b, "arguments");
					const r = row(i, "call", `📞 ${String(get(b, "name"))}`, pretty(args), true);
					r.hasArgs = true;
					r.args = args === undefined || args === null ? {} : args;
					const id = get(b, "id");
					r.callId = id === undefined || id === null ? "" : String(id);
					rows.push(r);
				}
			}
			const stop = get(m, "stopReason");
			if (stop === "error" || stop === "aborted") {
				const message = get(m, "errorMessage");
				rows.push(
					row(
						i,
						"error",
						"Model error",
						String(message === undefined || message === null ? stop : message),
						false,
					),
				);
			}
			return rows;
		}
		const none: Row[] = [];
		return none;
	});
}

/** What an entry says under its header: a call's arguments and its result (or that it's still
 * running), else its text: the assistant's rendered as markdown. */
const ENTRY_BODY = when(
	field("hasArgs"),
	div(
		{ class: "flex flex-col gap-1.5" },
		div({ class: "font-mono text-xs" }, render(field("args"))),
		when(
			field("hasResult"),
			div(
				{ class: "border-t border-base-300 pt-1.5" },
				span({ class: "block text-xs font-semibold opacity-70" }, field("resultLabel")),
				pre({ class: "overflow-x-auto whitespace-pre-wrap font-mono text-xs" }, field("result")),
			),
			p({ class: "text-xs italic opacity-60" }, "Running…"),
		),
	),
	when(
		field("mono"),
		pre({ class: "overflow-x-auto whitespace-pre-wrap font-mono text-xs" }, field("text")),
		when(
			field("isMarkdown"),
			h("md-view", { class: "block min-w-0", content: field("text") }),
			p({ class: "whitespace-pre-wrap" }, field("text")),
		),
	),
);
/** A call's border says how it went: running, done or failed. */
const CALL_STYLE: { [status: string]: string } = {
	none: `${ROW} border-info/60`,
	running: `${ROW} border-info/60`,
	ok: `${ROW} border-success/60`,
	failed: `${ROW} border-error/60`,
};
const MARKS: { [status: string]: string } = { none: "", running: "…", ok: "✓", failed: "✗" };
function callStyleOf(status: CallStatus): string {
	if (status === "ok") return CALL_STYLE["ok"] ?? "";
	if (status === "failed") return CALL_STYLE["failed"] ?? "";
	return status === "running" ? (CALL_STYLE["running"] ?? "") : (CALL_STYLE["none"] ?? "");
}
function markOf(status: CallStatus): string {
	if (status === "ok") return MARKS["ok"] ?? "";
	if (status === "failed") return MARKS["failed"] ?? "";
	return status === "running" ? (MARKS["running"] ?? "") : (MARKS["none"] ?? "");
}

/** A row of a transcript: who says it and what. A tool call is one card with its result: its
 * header says the tool and how it went, and its toggle shows its arguments, as a JSON tree,
 * and what running it gave back. */
export type TranscriptEntry = {
	kind: EntryKind;
	label: string;
	text: string;
	mono: boolean;
	args: JsonRoot | null;
	/** Whether a tool call shows its arguments: it starts collapsed. */
	open: boolean;
	/** A call's: the id its result answers, how it went, and what it gave back. */
	callId: string;
	/** none: not a call. */
	status: CallStatus;
	result: string;
	readonly cls: string;
	readonly hasArgs: boolean;
	readonly isMarkdown: boolean;
	readonly isClosed: boolean;
	readonly hasResult: boolean;
	readonly mark: string;
	readonly resultLabel: string;
	readonly toggleIcon: string;
	readonly toggleTitle: string;
};
export const TranscriptEntry = {
	meta: { "https://tutuca.dev/meta/classes": { classes: STYLE_CLASSES } },
	defaults: {
		kind: "user",
		label: "",
		text: "",
		mono: false,
		args: null,
		open: false,
		callId: "",
		status: "none",
		result: "",
	},
	queries: {
		get cls(): string {
			return (this.kind === "call" ? callStyleOf(this.status) : styleOf(this.kind)) ?? "";
		},
		get hasArgs(): boolean {
			return this.args !== null;
		},
		/** Whether its text is the model's, which writes markdown. */
		get isMarkdown(): boolean {
			return this.kind === "assistant";
		},
		get isClosed(): boolean {
			return this.args !== null && !this.open;
		},
		get hasResult(): boolean {
			return this.status === "ok" || this.status === "failed";
		},
		get mark(): string {
			return this.kind === "call" ? (markOf(this.status) ?? "") : "";
		},
		get resultLabel(): string {
			return this.status === "failed" ? "Failed" : "Result";
		},
		get toggleIcon(): string {
			return this.open ? "▾" : "▸";
		},
		get toggleTitle(): string {
			return this.open ? "Hide the call" : "Show the call";
		},
	},
	view: div(
		{ class: field("cls"), "data-kind": field("kind"), "data-status": field("status") },
		div(
			{ class: "flex items-center gap-1" },
			span({ class: "text-xs font-semibold opacity-70" }, field("label"), " ", field("mark")),
			when(
				field("hasArgs"),
				button(
					{
						class: TOGGLE,
						title: field("toggleTitle"),
						"aria-expanded": when(field("open"), "true", "false"),
						"on:click": send("toggle"),
					},
					field("toggleIcon"),
				),
				"",
			),
		),
		when(field("isClosed"), "", div({ class: "mt-1.5" }, ENTRY_BODY)),
	),
	on: {
		toggle: {
			pure: true,
			changes: ["open"],
			run(next, []: []) {
				next.open = !this.open;
			},
		},
		/** What running the call gave back. */
		setResult: {
			pure: true,
			changes: ["result", "status"],
			run(next, [result, isError]: [string, boolean]) {
				next.result = result;
				next.status = isError ? "failed" : "ok";
			},
		},
	},
};

const CALL_PREFIX = "📞 ";
/** Consecutive tool calls, as one card: collapsed, how many and which tools; expanded, each. */
export type MessageGroup = {
	entries: TranscriptEntry[];
	open: boolean;
	readonly cls: string;
	readonly summary: string;
	readonly toggleIcon: string;
	readonly toggleTitle: string;
};
export const MessageGroup = {
	meta: { "https://tutuca.dev/meta/classes": { classes: STYLE_CLASSES } },
	defaults: { entries: [], open: false },
	queries: {
		/** Its border says how its calls went: one failed, all done, or some still running. */
		get cls(): string {
			if (this.entries.some((e) => e.status === "failed")) return `${ROW} border-error/60`;
			return this.entries.every((e) => e.status === "ok")
				? `${ROW} border-success/60`
				: `${ROW} border-info/60`;
		},
		get summary(): string {
			const calls = this.entries.map((e) => {
				const name = e.label.startsWith(CALL_PREFIX) ? e.label.slice(CALL_PREFIX.length) : e.label;
				return `${name} ${e.mark}`;
			});
			return `📞 ${this.entries.length} tool calls: ${calls.join(", ")}`;
		},
		get toggleIcon(): string {
			return this.open ? "▾" : "▸";
		},
		get toggleTitle(): string {
			return this.open ? "Hide the tool calls" : "Show the tool calls";
		},
	},
	view: div(
		{ class: field("cls"), "data-kind": "group" },
		div(
			{ class: "flex items-center gap-1" },
			span({ class: "text-xs font-semibold opacity-70" }, field("summary")),
			button(
				{
					class: TOGGLE,
					title: field("toggleTitle"),
					"aria-expanded": when(field("open"), "true", "false"),
					"on:click": send("toggle"),
				},
				field("toggleIcon"),
			),
		),
		when(
			field("open"),
			div({ class: "mt-1.5 flex flex-col gap-2" }, renderEach(field("entries"))),
			"",
		),
	),
	on: {
		toggle: {
			pure: true,
			changes: ["open"],
			run(next, []: []) {
				next.open = !this.open;
			},
		},
		add: {
			pure: true,
			changes: ["entries"],
			run(next, [entry]: [TranscriptEntry]) {
				next.entries.push(entry);
			},
		},
		/** The result of its call callId. */
		setResult: {
			pure: true,
			changes: ["entries"],
			run(next, [callId, result, isError]: [string, string, boolean]) {
				const at = this.entries.findIndex((e) => e.callId === callId);
				const entry = this.entries[at];
				if (at !== -1 && entry !== undefined)
					next.entries[at] = tutuca.apply(entry, "setResult", result, isError);
			},
		},
	},
};

// -- the transcript -----------------------------------------------------------

type Entry = TranscriptEntry | MessageGroup;
/** A field of a held entry, read as JS reads it off the component. */
function fieldOf(e: unknown, name: string): unknown {
	return get(fieldsOf(e), name);
}
function isGroup(e: unknown): boolean {
	return nameOf(e) === "MessageGroup";
}
function isCall(e: unknown): boolean {
	return nameOf(e) === "TranscriptEntry" && fieldOf(e, "kind") === "call";
}
function waitsFor(e: unknown, callId: string): boolean {
	return fieldOf(e, "callId") === callId && fieldOf(e, "status") === "running";
}
/** Where in entries the call callId waiting for its result is, alone or in a group; -1 if not. */
function callAt(entries: Readonly<Entry[]>, callId: string): number {
	return entries.findLastIndex((e) =>
		isGroup(e)
			? itemsOf(fieldOf(e, "entries")).some((c) => waitsFor(c, callId))
			: isCall(e) && waitsFor(e, callId),
	);
}
/** entries with a result: on its call's card, or a card of its own when its call isn't here. */
function withResult(ctx: Readonly<MakeCtx>, entries: Readonly<Entry[]>, r: Readonly<Row>): Entry[] {
	const at = r.callId === "" ? -1 : callAt(entries, r.callId);
	const out = entries.slice();
	const entry = entries[at];
	if (at === -1 || entry === undefined) {
		const kind = r.isError ? "error" : "result";
		out.push(
			ctx.make("TranscriptEntry", { kind, label: r.label, text: r.text, mono: true, args: null }),
		);
		return out;
	}
	const done = isGroup(entry)
		? tutuca.applyNamed(entry, "setResult", [r.callId, r.text, r.isError])
		: tutuca.applyNamed(entry, "setResult", [r.text, r.isError]);
	if (done.ok !== undefined) out[at] = done.ok;
	return out;
}
/** entries with entry after them: a tool call right after another joins it in a group. */
function withEntry(
	ctx: Readonly<MakeCtx>,
	entries: Readonly<Entry[]>,
	entry: Readonly<TranscriptEntry>,
): Entry[] {
	const out = entries.slice();
	const last = entries.at(-1);
	if (entry.kind !== "call" || last === undefined) {
		out.push(entry);
		return out;
	}
	if (isGroup(last)) {
		const added = tutuca.applyNamed(last, "add", [entry]);
		if (added.ok !== undefined) out[out.length - 1] = added.ok;
		return out;
	}
	if (isCall(last)) {
		out[out.length - 1] = ctx.make("MessageGroup", { entries: [last, entry] });
		return out;
	}
	out.push(entry);
	return out;
}
/** entries with what messages show as after them. */
function appended(
	ctx: Readonly<MakeCtx>,
	start: Readonly<Entry[]>,
	messages: readonly unknown[],
): Entry[] {
	let entries = start.slice();
	for (const r of transcriptRows(messages)) {
		if (r.isResult) {
			entries = withResult(ctx, entries, r);
			continue;
		}
		const json = r.hasArgs ? tutuca.apply(ctx.make("JsonRoot"), "load", r.args) : null;
		const status = r.kind === "call" ? "running" : "none";
		const entry = ctx.make("TranscriptEntry", {
			kind: r.kind,
			label: r.label,
			text: r.text,
			mono: r.mono,
			args: json,
			callId: r.callId,
			status,
		});
		entries = withEntry(ctx, entries, entry);
	}
	return entries;
}

/** What a transcript loads: pi-ai messages. */
const TRANSCRIPT_SCHEMA = {
	type: "array",
	description:
		"pi-ai messages, in order: { role: user, content }, { role: assistant, content: [text and toolCall blocks] }, { role: toolResult, toolCallId, toolName, content, isError }.",
	items: {
		type: "object",
		properties: { role: { enum: ["user", "assistant", "toolResult"] } },
		required: ["role"],
	},
};
export type Transcript = {
	messages: unknown[];
	/** What the messages show as, made as they're appended: consecutive tool calls grouped. */
	entries: (TranscriptEntry | MessageGroup)[];
	readonly rows: Row[];
	readonly isEmpty: boolean;
	readonly count: number;
	readonly asJson: unknown;
};
export const Transcript = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Transcript",
			icon: "💬",
			description: "A conversation with a model: messages, tool calls and their results.",
		},
		"https://tutuca.dev/meta/canvas": { width: 460 },
		"https://tutuca.dev/meta/data": { load: "load", data: "asJson", schema: TRANSCRIPT_SCHEMA },
	},
	defaults: { messages: [], entries: [] },
	queries: {
		get rows(): Row[] {
			return transcriptRows(this.messages);
		},
		get isEmpty(): boolean {
			return this.messages.length === 0;
		},
		get count(): number {
			return this.messages.length;
		},
		/** The messages, what load takes back. */
		get asJson(): unknown {
			return this.messages;
		},
	},
	view: div(
		{ class: "transcript flex flex-col gap-2" },
		when(
			field("isEmpty"),
			p({ class: "text-sm italic opacity-50" }, "Nothing said yet."),
			renderEach(field("entries")),
		),
	),
	on: {
		append: {
			pure: true,
			changes: ["messages", "entries"],
			run(next, [messages]: [unknown[]], ctx) {
				next.entries = appended(ctx, this.entries, messages);
				next.messages.push(...messages);
			},
		},
		clear: {
			pure: true,
			changes: ["messages", "entries"],
			run(next, []: []) {
				next.messages = [];
				next.entries = [];
			},
		},
		/** The messages replace the conversation. */
		load: {
			pure: true,
			changes: ["messages", "entries"],
			run(next, [messages]: [unknown[]], ctx) {
				next.entries = appended(ctx, [], messages);
				next.messages = messages.slice();
			},
		},
	},
};

export const register = {
	TranscriptEntry: "TranscriptEntry",
	MessageGroup: "MessageGroup",
	Transcript: "Transcript",
};
