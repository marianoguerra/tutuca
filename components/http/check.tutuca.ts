// components/http/check.js as a pure-tutuca module of helpers: what an HTTP exchange means, on
// plain JSON. A request is { method, url, headers, body, bodyType }, a response { status,
// headers, body, bodyType }, headers a list of [name, value], body a JSON value, or text when
// bodyType is "text", or undefined; an operation is OpenAPI's, with its method and path. Each
// check is { ok, text }.
//
// What check.js does with the platform, here with tutuca/data: new URL is parseUrl,
// decodeURIComponent decodeUriComponent, JSON.parse parseJsonResult, llm's validate
// validateJsonSchema, and matchPath's /^\{(.+)\}$/ reads the braces itself.
import {
	decodeUriComponent,
	get,
	itemsOf,
	parseJsonResult,
	parseUrl,
	toJson,
	validateJsonSchema,
} from "tutuca/data";

export type Header = [string, string];
/** A request or a response, as their toJson gives them. */
export type RequestJson = {
	method: string;
	url: string;
	headers: Header[];
	body?: unknown;
	bodyType?: string;
};
export type ResponseJson = { status: number; headers: Header[]; body?: unknown; bodyType?: string };
/** A body's media types, as OpenAPI's content: only application/json's schema is read. */
export type Content = { [type: string]: { schema: unknown } };
export type ResponseDoc = { description: string; content?: Content };
/** An OpenAPI Operation Object, with its method and path, as ApiOperation's toJson gives it. */
export type OperationJson = {
	method: string;
	path: string;
	operationId: string;
	summary: string;
	parameters: unknown;
	requestBody?: { required: boolean; content: Content };
	responses: { [status: string]: ResponseDoc };
};
export type Check = { ok: boolean; text: string };

/** The value of the header name in headers, whatever its case, or undefined. */
export function headerOf(headers: Readonly<Header[]>, name: string): string | undefined {
	const found = headers.find((h) => h[0].toLowerCase() === name.toLowerCase());
	return found === undefined ? undefined : found[1];
}

type MethodPromise = { safe: boolean; idempotent: boolean; body: boolean };
/** What each method promises: safe ones change nothing, idempotent ones the same however many
 * times they're sent. */
export const METHODS: { [method: string]: MethodPromise } = {
	GET: { safe: true, idempotent: true, body: false },
	HEAD: { safe: true, idempotent: true, body: false },
	OPTIONS: { safe: true, idempotent: true, body: false },
	POST: { safe: false, idempotent: false, body: true },
	PUT: { safe: false, idempotent: true, body: true },
	PATCH: { safe: false, idempotent: false, body: true },
	DELETE: { safe: false, idempotent: true, body: false },
};
export const METHOD_NAMES = ["GET", "HEAD", "OPTIONS", "POST", "PUT", "PATCH", "DELETE"];
export function methodTraits(method: string): string {
	const m = METHODS[method];
	if (m === undefined) return "";
	if (m.safe) return "Safe: it only reads, so it can be retried, prefetched and cached.";
	if (m.idempotent) return "Idempotent: sending it twice leaves the same as sending it once.";
	return "Neither safe nor idempotent: sending it twice may do it twice.";
}

export type UrlParts = {
	ok: boolean;
	origin: string;
	path: string;
	query: [string, string][];
	target: string;
	host: string;
};
/** A URL's parts: its origin, path and query parameters, or ok false when it doesn't parse. */
export function urlParts(url: string): UrlParts {
	const u = parseUrl(url);
	if (u === null) return { ok: false, origin: "", path: "", query: [], target: url, host: "" };
	return {
		ok: true,
		origin: u.origin,
		path: u.pathname,
		query: u.query,
		target: u.pathname + u.search,
		host: u.host,
	};
}

