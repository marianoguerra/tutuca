// A studio for JSON Schemas: an example payload in a JSON editor and the schema inferred from
// it, kept in step.

import { AGENT_META, agentTool, DATA_META } from "../../src/meta/index.js";
import {
	$if,
	button,
	component,
	field,
	render,
	scopeOf,
	send,
	t,
	tag,
	targetValue,
} from "../../src/tutuca.js";
import { fileDrop } from "../common/drop.js";
import { DROP_TARGET } from "../common/files.js";
import { metaFor } from "../common/meta.js";
import { fromJson, jsonComponents } from "../json/index.js";
import { schemaComponents } from "./index.js";
import { inferSchema, schemaDocument } from "./infer.js";
import { schemaTree } from "./read.js";

const { details, div, h2, input, label, option, p, pre, select, span, summary, textarea } = tag;

// Example payloads to start from.
export const SAMPLES = {
	user: {
		label: "User profile",
		title: "User",
		value: {
			id: 4211,
			name: "Ada Lovelace",
			email: "ada@example.com",
			website: "https://ada.example.com",
			verified: true,
			rating: 4.8,
			joined: "2024-03-01",
			address: { street: "12 Analytical Row", city: "London", postcode: "N1 9GU" },
			tags: ["math", "engines"],
		},
	},
	order: {
		label: "Shop order",
		title: "Order",
		value: {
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
		},
	},
	webhook: {
		label: "Webhook event",
		title: "PushEvent",
		value: {
			event: "push",
			deliveredAt: "2026-10-16T10:31:12+02:00",
			repository: { name: "tutuca", url: "https://git.example.com/tutuca", private: false },
			commits: [
				{ id: "a1b2c3", message: "Add demos", author: "ada@example.com", added: ["demos/boot.js"] },
				{ id: "d4e5f6", message: "Fix typo", author: "grace@example.com", removed: [] },
			],
		},
	},
};
const SAMPLE_IDS = Object.keys(SAMPLES);

const schemaFor = (json, title) => schemaDocument(inferSchema(json), title);
const textOf = (json) => JSON.stringify(json);

const card = (...children) =>
	div(
		{
			class:
				"card flex min-w-0 flex-1 flex-col gap-3 border border-base-300 bg-base-100 p-4 shadow-sm",
		},
		...children,
	);
const cardTitle = (text) =>
	h2({ class: "text-sm font-semibold uppercase tracking-wider opacity-60" }, text);

// An example payload in a JSON editor and the schema inferred from it, kept in step.
// A JSON file dropped from outside the page: the payload it holds, titled by its name.
const studioDrop = fileDrop({
	errorField: "pasteError",
	load(self, next, value, name, ctx) {
		self.loadJson(next, ctx.scope.components, value, name.replace(/(\.schema)?\.json$/i, ""));
	},
});
// The longest a payload or schema gets in an agent's summary.
const SUMMARY_MAX = 3000;
const cut = (text) => (text.length > SUMMARY_MAX ? `${text.slice(0, SUMMARY_MAX)}…` : text);
const AGENT = {
	prompt:
		"A studio that infers a documented JSON Schema from an example API payload: set the payload (any JSON) and a title, and the schema follows. Samples: user, order and webhook.",
	tools: [
		agentTool(
			"open_sample",
			"message",
			["sample"],
			"Start from a sample payload and its title: user, order or webhook.",
			{
				target: "loadSample",
			},
		),
		agentTool("set_payload", "message", ["payload"], "Replace the payload with this JSON value.", {
			target: "load",
		}),
		agentTool("set_title", "message", ["title"], "Set the schema's title.", { target: "setTitle" }),
		agentTool("schema", "query", [], "The JSON Schema inferred from the payload, as JSON text.", {
			target: "schemaText",
		}),
	],
};
const DATA = {
	load: "load",
	data: "json",
	samples: Object.fromEntries(Object.entries(SAMPLES).map(([id, { value }]) => [id, value])),
};

