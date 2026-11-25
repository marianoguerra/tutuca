// components/http/index.js as a pure-tutuca module: the parts of an HTTP exchange, as cards to
// lay out and explain HTTP with: a header, a request, a response, an operation and a response it
// documents, and an exchange that checks a request and its response against an operation. Each
// shows in its main view as it reads, with an edit view, pushed from above, that edits it in
// place. What they mean is in check.tutuca.ts (check.js), the card parts in
// components/common/card.tutuca.ts.
//
// How it says what JS does by reflection:
// - a JSON body is components/json's JsonRoot, made by its pure load (JS: droppableJson(C, v)),
//   and a schema components/json-schema's JsonSchemaEditor, by its load (JS: schemaEditor);
// - a card's JSON is its json query (JS: its toJson() method), and loads read it through
//   requestParts, responseParts and operationParts, which make what the fields hold;
// - a section title's click takes its modifiers as args, which card.tutuca.ts's titled doesn't
//   send yet: it toggles that section alone, as a plain click does in JS;
// - what a section's Ctrl+Alt+click opens below it is said per field (JS's openBelow asks
//   canApply of each).
import { get, itemsOf, keysOf, kindOf, parseJson, toJson, validateJsonSchema } from "tutuca/data";
import {
	button,
	div,
	each,
	field,
	input,
	label,
	li,
	option,
	p,
	pre,
	render,
	renderIt,
	select,
	send,
	sourceKey,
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
	labeled,
	MONO,
	numberInput,
	removable,
	removableRow,
	SMALL_BUTTON,
	textInput,
	titled,
	typedNumber,
} from "../common/card.tutuca.ts";
import type { JsonRoot } from "../json/index.tutuca.ts";
import type { JsonSchemaEditor } from "../json-schema/editor.tutuca.ts";
// Only for JsonSchemaEditor's tree field: the loader doesn't bring a type an imported type names
// from a third module (without it, the load throws "there is no type SchemaRoot").
import type { SchemaRoot } from "../json-schema/index.tutuca.ts";
import {
	cachingOf,
	checkExchange,
	headerDoc,
	METHOD_NAMES,
	methodTraits,
	rawRequest,
	rawResponse,
	reasonOf,
	STATUS_BADGES,
	statusClass,
	urlParts,
} from "./check.tutuca.ts";

const NOTE = "text-xs opacity-80";
const RAW = "overflow-auto whitespace-pre rounded bg-base-200 p-2 font-mono text-xs";

export type Method = "GET" | "HEAD" | "OPTIONS" | "POST" | "PUT" | "PATCH" | "DELETE";
const METHOD_LIST: Method[] = ["GET", "HEAD", "OPTIONS", "POST", "PUT", "PATCH", "DELETE"];
/** The method v names, or GET (what a schema-checked load always gives is one). */
function methodOf(v: unknown): Method {
	return METHOD_LIST.find((m) => m === v) ?? "GET";
}
function methodBadge(name: string): unknown {
	return span({ class: `${BADGE} badge-primary font-mono` }, field(name));
}
function methodSelect(): unknown {
	return select(
		{
			class: "select select-bordered select-sm w-28 font-mono",
			"aria-label": "Method",
			value: field("method"),
			"on:change": send("setMethod", targetValue()),
		},
		...METHOD_NAMES.map((m) => option({ value: m }, m)),
	);
}
function isStatus(n: number): boolean {
	return Number.isInteger(n) && n >= 100 && n <= 599;
}
function sameName(a: string, b: string): boolean {
	return a.toLowerCase() === b.toLowerCase();
}

// What each card's load takes, as its asJson query gives it.
const HEADERS_SCHEMA = {
	type: "array",
	description: "The headers, each a [name, value] pair.",
	items: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 2 },
};
const BODY_SCHEMA = {
	description: "The body: JSON, or a string when bodyType is text. None when left out.",
};
const BODY_TYPE_SCHEMA = { enum: ["json", "text"] };
const REQUEST_SCHEMA = {
	type: "object",
	properties: {
		method: { enum: METHOD_NAMES },
		url: { type: "string" },
		headers: HEADERS_SCHEMA,
		body: BODY_SCHEMA,
		bodyType: BODY_TYPE_SCHEMA,
	},
	required: ["method", "url"],
	additionalProperties: false,
};
const RESPONSE_SCHEMA = {
	type: "object",
	properties: {
		status: { type: "integer", minimum: 100, maximum: 599 },
		headers: HEADERS_SCHEMA,
		body: BODY_SCHEMA,
		bodyType: BODY_TYPE_SCHEMA,
	},
	required: ["status"],
	additionalProperties: false,
};

// The agent tools both messages have.
const SET_HEADER_TOOL = {
	name: "set_header",
	kind: "message",
	target: null,
	description: "Set a header, replacing the one of that name.",
	params: ["name", "value"],
	result: null,
};
const REMOVE_HEADER_TOOL = {
	name: "remove_header",
	kind: "message",
	target: null,
	description: "Remove the header of that name.",
	params: ["name"],
	result: null,
};
const SET_BODY_TOOL = {
	name: "set_body",
	kind: "message",
	target: null,
	description: "Set the body: none (value null), text (value a string) or json (value any JSON).",
	params: ["kind", "value"],
	result: null,
};
const HTTP_SKILL = {
	"http.md":
		"Safe methods (GET, HEAD, OPTIONS) change nothing on the server; PUT and DELETE are idempotent, POST isn't. A JSON body needs Content-Type: application/json. 201 Created comes with a Location header; 204 has no body. Cache-Control and ETag say what caches may keep.",
};

// -- a header -----------------------------------------------------------------

/** A header: its name and value, and what it's for when it's a known one. */
export type HttpHeader = {
	name: string;
	value: string;
	readonly doc: string;
	readonly json: Header;
};
export const HttpHeader = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "HTTP header",
			icon: "🏷️",
			description: "A header: its name, its value and what it's for.",
		},
		"https://tutuca.dev/meta/canvas": { width: 360 },
	},
	defaults: { name: "", value: "" },
	queries: {
		get doc(): string {
			return headerDoc(this.name);
		},
		/** [name, value], as a request or response sends it. */
		get json(): Header {
			return [this.name, this.value];
		},
	},
	view: div(
		{ class: "http-header font-mono text-xs", title: field("doc") },
		span({ class: "font-semibold" }, field("name")),
		": ",
		span({ class: "break-all" }, field("value")),
	),
	views: {
		edit: div(
			{ class: "http-header grid grid-cols-[2fr_3fr] gap-1" },
			textInput("Header name", "name", "setName", "font-mono"),
			textInput("Header value", "value", "setValue", "font-mono"),
		),
	},
	on: {
		setName: {
			changes: ["name"],
			run(next, [value]: [string]) {
				next.name = value;
			},
		},
		setValue: {
			changes: ["value"],
			run(next, [value]: [string]) {
				next.value = value;
			},
		},
	},
};

// -- what a request and a response share ---------------------------------------

/** The header list, read and edited. */
function headerList(): unknown {
	return div({ class: "flex flex-col gap-0.5" }, each(field("headers"), renderIt()));
}
function headerListEdit(): unknown {
	return div(
		{ class: "flex flex-col gap-1" },
		each(field("headers"), removableRow("Remove this header", "removeHeader")),
		button(
			{ class: `${SMALL_BUTTON} self-start`, title: "Add a header", "on:click": send("addHeader") },
			"+ header",
		),
	);
}
/** headers with header in place of the one of its name (any case), or after them. */
function withHeader(headers: Readonly<HttpHeader[]>, made: Readonly<HttpHeader>): HttpHeader[] {
	const at = headers.findIndex((h) => sameName(h.name, made.name));
	const out = headers.slice();
	if (at === -1) out.push(made);
	else out[at] = made;
	return out;
}
function hasHeader(headers: Readonly<HttpHeader[]>, name: string): boolean {
	return headers.some((h) => sameName(h.name, name));
}

