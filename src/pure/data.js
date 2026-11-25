// tutuca/data: the host module pure-tutuca components import for what pure-js leaves out and
// components need, the same in tutuca and tutuca-wasm:
//
//   import { range, without, kindOf } from "tutuca/data";
//
//   range(start, end)      the whole numbers from start up to end, not end: a loop's indexes
//   without(record, key)   record without key, a new record (pure-js has no delete)
//   kindOf(value)          what a JSON value is: "null", "boolean", "number", "string", "list",
//                          "object" (and "undefined", and "component" for a component)
//   get(value, key)        an object's own member key, a list's item at index key; undefined
//                          otherwise: what reads a value of a type pure-js doesn't know
//                          (unknown), as kindOf tells what it is
//   itemsOf(value)         a list's items, [] for anything else: what walks a value pure-js types
//                          unknown, as get reads one's members
//   keysOf(value)          an object's own keys, in order, [] for anything else (a list's too)
//   toJson(value, indent)  value as JSON text, as JSON.stringify(value, null, indent) writes it
//                          (indent 0: on one line), "null" for undefined
//   parseJson(text)        the value JSON text is, as JSON.parse reads it; undefined when it
//                          isn't JSON
//   parseJsonResult(text)  the same as { ok: value }, or { err: why } when it isn't JSON, why
//                          being JSON.parse's SyntaxError message (test r.err !== undefined)
//
// Text, for search boxes and sorted lists:
//
//   foldText(text)         text as a search compares it: text.toLowerCase(), decomposed
//                          (normalize("NFD")), without the code points Unicode calls
//                          Diacritic (/\p{Diacritic}/gu), trimmed (String.prototype.trim):
//                          "  Café " folds to "cafe"
//   words(text)            text's words: the runs of what isn't whitespace, whitespace being
//                          what JavaScript's \s matches (text.split(/\s+/) without empty words)
//   compareText(a, b)      -1, 0 or 1: a total order on strings, not the locale's. By
//                          foldText(a) and foldText(b) first, then by a.toLowerCase() and
//                          b.toLowerCase(), then lowercase before uppercase (a and b compared
//                          the other way); each comparison by UTF-16 code units, as < does.
//                          0 only when a === b. For sort((x, y) => compareText(x.name, y.name))
//   matches(text, pattern) whether the regular expression pattern (as new RegExp(pattern, "u")
//                          reads it) matches somewhere in text; false when it isn't one
//   decodeUriComponent(text)  decodeURIComponent(text); null when text isn't well formed
//
// Dates, on the proleptic Gregorian calendar in UTC (a page that shows local time adds its
// offset to ms first). Numbers that aren't finite make null (dateParts) or NaN (the others):
//
//   dateParts(ms)          the moment ms milliseconds after 1970-01-01T00:00Z as { year, month
//                          (1 to 12), day (1 to 31), hours, minutes, seconds, milliseconds,
//                          weekday (0 Sunday to 6 Saturday) }, as new Date(ms).getUTC... read
//                          it (ms truncated to a whole number first); null when it isn't finite
//   daysFromCivil(year, month, day)  the days from 1970-01-01 to that date, negative before it.
//                          Each argument is truncated to a whole number; a month past 1..12 or a
//                          day past the month's end carries into the next, as Date.UTC does, but
//                          the year is the year (Date.UTC reads 0 to 99 as 1900 to 1999)
//   civilFromDays(days)    the date days after 1970-01-01 (days floored): { year, month, day,
//                          weekday }, the inverse of daysFromCivil
//
// Parsing:
//
//   parseUrl(text)         the absolute URL text is, as WHATWG's URL parser (new URL(text))
//                          reads it, as a plain record: href, origin, protocol ("https:"),
//                          username, password, host, hostname, port, pathname, search ("?..."
//                          or ""), hash, and query, search's [name, value] pairs decoded
//                          (URLSearchParams); null when it isn't one
//   validateJsonSchema(schema, value)  what's wrong with value under a JSON Schema, as
//                          { path, message } from "$", none when it matches (src/meta/validate.js:
//                          type, enum, const, properties, required, additionalProperties,
//                          items, the lengths and bounds, pattern, allOf, anyOf, oneOf, not and
//                          $ref into $defs or definitions)
//
// Trigonometry, the host's own Math functions:
//
//   atan2(y, x), cos(x), sin(x)   Math.atan2, Math.cos and Math.sin. Their last bits are the
//                          engine's (the spec leaves them approximate), so they're deterministic
//                          within one engine, and the same in tutuca and tutuca-wasm there:
//                          tutuca-wasm calls the same Math on the same numbers. The declaration
//                          lists them as engineDependent
//
// What a held component is:
//
//   nameOf(value)          the name value's scope makes its component type by (what
//                          ctx.make takes), null when value isn't a component
//   fieldsOf(value)        a component's fields as a new plain record (its child components
//                          as they are), null when value isn't a component
//   metaOf(value, uri)     what a component says of itself under uri, over the defaults of the
//                          meta schema its scope registers for uri (ctx.metaOf's, of a value:
//                          component-meta.js's metaOf), null when value isn't a component
//
// The declaration is the source of truth: scripts/pure-tutuca-goldens.js writes it to
// spec/pure-tutuca/host/data.json. Every member is answered by these functions in both
// runtimes: tutuca-wasm's glue calls them on its values as JSON, but for nameOf, fieldsOf and
// metaOf, which its runtime answers on the component, and the trigonometry, which the glue
// calls on the numbers as they are (JSON would turn -0 into 0 and NaN into null).

