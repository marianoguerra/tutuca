// components/json-schema/studio.js as a pure-tutuca module: a studio for JSON Schemas, an
// example payload in a JSON editor and the schema inferred from it (./infer.tutuca.ts), kept
// in step.
//
// What JS's fromJson and schemaTree make, a JsonRoot's load and a SchemaRoot's load make here
// (components/json/index.tutuca.ts, ./index.tutuca.ts). JS's infer and loadJson methods are
// helpers given the draft. A dropped file comes as an arg (droppedFiles(), where JS reads
// ctx.event); the page reads it (readText) and saves the schema (saveFile), as in JS.
import { matches, parseJsonResult, toJson } from "tutuca/data";
import {
	button,
	details,
	div,
	droppedFiles,
	field,
	h2,
	input,
	label,
	option,
	p,
	pre,
	render,
	select,
	send,
	span,
	summary,
	targetValue,
	textarea,
	when,
} from "tutuca/view";
import type { JsonEditor, JsonNull, JsonRoot, JsonValue } from "../json/index.tutuca.ts";
import type { SchemaRoot } from "./index.tutuca.ts";
import { inferSchema, schemaDocument } from "./infer.tutuca.ts";

type Sample = { label: string; title: string; value: unknown };
type SampleId = "user" | "order" | "webhook";
// Example payloads to start from.
const USER: unknown = {
	id: 4211,
	name: "Ada Lovelace",
	email: "ada@example.com",
	website: "https://ada.example.com",
	verified: true,
	rating: 4.8,
	joined: "2024-03-01",
	address: { street: "12 Analytical Row", city: "London", postcode: "N1 9GU" },
	tags: ["math", "engines"],
};
const ORDER: unknown = {
	orderId: "ord_9f2c",
	createdAt: "2026-10-16T10:30:00Z",
	status: "paid",
	customer: { id: 4211, email: "ada@example.com" },
	items: [
		{ sku: "MUG-01", name: "Mug", quantity: 2, price: 9.5 },
		{ sku: "TEA-12", name: "Earl grey", quantity: 1, price: 6, giftWrap: true },
	],
	coupon: null,
	total: 25,
};
const WEBHOOK: unknown = {
	event: "push",
	deliveredAt: "2026-10-16T10:31:12+02:00",
	repository: { name: "tutuca", url: "https://git.example.com/tutuca", private: false },
	commits: [
		{ id: "a1b2c3", message: "Add demos", author: "ada@example.com", added: ["demos/boot.js"] },
		{ id: "d4e5f6", message: "Fix typo", author: "grace@example.com", removed: [] },
	],
};
const SAMPLES: { [id: string]: Sample } = {
	user: { label: "User profile", title: "User", value: USER },
	order: { label: "Shop order", title: "Order", value: ORDER },
	webhook: { label: "Webhook event", title: "PushEvent", value: WEBHOOK },
};
const NO_PARAMS: string[] = [];
const NO_SAMPLE: Sample = { label: "", title: "", value: null };
function sampleOf(id: string): Sample {
	return SAMPLES[id] ?? NO_SAMPLE;
}
// The longest a payload or schema gets in an agent's summary.
const SUMMARY_MAX = 3000;
function cut(text: string): string {
	return text.length > SUMMARY_MAX ? `${text.slice(0, SUMMARY_MAX)}…` : text;
}
function schemaFor(json: unknown, title: string): unknown {
	return schemaDocument(inferSchema(json), title);
}
const DROP_TARGET =
	"rounded-box outline-2 outline-dashed outline-offset-4 outline-transparent data-[draggingover=external]:outline-primary";
const CARD =
	"card flex min-w-0 flex-1 flex-col gap-3 border border-base-300 bg-base-100 p-4 shadow-sm";
const CARD_TITLE = "text-sm font-semibold uppercase tracking-wider opacity-60";

/** A file name without .json, or .schema.json (JS: name.replace(/(\.schema)?\.json$/i, "")). */
function titleOfFile(name: string): string {
	const lower = name.toLowerCase();
	if (lower.endsWith(".schema.json")) return name.slice(0, name.length - 12);
	if (lower.endsWith(".json")) return name.slice(0, name.length - 5);
	return name;
}
/** A file name's stem: runs of anything but a-z and 0-9 as one "-" (JS: /[^a-z0-9]+/g). */
function slug(text: string): string {
	let out = "";
	let dash = false;
	for (const c of text) {
		if ((c >= "a" && c <= "z") || (c >= "0" && c <= "9")) {
			out += c;
			dash = false;
		} else if (!dash) {
			out += "-";
			dash = true;
		}
	}
	return out;
}
/** A file to read as JSON: by its type, or its extension when the OS gives none. */
function isJsonFile(file: Readonly<FileRef>): boolean {
	return (
		matches(file.type, "^application/([\\w.+-]+\\+)?json$") ||
		matches(file.name.toLowerCase(), "\\.json$")
	);
}