export const REASONS: { [status: string]: string } = {
	"100": "Continue",
	"101": "Switching Protocols",
	"200": "OK",
	"201": "Created",
	"202": "Accepted",
	"204": "No Content",
	"206": "Partial Content",
	"301": "Moved Permanently",
	"302": "Found",
	"303": "See Other",
	"304": "Not Modified",
	"307": "Temporary Redirect",
	"308": "Permanent Redirect",
	"400": "Bad Request",
	"401": "Unauthorized",
	"403": "Forbidden",
	"404": "Not Found",
	"405": "Method Not Allowed",
	"406": "Not Acceptable",
	"409": "Conflict",
	"410": "Gone",
	"412": "Precondition Failed",
	"415": "Unsupported Media Type",
	"422": "Unprocessable Content",
	"429": "Too Many Requests",
	"500": "Internal Server Error",
	"502": "Bad Gateway",
	"503": "Service Unavailable",
	"504": "Gateway Timeout",
};
export function reasonOf(status: number): string {
	return REASONS[String(status)] ?? "";
}
export type StatusClass = { label: string; badge: string; means: string };
/** A status's class: what its first digit says, and the badge it shows with. */
const STATUS_CLASSES: { [digit: string]: StatusClass } = {
	"1": { label: "Informational", badge: "badge-neutral", means: "Hold on: more is coming." },
	"2": { label: "Success", badge: "badge-success", means: "It worked." },
	"3": {
		label: "Redirection",
		badge: "badge-info",
		means: "Look elsewhere: another URL, or the copy you already have.",
	},
	"4": {
		label: "Client error",
		badge: "badge-warning",
		means: "The request is wrong: sending it again as it is won't help.",
	},
	"5": {
		label: "Server error",
		badge: "badge-error",
		means: "The server failed: the same request may work later.",
	},
};
/** The class of a status HTTP doesn't define. */
const UNKNOWN_STATUS: StatusClass = {
	label: "Unknown",
	badge: "badge-ghost",
	means: "Not a status HTTP defines.",
};
export function statusClass(status: number): StatusClass {
	return STATUS_CLASSES[String(Math.floor(status / 100))] ?? UNKNOWN_STATUS;
}
/** Every badge a status shows with, as statusClass gives them. */
export const STATUS_BADGES =
	"badge-neutral badge-success badge-info badge-warning badge-error badge-ghost";

/** What some headers are for, to explain them where they show. */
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
/** Own members only: a header named "constructor" has no doc. */
export function headerDoc(name: string): string {
	return HEADER_DOCS[name.toLowerCase()] ?? "";
}

const HEURISTIC = [200, 203, 204, 300, 301, 404, 405, 410, 414, 501];
/** What caches may do with a response, said in a few sentences. */
export function cachingOf(status: number, headers: Readonly<Header[]>): string[] {
	const cc = (headerOf(headers, "Cache-Control") ?? "")
		.split(",")
		.map((d) => d.trim().toLowerCase())
		.filter((d) => d !== "");
	const found = cc.find((d) => d.startsWith("max-age="));
	const maxAge = found === undefined ? undefined : found.slice(8);
	const out: string[] = [];
	if (cc.includes("no-store"))
		return ["No cache keeps it (no-store): every request goes to the server."];
	if (cc.length === 0) {
		out.push(
			HEURISTIC.includes(status)
				? "No Cache-Control: caches may keep it for as long as their heuristics say."
				: "No Cache-Control, and this status isn't cacheable by default: nobody keeps it.",
		);
	}
	if (cc.includes("private"))
		out.push("Only the browser's own cache keeps it (private), no shared ones.");
	else if (cc.includes("public")) out.push("Shared caches, like CDNs, may keep it too (public).");
	if (cc.includes("no-cache"))
		out.push("A cache keeps it but asks the server before every use (no-cache).");
	else if (maxAge !== undefined) {
		out.push(`It's fresh for ${maxAge} seconds: until then a cache answers without asking.`);
	}
	const etag = headerOf(headers, "ETag");
	if (etag !== undefined) {
		out.push(
			`Once stale, a cache asks with If-None-Match: ${etag}, and a 304 means its copy is still good.`,
		);
	}
	return out;
}

// The message as it goes over the wire in HTTP/1.1.
function bodyText(body: unknown): string {
	if (body === undefined) return "";
	return typeof body === "string" ? `\n${body}` : `\n${toJson(body, 2)}`;
}
function headerLines(headers: Readonly<Header[]>): string {
	return headers.map((h) => `${h[0]}: ${h[1]}\n`).join("");
}
export function rawRequest(request: Readonly<RequestJson>): string {
	const u = urlParts(request.url);
	const hostLine =
		u.host === "" || headerOf(request.headers, "Host") !== undefined ? "" : `Host: ${u.host}\n`;
	return `${request.method} ${u.target} HTTP/1.1\n${hostLine}${headerLines(request.headers)}${bodyText(request.body)}`;
}
export function rawResponse(response: Readonly<ResponseJson>): string {
	return `HTTP/1.1 ${response.status} ${reasonOf(response.status)}\n${headerLines(response.headers)}${bodyText(response.body)}`;
}

type PathMatch = { params: { [name: string]: string }; base: string };
/** An OpenAPI path, like /tasks/{taskId}, against a URL's path: the path parameters and the
 * base before it (the server's, like /v1), or null when it doesn't match. */
