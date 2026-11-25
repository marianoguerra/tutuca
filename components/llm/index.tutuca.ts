// components/llm/index.js as a pure-tutuca module: the parts of an LLM request and its
// response, as cards to lay out and explain inference with. The system, user and assistant
// messages, a tool's definition, a call to it and its result, a structured output checked
// against its schema, the request and the response. Each shows in its main view as it reads,
// and has an edit view, pushed from above, that edits it in place. The card parts are
// components/common/card.tutuca.ts's.
//
// How it says what JS does by reflection:
// - a JSON value is components/json's JsonRoot, made by its pure load (JS: droppableJson(C, v)),
//   and a schema components/json-schema's JsonSchemaEditor, by its load (JS: schemaEditor);
// - a request's messages and a response's content are any of the message, tool call and tool
//   result cards (JS: any component), told apart by tutuca/data's nameOf (JS: specOf(part).name)
//   and read through the json each card has (JS: its toJson());
// - what a section's Ctrl+Alt+click opens below it is said per field (JS's openBelow asks
//   canApply of each); a held message takes setSectionsOpen when it has it (tutuca.applyNamed).
// - a section title's click takes its modifiers as args, which card.tutuca.ts's titled doesn't
//   send yet: it toggles that section alone, as a plain click does in JS.
import { get, kindOf, nameOf, toJson, validateJsonSchema } from "tutuca/data";
import {
	button,
	div,
	each,
	field,
	footer,
	header,
	input,
	label,
	li,
	option,
	p,
	render,
	renderIt,
	select,
	send,
	span,
	targetValue,
	textarea,
	ul,
	when,
} from "tutuca/view";
import {
	BADGE,
	cardClass,
	cardHeader,
	INPUT,
	isCount,
	labeled,
	MONO,
	numberInput,
	removable,
	SMALL_BUTTON,
	TEXTAREA,
	titled,
	typedNumber,
} from "../common/card.tutuca.ts";
import type { JsonRoot } from "../json/index.tutuca.ts";
import type { JsonSchemaEditor } from "../json-schema/editor.tutuca.ts";
// Only for JsonSchemaEditor's tree field: the loader doesn't bring a type an imported type names
// from a third module (without it, the load throws "there is no type SchemaRoot").
import type { SchemaRoot } from "../json-schema/index.tutuca.ts";

/** About how many tokens text is: a rough rule of thumb of 4 characters to a token. */
function approxTokens(text: string): number {
	return text === "" ? 0 : Math.max(1, Math.round(text.length / 4));
}
const CARD = cardClass("llm-card");
function tokens(): unknown {
	return span(
		{ class: "ml-auto text-xs tabular-nums opacity-50" },
		"≈ ",
		field("tokens"),
		" tokens",
	);
}

// fixtures.js's WEATHER: what a new part is made from.
const WEATHER_TOOL_PARAMETERS = {
	type: "object",
	properties: {
		city: { type: "string", description: "The city's name, like Buenos Aires." },
		unit: { type: "string", enum: ["celsius", "fahrenheit"] },
	},
	required: ["city"],
};
const WEATHER_CALL_INPUT = { city: "Buenos Aires", unit: "celsius" };
const WEATHER_RESULT = { temperature: 18, conditions: "partly cloudy" };
const WEATHER_OUTPUT_SCHEMA = {
	type: "object",
	properties: {
		city: { type: "string" },
		temperature: { type: "number" },
		conditions: { type: "string", enum: ["sunny", "partly cloudy", "cloudy", "rainy"] },
	},
	required: ["city", "temperature", "conditions"],
	additionalProperties: false,
};

/** A JsonRoot of v that takes dropped JSON files (JS: droppableJson(C, v)). */
function droppable(ctx: Readonly<MakeCtx>, v: unknown): JsonRoot {
	return tutuca.apply(ctx.make("JsonRoot", { allowDrop: true }), "load", v);
}
/** An editor of a JSON Schema (JS: schemaEditor(C, schema)). */
function schemaEditor(ctx: Readonly<MakeCtx>, schema: unknown): JsonSchemaEditor {
	return tutuca.apply(ctx.make("JsonSchemaEditor"), "load", schema);
}
/** What a section's title says: whether it's closed, and how a click toggles it. */
function toggled(
	closed: readonly string[],
	name: string,
	all: readonly string[],
	every: boolean,
): string[] {
	const open = closed.includes(name);
	if (every) return open ? [] : all.slice();
	return open ? closed.filter((n) => n !== name) : [...closed, name];
}
function isModKey(ctrlKey: unknown, metaKey: unknown): boolean {
	return ctrlKey === true || metaKey === true;
}

// -- messages -----------------------------------------------------------------

export type Message = { role: string; content: string };

/** How the model should behave. */
export type SystemMessage = {
	text: string;
	readonly tokens: number;
	readonly isEmpty: boolean;
	readonly json: unknown;
};
export const SystemMessage = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "System message",
			icon: "⚙️",
			description: "How the model should behave.",
		},
		"https://tutuca.dev/meta/canvas": { width: 420 },
	},
	defaults: { text: "" },
	queries: {
		get tokens(): number {
			return approxTokens(this.text);
		},
		get isEmpty(): boolean {
			return this.text === "";
		},
		/** The message as pi-ai's transcript has it (JS: toJson()). */
		get json(): unknown {
			const m: Message = { role: "system", content: this.text };
			return m;
		},
	},
	view: div(
		{ class: `${CARD} llm-system` },
		cardHeader("System", "badge-warning", [tokens()]),
		when(
			field("isEmpty"),
			p(
				{ class: "italic opacity-50" },
				"How the model should behave, before the conversation starts.",
			),
			p({ class: "whitespace-pre-wrap" }, field("text")),
		),
	),
	views: {
		edit: div(
			{ class: `${CARD} llm-system` },
			cardHeader("System", "badge-warning", [tokens()]),
			textarea({
				class: TEXTAREA,
				"aria-label": "system message",
				placeholder: "How the model should behave, before the conversation starts.",
				value: field("text"),
				"on:input": send("setText", targetValue()),
			}),
		),
	},
	on: {
		setText: {
			changes: ["text"],
			run(next, [text]: [string]) {
				next.text = text;
			},
		},
	},
};