import { metaOf as componentMetaOf } from "../core/model/component-meta.js";
import { isComponent, scopeOf, specOf } from "../core/model/spec.js";
import { validate } from "../meta/validate.js";

const DATA_SPEC = "tutuca/data";

// The most items range makes: more is undefined behaviour, as it is in tutuca-wasm.
const RANGE_LIMIT = 1_000_000;

const DATE_PARTS =
	"{ year: number; month: number; day: number; hours: number; minutes: number; seconds: number; milliseconds: number; weekday: number }";
const URL_PARTS =
	"{ href: string; origin: string; protocol: string; username: string; password: string; host: string; hostname: string; port: string; pathname: string; search: string; hash: string; query: [string, string][] }";

export const dataDeclaration = Object.freeze({
	specifier: DATA_SPEC,
	module: "Data",
	members: {
		range: "(start: number, end: number) => number[]",
		without: "<V>(record: { [key: string]: V }, key: string) => { [key: string]: V }",
		kindOf:
			'(value: unknown) => "null" | "undefined" | "boolean" | "number" | "string" | "list" | "object" | "component"',
		get: "(value: unknown, key: string | number) => unknown",
		itemsOf: "(value: unknown) => readonly unknown[]",
		keysOf: "(value: unknown) => string[]",
		toJson: "(value: unknown, indent: number) => string",
		parseJson: "(text: string) => unknown",
		parseJsonResult:
			"(text: string) => { ok: unknown; err?: undefined } | { ok?: undefined; err: string }",
		foldText: "(text: string) => string",
		words: "(text: string) => string[]",
		compareText: "(a: string, b: string) => number",
		matches: "(text: string, pattern: string) => boolean",
		decodeUriComponent: "(text: string) => string | null",
		dateParts: `(ms: number) => ${DATE_PARTS} | null`,
		daysFromCivil: "(year: number, month: number, day: number) => number",
		civilFromDays:
			"(days: number) => { year: number; month: number; day: number; weekday: number }",
		parseUrl: `(text: string) => ${URL_PARTS} | null`,
		validateJsonSchema: "(schema: unknown, value: unknown) => { path: string; message: string }[]",
		atan2: "(y: number, x: number) => number",
		cos: "(x: number) => number",
		sin: "(x: number) => number",
		nameOf: "(value: unknown) => string | null",
		fieldsOf: "(value: unknown) => { [key: string]: unknown } | null",
		metaOf: "(value: unknown, uri: string) => unknown",
	},
	fresh: [
		"Data.range",
		"Data.without",
		"Data.parseJson",
		"Data.keysOf",
		"Data.parseJsonResult",
		"Data.words",
		"Data.dateParts",
		"Data.civilFromDays",
		"Data.parseUrl",
		"Data.validateJsonSchema",
		"Data.fieldsOf",
	],
	// Deterministic within one engine, not across engines: their last bits are the engine's.
	engineDependent: ["Data.atan2", "Data.cos", "Data.sin"],
	// What get and itemsOf give is a part of their first argument: a function may call itself on it.
	parts: ["Data.get", "Data.itemsOf"],
});

const range = (start, end) => {
	const from = Math.ceil(start);
	if (!(end - from <= RANGE_LIMIT))
		throw new Error(`range(${start}, ${end}) makes more than ${RANGE_LIMIT} items`);
	const out = [];
	for (let i = from; i < end; i++) out.push(i);
	return out;
};

const without = (record, key) => {
	const out = {};
	for (const k of Object.keys(record)) if (k !== key) out[k] = record[k];
	return out;
};

const kindOf = (value) => {
	if (value === null) return "null";
	if (value === undefined) return "undefined";
	if (Array.isArray(value)) return "list";
	if (isComponent(value)) return "component";
	const t = typeof value;
	return t === "object" ? "object" : t;
};

const get = (value, key) => {
	if (Array.isArray(value)) return Number.isInteger(key) && key >= 0 ? value[key] : undefined;
	const object = value !== null && typeof value === "object" && !isComponent(value);
	return object && typeof key === "string" && Object.hasOwn(value, key) ? value[key] : undefined;
};

const itemsOf = (value) => (Array.isArray(value) ? value : []);

const keysOf = (value) =>
	value !== null && typeof value === "object" && !Array.isArray(value) && !isComponent(value)
		? Object.keys(value)
		: [];

const toJson = (value, indent) =>
	JSON.stringify(value, null, indent > 0 ? indent : undefined) ?? "null";

const parseJson = (text) => {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
};

const parseJsonResult = (text) => {
	try {
		return { ok: JSON.parse(text) };
	} catch (e) {
		return { err: String(e?.message ?? e) };
	}
};