export type BodyKind = "none" | "text" | "json";
const KIND_LIST: BodyKind[] = ["none", "text", "json"];
const BODY_KINDS: [BodyKind, string][] = [
	["none", "None"],
	["text", "Text"],
	["json", "JSON"],
];
const BODY_KIND_BUTTON = "btn btn-xs join-item";
const BODY_KIND_PICKED = "btn-primary";
const STATUS_BADGE_CLASSES = `${BADGE} ${STATUS_BADGES}`;
const BODY_TEXT = "overflow-auto whitespace-pre-wrap rounded bg-base-200 p-2 font-mono text-xs";
type BodyKindButton = { text: string; title: string; cls: string; pressed: string };
function bodyKinds(picked: BodyKind): BodyKindButton[] {
	return BODY_KINDS.map((k) => ({
		text: k[1],
		title: k[0] === "none" ? "No body" : `${k[1]} body`,
		cls: `${BODY_KIND_BUTTON} ${k[0] === picked ? BODY_KIND_PICKED : ""}`,
		pressed: k[0] === picked ? "true" : "false",
	}));
}
/** The body, read: its JSON or its text, in a section, when there's one. */
function bodyView(): unknown {
	return when(
		field("hasBody"),
		titled("body", "Body", [
			when(
				field("isJsonBody"),
				render(field("body")),
				pre({ class: BODY_TEXT }, field("bodyText")),
			),
		]),
		"",
	);
}
/** The body, edited: none, text or JSON, then the JSON's components or the text's textarea. */
function bodyEdit(): unknown {
	return titled("body", "Body", [
		div(
			{ class: "join self-start", role: "group", "aria-label": "Body" },
			each(
				field("bodyKinds"),
				button(
					{
						type: "button",
						class: field("cls"),
						"aria-pressed": field("pressed"),
						"on:click": send("setBodyKind", sourceKey()),
						title: field("title"),
					},
					field("text"),
				),
			),
		),
		when(
			field("isJsonBody"),
			render(field("body")),
			when(
				field("hasBody"),
				textarea({
					class: "textarea textarea-bordered textarea-sm min-h-24 w-full font-mono text-xs",
					"aria-label": "Body text",
					value: field("bodyText"),
					"on:input": send("setBodyText", targetValue()),
				}),
				"",
			),
		),
	]);
}
/** What body and bodyType a message's JSON has: none, text or JSON. */
type BodyJson = { body?: unknown; bodyType?: string };
function bodyJson(kind: BodyKind, body: Readonly<JsonRoot | null>, text: string): BodyJson {
	if (kind === "json" && body !== null) return { body: body.json, bodyType: "json" };
	if (kind === "text") return { body: text, bodyType: "text" };
	return {};
}
/** Whether to switch to JSON from text, the text's JSON when it parses (JS: setBodyKind). */
function parsedText(kind: BodyKind, text: string): unknown {
	return kind === "text" ? parseJson(text) : undefined;
}
function headersOf(json: unknown): [string, string][] {
	return itemsOf(get(json, "headers")).map((h) => {
		const pair: Header = [String(get(h, 0)), String(get(h, 1))];
		return pair;
	});
}
/** A loaded message's body type: its bodyType, or, without one, text for a string. */
function bodyTypeOf(json: unknown): string {
	const body = get(json, "body");
	const type = get(json, "bodyType");
	if (type !== undefined) return String(type);
	return typeof body === "string" ? "text" : "json";
}

/** A message's fields from its JSON, as asJson gives it (JS: requestFields, responseFields). */
type BodyParts = { bodyKind: BodyKind; body: JsonRoot | null; bodyText: string };
function bodyParts(ctx: Readonly<MakeCtx>, json: unknown): BodyParts {
	const body = get(json, "body");
	if (body === undefined) return { bodyKind: "none", body: null, bodyText: "" };
	if (bodyTypeOf(json) === "text") return { bodyKind: "text", body: null, bodyText: String(body) };
	const root = tutuca.apply(ctx.make("JsonRoot", { allowDrop: true }), "load", body);
	return { bodyKind: "json", body: root, bodyText: "" };
}
function headerParts(ctx: Readonly<MakeCtx>, json: unknown): HttpHeader[] {
	return headersOf(json).map((pair) => ctx.make("HttpHeader", { name: pair[0], value: pair[1] }));
}
type RequestParts = {
	method: Method;
	url: string;
	headers: HttpHeader[];
	bodyKind: BodyKind;
	body: JsonRoot | null;
	bodyText: string;
};
function requestParts(ctx: Readonly<MakeCtx>, json: unknown): RequestParts {
	const b = bodyParts(ctx, json);
	return {
		method: methodOf(get(json, "method")),
		url: String(get(json, "url")),
		headers: headerParts(ctx, json),
		bodyKind: b.bodyKind,
		body: b.body,
		bodyText: b.bodyText,
	};
}
type ResponseParts = {
	status: number;
	headers: HttpHeader[];
	bodyKind: BodyKind;
	body: JsonRoot | null;
	bodyText: string;
};
function responseParts(ctx: Readonly<MakeCtx>, json: unknown): ResponseParts {
	const b = bodyParts(ctx, json);
	const status = get(json, "status");
	return {
		status: typeof status === "number" ? status : 200,
		headers: headerParts(ctx, json),
		bodyKind: b.bodyKind,
		body: b.body,
		bodyText: b.bodyText,
	};
}

// -- a request ----------------------------------------------------------------

export type RequestSection = "url" | "headers" | "body" | "wire";
const REQUEST_SECTIONS: RequestSection[] = ["url", "headers", "body", "wire"];

