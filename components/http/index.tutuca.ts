// The part of components/http/index.js pure-tutuca can say today: HttpHeader, a header card
// (its name, value and what it's for). The request, response, operation and exchange cards
// hold components/json's JsonRoot and components/json-schema's JsonSchemaEditor, which have
// no pure-tutuca port, and parse URLs (check.js's parseUrl, new URL): see the report.
import { div, field, input, send, span, targetValue } from "tutuca/view";

const INPUT = "input input-bordered input-sm w-full";

/** What some headers are for, to explain them where they show (check.js's HEADER_DOCS). */
const HEADER_DOCS: { [name: string]: string } = {
	accept: "The media types the client takes in the response, most wanted first.",
	"accept-encoding": "The compressions the client can undo, like gzip or br.",
	"access-control-allow-origin":
		"Which origin's scripts may read the response (CORS): one origin, or * for any.",
	"access-control-allow-methods": "The methods a cross-origin request may use (CORS preflight).",
	"access-control-allow-headers": "The headers a cross-origin request may send (CORS preflight).",
	authorization: "The client's credentials, like Bearer and a token.",
	"cache-control": "Who may keep a copy of the response, and for how long.",
	"content-length": "How many bytes the body has.",
	"content-type": "The media type of the body, like application/json.",
	cookie: "The cookies the client has for this site.",
	etag: "A version of the resource: send it back in If-None-Match to ask if it changed.",
	"if-none-match": "Answer 304 Not Modified when the resource's ETag is still this.",
	"last-modified": "When the resource last changed.",
	location: "Where the new resource is (201) or where to go instead (3xx).",
	origin: "The origin of the page that sent the request, for CORS.",
	"retry-after": "How many seconds to wait before trying again.",
	"set-cookie": "A cookie for the client to keep and send back.",
	"user-agent": "What client sent the request.",
	vary: "The request headers the response depends on, for caches to key it by.",
	"www-authenticate": "How to authenticate, with a 401.",
};

/** A header: its name and value, and what it's for when it's a known one. */
export type HttpHeader = { name: string; value: string; readonly doc: string };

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
			return HEADER_DOCS[this.name.toLowerCase()] ?? "";
		},
		/** [name, value], as a request or response sends it. */
		toJson(): string[] {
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
			input({
				class: `${INPUT} font-mono`,
				"aria-label": "Header name",
				value: field("name"),
				"on:input": send("setName", targetValue()),
			}),
			input({
				class: `${INPUT} font-mono`,
				"aria-label": "Header value",
				value: field("value"),
				"on:input": send("setValue", targetValue()),
			}),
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

export const register = { HttpHeader: "HttpHeader" };