/** What the user asks. */
export type UserMessage = {
	text: string;
	readonly tokens: number;
	readonly isEmpty: boolean;
	readonly json: unknown;
};
export const UserMessage = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "User message",
			icon: "👤",
			description: "What the user asks.",
		},
		"https://tutuca.dev/meta/canvas": { width: 420 },
	},
	defaults: { text: "" },
	queries: {
		get tokens(): number {
			return approxTokens(this.text);
		},
		get isEmpty(): boolean {
			return this.text === "";
		},
		get json(): unknown {
			const m: Message = { role: "user", content: this.text };
			return m;
		},
	},
	view: div(
		{ class: `${CARD} llm-user` },
		cardHeader("User", "badge-primary", [tokens()]),
		when(
			field("isEmpty"),
			p({ class: "italic opacity-50" }, "What the user asks."),
			p({ class: "whitespace-pre-wrap" }, field("text")),
		),
	),
	views: {
		edit: div(
			{ class: `${CARD} llm-user` },
			cardHeader("User", "badge-primary", [tokens()]),
			textarea({
				class: TEXTAREA,
				"aria-label": "user message",
				placeholder: "What the user asks.",
				value: field("text"),
				"on:input": send("setText", targetValue()),
			}),
		),
	},
	on: {
		setText: {
			changes: ["text"],
			run(next, [text]: [string]) {
				next.text = text;
			},
		},
	},
};

/** What the model answers. */
export type AssistantMessage = {
	text: string;
	readonly tokens: number;
	readonly isEmpty: boolean;
	readonly json: unknown;
};
export const AssistantMessage = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Assistant message",
			icon: "🤖",
			description: "What the model answers.",
		},
		"https://tutuca.dev/meta/canvas": { width: 420 },
	},
	defaults: { text: "" },
	queries: {
		get tokens(): number {
			return approxTokens(this.text);
		},
		get isEmpty(): boolean {
			return this.text === "";
		},
		get json(): unknown {
			const m: Message = { role: "assistant", content: this.text };
			return m;
		},
	},
	view: div(
		{ class: `${CARD} llm-assistant` },
		cardHeader("Assistant", "badge-secondary", [tokens()]),
		when(
			field("isEmpty"),
			p({ class: "italic opacity-50" }, "What the model answers."),
			p({ class: "whitespace-pre-wrap" }, field("text")),
		),
	),
	views: {
		edit: div(
			{ class: `${CARD} llm-assistant` },
			cardHeader("Assistant", "badge-secondary", [tokens()]),
			textarea({
				class: TEXTAREA,
				"aria-label": "assistant message",
				placeholder: "What the model answers.",
				value: field("text"),
				"on:input": send("setText", targetValue()),
			}),
		),
	},
	on: {
		setText: {
			changes: ["text"],
			run(next, [text]: [string]) {
				next.text = text;
			},
		},
	},
};

// -- tools --------------------------------------------------------------------

/** A tool the model may call: its name, what it does, and the schema its input follows. */
export type ToolDefinition = {
	name: string;
	description: string;
	parameters: JsonSchemaEditor;
	closed: string[];
	readonly json: unknown;
	readonly tokens: number;
	readonly schemaOpen: boolean;
};
export const ToolDefinition = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Tool definition",
			icon: "🧰",
			description: "A tool the model may call, and its input's schema.",
		},
		"https://tutuca.dev/meta/canvas": { width: 460 },
	},
	defaults: { name: "", description: "", closed: [] },
	queries: {
		get json(): unknown {
			return {
				name: this.name,
				description: this.description,
				parameters: this.parameters.schema,
			};
		},
		/** The definition goes in the request too: it costs tokens like the messages do. */
		get tokens(): number {
			return approxTokens(toJson(this.json, 0));
		},
		get schemaOpen(): boolean {
			return !this.closed.includes("schema");
		},
	},
	view: div(
		{ class: `${CARD} llm-tool-definition` },
		cardHeader("Tool", "badge-accent", [
			span({ class: `${MONO} font-bold` }, field("name")),
			tokens(),
		]),
		p({ class: "whitespace-pre-wrap opacity-80" }, field("description")),
		titled("schema", "Input Schema", [render(field("parameters"))]),
	),
	views: {
		edit: div(
			{ class: `${CARD} llm-tool-definition` },
			cardHeader("Tool", "badge-accent", [tokens()]),
			labeled(
				"Name",
				input({
					class: `${INPUT} font-mono`,
					"aria-label": "Tool name",
					value: field("name"),
					"on:input": send("setName", targetValue()),
				}),
			),
			labeled(
				"Description",
				textarea({
					class: TEXTAREA,
					"aria-label": "Tool description",
					value: field("description"),
					"on:input": send("setDescription", targetValue()),
				}),
			),
			titled("schema", "Input Schema", [render(field("parameters"))]),
		),
	},
	on: {
		toggleSection: {
			changes: ["closed", "parameters"],
			run(
				next,
				[name, ctrlKey = false, metaKey = false, altKey = false]: [
					"schema",
					unknown?,
					unknown?,
					unknown?,
				],
			) {
				const every = isModKey(ctrlKey, metaKey);
				next.closed = toggled(this.closed, name, ["schema"], every);
				if (every && altKey === true)
					next.parameters = tutuca.apply(
						this.parameters,
						"setOpenDeep",
						this.closed.includes(name),
					);
			},
		},
		setSectionsOpen: {
			pure: true,
			changes: ["closed", "parameters"],
			run(next, [open]: [boolean]) {
				next.closed = open ? [] : ["schema"];
				next.parameters = tutuca.apply(this.parameters, "setOpenDeep", open);
			},
		},
		setName: {
			changes: ["name"],
			run(next, [value]: [string]) {
				next.name = value;
			},
		},
		setDescription: {
			changes: ["description"],
			run(next, [value]: [string]) {
				next.description = value;
			},
		},
	},
};