/** What a client sends: a method, a URL, headers and maybe a body. */
export type HttpRequest = {
	method: Method;
	url: string;
	headers: HttpHeader[];
	bodyKind: BodyKind;
	/** Kept while it's text, to switch back. */
	body: JsonRoot | null;
	bodyText: string;
	closed: string[];
	readonly hasBody: boolean;
	readonly isJsonBody: boolean;
	readonly bodyKinds: BodyKindButton[];
	readonly traits: string;
	readonly urlParts: { name: string; value: string }[];
	readonly wire: string;
	readonly outline: string;
	readonly asJson: unknown;
	readonly json: RequestJson;
	readonly urlOpen: boolean;
	readonly headersOpen: boolean;
	readonly bodyOpen: boolean;
	readonly wireOpen: boolean;
};
export const HttpRequest = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "HTTP request",
			icon: "📨",
			description: "What a client sends: a method, a URL, headers and maybe a body.",
		},
		"https://tutuca.dev/meta/canvas": { width: 480 },
		"https://tutuca.dev/meta/data": { load: "load", data: "asJson", schema: REQUEST_SCHEMA },
		"https://tutuca.dev/meta/classes": { classes: "btn btn-xs join-item btn-primary" },
		"https://tutuca.dev/meta/agent": {
			prompt:
				"An HTTP request. The outline is the request as it goes on the wire, and what its method promises.",
			summary: "outline",
			tools: [
				{
					name: "set_method",
					kind: "message",
					target: "setMethod",
					description: "Set the method.",
					params: ["method"],
					result: null,
				},
				{
					name: "set_url",
					kind: "message",
					target: "setUrl",
					description: "Set the URL, with its query.",
					params: ["url"],
					result: null,
				},
				SET_HEADER_TOOL,
				REMOVE_HEADER_TOOL,
				SET_BODY_TOOL,
			],
			skills: HTTP_SKILL,
		},
	},
	defaults: {
		method: "GET",
		url: "",
		headers: [],
		bodyKind: "none",
		body: null,
		bodyText: "",
		closed: [],
	},
	queries: {
		get hasBody(): boolean {
			return this.bodyKind !== "none";
		},
		get isJsonBody(): boolean {
			return this.bodyKind === "json" && this.body !== null;
		},
		get bodyKinds(): BodyKindButton[] {
			return bodyKinds(this.bodyKind);
		},
		get traits(): string {
			return methodTraits(this.method);
		},
		/** The URL's parts, one row each: its origin, its path and each query parameter. */
		get urlParts(): { name: string; value: string }[] {
			const u = urlParts(this.url);
			if (!u.ok) return [{ name: "✗", value: "Not a URL" }];
			return [
				{ name: "origin", value: u.origin },
				{ name: "path", value: u.path },
				...u.query.map((q) => ({ name: `?${q[0]}`, value: q[1] })),
			];
		},
		get json(): RequestJson {
			return {
				method: this.method,
				url: this.url,
				headers: this.headers.map((h) => h.json),
				...bodyJson(this.bodyKind, this.body, this.bodyText),
			};
		},
		get wire(): string {
			return rawRequest(this.json);
		},
		get outline(): string {
			return `${rawRequest(this.json)}\n\n${methodTraits(this.method)}`;
		},
		get asJson(): unknown {
			return this.json;
		},
		get urlOpen(): boolean {
			return !this.closed.includes("url");
		},
		get headersOpen(): boolean {
			return !this.closed.includes("headers");
		},
		get bodyOpen(): boolean {
			return !this.closed.includes("body");
		},
		get wireOpen(): boolean {
			return !this.closed.includes("wire");
		},
	},
	view: div(
		{ class: cardClass("http-request") },
		cardHeader("Request", "badge-primary badge-outline", [
			methodBadge("method"),
			span({ class: `${MONO} break-all` }, field("url")),
		]),
		p({ class: NOTE }, field("traits")),
		titled("url", "URL", [
			div(
				{ class: "grid grid-cols-[auto_1fr] gap-x-3 font-mono text-xs" },
				each(
					field("urlParts"),
					div(
						{ class: "contents" },
						span({ class: "opacity-60" }, field("name")),
						span({ class: "break-all" }, field("value")),
					),
				),
			),
		]),
		titled("headers", "Headers", [headerList()]),
		bodyView(),
		titled("wire", "On the Wire", [pre({ class: RAW }, field("wire"))]),
	),
	views: {
		edit: div(
			{ class: cardClass("http-request") },
			cardHeader("Request", "badge-primary badge-outline", []),
			div({ class: "flex gap-2" }, methodSelect(), textInput("URL", "url", "setUrl", "font-mono")),
			titled("headers", "Headers", [headerListEdit()]),
			bodyEdit(),
		),
	},
	on: {
		/** A title's click: that section opens or closes; with Ctrl (⌘), every section; with
		 * Ctrl+Alt, the body's JSON too. */
		toggleSection: {
			changes: ["closed", "body"],
			run(
				next,
				[name, ctrlKey = false, metaKey = false, altKey = false]: [
					RequestSection,
					unknown?,
					unknown?,
					unknown?,
				],
			) {
				const open = this.closed.includes(name);
				if (ctrlKey === true || metaKey === true) {
					next.closed = open ? [] : REQUEST_SECTIONS.slice();
					if (altKey === true && this.body !== null)
						next.body = tutuca.apply(this.body, "setOpenDeep", open);
				} else next.closed = open ? this.closed.filter((n) => n !== name) : [...this.closed, name];
			},
		},
		/** Every section opens or closes, and the body's JSON. */
		setSectionsOpen: {
			pure: true,
			changes: ["closed", "body"],
			run(next, [open]: [boolean]) {
				next.closed = open ? [] : REQUEST_SECTIONS.slice();
				if (this.body !== null) next.body = tutuca.apply(this.body, "setOpenDeep", open);
			},
		},
		addHeader: {
			changes: ["headers"],
			run(next, [], ctx) {
				next.headers.push(ctx.make("HttpHeader", { name: "", value: "" }));
			},
		},
		removeHeader: {
			changes: ["headers"],
			constraints: { at: { keyOf: "headers" } },
			run(next, [at]: [number]) {
				next.headers.splice(at, 1);
			},
		},
		/** The body is none, text or JSON: switching converts it, JSON to its text and text that
		 * parses to JSON, keeping what it was when it can't. */
		setBodyKind: {
			changes: ["bodyKind", "body", "bodyText"],
			constraints: { at: { int: true, min: 0, max: 2 } },
			run(next, [at]: [number], ctx) {
				const kind = KIND_LIST[at] ?? "none";
				if (kind === "json") {
					const parsed = parsedText(this.bodyKind, this.bodyText);
					if (parsed !== undefined)
						next.body = tutuca.apply(ctx.make("JsonRoot", { allowDrop: true }), "load", parsed);
					else if (this.body === null)
						next.body = tutuca.apply(ctx.make("JsonRoot", { allowDrop: true }), "load", {});
				} else if (kind === "text" && this.bodyKind === "json" && this.body !== null) {
					next.bodyText = toJson(this.body.json, 2);
				}
				next.bodyKind = kind;
			},
		},
		setBodyText: {
			changes: ["bodyText"],
			run(next, [value]: [string]) {
				next.bodyText = value;
			},
		},
		setMethod: {
			changes: ["method"],
			run(next, [method]: [Method]) {
				next.method = method;
			},
		},
		setUrl: {
			changes: ["url"],
			run(next, [value]: [string]) {
				next.url = value;
			},
		},
		/** A header set replaces the one of that name (any case) or adds it. */
		set_header: {
			pure: true,
			changes: ["headers"],
			constraints: { name: { minLength: 1 } },
			run(next, [name, value]: [string, string], ctx) {
				next.headers = withHeader(this.headers, ctx.make("HttpHeader", { name, value }));
			},
		},
		remove_header: {
			pure: true,
			changes: ["headers"],
			pre(prev, [name]: [string]) {
				return hasHeader(prev.headers, name);
			},
			why(prev, [name]: [string]): string {
				return `there's no ${name} header`;
			},
			run(next, [name]: [string]) {
				next.headers = this.headers.filter((h) => !sameName(h.name, name));
			},
		},
		set_body: {
			pure: true,
			changes: ["bodyKind", "body", "bodyText"],
			run(next, [kind, value]: [BodyKind, unknown], ctx) {
				next.bodyKind = kind;
				if (kind === "text") {
					next.bodyText = typeof value === "string" ? value : toJson(value, 2);
				} else if (kind === "json") {
					next.body = tutuca.apply(
						ctx.make("JsonRoot", { allowDrop: true }),
						"load",
						value === null || value === undefined ? {} : value,
					);
				}
			},
		},
		/** The request from its JSON, as asJson gives it, checked against its schema. */
		load: {
			pure: true,
			changes: ["method", "url", "headers", "bodyKind", "body", "bodyText"],
			pre(prev, [json]: [unknown]) {
				return validateJsonSchema(REQUEST_SCHEMA, json).length === 0;
			},
			why: "it isn't a request as asJson gives one",
			run(next, [json]: [unknown], ctx) {
				const f = requestParts(ctx, json);
				next.method = f.method;
				next.url = f.url;
				next.headers = f.headers;
				next.bodyKind = f.bodyKind;
				next.body = f.body;
				next.bodyText = f.bodyText;
			},
		},
	},
};

// -- a response ---------------------------------------------------------------

export type ResponseSection = "headers" | "body" | "caching" | "wire";
const RESPONSE_SECTIONS: ResponseSection[] = ["headers", "body", "caching", "wire"];

