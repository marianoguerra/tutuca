// components/json-schema/editor.js as a pure-tutuca module: a JSON Schema, read as its tree
// (SchemaRoot, compact) or as its JSON (the json components), and edited as JSON: its edit
// view, pushed from above, edits the JSON in place. The tree follows the JSON as long as it
// reads as a schema; the schema is the last JSON that did.
//
// What JS's fromJson and fromSchema make, a JsonRoot's load and a bare SchemaRoot's load make
// here (components/json/index.tutuca.ts, ./index.tutuca.ts), whose value and node they are:
// importing json's fromJson would bring its JsonNull component along (see the port report).
//
// The schema query is parseJson(source): undefined, where JS's JSON.parse throws, while source
// is still "" (a JsonSchemaEditor made from its defaults).
import { parseJson, toJson, validateJsonSchema } from "tutuca/data";
import { button, div, field, header, p, render, send, span, when } from "tutuca/view";
import type { JsonNull, JsonRoot, JsonValue } from "../json/index.tutuca.ts";
import type { SchemaRoot } from "./index.tutuca.ts";
import { isSchema } from "./index.tutuca.ts";

// The longest summary an agent reads of a schema: longer, it's cut, and get_state has it whole.
const SUMMARY_LENGTH = 4000;
const TOOLBAR = "flex items-center gap-1 border-b border-base-300 pb-2";
const BUTTON = "btn btn-xs btn-ghost font-mono";
const OPEN_ALL = "btn btn-xs btn-ghost font-mono";

export const checks = {
	/** What a schema load takes: a JSON Schema is an object or a boolean. */
	schema(value: unknown): boolean {
		return isSchema(value);
	},
};

/** The components for a JSON value (JS: fromJson(C, v)). */
function jsonValueOf(ctx: Readonly<MakeCtx>, v: unknown): JsonNull | JsonValue {
	return tutuca.apply(ctx.make("JsonRoot"), "load", v).value;
}
/** The tree of a schema, without its toolbar. */
function bareTree(ctx: Readonly<MakeCtx>, schema: unknown): SchemaRoot {
	return tutuca.apply(ctx.make("SchemaRoot", { bare: true }), "load", schema);
}
function readingButton(reading: string, pressed: string): unknown {
	return button(
		{
			type: "button",
			class: when(
				field(pressed),
				`${BUTTON} join-item reading-${reading} btn-active`,
				`${BUTTON} join-item reading-${reading}`,
			),
			"aria-pressed": field(pressed),
			"on:click": send("setReading", reading),
		},
		reading,
	);
}
function openAllButtons(): unknown[] {
	return [
		button(
			{ class: `${OPEN_ALL} ml-auto expand-all`, "on:click": send("setOpenDeep", true) },
			"expand all",
		),
		button(
			{ class: `${OPEN_ALL} collapse-all`, "on:click": send("setOpenDeep", false) },
			"collapse all",
		),
	];
}

export type JsonSchemaEditor = {
	/** The schema as edited. */
	json: JsonNull | JsonValue;
	/** The last JSON that read as a schema, as text. */
	source: string;
	/** source, read, without its toolbar. */
	tree: SchemaRoot;
	reading: "compact" | "json";
	readonly error: string;
	readonly hasError: boolean;
	readonly isCompact: boolean;
	readonly isJson: boolean;
	readonly schema: unknown;
	readonly summary: string;
};
export const JsonSchemaEditor = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "JSON Schema",
			icon: "📐",
			description: "A JSON Schema, read as a tree or as JSON, and edited as JSON.",
		},
		"https://tutuca.dev/meta/data": {
			load: "load",
			data: "schema",
			schema: {
				type: ["object", "boolean"],
				description: "A JSON Schema document: an object of keywords, or true or false.",
			},
		},
		// An agent writes the schema whole (set_state) and checks values against it.
		"https://tutuca.dev/meta/agent": {
			prompt:
				"A JSON Schema (2020-12). To change it, write the whole new schema with set_state; the summary is the schema now. Check example values against it with check_value before saying it fits them.",
			tools: [
				{
					name: "check_value",
					kind: "query",
					target: null,
					description:
						"Check a JSON value against the schema: the paths that don't fit and why, [] when it fits.",
					params: ["value"],
					result: null,
				},
			],
			skills: {
				"conventions.md":
					"Prefer required over defaults for what must be there. Say additionalProperties: false only when asked for a closed object. Give every property a description when its name doesn't say it.",
			},
		},
	},
	defaults: { source: "", reading: "compact" },
	queries: {
		/** Why the JSON doesn't read as a schema, empty when it does. */
		get error(): string {
			return isSchema(this.json.json) ? "" : "A schema is an object or a boolean.";
		},
		get hasError(): boolean {
			return !isSchema(this.json.json);
		},
		get isCompact(): boolean {
			return this.reading === "compact";
		},
		get isJson(): boolean {
			return this.reading === "json";
		},
		/** The schema, what load takes back. */
		get schema(): unknown {
			return parseJson(this.source);
		},
		/** The schema as compact JSON, for an agent's prompt. */
		get summary(): string {
			const text = this.source;
			return text.length > SUMMARY_LENGTH
				? `${text.slice(0, SUMMARY_LENGTH)}… (cut: get_state has it all)`
				: text;
		},
		/** Where value doesn't fit the schema: [{ path, message }], [] when it does. */
		check_value(value: unknown): { path: string; message: string }[] {
			return validateJsonSchema(parseJson(this.source), value);
		},
	},
	on: {
		setReading: {
			changes: ["reading"],
			run(next, [reading]: ["compact" | "json"]) {
				next.reading = reading;
			},
		},
		/** Both readings open or close, so switching keeps what's shown. */
		setOpenDeep: {
			pure: true,
			changes: ["tree", "json"],
			run(next, [open]: [boolean]) {
				next.tree = tutuca.apply(this.tree, "setOpenDeep", open);
				next.json = tutuca.apply(this.json, "setOpenDeep", open);
			},
		},
		/** A schema replaces the one edited. */
		load: {
			pure: true,
			changes: ["json", "source", "tree"],
			constraints: { schema: { check: "schema" } },
			run(next, [schema]: [unknown], ctx) {
				next.json = jsonValueOf(ctx, schema);
				next.source = toJson(schema, 0);
				next.tree = bareTree(ctx, schema);
			},
		},
		/** The JSON changed below: the tree reads it again when it's a schema. */
		jsonEdited: {
			changes: ["source", "tree"],
			run(next, []: [], ctx) {
				ctx.stopNext();
				const json = this.json.json;
				if (!isSchema(json)) return;
				const source = toJson(json, 0);
				if (source === this.source) return;
				next.source = source;
				next.tree = bareTree(ctx, json);
			},
		},
	},
	view: div(
		{ class: "json-schema-editor flex flex-col gap-2" },
		header(
			{ class: TOOLBAR },
			span(
				{ class: "join", role: "group", "aria-label": "Reading" },
				readingButton("compact", "isCompact"),
				readingButton("json", "isJson"),
			),
			...openAllButtons(),
		),
		when(
			field("isCompact"),
			render(field("tree")),
			div({ class: "overflow-auto" }, render(field("json"))),
		),
	),
	// Only the JSON: the tree can't be edited, so it isn't shown while editing.
	views: {
		edit: div(
			{ class: "json-schema-editor flex flex-col gap-2" },
			header({ class: TOOLBAR }, ...openAllButtons()),
			div({ class: "overflow-auto" }, render(field("json"))),
			when(field("hasError"), p({ class: "text-xs text-error" }, field("error")), ""),
		),
	},
};