/** The model asking to run a tool: which, with what input, and the id its result answers. */
export type ToolCall = {
	id: string;
	name: string;
	input: JsonRoot;
	closed: string[];
	readonly json: unknown;
	readonly tokens: number;
	readonly inputOpen: boolean;
};
export const ToolCall = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Tool call",
			icon: "📞",
			description: "The model asking to run a tool.",
		},
		"https://tutuca.dev/meta/canvas": { width: 420 },
	},
	defaults: { id: "", name: "", closed: [] },
	queries: {
		get json(): unknown {
			return { id: this.id, name: this.name, input: this.input.json };
		},
		get tokens(): number {
			return approxTokens(toJson(this.json, 0));
		},
		get inputOpen(): boolean {
			return !this.closed.includes("input");
		},
	},
	view: div(
		{ class: `${CARD} llm-tool-call` },
		cardHeader("Tool Call", "badge-info", [
			span({ class: `${MONO} font-bold` }, field("name")),
			span({ class: "font-mono text-xs opacity-50" }, field("id")),
			tokens(),
		]),
		render(field("input")),
	),
	views: {
		edit: div(
			{ class: `${CARD} llm-tool-call` },
			cardHeader("Tool Call", "badge-info", [tokens()]),
			div(
				{ class: "grid grid-cols-2 gap-2" },
				labeled(
					"Tool",
					input({
						class: `${INPUT} font-mono`,
						"aria-label": "Tool name",
						value: field("name"),
						"on:input": send("setName", targetValue()),
					}),
				),
				labeled(
					"Call id",
					input({
						class: `${INPUT} font-mono`,
						"aria-label": "Call id",
						value: field("id"),
						"on:input": send("setId", targetValue()),
					}),
				),
			),
			titled("input", "Input", [render(field("input"))]),
		),
	},
	on: {
		toggleSection: {
			changes: ["closed", "input"],
			run(
				next,
				[name, ctrlKey = false, metaKey = false, altKey = false]: [
					"input",
					unknown?,
					unknown?,
					unknown?,
				],
			) {
				const every = isModKey(ctrlKey, metaKey);
				next.closed = toggled(this.closed, name, ["input"], every);
				if (every && altKey === true)
					next.input = tutuca.apply(this.input, "setOpenDeep", this.closed.includes(name));
			},
		},
		setSectionsOpen: {
			pure: true,
			changes: ["closed", "input"],
			run(next, [open]: [boolean]) {
				next.closed = open ? [] : ["input"];
				next.input = tutuca.apply(this.input, "setOpenDeep", open);
			},
		},
		setName: {
			changes: ["name"],
			run(next, [value]: [string]) {
				next.name = value;
			},
		},
		setId: {
			changes: ["id"],
			run(next, [value]: [string]) {
				next.id = value;
			},
		},
	},
};

/** What running a tool gave back, for the call with callId; isError when it failed. */
export type ToolResult = {
	callId: string;
	isError: boolean;
	content: JsonRoot;
	closed: string[];
	readonly json: unknown;
	readonly tokens: number;
	readonly badgeClass: string;
	readonly badge: string;
	readonly contentOpen: boolean;
};
export const ToolResult = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Tool result",
			icon: "📦",
			description: "What running the tool gave back.",
		},
		"https://tutuca.dev/meta/canvas": { width: 420 },
		"https://tutuca.dev/meta/classes": { classes: `${BADGE} badge-error badge-success` },
	},
	defaults: { callId: "", isError: false, closed: [] },
	queries: {
		get json(): unknown {
			return { callId: this.callId, isError: this.isError, content: this.content.json };
		},
		get tokens(): number {
			return approxTokens(toJson(this.json, 0));
		},
		get badgeClass(): string {
			return this.isError ? `${BADGE} badge-error` : `${BADGE} badge-success`;
		},
		get badge(): string {
			return this.isError ? "Tool Error" : "Tool Result";
		},
		get contentOpen(): boolean {
			return !this.closed.includes("content");
		},
	},
	view: div(
		{ class: `${CARD} llm-tool-result` },
		header(
			{ class: "flex flex-wrap items-center gap-2" },
			span({ class: field("badgeClass") }, field("badge")),
			span({ class: "font-mono text-xs opacity-50" }, "for ", field("callId")),
			tokens(),
		),
		render(field("content")),
	),
	views: {
		edit: div(
			{ class: `${CARD} llm-tool-result` },
			header(
				{ class: "flex flex-wrap items-center gap-2" },
				span({ class: field("badgeClass") }, field("badge")),
				tokens(),
			),
			div(
				{ class: "flex items-end gap-2" },
				labeled(
					"For call id",
					input({
						class: `${INPUT} font-mono`,
						"aria-label": "Call id",
						value: field("callId"),
						"on:input": send("setCallId", targetValue()),
					}),
				),
				label(
					{ class: "flex shrink-0 items-center gap-1 pb-2 text-xs" },
					input({
						type: "checkbox",
						class: "checkbox checkbox-xs",
						"aria-label": "Failed",
						checked: field("isError"),
						"on:change": send("setError", targetValue()),
					}),
					"failed",
				),
			),
			titled("content", "Content", [render(field("content"))]),
		),
	},
	on: {
		toggleSection: {
			changes: ["closed", "content"],
			run(
				next,
				[name, ctrlKey = false, metaKey = false, altKey = false]: [
					"content",
					unknown?,
					unknown?,
					unknown?,
				],
			) {
				const every = isModKey(ctrlKey, metaKey);
				next.closed = toggled(this.closed, name, ["content"], every);
				if (every && altKey === true)
					next.content = tutuca.apply(this.content, "setOpenDeep", this.closed.includes(name));
			},
		},
		setSectionsOpen: {
			pure: true,
			changes: ["closed", "content"],
			run(next, [open]: [boolean]) {
				next.closed = open ? [] : ["content"];
				next.content = tutuca.apply(this.content, "setOpenDeep", open);
			},
		},
		setCallId: {
			changes: ["callId"],
			run(next, [value]: [string]) {
				next.callId = value;
			},
		},
		setError: {
			changes: ["isError"],
			run(next, [value]: [boolean]) {
				next.isError = value;
			},
		},
	},
};

// -- structured output --------------------------------------------------------

/** How a structured output reads: its schema, its output and whether that matches. */
function structuredView(): unknown {
	return div(
		{ class: `${CARD} llm-structured-output` },
		cardHeader("Structured Output", "badge-neutral", [tokens()]),
		titled("schema", "Schema", [render(field("schema"))]),
		titled("output", "Output", [render(field("output"))]),
		when(
			field("isValid"),
			p({ class: "llm-valid text-xs text-success" }, "✓ The output matches the schema."),
			div(
				{ class: "llm-invalid flex flex-col gap-1 text-xs text-error" },
				p("✗ The output doesn't match the schema:"),
				ul(
					{ class: "list-disc pl-5" },
					each(field("problems"), li({ class: "font-mono" }, field("text"))),
				),
			),
		),
	);
}
export type StructuredSection = "schema" | "output";
const STRUCTURED_SECTIONS: StructuredSection[] = ["schema", "output"];