/** What the server answers: a status, headers and maybe a body. */
export type HttpResponse = {
	status: number;
	headers: HttpHeader[];
	bodyKind: BodyKind;
	body: JsonRoot | null;
	bodyText: string;
	closed: string[];
	readonly hasBody: boolean;
	readonly isJsonBody: boolean;
	readonly bodyKinds: BodyKindButton[];
	readonly reason: string;
	readonly statusBadgeClass: string;
	readonly statusLabel: string;
	readonly statusMeans: string;
	readonly caching: { text: string }[];
	readonly wire: string;
	readonly outline: string;
	readonly asJson: unknown;
	readonly json: ResponseJson;
	readonly headersOpen: boolean;
	readonly bodyOpen: boolean;
	readonly cachingOpen: boolean;
	readonly wireOpen: boolean;
};
export const HttpResponse = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "HTTP response",
			icon: "📬",
			description: "What the server answers: a status, headers and a body.",
		},
		"https://tutuca.dev/meta/canvas": { width: 480 },
		"https://tutuca.dev/meta/data": { load: "load", data: "asJson", schema: RESPONSE_SCHEMA },
		"https://tutuca.dev/meta/classes": {
			classes: `${STATUS_BADGE_CLASSES} btn btn-xs join-item btn-primary`,
		},
		"https://tutuca.dev/meta/agent": {
			prompt:
				"An HTTP response. The outline is the response as it goes on the wire, what its status means and what caches may do with it.",
			summary: "outline",
			tools: [
				{
					name: "set_status",
					kind: "message",
					target: null,
					description: "Set the status code.",
					params: ["status"],
					result: null,
				},
				SET_HEADER_TOOL,
				REMOVE_HEADER_TOOL,
				SET_BODY_TOOL,
			],
			skills: HTTP_SKILL,
		},
	},
	defaults: { status: 200, headers: [], bodyKind: "none", body: null, bodyText: "", closed: [] },
	constraints: { status: { int: true, min: 100, max: 599 } },
	queries: {
		get hasBody(): boolean {
			return this.bodyKind !== "none";
		},
		get isJsonBody(): boolean {
			return this.bodyKind === "json" && this.body !== null;
		},
		get bodyKinds(): BodyKindButton[] {
			return bodyKinds(this.bodyKind);
		},
		get reason(): string {
			return reasonOf(this.status);
		},
		get statusBadgeClass(): string {
			return `${BADGE} ${statusClass(this.status).badge}`;
		},
		get statusLabel(): string {
			return statusClass(this.status).label;
		},
		get statusMeans(): string {
			return statusClass(this.status).means;
		},
		get json(): ResponseJson {
			return {
				status: this.status,
				headers: this.headers.map((h) => h.json),
				...bodyJson(this.bodyKind, this.body, this.bodyText),
			};
		},
		get caching(): { text: string }[] {
			return cachingOf(this.status, this.json.headers).map((text) => ({ text }));
		},
		get wire(): string {
			return rawResponse(this.json);
		},
		get outline(): string {
			const caching = cachingOf(this.status, this.json.headers)
				.map((text) => `- ${text}`)
				.join("\n");
			const c = statusClass(this.status);
			return `${rawResponse(this.json)}\n\n${c.label}: ${c.means}\nCaching:\n${caching}`;
		},
		get asJson(): unknown {
			return this.json;
		},
		get headersOpen(): boolean {
			return !this.closed.includes("headers");
		},
		get bodyOpen(): boolean {
			return !this.closed.includes("body");
		},
		get cachingOpen(): boolean {
			return !this.closed.includes("caching");
		},
		get wireOpen(): boolean {
			return !this.closed.includes("wire");
		},
	},
	view: div(
		{ class: cardClass("http-response") },
		cardHeader("Response", "badge-secondary badge-outline", [
			span({ class: `${MONO} font-bold` }, field("status"), " ", field("reason")),
			span({ class: field("statusBadgeClass") }, field("statusLabel")),
		]),
		p({ class: NOTE }, field("statusMeans")),
		titled("headers", "Headers", [headerList()]),
		bodyView(),
		titled("caching", "Caching", [
			ul({ class: `${NOTE} list-disc pl-5` }, each(field("caching"), li(field("text")))),
		]),
		titled("wire", "On the Wire", [pre({ class: RAW }, field("wire"))]),
	),
	views: {
		edit: div(
			{ class: cardClass("http-response") },
			cardHeader("Response", "badge-secondary badge-outline", [
				span({ class: field("statusBadgeClass") }, field("statusLabel")),
			]),
			labeled("Status", numberInput("Status", "status", "setStatus", "w-28")),
			titled("headers", "Headers", [headerListEdit()]),
			bodyEdit(),
		),
	},
	on: {
		toggleSection: {
			changes: ["closed", "body"],
			run(
				next,
				[name, ctrlKey = false, metaKey = false, altKey = false]: [
					ResponseSection,
					unknown?,
					unknown?,
					unknown?,
				],
			) {
				const open = this.closed.includes(name);
				if (ctrlKey === true || metaKey === true) {
					next.closed = open ? [] : RESPONSE_SECTIONS.slice();
					if (altKey === true && this.body !== null)
						next.body = tutuca.apply(this.body, "setOpenDeep", open);
				} else next.closed = open ? this.closed.filter((n) => n !== name) : [...this.closed, name];
			},
		},
		setSectionsOpen: {
			pure: true,
			changes: ["closed", "body"],
			run(next, [open]: [boolean]) {
				next.closed = open ? [] : RESPONSE_SECTIONS.slice();
				if (this.body !== null) next.body = tutuca.apply(this.body, "setOpenDeep", open);
			},
		},
		addHeader: {
			changes: ["headers"],
			run(next, [], ctx) {
				next.headers.push(ctx.make("HttpHeader", { name: "", value: "" }));
			},
		},
		removeHeader: {
			changes: ["headers"],
			constraints: { at: { keyOf: "headers" } },
			run(next, [at]: [number]) {
				next.headers.splice(at, 1);
			},
		},
		setBodyKind: {
			changes: ["bodyKind", "body", "bodyText"],
			constraints: { at: { int: true, min: 0, max: 2 } },
			run(next, [at]: [number], ctx) {
				const kind = KIND_LIST[at] ?? "none";
				if (kind === "json") {
					const parsed = parsedText(this.bodyKind, this.bodyText);
					if (parsed !== undefined)
						next.body = tutuca.apply(ctx.make("JsonRoot", { allowDrop: true }), "load", parsed);
					else if (this.body === null)
						next.body = tutuca.apply(ctx.make("JsonRoot", { allowDrop: true }), "load", {});
				} else if (kind === "text" && this.bodyKind === "json" && this.body !== null) {
					next.bodyText = toJson(this.body.json, 2);
				}
				next.bodyKind = kind;
			},
		},
		setBodyText: {
			changes: ["bodyText"],
			run(next, [value]: [string]) {
				next.bodyText = value;
			},
		},
		/** What's typed, when it's a status. */
		setStatus: {
			changes: ["status"],
			run(next, [text]: [string]) {
				const n = typedNumber(text);
				if (n !== null && isStatus(n)) next.status = n;
			},
		},
		set_status: {
			pure: true,
			changes: ["status"],
			constraints: { status: { int: true, min: 100, max: 599 } },
			run(next, [status]: [number]) {
				next.status = status;
			},
		},
		set_header: {
			pure: true,
			changes: ["headers"],
			constraints: { name: { minLength: 1 } },
			run(next, [name, value]: [string, string], ctx) {
				next.headers = withHeader(this.headers, ctx.make("HttpHeader", { name, value }));
			},
		},
		remove_header: {
			pure: true,
			changes: ["headers"],
			pre(prev, [name]: [string]) {
				return hasHeader(prev.headers, name);
			},
			why(prev, [name]: [string]): string {
				return `there's no ${name} header`;
			},
			run(next, [name]: [string]) {
				next.headers = this.headers.filter((h) => !sameName(h.name, name));
			},
		},
		set_body: {
			pure: true,
			changes: ["bodyKind", "body", "bodyText"],
			run(next, [kind, value]: [BodyKind, unknown], ctx) {
				next.bodyKind = kind;
				if (kind === "text") {
					next.bodyText = typeof value === "string" ? value : toJson(value, 2);
				} else if (kind === "json") {
					next.body = tutuca.apply(
						ctx.make("JsonRoot", { allowDrop: true }),
						"load",
						value === null || value === undefined ? {} : value,
					);
				}
			},
		},
		/** The response from its JSON, as asJson gives it, checked against its schema. */
		load: {
			pure: true,
			changes: ["status", "headers", "bodyKind", "body", "bodyText"],
			pre(prev, [json]: [unknown]) {
				return validateJsonSchema(RESPONSE_SCHEMA, json).length === 0;
			},
			why: "it isn't a response as asJson gives one",
			run(next, [json]: [unknown], ctx) {
				const f = responseParts(ctx, json);
				next.status = f.status;
				next.headers = f.headers;
				next.bodyKind = f.bodyKind;
				next.body = f.body;
				next.bodyText = f.bodyText;
			},
		},
	},
};

// -- the API's side: a documented response and an operation -------------------