export const Studio = component({
	name: "Studio",
	meta: metaFor(
		"Payload → Schema",
		"📝",
		"An example payload and the JSON Schema it implies.",
		null,
		{
			[AGENT_META]: AGENT,
			[DATA_META]: DATA,
		},
	),
	fields: {
		sample: t.enum(SAMPLE_IDS),
		title: t.string(),
		editor: t.component("JsonEditor"),
		schema: t.component("SchemaRoot"),
		source: t.string(), // The payload the schema was inferred from, as JSON text.
		pasteText: t.string(),
		pasteError: t.string(),
		dropName: t.string(), // The JSON file dropped last, while it's read.
	},
	methods: {
		// Infers the schema again from the editor's payload, keeping how it is read.
		infer(next) {
			const C = scopeOf(this).components;
			const json = next.editor.toJson();
			next.schema = schemaTree(C, schemaFor(json, next.title), { view: this.schema.view });
			next.source = textOf(json);
		},
		// Puts value in the editor, as the payload titled title, and infers its schema.
		loadJson(next, C, value, title) {
			next.editor = C.JsonEditor({ mode: "edit", value: fromJson(C, value) });
			next.pasteText = "";
			next.pasteError = "";
			next.title = title;
			this.infer(next);
		},
	},
	queries: {
		get json() {
			return this.editor.toJson();
		},
		// The title, the payload and the schema inferred from it, for an agent.
		get summary() {
			return [
				`Title: ${this.title || "(none)"}.`,
				`Payload:\n${cut(JSON.stringify(this.json, null, 2))}`,
				`Schema${this.isStale ? " (not yet inferred from the payload's last change)" : ""}:\n${cut(this.schemaText)}`,
			].join("\n");
		},
		get isStale() {
			return textOf(this.json) !== this.source;
		},
		get schemaText() {
			return JSON.stringify(schemaFor(this.json, this.title), null, 2);
		},
		get hasPasteError() {
			return this.pasteError !== "";
		},
	},
	view: div(
		{
			class: `flex flex-col gap-4 xl:flex-row xl:items-start ${DROP_TARGET}`,
			"on:drop": send("dropFile"),
		},
		card(
			div(
				{ class: "flex flex-wrap items-center justify-between gap-2" },
				cardTitle("Example payload"),
				select(
					{
						class: "select select-sm select-bordered",
						"aria-label": "Sample payload",
						value: field("sample"),
						"on:change": send("loadSample", targetValue()),
					},
					...SAMPLE_IDS.map((id) => option({ value: id }, SAMPLES[id].label)),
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
					$if(field("hasPasteError"), p({ class: "text-sm text-error" }, field("pasteError")), ""),
					button(
						{
							class: "btn btn-sm btn-primary self-start",
							"on:click": send("pasteJson"),
						},
						"Use this JSON",
					),
				),
			),
		),
		card(
			div(
				{ class: "flex flex-wrap items-center justify-between gap-2" },
				cardTitle("Schema"),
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
			$if(
				field("isStale"),
				button(
					{
						class: "btn btn-sm btn-warning self-start",
						"on:click": send("regenerate"),
					},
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
	on: {
		regenerate: {
			args: [],
			post: (_prev, next) => !next.isStale,
			run(next) {
				this.infer(next);
			},
		},
		loadSample: {
			args: [t.enum(SAMPLE_IDS)],
			run(next, [id], ctx) {
				const C = ctx.scope.components;
				const { title, value } = SAMPLES[id];
				next.sample = id;
				next.title = title;
				next.editor = C.JsonEditor({ mode: "edit", value: fromJson(C, value) });
				this.infer(next);
			},
		},
		// The payload as a JSON value, its title kept.
		load: {
			pure: true,
			args: [t.any()],
			run(next, [value]) {
				const { title } = this;
				this.loadJson(next, scopeOf(this).components, value, title);
			},
		},
		setTitle: {
			args: [t.string()],
			run(next, [title]) {
				next.title = title;
				this.infer(next);
			},
		},
		setPasteText: {
			args: [t.string()],
			run(next, [text]) {
				next.pasteText = text;
				next.pasteError = "";
			},
		},
		pasteJson: {
			args: [],
			run(next, _args, ctx) {
				let value;
				try {
					value = JSON.parse(this.pasteText);
				} catch (error) {
					next.pasteError = `Not JSON: ${error.message}`;
					return;
				}
				this.loadJson(next, ctx.scope.components, value, "");
			},
		},
		...studioDrop.on,
		downloadSchema: {
			args: [],
			emits: { ask: ["saveFile"] },
			run(_next, _args, ctx) {
				const name = (this.title || "payload").toLowerCase().replace(/[^a-z0-9]+/g, "-");
				ctx.ask("saveFile", [
					`${name}.schema.json`,
					`${this.schemaText}\n`,
					"application/schema+json",
				]);
			},
		},
	},
	answers: {
		...studioDrop.answers,
		saveFile: {
			ok() {},
			error(_next, [error]) {
				console.error("saving the schema failed", error);
			},
			unhandled() {},
		},
	},
});

export const studio = (C, id = "order") => {
	const { title, value } = SAMPLES[id];
	return C.Studio({
		sample: id,
		title,
		editor: C.JsonEditor({ mode: "edit", value: fromJson(C, value) }),
		schema: schemaTree(C, schemaFor(value, title)),
		source: textOf(value),
	});
};

export const studioComponents = { ...jsonComponents, ...schemaComponents, Studio };