/** An answer constrained to a schema: the schema and the output, checked against it. */
export type StructuredOutput = {
	schema: JsonSchemaEditor;
	output: JsonRoot;
	closed: string[];
	readonly json: unknown;
	readonly problems: { text: string }[];
	readonly isValid: boolean;
	readonly tokens: number;
	readonly schemaOpen: boolean;
	readonly outputOpen: boolean;
};
export const StructuredOutput = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Structured output",
			icon: "🧾",
			description: "An answer that follows a schema, checked against it.",
		},
		"https://tutuca.dev/meta/canvas": { width: 460 },
	},
	defaults: { closed: [] },
	queries: {
		get json(): unknown {
			return this.output.json;
		},
		get problems(): { text: string }[] {
			return validateJsonSchema(this.schema.schema, this.output.json).map((issue) => ({
				text: `${issue.path} ${issue.message}`,
			}));
		},
		get isValid(): boolean {
			return validateJsonSchema(this.schema.schema, this.output.json).length === 0;
		},
		get tokens(): number {
			return approxTokens(toJson(this.output.json, 0));
		},
		get schemaOpen(): boolean {
			return !this.closed.includes("schema");
		},
		get outputOpen(): boolean {
			return !this.closed.includes("output");
		},
	},
	view: structuredView(),
	// The same: what edits it are the schema's and the output's own edit views, pushed with it.
	views: { edit: structuredView() },
	on: {
		toggleSection: {
			changes: ["closed", "schema", "output"],
			run(
				next,
				[name, ctrlKey = false, metaKey = false, altKey = false]: [
					StructuredSection,
					unknown?,
					unknown?,
					unknown?,
				],
			) {
				const every = isModKey(ctrlKey, metaKey);
				const open = this.closed.includes(name);
				next.closed = toggled(this.closed, name, STRUCTURED_SECTIONS, every);
				if (every && altKey === true) {
					next.schema = tutuca.apply(this.schema, "setOpenDeep", open);
					next.output = tutuca.apply(this.output, "setOpenDeep", open);
				}
			},
		},
		setSectionsOpen: {
			pure: true,
			changes: ["closed", "schema", "output"],
			run(next, [open]: [boolean]) {
				next.closed = open ? [] : STRUCTURED_SECTIONS.slice();
				next.schema = tutuca.apply(this.schema, "setOpenDeep", open);
				next.output = tutuca.apply(this.output, "setOpenDeep", open);
			},
		},
	},
};

// -- the request --------------------------------------------------------------

/** What a request's transcript and a response's answer hold (JS: any component). */
export type Part = UserMessage | AssistantMessage | ToolCall | ToolResult;
/** A part, opened or closed with every section in it, when it has sections. */
function partOpen(part: Readonly<Part>, open: boolean): Part {
	const r = tutuca.applyNamed(part, "setSectionsOpen", [open]);
	return r.ok === undefined ? part : r.ok;
}

/** pi-ai's name for a tool call's input, arguments, is one pure-js keeps off every record (it
 * reaches JavaScript's machinery). A call's JSON holds it under this key instead, and the
 * summary's text says arguments, as JS's does. */
const ARGUMENTS = "(arguments)";
function piText(json: unknown): string {
	return toJson(json, 0).replaceAll(`"${ARGUMENTS}":`, '"arguments":');
}

type Turn = {
	role: string;
	text: string;
	blocks: unknown[];
	callId: unknown;
	toolName: unknown;
	isError: unknown;
};
/** pi-ai's transcript, from the cards: a tool call goes into the content of the assistant
 * message before it (or of a new one), as models give them back, and a tool result says the
 * name of the tool its call ran. */
function toTranscript(parts: Readonly<Part[]>): unknown[] {
	const turns: Turn[] = [];
	const toolNames: { [id: string]: unknown } = {};
	for (const part of parts) {
		const kind = nameOf(part);
		const json = part.json;
		if (kind === "UserMessage") {
			turns.push({
				role: "user",
				text: String(get(json, "content")),
				blocks: [],
				callId: null,
				toolName: null,
				isError: null,
			});
		} else if (kind === "AssistantMessage") {
			const block: unknown = { type: "text", text: String(get(json, "content")) };
			turns.push({
				role: "assistant",
				text: "",
				blocks: [block],
				callId: null,
				toolName: null,
				isError: null,
			});
		} else if (kind === "ToolCall") {
			const id = get(json, "id");
			const name = get(json, "name");
			toolNames[String(id)] = name;
			const call: unknown = { type: "toolCall", id, name, "(arguments)": get(json, "input") };
			const last = turns.at(-1);
			if (last !== undefined && last.role === "assistant") last.blocks.push(call);
			else
				turns.push({
					role: "assistant",
					text: "",
					blocks: [call],
					callId: null,
					toolName: null,
					isError: null,
				});
		} else if (kind === "ToolResult") {
			const callId = get(json, "callId");
			const content = get(json, "content");
			const text = typeof content === "string" ? content : toJson(content, 0);
			const block: unknown = { type: "text", text };
			turns.push({
				role: "toolResult",
				text: "",
				blocks: [block],
				callId,
				toolName: toolNames[String(callId)] ?? "",
				isError: get(json, "isError"),
			});
		}
	}
	return turns.map((turn) => {
		if (turn.role === "user") {
			const m: unknown = { role: "user", content: turn.text };
			return m;
		}
		if (turn.role === "assistant") {
			const m: unknown = { role: "assistant", content: turn.blocks };
			return m;
		}
		const m: unknown = {
			role: "toolResult",
			toolCallId: turn.callId,
			toolName: turn.toolName,
			content: turn.blocks,
			isError: turn.isError,
		};
		return m;
	});
}

export type PartKind = "user" | "assistant" | "toolCall" | "toolResult";
function addPart(kind: PartKind, text: string): unknown {
	const short = text.startsWith("an ")
		? text.slice(3)
		: text.startsWith("a ")
			? text.slice(2)
			: text;
	return button(
		{ class: SMALL_BUTTON, title: `Add ${text}`, "on:click": send("addMessage", kind) },
		`+ ${short}`,
	);
}
/** The example's tool call and its result (JS: toolCall(C), toolResult(C)). */
function weatherCall(ctx: Readonly<MakeCtx>): ToolCall {
	return ctx.make("ToolCall", {
		id: "call_1",
		name: "get_weather",
		input: droppable(ctx, WEATHER_CALL_INPUT),
	});
}
function weatherResult(ctx: Readonly<MakeCtx>): ToolResult {
	return ctx.make("ToolResult", {
		callId: "call_1",
		isError: false,
		content: droppable(ctx, WEATHER_RESULT),
	});
}
function toolDefinition(
	ctx: Readonly<MakeCtx>,
	name: string,
	description: string,
	parameters: unknown,
): ToolDefinition {
	return ctx.make("ToolDefinition", {
		name,
		description,
		parameters: schemaEditor(ctx, parameters),
	});
}
function isSchemaObject(v: unknown): boolean {
	const kind = kindOf(v);
	return kind === "object" || kind === "list";
}