// The worked example's schemas (fixtures.js's TASK, its error and a new task's).
const TASK = {
	type: "object",
	properties: {
		id: { type: "integer" },
		title: { type: "string", minLength: 1 },
		done: { type: "boolean" },
	},
	required: ["id", "title", "done"],
	additionalProperties: false,
};
const ERROR = {
	type: "object",
	properties: { message: { type: "string" } },
	required: ["message"],
};
const NEW_TASK = {
	type: "object",
	properties: { title: { type: "string", minLength: 1 }, done: { type: "boolean" } },
	required: ["title"],
	additionalProperties: false,
};
/** fixtures.js's TASKS.operation, as the operation JSON load takes. */
const TASK_OPERATION = {
	method: "GET",
	path: "/tasks/{taskId}",
	operationId: "getTask",
	summary: "Get a task by its id.",
	parameters: [
		{ name: "taskId", in: "path", required: true, schema: { type: "integer", minimum: 1 } },
		{ name: "fields", in: "query", schema: { type: "string" } },
	],
	responses: {
		"200": { description: "The task.", content: { "application/json": { schema: TASK } } },
		"404": {
			description: "There's no task with that id.",
			content: { "application/json": { schema: ERROR } },
		},
	},
};
const MEDIA_SCHEMA = {
	type: "object",
	description: 'By media type; only "application/json" with a schema is read.',
	additionalProperties: { type: "object", properties: { schema: {} } },
};
const OPERATION_SCHEMA = {
	type: "object",
	description: "An OpenAPI 3.1 Operation Object, with its method and path.",
	properties: {
		method: { enum: METHOD_NAMES },
		path: { type: "string" },
		operationId: { type: "string" },
		summary: { type: "string" },
		parameters: { type: "array", items: { type: "object" } },
		requestBody: {
			type: "object",
			properties: { required: { type: "boolean" }, content: MEDIA_SCHEMA },
		},
		responses: {
			type: "object",
			description: "By status: 200, 4XX or default.",
			additionalProperties: {
				type: "object",
				properties: { description: { type: "string" }, content: MEDIA_SCHEMA },
			},
		},
	},
	required: ["method", "path"],
	additionalProperties: false,
};
/** An OpenAPI document's first operation also loads one. */
const OPENAPI_SCHEMA = {
	type: "object",
	description: "An OpenAPI document: its first operation is read.",
	properties: { openapi: { type: "string" }, paths: { type: "object" } },
	required: ["openapi", "paths"],
};
const OPERATION_OR_DOC_SCHEMA = { anyOf: [OPERATION_SCHEMA, OPENAPI_SCHEMA] };

function isSchemaValue(v: unknown): boolean {
	const kind = kindOf(v);
	return kind === "boolean" || kind === "object";
}
/** An editor of a JSON Schema (JS: schemaEditor(C, schema)). */
function schemaEditor(ctx: Readonly<MakeCtx>, schema: unknown): JsonSchemaEditor {
	return tutuca.apply(ctx.make("JsonSchemaEditor"), "load", schema);
}
/** The schema of a body's JSON, in an OpenAPI content (JS: jsonSchemaOf). */
function schemaIn(content: unknown): unknown {
	return get(get(content, "application/json"), "schema");
}
function textOr(v: unknown, otherwise: string): string {
	return v === undefined || v === null ? otherwise : String(v);
}

/** A response an operation documents: its status (200, 4XX or default), what it means and the
 * schema of its JSON body, if it has one. */
export type ApiResponse = {
	status: string;
	description: string;
	schema: JsonSchemaEditor | null;
	closed: string[];
	readonly json: ResponseDoc;
	readonly hasSchema: boolean;
	readonly statusBadgeClass: string;
	readonly schemaOpen: boolean;
};
function apiResponseHeader(): unknown {
	return div(
		{ class: "flex flex-wrap items-center gap-2" },
		span({ class: field("statusBadgeClass") }, field("status")),
		span({ class: NOTE }, field("description")),
	);
}
function schemaSection(): unknown {
	return when(field("hasSchema"), titled("schema", "Body Schema", [render(field("schema"))]), "");
}
export const ApiResponse = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Documented response",
			icon: "📄",
			description:
				"A response an API operation documents: its status, what it means and its body's schema.",
		},
		"https://tutuca.dev/meta/canvas": { width: 420 },
		"https://tutuca.dev/meta/classes": { classes: `${STATUS_BADGE_CLASSES} font-mono` },
	},
	defaults: { status: "", description: "", schema: null, closed: [] },
	queries: {
		/** OpenAPI's Response Object. */
		get json(): ResponseDoc {
			if (this.schema === null) return { description: this.description };
			return {
				description: this.description,
				content: { "application/json": { schema: this.schema.schema } },
			};
		},
		get hasSchema(): boolean {
			return this.schema !== null;
		},
		get statusBadgeClass(): string {
			const n = Number.parseInt(this.status.slice(0, 1), 10);
			return `${BADGE} ${Number.isNaN(n) ? "badge-ghost" : statusClass(n * 100).badge} font-mono`;
		},
		get schemaOpen(): boolean {
			return !this.closed.includes("schema");
		},
	},
	view: div({ class: cardClass("api-response") }, apiResponseHeader(), schemaSection()),
	views: {
		edit: div(
			{ class: cardClass("api-response") },
			div(
				{ class: "grid grid-cols-[6rem_1fr] gap-2" },
				labeled("Status", textInput("Status", "status", "setStatus", "font-mono")),
				labeled("Description", textInput("Description", "description", "setDescription", "")),
			),
			schemaSection(),
			button(
				{
					class: `${SMALL_BUTTON} self-start`,
					title: "Toggle the body schema",
					"on:click": send("toggleSchema"),
				},
				when(field("hasSchema"), "No body", "A JSON body"),
			),
		),
	},
	on: {
		toggleSection: {
			changes: ["closed", "schema"],
			run(
				next,
				[name, ctrlKey = false, metaKey = false, altKey = false]: [
					"schema",
					unknown?,
					unknown?,
					unknown?,
				],
			) {
				const open = this.closed.includes(name);
				if (ctrlKey === true || metaKey === true) {
					next.closed = open ? [] : ["schema"];
					if (altKey === true && this.schema !== null)
						next.schema = tutuca.apply(this.schema, "setOpenDeep", open);
				} else next.closed = open ? this.closed.filter((n) => n !== name) : [...this.closed, name];
			},
		},
		setSectionsOpen: {
			pure: true,
			changes: ["closed", "schema"],
			run(next, [open]: [boolean]) {
				next.closed = open ? [] : ["schema"];
				if (this.schema !== null) next.schema = tutuca.apply(this.schema, "setOpenDeep", open);
			},
		},
		setStatus: {
			changes: ["status"],
			run(next, [value]: [string]) {
				next.status = value;
			},
		},
		setDescription: {
			changes: ["description"],
			run(next, [value]: [string]) {
				next.description = value;
			},
		},
		toggleSchema: {
			changes: ["schema"],
			run(next, [], ctx) {
				next.schema = this.schema === null ? schemaEditor(ctx, { type: "object" }) : null;
			},
		},
	},
};