export function matchPath(template: string, path: string): PathMatch | null {
	const want = template.split("/").filter((s) => s !== "");
	const got = path.split("/").filter((s) => s !== "");
	if (got.length < want.length) return null;
	const base = got.slice(0, got.length - want.length);
	const rest = got.slice(base.length);
	const params: { [name: string]: string } = {};
	const ok = want.every((w, i) => {
		const r = rest[i] ?? "";
		if (w.length > 2 && w.startsWith("{") && w.endsWith("}")) {
			// decodeURIComponent throws on a malformed escape; it's kept as it is here.
			params[w.slice(1, -1)] = decodeUriComponent(r) ?? r;
			return true;
		}
		return w === r;
	});
	if (!ok) return null;
	return { params, base: base.length === 0 ? "" : `/${base.join("/")}` };
}

/** A parameter's text as its schema's type reads it: a number, a boolean, or the text. */
function coerce(text: string, schema: unknown): unknown {
	const type = get(schema, "type");
	if (
		(type === "integer" || type === "number") &&
		text.trim() !== "" &&
		!Number.isNaN(Number(text))
	) {
		return Number(text);
	}
	if (type === "boolean" && (text === "true" || text === "false")) return text === "true";
	return text;
}
function problemsText(problems: Readonly<{ path: string; message: string }[]>): string {
	return problems.map((issue) => `${issue.path} ${issue.message}`).join("; ");
}
const JSON_TYPE = "application/json";
const NO_PROBLEMS: { path: string; message: string }[] = [];
function mediaType(headers: Readonly<Header[]>): string {
	return ((headerOf(headers, "Content-Type") ?? "").split(";")[0] ?? "").trim().toLowerCase();
}
function isJsonText(text: unknown): boolean {
	return typeof text === "string" && parseJsonResult(text).err === undefined;
}
/** The body as a schema reads it: a JSON body as it is, a text one parsed when its
 * Content-Type says JSON and it parses, or as a string. */
function bodyValue(
	headers: Readonly<Header[]>,
	body: unknown,
	bodyType: string | undefined,
): unknown {
	if (bodyType !== "text" || mediaType(headers) !== JSON_TYPE || typeof body !== "string")
		return body;
	const parsed = parseJsonResult(body);
	return parsed.err === undefined ? parsed.ok : body;
}
export function jsonSchemaOf(content: Readonly<Content | undefined>): unknown {
	if (content === undefined) return undefined;
	const media = content[JSON_TYPE];
	return media === undefined ? undefined : media.schema;
}
/** A JSON value's truth, as JavaScript's. */
function truthy(v: unknown): boolean {
	return !(v === undefined || v === null || v === false || v === 0 || v === "" || Number.isNaN(v));
}
/** A parameter's member as text, as a computed key reads it. */
function textOf(v: unknown): string {
	return String(v);
}