export type RequestSection = "system" | "transcript" | "tools" | "schema";
const REQUEST_SECTIONS: RequestSection[] = ["system", "transcript", "tools", "schema"];

/** What's sent to the model in one call: the system message, the whole conversation so far,
 * the tools it may call and, optionally, a schema its answer must follow. */
export type InferenceRequest = {
	model: string;
	system: SystemMessage | null;
	messages: (UserMessage | AssistantMessage | ToolCall | ToolResult)[];
	tools: ToolDefinition[];
	outputSchema: JsonSchemaEditor | null;
	temperature: number;
	maxTokens: number;
	closed: string[];
	readonly json: unknown;
	readonly summary: string;
	readonly hasSystem: boolean;
	readonly hasTools: boolean;
	readonly hasSchema: boolean;
	readonly schemaToggle: string;
	readonly systemToggle: string;
	readonly tokens: number;
	readonly systemOpen: boolean;
	readonly transcriptOpen: boolean;
	readonly toolsOpen: boolean;
	readonly schemaOpen: boolean;
};
const REQUEST_TOKENS = span(
	{ class: "ml-auto text-xs tabular-nums opacity-50" },
	"≈ ",
	field("tokens"),
	" tokens in",
);
export const InferenceRequest = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Inference request",
			icon: "📤",
			description:
				"What's sent to the model in one call: the conversation so far, its tools and options.",
		},
		"https://tutuca.dev/meta/canvas": { width: 560 },
		"https://tutuca.dev/meta/agent": {
			prompt:
				"An LLM inference request, to explain or build one: the model, an optional system prompt, the conversation (user and assistant messages, the model's tool calls and their results), the tools the model may call (each a name, description and JSON Schema for its input), an optional schema the answer must follow, and the options. The summary is the request as JSON, about as it's sent.",
			tools: [
				{
					name: "set_model",
					kind: "message",
					target: "setModel",
					description: "Set the model, provider/id.",
					params: ["model"],
					result: null,
				},
				{
					name: "set_system",
					kind: "message",
					target: null,
					description: "Set the system prompt; null for none.",
					params: ["text"],
					result: null,
				},
				{
					name: "add_message",
					kind: "message",
					target: null,
					description: "Add a user or assistant message at the end.",
					params: ["role", "text"],
					result: null,
				},
				{
					name: "add_tool_call",
					kind: "message",
					target: null,
					description: "Add the model's call of a tool, with its call id and JSON input.",
					params: ["id", "name", "input"],
					result: null,
				},
				{
					name: "add_tool_result",
					kind: "message",
					target: null,
					description: "Add what running the call callId gave back.",
					params: ["callId", "content", "isError"],
					result: null,
				},
				{
					name: "remove_message",
					kind: "message",
					target: "removeMessage",
					description: "Remove a message by its index.",
					params: ["index"],
					result: null,
				},
				{
					name: "set_tool",
					kind: "message",
					target: null,
					description:
						"Define a tool the model may call, replacing one of that name: parameters is its input's JSON Schema.",
					params: ["name", "description", "parameters"],
					result: null,
				},
				{
					name: "remove_tool",
					kind: "message",
					target: null,
					description: "Remove the tool of that name.",
					params: ["name"],
					result: null,
				},
				{
					name: "set_output_schema",
					kind: "message",
					target: null,
					description: "Set the schema the answer must follow; null for none.",
					params: ["schema"],
					result: null,
				},
				{
					name: "set_options",
					kind: "message",
					target: null,
					description: "Set the temperature (0 to 2) and max tokens.",
					params: ["temperature", "maxTokens"],
					result: null,
				},
			],
		},
	},
	defaults: {
		model: "",
		system: null,
		messages: [],
		tools: [],
		outputSchema: null,
		temperature: 1,
		maxTokens: 1024,
		closed: [],
	},
	constraints: {
		temperature: { min: 0, max: 2 },
		maxTokens: { int: true, min: 1 },
	},
	queries: {
		/** pi-ai's Context ({ systemPrompt, messages, tools }), with the model, its options and,
		 * which pi-ai doesn't have, the schema the answer must follow (JS: toJson()). */
		get json(): unknown {
			const out: { [key: string]: unknown } = { model: this.model };
			if (this.system !== null) out["systemPrompt"] = this.system.text;
			out["messages"] = toTranscript(this.messages);
			if (this.tools.length > 0) out["tools"] = this.tools.map((t) => t.json);
			if (this.outputSchema !== null) out["outputSchema"] = this.outputSchema.schema;
			out["temperature"] = this.temperature;
			out["maxTokens"] = this.maxTokens;
			return out;
		},
		get summary(): string {
			return `${piText(this.json)}\n(about ${this.tokens} tokens in)`;
		},
		get hasSystem(): boolean {
			return this.system !== null;
		},
		get hasTools(): boolean {
			return this.tools.length > 0;
		},
		get hasSchema(): boolean {
			return this.outputSchema !== null;
		},
		get schemaToggle(): string {
			return this.outputSchema !== null ? "Answer in free text" : "Answer to a schema";
		},
		get systemToggle(): string {
			return this.system !== null ? "Remove the system message" : "Add a system message";
		},
		/** Everything in it is input the model reads: the system message, the messages, the
		 * tools' definitions and the schema. */
		get tokens(): number {
			const schema =
				this.outputSchema === null ? 0 : approxTokens(toJson(this.outputSchema.schema, 0));
			const system = this.system === null ? schema : schema + this.system.tokens;
			const messages = this.messages.reduce((sum, m) => sum + m.tokens, system);
			return this.tools.reduce((sum, t) => sum + t.tokens, messages);
		},
		get systemOpen(): boolean {
			return !this.closed.includes("system");
		},
		get transcriptOpen(): boolean {
			return !this.closed.includes("transcript");
		},
		get toolsOpen(): boolean {
			return !this.closed.includes("tools");
		},
		get schemaOpen(): boolean {
			return !this.closed.includes("schema");
		},
	},
	view: div(
		{ class: `${CARD} llm-request` },
		cardHeader("Request", "badge-primary badge-outline", [
			span({ class: `${MONO} font-bold` }, field("model")),
			span(
				{ class: "text-xs opacity-60" },
				"temperature ",
				field("temperature"),
				" · up to ",
				field("maxTokens"),
				" tokens out",
			),
			REQUEST_TOKENS,
		]),
		when(field("hasSystem"), titled("system", "System", [render(field("system"))]), ""),
		titled("transcript", "Transcript", [each(field("messages"), renderIt())]),
		when(field("hasTools"), titled("tools", "Tools", [each(field("tools"), renderIt())]), ""),
		when(
			field("hasSchema"),
			titled("schema", "Answer Schema", [render(field("outputSchema"))]),
			"",
		),
	),
	views: {
		edit: div(
			{ class: `${CARD} llm-request` },
			cardHeader("Request", "badge-primary badge-outline", [REQUEST_TOKENS]),
			div(
				{ class: "grid grid-cols-3 gap-2" },
				labeled(
					"Model",
					input({
						class: `${INPUT} font-mono`,
						"aria-label": "Model",
						value: field("model"),
						"on:input": send("setModel", targetValue()),
					}),
				),
				labeled("Temperature", numberInput("Temperature", "temperature", "setTemperature", "")),
				labeled("Max tokens out", numberInput("Max tokens", "maxTokens", "setMaxTokens", "")),
			),
			when(field("hasSystem"), titled("system", "System", [render(field("system"))]), ""),
			button(
				{ class: `${SMALL_BUTTON} self-start`, "on:click": send("toggleSystem") },
				field("systemToggle"),
			),
			titled("transcript", "Transcript", [
				each(field("messages"), removable("Remove this message", "removeMessage")),
				div(
					{ class: "flex flex-wrap gap-1" },
					addPart("user", "a user message"),
					addPart("assistant", "an assistant message"),
					addPart("toolCall", "a tool call"),
					addPart("toolResult", "a tool result"),
				),
			]),
			titled("tools", "Tools", [
				each(field("tools"), removable("Remove this tool", "removeTool")),
				button(
					{ class: `${SMALL_BUTTON} self-start`, title: "Add a tool", "on:click": send("addTool") },
					"+ tool",
				),
			]),
			when(
				field("hasSchema"),
				titled("schema", "Answer Schema", [render(field("outputSchema"))]),
				"",
			),
			button(
				{
					class: `${SMALL_BUTTON} self-start`,
					title: "Toggle the answer schema",
					"on:click": send("toggleSchema"),
				},
				field("schemaToggle"),
			),
		),
	},
	on: {
		/** With Ctrl+Alt, the cards and schemas it holds too. */
		toggleSection: {
			changes: ["closed", "messages", "tools", "outputSchema"],
			run(
				next,
				[name, ctrlKey = false, metaKey = false, altKey = false]: [
					RequestSection,
					unknown?,
					unknown?,
					unknown?,
				],
			) {
				const every = isModKey(ctrlKey, metaKey);
				const open = this.closed.includes(name);
				next.closed = toggled(this.closed, name, REQUEST_SECTIONS, every);
				if (every && altKey === true) {
					next.messages = this.messages.map((m) => partOpen(m, open));
					next.tools = this.tools.map((t) => tutuca.apply(t, "setSectionsOpen", open));
					if (this.outputSchema !== null)
						next.outputSchema = tutuca.apply(this.outputSchema, "setOpenDeep", open);
				}
			},
		},
		setSectionsOpen: {
			pure: true,
			changes: ["closed", "messages", "tools", "outputSchema"],
			run(next, [open]: [boolean]) {
				next.closed = open ? [] : REQUEST_SECTIONS.slice();
				next.messages = this.messages.map((m) => partOpen(m, open));
				next.tools = this.tools.map((t) => tutuca.apply(t, "setSectionsOpen", open));
				if (this.outputSchema !== null)
					next.outputSchema = tutuca.apply(this.outputSchema, "setOpenDeep", open);
			},
		},
		setModel: {
			changes: ["model"],
			run(next, [value]: [string]) {
				next.model = value;
			},
		},
		setTemperature: {
			changes: ["temperature"],
			run(next, [text]: [string]) {
				const n = typedNumber(text);
				if (n !== null && n >= 0 && n <= 2) next.temperature = n;
			},
		},
		setMaxTokens: {
			changes: ["maxTokens"],
			run(next, [text]: [string]) {
				const n = typedNumber(text);
				if (n !== null && isCount(n) && n >= 1) next.maxTokens = n;
			},
		},
		toggleSystem: {
			changes: ["system"],
			run(next, [], ctx) {
				next.system = this.system === null ? ctx.make("SystemMessage", { text: "" }) : null;
			},
		},
		toggleSchema: {
			changes: ["outputSchema"],
			run(next, [], ctx) {
				next.outputSchema =
					this.outputSchema === null ? schemaEditor(ctx, WEATHER_OUTPUT_SCHEMA) : null;
			},
		},
		addMessage: {
			changes: ["messages"],
			run(next, [kind]: [PartKind], ctx) {
				if (kind === "user") next.messages.push(ctx.make("UserMessage", { text: "" }));
				else if (kind === "assistant")
					next.messages.push(ctx.make("AssistantMessage", { text: "" }));
				else if (kind === "toolCall") next.messages.push(weatherCall(ctx));
				else next.messages.push(weatherResult(ctx));
			},
		},
		removeMessage: {
			changes: ["messages"],
			constraints: { at: { keyOf: "messages" } },
			run(next, [at]: [number]) {
				next.messages.splice(at, 1);
			},
		},
		addTool: {
			changes: ["tools"],
			run(next, [], ctx) {
				next.tools.push(
					toolDefinition(
						ctx,
						"get_weather",
						"Get the current weather in a city.",
						WEATHER_TOOL_PARAMETERS,
					),
				);
			},
		},
		/** The agent's: each part made from what it says. */
		set_system: {
			pure: true,
			changes: ["system"],
			run(next, [text]: [string | null], ctx) {
				next.system = text === null ? null : ctx.make("SystemMessage", { text });
			},
		},
		add_message: {
			pure: true,
			changes: ["messages"],
			run(next, [role, text]: ["user" | "assistant", string], ctx) {
				next.messages.push(
					role === "user"
						? ctx.make("UserMessage", { text })
						: ctx.make("AssistantMessage", { text }),
				);
			},
		},
		add_tool_call: {
			pure: true,
			changes: ["messages"],
			constraints: { id: { minLength: 1 }, name: { minLength: 1 } },
			run(next, [id, name, given]: [string, string, unknown], ctx) {
				const value = given === null || given === undefined ? {} : given;
				next.messages.push(ctx.make("ToolCall", { id, name, input: droppable(ctx, value) }));
			},
		},
		add_tool_result: {
			pure: true,
			changes: ["messages"],
			constraints: { callId: { minLength: 1 } },
			run(next, [callId, content, isError]: [string, unknown, boolean], ctx) {
				next.messages.push(
					ctx.make("ToolResult", { callId, isError, content: droppable(ctx, content) }),
				);
			},
		},
		set_tool: {
			pure: true,
			changes: ["tools"],
			constraints: { name: { minLength: 1 } },
			pre(prev, [name, description, parameters]: [string, string, unknown]) {
				return isSchemaObject(parameters);
			},
			why: "parameters is a JSON Schema object",
			run(next, [name, description, parameters]: [string, string, unknown], ctx) {
				const made = toolDefinition(ctx, name, description, parameters);
				const at = this.tools.findIndex((tl) => tl.name === name);
				if (at === -1) next.tools.push(made);
				else next.tools[at] = made;
			},
		},
		remove_tool: {
			pure: true,
			changes: ["tools"],
			pre(prev, [name]: [string]) {
				return prev.tools.some((tl) => tl.name === name);
			},
			why(prev, [name]: [string]): string {
				const there = prev.tools.map((tl) => tl.name).join(", ");
				return `there's no tool ${name}; there are ${there === "" ? "none" : there}`;
			},
			run(next, [name]: [string]) {
				next.tools = this.tools.filter((tl) => tl.name !== name);
			},
		},
		set_output_schema: {
			pure: true,
			changes: ["outputSchema"],
			pre(prev, [schema]: [unknown]) {
				return schema === null || isSchemaObject(schema) || typeof schema === "boolean";
			},
			why: "a schema is an object or a boolean, or null for none",
			run(next, [schema]: [unknown], ctx) {
				next.outputSchema = schema === null ? null : schemaEditor(ctx, schema);
			},
		},
		set_options: {
			pure: true,
			changes: ["temperature", "maxTokens"],
			constraints: { temperature: { min: 0, max: 2 }, maxTokens: { int: true, min: 1 } },
			run(next, [temperature, maxTokens]: [number, number]) {
				next.temperature = temperature;
				next.maxTokens = maxTokens;
			},
		},
		removeTool: {
			changes: ["tools"],
			constraints: { at: { keyOf: "tools" } },
			run(next, [at]: [number]) {
				next.tools.splice(at, 1);
			},
		},
	},
};