/** An OpenAPI document's first operation, with its method and path; an operation as it is. */
type FirstOperation = { op: unknown; method: unknown; path: unknown };
function firstOperation(json: unknown): FirstOperation {
	const paths = get(json, "paths");
	if (paths === undefined)
		return { op: json, method: get(json, "method"), path: get(json, "path") };
	for (const path of keysOf(paths)) {
		const item = get(paths, path);
		for (const method of keysOf(item)) {
			if (METHOD_NAMES.includes(method.toUpperCase()))
				return { op: get(item, method), method: method.toUpperCase(), path };
		}
	}
	return { op: {}, method: "GET", path: "/" };
}
type OperationParts = {
	method: Method;
	path: string;
	operationId: string;
	summary: string;
	parameters: JsonRoot;
	requestBody: JsonSchemaEditor | null;
	bodyRequired: boolean;
	responses: ApiResponse[];
};
/** An operation's fields from its JSON, or an OpenAPI document's (JS: operationFields). */
function operationParts(ctx: Readonly<MakeCtx>, json: unknown): OperationParts {
	const first = firstOperation(json);
	const op = first.op;
	const parameters = get(op, "parameters");
	const body = schemaIn(get(get(op, "requestBody"), "content"));
	const responses = get(op, "responses");
	return {
		method: methodOf(first.method),
		path: String(first.path),
		operationId: textOr(get(op, "operationId"), ""),
		summary: textOr(get(op, "summary"), ""),
		parameters: tutuca.apply(
			ctx.make("JsonRoot", { allowDrop: true }),
			"load",
			parameters === undefined || parameters === null ? [] : parameters,
		),
		requestBody: body === undefined ? null : schemaEditor(ctx, body),
		bodyRequired: get(get(op, "requestBody"), "required") === true,
		responses: keysOf(responses).map((status) => {
			const r = get(responses, status);
			const schema = schemaIn(get(r, "content"));
			return ctx.make("ApiResponse", {
				status,
				description: textOr(get(r, "description"), ""),
				schema: schema === undefined ? null : schemaEditor(ctx, schema),
			});
		}),
	};
}

export type OperationSection = "parameters" | "requestBody" | "responses" | "openapi";
const OPERATION_SECTIONS: OperationSection[] = [
	"parameters",
	"requestBody",
	"responses",
	"openapi",
];

/** An API operation, as OpenAPI describes it: a method on a path template, its parameters, the
 * schema of the body it takes and the responses it gives. */
export type ApiOperation = {
	method: Method;
	path: string;
	operationId: string;
	summary: string;
	parameters: JsonRoot;
	requestBody: JsonSchemaEditor | null;
	bodyRequired: boolean;
	responses: ApiResponse[];
	closed: string[];
	readonly json: OperationJson;
	readonly hasBody: boolean;
	readonly bodyNote: string;
	readonly openapi: string;
	readonly outline: string;
	readonly asJson: unknown;
	readonly parametersOpen: boolean;
	readonly requestBodyOpen: boolean;
	readonly responsesOpen: boolean;
	readonly openapiOpen: boolean;
};
export const ApiOperation = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "API operation",
			icon: "📘",
			description:
				"An OpenAPI operation: a method on a path, its parameters, its body and its responses.",
		},
		"https://tutuca.dev/meta/canvas": { width: 520 },
		"https://tutuca.dev/meta/data": {
			load: "load",
			data: "asJson",
			schema: OPERATION_OR_DOC_SCHEMA,
		},
		"https://tutuca.dev/meta/agent": {
			prompt:
				"An OpenAPI 3.1 operation: a method on a path template, its parameters (OpenAPI Parameter Objects), an optional JSON request body and its documented responses by status (200, 4XX, default). The outline is the operation as JSON. To rewrite it whole, use set_state.",
			summary: "outline",
			tools: [
				{
					name: "set_method",
					kind: "message",
					target: "setMethod",
					description: "Set the method.",
					params: ["method"],
					result: null,
				},
				{
					name: "set_path",
					kind: "message",
					target: "setPath",
					description: "Set the path template, like /tasks/{id}.",
					params: ["path"],
					result: null,
				},
				{
					name: "set_operation_id",
					kind: "message",
					target: "setOperationId",
					description: "Set the operationId.",
					params: ["operationId"],
					result: null,
				},
				{
					name: "set_summary",
					kind: "message",
					target: "setSummary",
					description: "Set its one-line summary.",
					params: ["summary"],
					result: null,
				},
				{
					name: "set_parameters",
					kind: "message",
					target: null,
					description:
						"Replace its parameters: a list of OpenAPI Parameter Objects ({ name, in, required, schema }).",
					params: ["parameters"],
					result: null,
				},
				{
					name: "set_request_body",
					kind: "message",
					target: null,
					description:
						"Set the JSON request body's schema and whether it's required; schema null takes no body.",
					params: ["schema", "required"],
					result: null,
				},
				{
					name: "set_response",
					kind: "message",
					target: null,
					description:
						"Document a response by status (200, 4XX, default), replacing one of that status; schema is its JSON body's, or null for none.",
					params: ["status", "description", "schema"],
					result: null,
				},
				{
					name: "remove_response",
					kind: "message",
					target: null,
					description: "Remove the response of that status.",
					params: ["status"],
					result: null,
				},
			],
			skills: HTTP_SKILL,
		},
	},
	defaults: {
		method: "GET",
		path: "",
		operationId: "",
		summary: "",
		requestBody: null,
		bodyRequired: false,
		responses: [],
		closed: [],
	},
	queries: {
		/** OpenAPI's Operation Object, with its method and path. */
		get json(): OperationJson {
			const responses: { [status: string]: ResponseDoc } = {};
			for (const r of this.responses) responses[r.status] = r.json;
			if (this.requestBody === null)
				return {
					method: this.method,
					path: this.path,
					operationId: this.operationId,
					summary: this.summary,
					parameters: this.parameters.json,
					responses,
				};
			return {
				method: this.method,
				path: this.path,
				operationId: this.operationId,
				summary: this.summary,
				parameters: this.parameters.json,
				requestBody: {
					required: this.bodyRequired,
					content: { "application/json": { schema: this.requestBody.schema } },
				},
				responses,
			};
		},
		get hasBody(): boolean {
			return this.requestBody !== null;
		},
		get bodyNote(): string {
			return this.bodyRequired ? "required" : "optional";
		},
		/** The OpenAPI document with only this operation (JS: toOpenApi()). */
		get openapi(): string {
			const json = this.json;
			const operation: { [key: string]: unknown } = {
				operationId: json.operationId,
				summary: json.summary,
				parameters: json.parameters,
			};
			if (json.requestBody !== undefined) operation["requestBody"] = json.requestBody;
			operation["responses"] = json.responses;
			const item: { [method: string]: unknown } = {};
			item[json.method.toLowerCase()] = operation;
			const paths: { [path: string]: unknown } = {};
			paths[json.path] = item;
			return toJson({ openapi: "3.1.0", info: { title: "Tasks", version: "1.0.0" }, paths }, 2);
		},
		get outline(): string {
			return toJson(this.json, 0);
		},
		get asJson(): unknown {
			return this.json;
		},
		get parametersOpen(): boolean {
			return !this.closed.includes("parameters");
		},
		get requestBodyOpen(): boolean {
			return !this.closed.includes("requestBody");
		},
		get responsesOpen(): boolean {
			return !this.closed.includes("responses");
		},
		get openapiOpen(): boolean {
			return !this.closed.includes("openapi");
		},
	},
	view: div(
		{ class: cardClass("api-operation") },
		cardHeader("Operation", "badge-accent", [
			methodBadge("method"),
			span({ class: `${MONO} font-bold` }, field("path")),
			span({ class: "font-mono text-xs opacity-50" }, field("operationId")),
		]),
		p({ class: NOTE }, field("summary")),
		titled("parameters", "Parameters", [render(field("parameters"))]),
		when(
			field("hasBody"),
			titled("requestBody", "Request Body", [
				span({ class: NOTE }, field("bodyNote")),
				render(field("requestBody")),
			]),
			"",
		),
		titled("responses", "Responses", [each(field("responses"), renderIt())]),
		titled("openapi", "OpenAPI", [pre({ class: RAW }, field("openapi"))]),
	),
	views: {
		edit: div(
			{ class: cardClass("api-operation") },
			cardHeader("Operation", "badge-accent", []),
			div(
				{ class: "flex gap-2" },
				methodSelect(),
				textInput("Path", "path", "setPath", "font-mono"),
			),
			div(
				{ class: "grid grid-cols-2 gap-2" },
				labeled(
					"Operation id",
					textInput("Operation id", "operationId", "setOperationId", "font-mono"),
				),
				labeled("Summary", textInput("Summary", "summary", "setSummary", "")),
			),
			titled("parameters", "Parameters", [render(field("parameters"))]),
			when(
				field("hasBody"),
				titled("requestBody", "Request Body", [
					label(
						{ class: "flex items-center gap-1 text-xs" },
						input({
							type: "checkbox",
							class: "checkbox checkbox-xs",
							"aria-label": "Body required",
							checked: field("bodyRequired"),
							"on:change": send("setBodyRequired", targetValue()),
						}),
						"required",
					),
					render(field("requestBody")),
				]),
				"",
			),
			button(
				{
					class: `${SMALL_BUTTON} self-start`,
					title: "Toggle the request body",
					"on:click": send("toggleBody"),
				},
				when(field("hasBody"), "Takes no body", "Takes a JSON body"),
			),
			titled("responses", "Responses", [
				each(field("responses"), removable("Remove this response", "removeResponse")),
				button(
					{
						class: `${SMALL_BUTTON} self-start`,
						title: "Add a response",
						"on:click": send("addResponse"),
					},
					"+ response",
				),
			]),
		),
	},
	on: {
		/** With Ctrl+Alt, the parameters' JSON, the body's schema and the responses too. */
		toggleSection: {
			changes: ["closed", "parameters", "requestBody", "responses"],
			run(
				next,
				[name, ctrlKey = false, metaKey = false, altKey = false]: [
					OperationSection,
					unknown?,
					unknown?,
					unknown?,
				],
			) {
				const open = this.closed.includes(name);
				if (ctrlKey === true || metaKey === true) {
					next.closed = open ? [] : OPERATION_SECTIONS.slice();
					if (altKey === true) {
						next.parameters = tutuca.apply(this.parameters, "setOpenDeep", open);
						if (this.requestBody !== null)
							next.requestBody = tutuca.apply(this.requestBody, "setOpenDeep", open);
						next.responses = this.responses.map((r) => tutuca.apply(r, "setSectionsOpen", open));
					}
				} else next.closed = open ? this.closed.filter((n) => n !== name) : [...this.closed, name];
			},
		},
		setSectionsOpen: {
			pure: true,
			changes: ["closed", "parameters", "requestBody", "responses"],
			run(next, [open]: [boolean]) {
				next.closed = open ? [] : OPERATION_SECTIONS.slice();
				next.parameters = tutuca.apply(this.parameters, "setOpenDeep", open);
				if (this.requestBody !== null)
					next.requestBody = tutuca.apply(this.requestBody, "setOpenDeep", open);
				next.responses = this.responses.map((r) => tutuca.apply(r, "setSectionsOpen", open));
			},
		},
		setMethod: {
			changes: ["method"],
			run(next, [method]: [Method]) {
				next.method = method;
			},
		},
		setPath: {
			changes: ["path"],
			run(next, [value]: [string]) {
				next.path = value;
			},
		},
		setOperationId: {
			changes: ["operationId"],
			run(next, [value]: [string]) {
				next.operationId = value;
			},
		},
		setSummary: {
			changes: ["summary"],
			run(next, [value]: [string]) {
				next.summary = value;
			},
		},
		setBodyRequired: {
			changes: ["bodyRequired"],
			run(next, [value]: [boolean]) {
				next.bodyRequired = value;
			},
		},
		toggleBody: {
			changes: ["requestBody"],
			run(next, [], ctx) {
				next.requestBody = this.requestBody === null ? schemaEditor(ctx, NEW_TASK) : null;
			},
		},
		addResponse: {
			changes: ["responses"],
			run(next, [], ctx) {
				next.responses.push(
					ctx.make("ApiResponse", { status: "default", description: "", schema: null }),
				);
			},
		},
		/** The operation from its JSON, or an OpenAPI document's first one. */
		load: {
			pure: true,
			changes: [
				"method",
				"path",
				"operationId",
				"summary",
				"parameters",
				"requestBody",
				"bodyRequired",
				"responses",
			],
			pre(prev, [json]: [unknown]) {
				return validateJsonSchema(OPERATION_OR_DOC_SCHEMA, json).length === 0;
			},
			why: "it isn't an operation as asJson gives one, or an OpenAPI document",
			run(next, [json]: [unknown], ctx) {
				const f = operationParts(ctx, json);
				next.method = f.method;
				next.path = f.path;
				next.operationId = f.operationId;
				next.summary = f.summary;
				next.parameters = f.parameters;
				next.requestBody = f.requestBody;
				next.bodyRequired = f.bodyRequired;
				next.responses = f.responses;
			},
		},
		set_parameters: {
			pure: true,
			changes: ["parameters"],
			run(next, [parameters]: [unknown[]], ctx) {
				next.parameters = tutuca.apply(ctx.make("JsonRoot"), "load", parameters);
			},
		},
		set_request_body: {
			pure: true,
			changes: ["requestBody", "bodyRequired"],
			pre(prev, [schema, required]: [unknown, boolean]) {
				return schema === null || isSchemaValue(schema);
			},
			why: "a schema is an object or a boolean",
			run(next, [schema, required]: [unknown, boolean], ctx) {
				next.requestBody = schema === null ? null : schemaEditor(ctx, schema);
				next.bodyRequired = required;
			},
		},
		set_response: {
			pure: true,
			changes: ["responses"],
			constraints: { status: { minLength: 1 } },
			pre(prev, [status, description, schema]: [string, string, unknown]) {
				return schema === null || isSchemaValue(schema);
			},
			why: "a schema is an object or a boolean, or null for no body",
			run(next, [status, description, schema]: [string, string, unknown], ctx) {
				const made = schema === null ? null : schemaEditor(ctx, schema);
				const response = ctx.make("ApiResponse", { status, description, schema: made });
				const at = this.responses.findIndex((r) => r.status === status);
				if (at === -1) next.responses.push(response);
				else next.responses[at] = response;
			},
		},
		remove_response: {
			pure: true,
			changes: ["responses"],
			pre(prev, [status]: [string]) {
				return prev.responses.some((r) => r.status === status);
			},
			why(prev, [status]: [string]): string {
				const there = prev.responses.map((r) => r.status).join(", ");
				return `there's no ${status} response; there are ${there === "" ? "none" : there}`;
			},
			run(next, [status]: [string]) {
				next.responses = this.responses.filter((r) => r.status !== status);
			},
		},
		removeResponse: {
			changes: ["responses"],
			constraints: { at: { keyOf: "responses" } },
			run(next, [at]: [number]) {
				next.responses.splice(at, 1);
			},
		},
	},
};