const foldText = (text) =>
	String(text)
		.toLowerCase()
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.trim();

const words = (text) =>
	String(text)
		.split(/\s+/)
		.filter((w) => w !== "");

const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const compareText = (a, b) => {
	const x = String(a);
	const y = String(b);
	return order(foldText(x), foldText(y)) || order(x.toLowerCase(), y.toLowerCase()) || order(y, x);
};

const matches = (text, pattern) => {
	let re;
	try {
		re = new RegExp(pattern, "u");
	} catch {
		return false;
	}
	return re.test(String(text));
};

const decodeUriComponent = (text) => {
	try {
		return decodeURIComponent(text);
	} catch {
		return null;
	}
};

// A number argument as a whole number, NaN for what isn't a finite number: tutuca-wasm's glue
// gives NaN and the infinities as null (JSON), so null reads as they do.
const whole = (x, round) =>
	typeof x === "number" && Number.isFinite(x) ? round(x) + 0 : Number.NaN;
const DAY = 86_400_000;

// Hinnant's days_from_civil / civil_from_days, on whole numbers.
const daysFromCivil = (year, month, day) => {
	const y0 = whole(year, Math.trunc);
	const m0 = whole(month, Math.trunc) - 1;
	const d = whole(day, Math.trunc);
	const y1 = y0 + Math.floor(m0 / 12);
	const m = m0 - Math.floor(m0 / 12) * 12 + 1;
	const y = m <= 2 ? y1 - 1 : y1;
	const era = Math.floor(y / 400);
	const yoe = y - era * 400;
	const mp = m > 2 ? m - 3 : m + 9;
	const doy = Math.floor((153 * mp + 2) / 5) + d - 1;
	const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
	return era * 146097 + doe - 719468 + 0;
};

const civilFromDays = (days) => {
	const n = whole(days, Math.floor);
	const z = n + 719468;
	const era = Math.floor(z / 146097);
	const doe = z - era * 146097;
	const yoe = Math.floor(
		(doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
	);
	const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
	const mp = Math.floor((5 * doy + 2) / 153);
	const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
	const month = mp < 10 ? mp + 3 : mp - 9;
	const year = yoe + era * 400 + (month <= 2 ? 1 : 0);
	const weekday = (((n + 4) % 7) + 7) % 7;
	return { year: year + 0, month, day, weekday: weekday + 0 };
};

const dateParts = (ms) => {
	const t = whole(ms, Math.trunc);
	if (Number.isNaN(t)) return null;
	const days = Math.floor(t / DAY);
	const { year, month, day, weekday } = civilFromDays(days);
	const rest = t - days * DAY;
	return {
		year,
		month,
		day,
		hours: Math.floor(rest / 3_600_000),
		minutes: Math.floor(rest / 60_000) % 60,
		seconds: Math.floor(rest / 1000) % 60,
		milliseconds: rest % 1000,
		weekday,
	};
};

const parseUrl = (text) => {
	let u;
	try {
		u = new URL(text);
	} catch {
		return null;
	}
	return {
		href: u.href,
		origin: u.origin,
		protocol: u.protocol,
		username: u.username,
		password: u.password,
		host: u.host,
		hostname: u.hostname,
		port: u.port,
		pathname: u.pathname,
		search: u.search,
		hash: u.hash,
		query: [...u.searchParams.entries()],
	};
};

// The name c's scope makes its type by: the nearest registered under which it's found again,
// else the name it was defined with.
const madeAs = (c) => {
	const spec = specOf(c);
	const scope = scopeOf(c);
	if (scope !== null)
		for (const s of scope.ancestors())
			for (const name in s.specs)
				if (s.specs[name] === spec && scope.lookupSpec(name) === spec) return name;
	return spec.name;
};
const nameOf = (value) => (isComponent(value) ? madeAs(value) : null);
const fieldsOf = (value) => {
	if (!isComponent(value)) return null;
	const out = {};
	for (const key in specOf(value).fields) out[key] = value[key];
	return out;
};
const metaOf = (value, uri) =>
	isComponent(value) ? componentMetaOf(specOf(value), uri, scopeOf(value)) : null;

export const dataImpls = Object.freeze({
	"Data.get": get,
	"Data.range": range,
	"Data.without": without,
	"Data.kindOf": kindOf,
	"Data.itemsOf": itemsOf,
	"Data.keysOf": keysOf,
	"Data.toJson": toJson,
	"Data.parseJson": parseJson,
	"Data.parseJsonResult": parseJsonResult,
	"Data.foldText": foldText,
	"Data.words": words,
	"Data.compareText": compareText,
	"Data.matches": matches,
	"Data.decodeUriComponent": decodeUriComponent,
	"Data.dateParts": dateParts,
	"Data.daysFromCivil": daysFromCivil,
	"Data.civilFromDays": civilFromDays,
	"Data.parseUrl": parseUrl,
	"Data.validateJsonSchema": validate,
	"Data.atan2": Math.atan2,
	"Data.cos": Math.cos,
	"Data.sin": Math.sin,
	"Data.nameOf": nameOf,
	"Data.fieldsOf": fieldsOf,
	"Data.metaOf": metaOf,
});