// -- the response -------------------------------------------------------------

export type StopReason = "stop" | "length" | "toolUse" | "error" | "aborted";
type Stop = { label: string; badge: string; means: string };
/** Why the model stopped, as pi-ai says it, and what that means for whoever called it. */
function stopOf(reason: StopReason): Stop {
	if (reason === "stop")
		return { label: "Done", badge: "badge-success", means: "The model finished its answer." };
	if (reason === "length")
		return {
			label: "Cut off",
			badge: "badge-warning",
			means: "It ran out of max tokens before finishing: the answer is incomplete.",
		};
	if (reason === "toolUse")
		return {
			label: "Wants a tool",
			badge: "badge-info",
			means: "Run the tool calls, then send their results in another request.",
		};
	if (reason === "error")
		return { label: "Error", badge: "badge-error", means: "The call failed." };
	return { label: "Aborted", badge: "badge-neutral", means: "The call was cancelled." };
}
const STOP_REASONS: StopReason[] = ["stop", "length", "toolUse", "error", "aborted"];
function usageCell(name: string, text: string): unknown {
	return div(
		{ class: "flex flex-col" },
		span({ class: "text-xs opacity-60" }, text),
		span({ class: "font-mono tabular-nums" }, field(name)),
	);
}
export type ResponseSection = "answer" | "usage";
const RESPONSE_SECTIONS: ResponseSection[] = ["answer", "usage"];