/** The components for a JSON value (JS: fromJson(C, v)). */
function jsonValueOf(ctx: Readonly<MakeCtx>, v: unknown): JsonNull | JsonValue {
	return tutuca.apply(ctx.make("JsonRoot"), "load", v).value;
}
/** Infers the schema again from the editor's payload, read in view (JS: infer(next)). */
function infer(next: Studio, ctx: Readonly<MakeCtx>, view: "main" | "format"): void {
	const json = next.editor.json;
	const root = ctx.make("SchemaRoot", { view });
	next.schema = tutuca.apply(root, "load", schemaFor(json, next.title));
	next.source = toJson(json, 0);
}
/** Puts value in the editor, as the payload titled title, and infers its schema. */
function loadJson(
	next: Studio,
	ctx: Readonly<MakeCtx>,
	value: unknown,
	title: string,
	view: "main" | "format",
): void {
	next.editor = ctx.make("JsonEditor", { mode: "edit", value: jsonValueOf(ctx, value) });
	next.pasteText = "";
	next.pasteError = "";
	next.title = title;
	infer(next, ctx, view);
}

export interface StudioAsks {
	readText(): string;
	saveFile(): unknown;
}

/** An example payload in a JSON editor and the schema inferred from it, kept in step. */
export type Studio = {
	sample: SampleId;
	title: string;
	editor: JsonEditor;
	schema: SchemaRoot;
	/** The payload the schema was inferred from, as JSON text. */
	source: string;
	pasteText: string;
	pasteError: string;
	/** The JSON file dropped last, while it's read. */
	dropName: string;
	readonly json: unknown;
	readonly summary: string;
	readonly isStale: boolean;
	readonly schemaText: string;
	readonly hasPasteError: boolean;
};
export const Studio = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Payload → Schema",
			icon: "📝",
			description: "An example payload and the JSON Schema it implies.",
		},
		"https://tutuca.dev/meta/agent": {
			prompt:
				"A studio that infers a documented JSON Schema from an example API payload: set the payload (any JSON) and a title, and the schema follows. Samples: user, order and webhook.",
			tools: [
				{
					name: "open_sample",
					kind: "message",
					target: "loadSample",
					description: "Start from a sample payload and its title: user, order or webhook.",
					params: ["sample"],
					result: null,
				},
				{
					name: "set_payload",
					kind: "message",
					target: "load",
					description: "Replace the payload with this JSON value.",
					params: ["payload"],
					result: null,
				},
				{
					name: "set_title",
					kind: "message",
					target: "setTitle",
					description: "Set the schema's title.",
					params: ["title"],
					result: null,
				},
				{
					name: "schema",
					kind: "query",
					target: "schemaText",
					description: "The JSON Schema inferred from the payload, as JSON text.",
					params: NO_PARAMS,
					result: null,
				},
			],
		},
		"https://tutuca.dev/meta/data": {
			load: "load",
			data: "json",
			samples: {
				user: USER,
				order: ORDER,
				webhook: WEBHOOK,
			},
		},
	},
	defaults: { sample: "user", title: "", source: "", pasteText: "", pasteError: "", dropName: "" },
	queries: {
		get json(): unknown {
			return this.editor.json;
		},
		/** The title, the payload and the schema inferred from it, for an agent. */
		get summary(): string {
			const stale = toJson(this.editor.json, 0) !== this.source;
			const schemaText = toJson(schemaFor(this.editor.json, this.title), 2);
			return [
				`Title: ${this.title === "" ? "(none)" : this.title}.`,
				`Payload:\n${cut(toJson(this.editor.json, 2))}`,
				`Schema${stale ? " (not yet inferred from the payload's last change)" : ""}:\n${cut(schemaText)}`,
			].join("\n");
		},
		get isStale(): boolean {
			return toJson(this.editor.json, 0) !== this.source;
		},
		get schemaText(): string {
			return toJson(schemaFor(this.editor.json, this.title), 2);
		},
		get hasPasteError(): boolean {
			return this.pasteError !== "";
		},
	},
	on: {
		regenerate: {
			changes: ["schema", "source"],
			post(prev, next, []: []) {
				return !next.isStale;
			},
			run(next, [], ctx) {
				infer(next, ctx, this.schema.view);
			},
		},
		loadSample: {
			changes: ["sample", "title", "editor", "schema", "source"],
			run(next, [id]: [SampleId], ctx) {
				const sample = sampleOf(id);
				next.sample = id;
				next.title = sample.title;
				next.editor = ctx.make("JsonEditor", {
					mode: "edit",
					value: jsonValueOf(ctx, sample.value),
				});
				infer(next, ctx, this.schema.view);
			},
		},
		/** The payload as a JSON value, its title kept. */
		load: {
			pure: true,
			changes: ["editor", "pasteText", "pasteError", "title", "schema", "source"],
			run(next, [value]: [unknown], ctx) {
				loadJson(next, ctx, value, this.title, this.schema.view);
			},
		},
		setTitle: {
			changes: ["title", "schema", "source"],
			run(next, [title]: [string], ctx) {
				next.title = title;
				infer(next, ctx, this.schema.view);
			},
		},
		setPasteText: {
			changes: ["pasteText", "pasteError"],
			run(next, [text]: [string]) {
				next.pasteText = text;
				next.pasteError = "";
			},
		},
		pasteJson: {
			changes: ["editor", "pasteText", "pasteError", "title", "schema", "source"],
			run(next, [], ctx) {
				const parsed = parseJsonResult(this.pasteText);
				if (parsed.err !== undefined) {
					next.pasteError = `Not JSON: ${parsed.err}`;
					return;
				}
				loadJson(next, ctx, parsed.ok, "", this.schema.view);
			},
		},
		/** A dropped JSON file is read (JS: common/drop.js's fileDrop). */
		dropFile: {
			changes: ["dropName", "pasteError"],
			run(next, [files]: [FileRef[]], ctx) {
				if (files.length === 0) return;
				const file = files.find((f) => isJsonFile(f));
				const first = files[0];
				if (file === undefined) {
					if (first !== undefined) next.pasteError = `Not a JSON file: ${first.name}`;
					return;
				}
				next.dropName = file.name;
				next.pasteError = "";
				ctx.ask("readText", [file]);
			},
		},
		downloadSchema: {
			changes: [],
			run(next, [], ctx) {
				const name = slug((this.title === "" ? "payload" : this.title).toLowerCase());
				ctx.ask("saveFile", [
					`${name}.schema.json`,
					`${toJson(schemaFor(this.editor.json, this.title), 2)}\n`,
					"application/schema+json",
				]);
			},
		},
	},
	answers: {
		readText: {
			ok(next, [text]: [string], ctx) {
				const name = this.dropName === "" ? "the file" : this.dropName;
				next.dropName = "";
				const parsed = parseJsonResult(text);
				if (parsed.err !== undefined) {
					next.pasteError = `${name} is not JSON: ${parsed.err}`;
					return;
				}
				loadJson(next, ctx, parsed.ok, titleOfFile(name), this.schema.view);
			},
			error(next, [error]: [unknown], ctx) {
				const name = this.dropName === "" ? "the file" : this.dropName;
				next.pasteError = `Reading ${name} failed: ${tutuca.errorMessage(error)}`;
				next.dropName = "";
			},
			unhandled(next, []: [], ctx) {
				next.dropName = "";
			},
		},
		saveFile: {
			ok(next, [kind]: [unknown], ctx) {},
			error(next, [error]: [unknown], ctx) {},
			unhandled(next, []: [], ctx) {},
		},
	},
	view: div(
		{
			class: `flex flex-col gap-4 xl:flex-row xl:items-start ${DROP_TARGET}`,
			"on:drop": send("dropFile", droppedFiles()),
		},
		div(
			{ class: CARD },
			div(
				{ class: "flex flex-wrap items-center justify-between gap-2" },
				h2({ class: CARD_TITLE }, "Example payload"),
				select(
					{
						class: "select select-sm select-bordered",
						"aria-label": "Sample payload",
						value: field("sample"),
						"on:change": send("loadSample", targetValue()),
					},
					option({ value: "user" }, "User profile"),
					option({ value: "order" }, "Shop order"),
					option({ value: "webhook" }, "Webhook event"),
				),
			),
			p(
				{ class: "text-sm opacity-70" },
				"Edit values, add or remove fields and array items, or drop a .json file here: the schema follows.",
			),
			render(field("editor")),
			details(
				{ class: "collapse collapse-arrow border border-base-300" },
				summary({ class: "collapse-title text-sm font-medium" }, "Paste your own JSON"),
				div(
					{ class: "collapse-content flex flex-col gap-2" },
					textarea({
						class: "textarea textarea-bordered h-40 w-full font-mono text-xs",
						"aria-label": "JSON to paste",
						placeholder: '{ "id": 1, "name": "…" }',
						value: field("pasteText"),
						"on:input": send("setPasteText", targetValue()),
					}),
					when(field("hasPasteError"), p({ class: "text-sm text-error" }, field("pasteError")), ""),
					button(
						{ class: "btn btn-sm btn-primary self-start", "on:click": send("pasteJson") },
						"Use this JSON",
					),
				),
			),
		),
		div(
			{ class: CARD },
			div(
				{ class: "flex flex-wrap items-center justify-between gap-2" },
				h2({ class: CARD_TITLE }, "Schema"),
				button(
					{ class: "btn btn-sm btn-primary", "on:click": send("downloadSchema") },
					"Download .schema.json",
				),
			),
			label(
				{ class: "flex items-center gap-2 text-sm" },
				span({ class: "opacity-70" }, "Title"),
				input({
					class: "input input-sm input-bordered flex-1",
					"aria-label": "Schema title",
					value: field("title"),
					"on:input": send("setTitle", targetValue()),
				}),
			),
			when(
				field("isStale"),
				button(
					{ class: "btn btn-sm btn-warning self-start", "on:click": send("regenerate") },
					"Update schema",
				),
				"",
			),
			render(field("schema")),
			details(
				{ class: "collapse collapse-arrow border border-base-300" },
				summary({ class: "collapse-title text-sm font-medium" }, "Schema as JSON"),
				pre({ class: "collapse-content overflow-x-auto font-mono text-xs" }, field("schemaText")),
			),
		),
	),
};