/** Whether an exchange follows an operation, and what the browser makes of it. */
export function checkExchange(
	operation: Readonly<OperationJson | null>,
	request: Readonly<RequestJson>,
	response: Readonly<ResponseJson>,
): Check[] {
	const checks: Check[] = [];
	const url = urlParts(request.url);
	if (!url.ok) {
		checks.push({ ok: false, text: `${request.url} isn't a URL.` });
		return checks;
	}
	if (operation !== null) {
		const op = `${operation.method} ${operation.path}`;
		const match = matchPath(operation.path, url.path);
		if (operation.method !== request.method) {
			checks.push({
				ok: false,
				text: `It's ${request.method}, the operation ${op} is ${operation.method}.`,
			});
		} else if (match === null) {
			checks.push({ ok: false, text: `${url.path} isn't ${operation.path}.` });
		} else {
			const under = match.base === "" ? "" : `, under ${match.base}`;
			checks.push({ ok: true, text: `${request.method} ${url.path} is ${op}${under}.` });
		}
		const pathParams: { [name: string]: string } = match === null ? {} : match.params;
		for (const param of itemsOf(operation.parameters)) {
			const where = get(param, "in");
			const name = get(param, "name");
			const inQuery = url.query.find((q) => q[0] === name);
			const text =
				where === "path"
					? pathParams[textOf(name)]
					: where === "query"
						? inQuery === undefined
							? undefined
							: inQuery[1]
						: where === "header" && typeof name === "string"
							? headerOf(request.headers, name)
							: undefined;
			const what = `The ${textOf(where)} parameter ${textOf(name)}`;
			if (text === undefined) {
				if (truthy(get(param, "required")) || where === "path")
					checks.push({ ok: false, text: `${what} is missing.` });
				continue;
			}
			const schema = get(param, "schema");
			const problems = truthy(schema)
				? validateJsonSchema(schema, coerce(text, schema))
				: NO_PROBLEMS;
			if (problems.length === 0) checks.push({ ok: true, text: `${what} is ${toJson(text, 0)}.` });
			else
				checks.push({
					ok: false,
					text: `${what}, ${toJson(text, 0)}: ${problemsText(problems)}.`,
				});
		}
		const requestBody = operation.requestBody;
		const requestSchema = requestBody === undefined ? undefined : jsonSchemaOf(requestBody.content);
		if (request.body === undefined) {
			if (requestBody !== undefined && requestBody.required)
				checks.push({ ok: false, text: "The request needs a body, and has none." });
		} else if (requestBody === undefined) {
			checks.push({ ok: false, text: "The request has a body the operation doesn't take." });
		} else if (requestSchema !== undefined) {
			const problems = validateJsonSchema(
				requestSchema,
				bodyValue(request.headers, request.body, request.bodyType),
			);
			checks.push({
				ok: problems.length === 0,
				text:
					problems.length === 0
						? "The request's body matches its schema."
						: `The request's body doesn't match its schema: ${problemsText(problems)}.`,
			});
		}
		// The response an operation documents for the status: its own, its class's (2XX) or
		// the default.
		const status = String(response.status);
		const key = [status, `${status.slice(0, 1)}XX`, "default"].find(
			(k) => operation.responses[k] !== undefined,
		);
		const documented = key === undefined ? undefined : operation.responses[key];
		if (key === undefined || documented === undefined) {
			checks.push({
				ok: false,
				text: `The operation doesn't document a ${response.status} response.`,
			});
		} else {
			checks.push({
				ok: true,
				text: `${response.status} is documented: ${documented.description}`.trim(),
			});
			const schema = jsonSchemaOf(documented.content);
			if (schema !== undefined && response.body !== undefined) {
				const problems = validateJsonSchema(
					schema,
					bodyValue(response.headers, response.body, response.bodyType),
				);
				checks.push({
					ok: problems.length === 0,
					text:
						problems.length === 0
							? "The response's body matches its schema."
							: `The response's body doesn't match its schema: ${problemsText(problems)}.`,
				});
			} else if (schema !== undefined) {
				checks.push({ ok: false, text: `A ${key} response has a body, and this one has none.` });
			}
		}
	}
	const sides: [Readonly<Header[]>, unknown, string | undefined, string][] = [
		[request.headers, request.body, request.bodyType, "request"],
		[response.headers, response.body, response.bodyType, "response"],
	];
	for (const [headers, body, bodyType, side] of sides) {
		if (body === undefined) continue;
		const type = headerOf(headers, "Content-Type") ?? "";
		const isJson = mediaType(headers) === JSON_TYPE;
		if (bodyType === "text") {
			if (type === "")
				checks.push({ ok: false, text: `The ${side} has a text body and no Content-Type.` });
			else if (isJson && !isJsonText(body)) {
				checks.push({
					ok: false,
					text: `The ${side}'s Content-Type is ${type}, and its text isn't JSON.`,
				});
			} else checks.push({ ok: true, text: `The ${side}'s Content-Type is ${type}.` });
			continue;
		}
		checks.push({
			ok: isJson,
			text:
				type === ""
					? `The ${side} has a JSON body and no Content-Type.`
					: `The ${side}'s Content-Type is ${type}${isJson ? "" : ", its body is JSON"}.`,
		});
	}
	const method = METHODS[request.method];
	if (request.body !== undefined && method !== undefined && !method.body) {
		checks.push({
			ok: false,
			text: `A ${request.method} with a body: servers and caches may ignore it.`,
		});
	}
	const origin = headerOf(request.headers, "Origin");
	if (origin !== undefined && origin !== url.origin) {
		const allowed = headerOf(response.headers, "Access-Control-Allow-Origin");
		if (allowed === "*" || allowed === origin) {
			checks.push({
				ok: true,
				text: `CORS: ${allowed ?? ""} lets a page on ${origin} read the response.`,
			});
		} else {
			checks.push({
				ok: false,
				text:
					allowed === undefined
						? `CORS: no Access-Control-Allow-Origin, so the browser hides the response from ${origin}.`
						: `CORS: it allows ${allowed}, not ${origin}: the browser hides the response.`,
			});
		}
	}
	return checks;
}