/** What comes back from one call: a new assistant turn (its text, tool calls or structured
 * output), why the model stopped and how many tokens it took. */
export type InferenceResponse = {
	model: string;
	content: (UserMessage | AssistantMessage | ToolCall | ToolResult)[];
	stopReason: StopReason;
	errorMessage: string;
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
	closed: string[];
	readonly json: unknown;
	readonly totalTokens: number;
	readonly failed: boolean;
	readonly stopLabel: string;
	readonly stopBadgeClass: string;
	readonly stopMeans: string;
	readonly cacheShare: string;
	readonly answerOpen: boolean;
	readonly usageOpen: boolean;
};
export const InferenceResponse = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Inference response",
			icon: "📥",
			description:
				"What comes back from one call: the answer, why it stopped and the tokens it took.",
		},
		"https://tutuca.dev/meta/canvas": { width: 560 },
		"https://tutuca.dev/meta/classes": {
			classes: `${BADGE} badge-success badge-warning badge-info badge-error badge-neutral`,
		},
	},
	defaults: {
		model: "",
		content: [],
		stopReason: "stop",
		errorMessage: "",
		input: 0,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
		closed: [],
	},
	constraints: {
		input: { int: true, min: 0 },
		output: { int: true, min: 0 },
		cacheRead: { int: true, min: 0 },
		cacheWrite: { int: true, min: 0 },
	},
	queries: {
		/** pi-ai's AssistantMessage, without what's only for bookkeeping (JS: toJson()). */
		get json(): unknown {
			const content = this.content.map((part) => {
				const kind = nameOf(part);
				const json = part.json;
				if (kind === "ToolCall") {
					const call: unknown = {
						type: "toolCall",
						id: get(json, "id"),
						name: get(json, "name"),
						"(arguments)": get(json, "input"),
					};
					return call;
				}
				const text = kind === "AssistantMessage" ? String(get(json, "content")) : toJson(json, 0);
				const block: unknown = { type: "text", text };
				return block;
			});
			const total = this.input + this.output + this.cacheRead + this.cacheWrite;
			const out: { [key: string]: unknown } = {
				role: "assistant",
				content,
				model: this.model,
				usage: {
					input: this.input,
					output: this.output,
					cacheRead: this.cacheRead,
					cacheWrite: this.cacheWrite,
					totalTokens: total,
				},
				stopReason: this.stopReason,
			};
			if (this.stopReason === "error" || this.stopReason === "aborted")
				out["errorMessage"] = this.errorMessage;
			return out;
		},
		get totalTokens(): number {
			return this.input + this.output + this.cacheRead + this.cacheWrite;
		},
		get failed(): boolean {
			return this.stopReason === "error" || this.stopReason === "aborted";
		},
		get stopLabel(): string {
			return stopOf(this.stopReason).label;
		},
		get stopBadgeClass(): string {
			return `${BADGE} ${stopOf(this.stopReason).badge}`;
		},
		get stopMeans(): string {
			return stopOf(this.stopReason).means;
		},
		/** How much of what the model read came from the prompt cache, cheaper than input. */
		get cacheShare(): string {
			const read = this.input + this.cacheRead + this.cacheWrite;
			return read === 0 ? "0%" : `${Math.round((100 * this.cacheRead) / read)}%`;
		},
		get answerOpen(): boolean {
			return !this.closed.includes("answer");
		},
		get usageOpen(): boolean {
			return !this.closed.includes("usage");
		},
	},
	view: div(
		{ class: `${CARD} llm-response` },
		cardHeader("Response", "badge-secondary badge-outline", [
			span({ class: `${MONO} font-bold` }, field("model")),
		]),
		titled("answer", "Answer", [each(field("content"), renderIt())]),
		when(field("failed"), p({ class: "llm-error text-error" }, field("errorMessage")), ""),
		footer(
			{ class: "flex flex-col gap-2 border-t border-base-300 pt-2" },
			div(
				{ class: "flex flex-wrap items-center gap-2" },
				span({ class: field("stopBadgeClass") }, field("stopLabel")),
				span({ class: "font-mono text-xs opacity-50" }, field("stopReason")),
				span({ class: "text-xs opacity-80" }, field("stopMeans")),
			),
			titled("usage", "Usage", [
				div(
					{ class: "flex flex-wrap gap-4" },
					usageCell("input", "In"),
					usageCell("output", "Out"),
					usageCell("cacheRead", "Cache read"),
					usageCell("cacheWrite", "Cache write"),
					usageCell("totalTokens", "Total"),
					usageCell("cacheShare", "From cache"),
				),
			]),
		),
	),
	views: {
		edit: div(
			{ class: `${CARD} llm-response` },
			cardHeader("Response", "badge-secondary badge-outline", []),
			labeled(
				"Model",
				input({
					class: `${INPUT} font-mono`,
					"aria-label": "Model",
					value: field("model"),
					"on:input": send("setModel", targetValue()),
				}),
			),
			titled("answer", "Answer", [each(field("content"), renderIt())]),
			labeled(
				"Stop reason",
				select(
					{
						class: "select select-bordered select-sm w-full",
						"aria-label": "Stop reason",
						value: field("stopReason"),
						"on:change": send("setStopReason", targetValue()),
					},
					...STOP_REASONS.map((reason) =>
						option({ value: reason }, `${stopOf(reason).label} (${String(reason)})`),
					),
				),
			),
			when(
				field("failed"),
				labeled(
					"Error message",
					input({
						class: INPUT,
						"aria-label": "Error message",
						value: field("errorMessage"),
						"on:input": send("setErrorMessage", targetValue()),
					}),
				),
				"",
			),
			titled("usage", "Usage", [
				div(
					{ class: "grid grid-cols-4 gap-2" },
					labeled("In", numberInput("Input tokens", "input", "setInput", "")),
					labeled("Out", numberInput("Output tokens", "output", "setOutput", "")),
					labeled("Cache read", numberInput("Cache read tokens", "cacheRead", "setCacheRead", "")),
					labeled(
						"Cache write",
						numberInput("Cache write tokens", "cacheWrite", "setCacheWrite", ""),
					),
				),
			]),
		),
	},
	on: {
		toggleSection: {
			changes: ["closed", "content"],
			run(
				next,
				[name, ctrlKey = false, metaKey = false, altKey = false]: [
					ResponseSection,
					unknown?,
					unknown?,
					unknown?,
				],
			) {
				const every = isModKey(ctrlKey, metaKey);
				const open = this.closed.includes(name);
				next.closed = toggled(this.closed, name, RESPONSE_SECTIONS, every);
				if (every && altKey === true) next.content = this.content.map((m) => partOpen(m, open));
			},
		},
		setSectionsOpen: {
			pure: true,
			changes: ["closed", "content"],
			run(next, [open]: [boolean]) {
				next.closed = open ? [] : RESPONSE_SECTIONS.slice();
				next.content = this.content.map((m) => partOpen(m, open));
			},
		},
		setModel: {
			changes: ["model"],
			run(next, [value]: [string]) {
				next.model = value;
			},
		},
		setStopReason: {
			changes: ["stopReason"],
			run(next, [value]: [StopReason]) {
				next.stopReason = value;
			},
		},
		setErrorMessage: {
			changes: ["errorMessage"],
			run(next, [value]: [string]) {
				next.errorMessage = value;
			},
		},
		setInput: {
			changes: ["input"],
			run(next, [text]: [string]) {
				const n = typedNumber(text);
				if (n !== null && isCount(n)) next.input = n;
			},
		},
		setOutput: {
			changes: ["output"],
			run(next, [text]: [string]) {
				const n = typedNumber(text);
				if (n !== null && isCount(n)) next.output = n;
			},
		},
		setCacheRead: {
			changes: ["cacheRead"],
			run(next, [text]: [string]) {
				const n = typedNumber(text);
				if (n !== null && isCount(n)) next.cacheRead = n;
			},
		},
		setCacheWrite: {
			changes: ["cacheWrite"],
			run(next, [text]: [string]) {
				const n = typedNumber(text);
				if (n !== null && isCount(n)) next.cacheWrite = n;
			},
		},
	},
};

export const register = {
	SystemMessage: "SystemMessage",
	UserMessage: "UserMessage",
	AssistantMessage: "AssistantMessage",
	ToolDefinition: "ToolDefinition",
	ToolCall: "ToolCall",
	ToolResult: "ToolResult",
	StructuredOutput: "StructuredOutput",
	InferenceRequest: "InferenceRequest",
	InferenceResponse: "InferenceResponse",
};