// -- an exchange --------------------------------------------------------------

const EXCHANGE_SCHEMA = {
	type: "object",
	properties: {
		operation: OPERATION_SCHEMA,
		request: REQUEST_SCHEMA,
		response: RESPONSE_SCHEMA,
	},
	required: ["request", "response"],
	additionalProperties: false,
};
// A check's line, passed or failed, and the summary's badge, all passed or not.
const CHECK_OK = "http-ok text-success";
const CHECK_FAIL = "http-fail text-error";
const SUMMARY_OK = "badge-success";
const SUMMARY_FAIL = "badge-error";

export type ExchangeSection = "checks" | "operation" | "request" | "response";
const EXCHANGE_SECTIONS: ExchangeSection[] = ["checks", "operation", "request", "response"];
type CheckRow = { ok: boolean; text: string; mark: string; cls: string };
/** An exchange's JSON: the operation it follows, when there's one, its request and response. */
type ExchangeJson = { operation?: OperationJson; request: RequestJson; response: ResponseJson };

/** A request and the response it got, checked against the operation they follow, if any. */
export type HttpExchange = {
	operation: ApiOperation | null;
	request: HttpRequest;
	response: HttpResponse;
	closed: string[];
	readonly json: ExchangeJson;
	readonly checks: CheckRow[];
	readonly asJson: unknown;
	readonly failures: number;
	readonly summary: string;
	readonly outline: string;
	readonly summaryClass: string;
	readonly hasOperation: boolean;
	readonly checksOpen: boolean;
	readonly operationOpen: boolean;
	readonly requestOpen: boolean;
	readonly responseOpen: boolean;
};
function checkRows(
	operation: Readonly<ApiOperation | null>,
	request: Readonly<HttpRequest>,
	response: Readonly<HttpResponse>,
): CheckRow[] {
	return checkExchange(operation === null ? null : operation.json, request.json, response.json).map(
		(c) => ({ ok: c.ok, text: c.text, mark: c.ok ? "✓" : "✗", cls: c.ok ? CHECK_OK : CHECK_FAIL }),
	);
}
function failuresOf(rows: Readonly<CheckRow[]>): number {
	return rows.filter((c) => !c.ok).length;
}
function summaryOf(n: number): string {
	return n === 0 ? "Everything checks out" : `${n} problem${n === 1 ? "" : "s"}`;
}
function exchangeView(editing: boolean): unknown {
	return div(
		{ class: cardClass("http-exchange") },
		cardHeader("Exchange", "badge-neutral", [
			span({ class: field("summaryClass") }, field("summary")),
		]),
		titled("checks", "Checks", [
			ul(
				{ class: "flex flex-col gap-1 text-xs" },
				each(
					field("checks"),
					li(
						{ class: field("cls") },
						span({ class: "pr-1 font-bold" }, field("mark")),
						field("text"),
					),
				),
			),
		]),
		when(field("hasOperation"), titled("operation", "Operation", [render(field("operation"))]), ""),
		editing
			? button(
					{
						class: `${SMALL_BUTTON} self-start`,
						title: "Toggle the operation",
						"on:click": send("toggleOperation"),
					},
					when(field("hasOperation"), "Check against no operation", "Check against an operation"),
				)
			: "",
		titled("request", "Request", [render(field("request"))]),
		titled("response", "Response", [render(field("response"))]),
	);
}
export const HttpExchange = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "HTTP exchange",
			icon: "🔁",
			description: "A request and its response, checked against the API operation they follow.",
		},
		"https://tutuca.dev/meta/canvas": { width: 560 },
		"https://tutuca.dev/meta/data": { load: "load", data: "asJson", schema: EXCHANGE_SCHEMA },
		"https://tutuca.dev/meta/classes": {
			classes: `${BADGE} ${SUMMARY_OK} ${SUMMARY_FAIL} ${CHECK_OK} ${CHECK_FAIL}`,
		},
		"https://tutuca.dev/meta/agent": {
			prompt:
				"An HTTP exchange: a request, the response it got and, maybe, the OpenAPI operation they should follow. The outline lists every check, ✓ or ✗, then the request and response on the wire and the operation as JSON. Explain each ✗ in plain words; fix one only when asked, and check the outline after.",
			summary: "outline",
			tools: [
				{
					name: "set_request",
					kind: "message",
					target: null,
					description:
						"Replace the request: { method, url, headers: [[name, value]], body, bodyType: json or text }.",
					params: ["request"],
					result: null,
				},
				{
					name: "set_response",
					kind: "message",
					target: null,
					description:
						"Replace the response: { status, headers: [[name, value]], body, bodyType: json or text }.",
					params: ["response"],
					result: null,
				},
				{
					name: "set_operation",
					kind: "message",
					target: null,
					description:
						"Replace the operation they follow: { method, path, operationId, summary, parameters, requestBody, responses } as OpenAPI's; null for none.",
					params: ["operation"],
					result: null,
				},
			],
			skills: HTTP_SKILL,
		},
	},
	defaults: { operation: null, closed: [] },
	queries: {
		get json(): ExchangeJson {
			if (this.operation === null)
				return { request: this.request.json, response: this.response.json };
			return {
				operation: this.operation.json,
				request: this.request.json,
				response: this.response.json,
			};
		},
		get checks(): CheckRow[] {
			return checkRows(this.operation, this.request, this.response);
		},
		get asJson(): unknown {
			return this.json;
		},
		get failures(): number {
			return failuresOf(checkRows(this.operation, this.request, this.response));
		},
		get summary(): string {
			return summaryOf(failuresOf(checkRows(this.operation, this.request, this.response)));
		},
		get outline(): string {
			const rows = checkRows(this.operation, this.request, this.response);
			const checks = rows.map((c) => `${c.mark} ${c.text}`).join("\n");
			const operation = this.operation === null ? "none" : toJson(this.operation.json, 0);
			return `${summaryOf(failuresOf(rows))}:\n${checks}\n\nRequest:\n${this.request.wire}\n\nResponse:\n${this.response.wire}\n\nOperation: ${operation}`;
		},
		get summaryClass(): string {
			const n = failuresOf(checkRows(this.operation, this.request, this.response));
			return `${BADGE} ${n === 0 ? SUMMARY_OK : SUMMARY_FAIL}`;
		},
		get hasOperation(): boolean {
			return this.operation !== null;
		},
		get checksOpen(): boolean {
			return !this.closed.includes("checks");
		},
		get operationOpen(): boolean {
			return !this.closed.includes("operation");
		},
		get requestOpen(): boolean {
			return !this.closed.includes("request");
		},
		get responseOpen(): boolean {
			return !this.closed.includes("response");
		},
	},
	view: exchangeView(false),
	views: { edit: exchangeView(true) },
	on: {
		/** With Ctrl+Alt, every section of the operation, request and response too. */
		toggleSection: {
			changes: ["closed", "operation", "request", "response"],
			run(
				next,
				[name, ctrlKey = false, metaKey = false, altKey = false]: [
					ExchangeSection,
					unknown?,
					unknown?,
					unknown?,
				],
			) {
				const open = this.closed.includes(name);
				if (ctrlKey === true || metaKey === true) {
					next.closed = open ? [] : EXCHANGE_SECTIONS.slice();
					if (altKey === true) {
						if (this.operation !== null)
							next.operation = tutuca.apply(this.operation, "setSectionsOpen", open);
						next.request = tutuca.apply(this.request, "setSectionsOpen", open);
						next.response = tutuca.apply(this.response, "setSectionsOpen", open);
					}
				} else next.closed = open ? this.closed.filter((n) => n !== name) : [...this.closed, name];
			},
		},
		setSectionsOpen: {
			pure: true,
			changes: ["closed", "operation", "request", "response"],
			run(next, [open]: [boolean]) {
				next.closed = open ? [] : EXCHANGE_SECTIONS.slice();
				if (this.operation !== null)
					next.operation = tutuca.apply(this.operation, "setSectionsOpen", open);
				next.request = tutuca.apply(this.request, "setSectionsOpen", open);
				next.response = tutuca.apply(this.response, "setSectionsOpen", open);
			},
		},
		toggleOperation: {
			changes: ["operation"],
			run(next, [], ctx) {
				next.operation =
					this.operation === null
						? ctx.make("ApiOperation", operationParts(ctx, TASK_OPERATION))
						: null;
			},
		},
		/** The agent's: each part replaced from its JSON, through that part's load. */
		set_request: {
			pure: true,
			changes: ["request"],
			run(next, [json]: [unknown]) {
				next.request = tutuca.apply(this.request, "load", json);
			},
		},
		set_response: {
			pure: true,
			changes: ["response"],
			run(next, [json]: [unknown]) {
				next.response = tutuca.apply(this.response, "load", json);
			},
		},
		set_operation: {
			pure: true,
			changes: ["operation"],
			run(next, [json]: [unknown], ctx) {
				if (json === null) next.operation = null;
				else if (this.operation === null)
					next.operation = ctx.make("ApiOperation", operationParts(ctx, json));
				else next.operation = tutuca.apply(this.operation, "load", json);
			},
		},
		load: {
			pure: true,
			changes: ["operation", "request", "response"],
			pre(prev, [json]: [unknown]) {
				return validateJsonSchema(EXCHANGE_SCHEMA, json).length === 0;
			},
			why: "it isn't an exchange as asJson gives one",
			run(next, [json]: [unknown], ctx) {
				const operation = get(json, "operation");
				next.operation =
					operation === undefined ? null : ctx.make("ApiOperation", operationParts(ctx, operation));
				next.request = ctx.make("HttpRequest", requestParts(ctx, get(json, "request")));
				next.response = ctx.make("HttpResponse", responseParts(ctx, get(json, "response")));
			},
		},
	},
};

export const register = {
	HttpHeader: "HttpHeader",
	HttpRequest: "HttpRequest",
	HttpResponse: "HttpResponse",
	ApiResponse: "ApiResponse",
	ApiOperation: "ApiOperation",
	HttpExchange: "HttpExchange",
};
