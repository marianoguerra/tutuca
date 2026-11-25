// The domain logic of components/thing-tracker/model.js, for the app's port to import for its
// values: stats, Track's rows, Insights' buckets, bundles, packs, backups and imports. Its
// search is search.tutuca.ts's, a module of its own so the panels can import it: an import
// in a module another folder imports is read from the importer's folder (the porting report's
// loader bug), so a module the panels import imports nothing of its own folder. The functions over things and tags
// take their keys (ThingKey, TagKey: what model.js reads of them) and give indexes or ids, so
// the app maps them back to its components. Where model.js keeps Maps and Sets, these keep
// records and lists, in the same orders; localeCompare is compareText.
//
// A file's records are unknown here, read with get: a value of the wrong type that JS would
// pass on (a number for a title) is read the same where the app's make checks it, and
// otherwise as model.js reads it for the well-formed files the app writes.
import { compareText, get, itemsOf, keysOf, kindOf, parseJsonResult } from "tutuca/data";
import { BUNDLE_DEFS } from "./bundle-defs.tutuca.ts";
import { filterThings, matchesQuery, normalize } from "./search.tutuca.ts";
import {
	bucketEnd,
	DAY,
	dayKey,
	isoWeekKey,
	monthKey,
	startOfDay,
	startOfIsoWeek,
	startOfMonth,
} from "./time.tutuca.ts";

export const PACK = "thing-tracker/group-pack";
export const BACKUP = "thing-tracker/backup";
export const UNGROUPED = "__ungrouped__";
const HOUR12 = 12 * 3600000;

export type MeasureRef = { measurementId: string; unit: string };
export type MeasureValue = { measurementId: string; value: number };
export type EventRecord = {
	id: string;
	thingId: string;
	recordedAt: number;
	actualAt: number;
	measurements: MeasureValue[];
	notes: string;
};
export type PlainThing = {
	id: string;
	emoji: string;
	title: string;
	description: string;
	measurements: MeasureRef[];
	color: string;
	archived: boolean;
	bundleId: string;
};
export type PlainTag = {
	id: string;
	title: string;
	emoji: string;
	description: string;
	sortOrder: number;
	thingIds: string[];
	bundleId: string;
};
export type Snapshot = { things: PlainThing[]; groups: PlainTag[]; events: EventRecord[] };
/** What model.js reads of a tag (and of a thing: search.tutuca.ts's ThingKey). */
export type TagKey = {
	id: string;
	title: string;
	emoji: string;
	sortOrder: number;
	thingIds: string[];
};

/** common/util.js's plural: "1 thing", "2 things"; many when the plural isn't one + s. */
export function pluralOf(n: number, one: string, many: string): string {
	return `${n} ${n === 1 ? one : many}`;
}
export function plural(n: number, one: string): string {
	return pluralOf(n, one, `${one}s`);
}

export type Usage = { total: number; lastAt: number };
/** { total, lastAt } of each thing id, from its events. */
export function usageOf(events: Readonly<EventRecord[]>): { [id: string]: Usage } {
	const usage: { [id: string]: Usage } = {};
	for (const e of events) {
		const u = usage[e.thingId] ?? { total: 0, lastAt: 0 };
		usage[e.thingId] = { total: u.total + 1, lastAt: Math.max(u.lastAt, e.actualAt) };
	}
	return usage;
}
/** Most used first, then most recent, then by title: the things' ids. */
export function rankThings(
	things: Readonly<ThingKey[]>,
	usage: Readonly<{ [id: string]: Usage }>,
): string[] {
	return things
		.slice()
		.sort((a, b) => {
			const ua = usage[a.id] ?? { total: 0, lastAt: 0 };
			const ub = usage[b.id] ?? { total: 0, lastAt: 0 };
			if (ub.total !== ua.total) return ub.total - ua.total;
			if (ub.lastAt !== ua.lastAt) return ub.lastAt - ua.lastAt;
			const byTitle = compareText(a.title, b.title);
			return byTitle !== 0 ? byTitle : compareText(a.id, b.id);
		})
		.map((t) => t.id);
}
/** The indexes of things in the frozen order; the ones it doesn't know go last, by title. */
export function applyFrozenOrder(things: Readonly<ThingKey[]>, order: readonly string[]): number[] {
	const indexed = things.map((t, i) => ({ i, at: order.indexOf(t.id), title: t.title }));
	const known = indexed.filter((t) => t.at !== -1).sort((a, b) => a.at - b.at);
	const rest = indexed.filter((t) => t.at === -1).sort((a, b) => compareText(a.title, b.title));
	return known.concat(rest).map((t) => t.i);
}
export function sortGroups(groups: Readonly<TagKey[]>): TagKey[] {
	return groups
		.map((g) => ({
			id: g.id,
			title: g.title,
			emoji: g.emoji,
			sortOrder: g.sortOrder,
			thingIds: g.thingIds.slice(),
		}))
		.sort((a, b) =>
			a.sortOrder !== b.sortOrder ? a.sortOrder - b.sortOrder : compareText(a.title, b.title),
		);
}

export type Row = { id: string; title: string; emoji: string; memberIds: string[] };
/** Track's sections: each group with visible members, then the things no group claims.
 * ordered are the ids of the visible things in display order. */
export function buildRows(groups: Readonly<TagKey[]>, ordered: readonly string[]): Row[] {
	const rows: Row[] = [];
	const claimed: string[] = [];
	for (const g of sortGroups(groups)) {
		const members = g.thingIds.filter((id) => ordered.includes(id));
		for (const id of members) claimed.push(id);
		if (members.length === 0) continue;
		members.sort((a, b) => ordered.indexOf(a) - ordered.indexOf(b));
		rows.push({ id: g.id, title: g.title, emoji: g.emoji, memberIds: members });
	}
	const rest = ordered.filter((id) => !claimed.includes(id));
	if (rest.length > 0) rows.push({ id: UNGROUPED, title: "Ungrouped", emoji: "", memberIds: rest });
	return rows;
}

export type ChipCount = { thingId: string; count: number; lastAt: number };
export type BucketData = {
	key: string;
	start: number;
	total: number;
	end: number;
	chips: ChipCount[];
};
function bucketKey(ts: number, granularity: string, tz: number): string {
	if (granularity === "day") return dayKey(ts, tz);
	if (granularity === "week") return isoWeekKey(ts, tz);
	return monthKey(ts, tz);
}
function bucketStart(ts: number, granularity: string, tz: number): number {
	if (granularity === "day") return startOfDay(ts, tz);
	if (granularity === "week") return startOfIsoWeek(ts, tz);
	return startOfMonth(ts, tz);
}
/** Buckets newest first, each with its things as chips, most counted first. */
export function bucketEvents(
	events: Readonly<EventRecord[]>,
	granularity: string,
	tz: number,
): BucketData[] {
	const buckets: BucketData[] = [];
	for (const e of events) {
		const key = bucketKey(e.actualAt, granularity, tz);
		let b = buckets.find((x) => x.key === key);
		if (b === undefined) {
			const start = bucketStart(e.actualAt, granularity, tz);
			b = { key, start, total: 0, end: bucketEnd(start, granularity, tz), chips: [] };
			buckets.push(b);
		}
		const c = b.chips.find((x) => x.thingId === e.thingId);
		if (c === undefined)
			b.chips.push({ thingId: e.thingId, count: 1, lastAt: Math.max(0, e.actualAt) });
		else {
			c.count += 1;
			c.lastAt = Math.max(c.lastAt, e.actualAt);
		}
		b.total += 1;
	}
	for (const b of buckets)
		b.chips.sort((x, y) => {
			if (y.count !== x.count) return y.count - x.count;
			if (y.lastAt !== x.lastAt) return y.lastAt - x.lastAt;
			return compareText(x.thingId, y.thingId);
		});
	return buckets.sort((a, b) => b.start - a.start);
}
/** A day bucket, or (gap above 0) the quiet days between two. */
export type DayRow = { gap: number; bucket: BucketData | null };
/** Day buckets with { gap: days } between days that aren't adjacent. */
export function withGaps(buckets: Readonly<BucketData[]>): DayRow[] {
	const out: DayRow[] = [];
	buckets.forEach((b, i) => {
		const prev = buckets[i - 1];
		if (prev !== undefined) {
			const days = Math.round((prev.start + HOUR12 - (b.start + HOUR12)) / DAY) - 1;
			if (days > 0) out.push({ gap: days, bucket: null });
		}
		out.push({ gap: 0, bucket: b });
	});
	return out;
}
const SUPERSCRIPT: string[] = ["⁰", "¹", "²", "³", "⁴", "⁵", "⁶", "⁷", "⁸", "⁹"];
export function countMark(n: number): string {
	if (n <= 1) return "";
	if (n > 999) return `×${n}`;
	return String(n)
		.split("")
		.map((d) => SUPERSCRIPT[Number(d)] ?? "")
		.join("");
}

/** Past values of a thing's measurement, newest first, all positive. */
export function measurementHistory(
	events: Readonly<EventRecord[]>,
	thingId: string,
	measurementId: string,
): number[] {
	return events
		.filter((e) => e.thingId === thingId)
		.slice()
		.sort((a, b) => b.actualAt - a.actualAt)
		.flatMap((e) => e.measurements.filter((m) => m.measurementId === measurementId))
		.map((m) => m.value)
		.filter((v) => v > 0);
}

// Bundles, as the pack each one loads.
export type PackThing = {
	id: string;
	emoji: string;
	title: string;
	description: string;
	measurements: MeasureRef[];
	bundleId: string;
};
export type PackGroup = {
	id: string;
	title: string;
	emoji: string;
	description: string;
	sortOrder: number;
	bundleId: string;
	thingIds: string[];
};
export type BundleInfo = {
	id: string;
	title: string;
	description: string;
	emoji: string;
	version: number;
};
export type BundlePack = {
	format: string;
	version: number;
	bundle: BundleInfo;
	groups: PackGroup[];
	things: PackThing[];
};
export type Bundle = {
	id: string;
	title: string;
	description: string;
	emoji: string;
	version: number;
	thingCount: number;
	groupCount: number;
	pack: BundlePack;
};
export function bundlePack(def: Readonly<BundleDef>): BundlePack {
	const things: PackThing[] = [];
	const groups: PackGroup[] = def.groups.map((g, sortOrder) => ({
		id: `group:${def.slug}/${g.slug}`,
		title: g.title,
		emoji: g.emoji,
		description: "",
		sortOrder,
		bundleId: def.slug,
		thingIds: g.things.map((t) => {
			const id = `thing:${def.slug}/${t.slug}`;
			const none: MeasureDef[] = [];
			things.push({
				id,
				emoji: t.emoji,
				title: t.title,
				description: "",
				measurements: (t.measures ?? none).map((m) => ({ measurementId: m.slug, unit: m.unit })),
				bundleId: def.slug,
			});
			return id;
		}),
	}));
	return {
		format: PACK,
		version: 1,
		bundle: {
			id: def.slug,
			title: def.title,
			description: def.description,
			emoji: def.emoji,
			version: def.version,
		},
		groups,
		things,
	};
}
export const BUNDLES: Bundle[] = BUNDLE_DEFS.map((def) => {
	const pack = bundlePack(def);
	return {
		id: pack.bundle.id,
		title: pack.bundle.title,
		description: pack.bundle.description,
		emoji: pack.bundle.emoji,
		version: pack.bundle.version,
		thingCount: pack.things.length,
		groupCount: pack.groups.length,
		pack,
	};
});

export type SharedPack = {
	format: string;
	version: number;
	exportedAt: number;
	groups: PlainTag[];
	things: PlainThing[];
};
/** The pack sharing groups: their things, and only those. */
export function buildPack(
	groups: Readonly<PlainTag[]>,
	things: Readonly<PlainThing[]>,
	now: number,
): SharedPack {
	const ids = groups.flatMap((g) => g.thingIds);
	const included = things.filter((t) => ids.includes(t.id));
	const known = included.map((t) => t.id);
	const narrowed = groups.map((g) => ({
		id: g.id,
		title: g.title,
		emoji: g.emoji,
		description: g.description,
		sortOrder: g.sortOrder,
		thingIds: g.thingIds.filter((id) => known.includes(id)),
		bundleId: g.bundleId,
	}));
	return {
		format: PACK,
		version: 1,
		exportedAt: now,
		groups: narrowed,
		things: included.map((t) => copyThing(t)),
	};
}
function copyThing(t: Readonly<PlainThing>): PlainThing {
	return {
		id: t.id,
		emoji: t.emoji,
		title: t.title,
		description: t.description,
		measurements: t.measurements.map((m) => ({ measurementId: m.measurementId, unit: m.unit })),
		color: t.color,
		archived: t.archived,
		bundleId: t.bundleId,
	};
}
export type Backup = {
	format: string;
	version: number;
	exportedAt: number;
	counts: { things: number; groups: number; events: number; attachments: number };
	things: PlainThing[];
	groups: PlainTag[];
	events: EventRecord[];
	range: { from: number | null; to: number | null };
};
export function buildBackup(snapshot: Snapshot, now: number): Backup {
	const times = snapshot.events.map((e) => e.actualAt);
	const range = {
		from: times.length === 0 ? null : Math.min(...times),
		to: times.length === 0 ? null : Math.max(...times),
	};
	const counts = {
		things: snapshot.things.length,
		groups: snapshot.groups.length,
		events: snapshot.events.length,
		attachments: 0,
	};
	return {
		format: BACKUP,
		version: 1,
		exportedAt: now,
		counts,
		things: snapshot.things,
		groups: snapshot.groups,
		events: snapshot.events,
		range,
	};
}

/** The envelope in text, or the app's message saying why there's none (error "" for none). */
export type Parsed = { error: string; envelope: unknown };
export function parseEnvelope(text: string): Parsed {
	const read = parseJsonResult(text);
	if (read.err !== undefined) return { error: "That file isn't JSON.", envelope: null };
	const data = read.ok;
	if (kindOf(data) !== "object")
		return { error: "That file isn't a Thing Tracker file.", envelope: null };
	const format = get(data, "format");
	if (format !== PACK && format !== BACKUP)
		return { error: "That file isn't a Thing Tracker export.", envelope: null };
	const version = get(data, "version");
	if (typeof version === "number" && version > 1) {
		return {
			error: `That file was made by a newer version of Thing Tracker (format v${version}). Update the app and try again.`,
			envelope: null,
		};
	}
	const keys: string[] = format === PACK ? ["groups", "things"] : ["groups", "things", "events"];
	for (const key of keys) {
		if (kindOf(get(data, key)) !== "list")
			return { error: `That file is damaged: expected an array at ${key}.`, envelope: null };
	}
	return { error: "", envelope: data };
}

/** What one merge adds to a tag the app has. */
export type Merge = { id: string; title: string; added: unknown[] };
/** What importing an envelope changes: the records to apply (a file's, so unknown), the
 * summary lines and warnings, as the import preview shows them. */
export type Plan = {
	newThings: unknown[];
	updatedThings: unknown[];
	unchanged: number;
	newGroups: unknown[];
	merges: Merge[];
	newEvents: unknown[];
	skipped: number;
	replace: boolean;
	isNoop: boolean;
	lines: string[];
	warnings: string[];
	canOverwrite: boolean;
};
/** { ...a, ...b }: a's fields, then b's own over them. */
function spread(a: { [key: string]: unknown }, b: unknown): { [key: string]: unknown } {
	const out: { [key: string]: unknown } = {};
	for (const k of keysOf(a)) out[k] = a[k];
	for (const k of keysOf(b)) out[k] = get(b, k);
	return out;
}
function thingRecord(t: Readonly<PlainThing>): { [key: string]: unknown } {
	return {
		id: t.id,
		emoji: t.emoji,
		title: t.title,
		description: t.description,
		measurements: t.measurements.map((m) => ({ measurementId: m.measurementId, unit: m.unit })),
		color: t.color,
		archived: t.archived,
		bundleId: t.bundleId,
	};
}
function tagRecord(g: Readonly<PlainTag>): { [key: string]: unknown } {
	return {
		id: g.id,
		title: g.title,
		emoji: g.emoji,
		description: g.description,
		sortOrder: g.sortOrder,
		thingIds: g.thingIds.slice(),
		bundleId: g.bundleId,
	};
}
function isIn(list: readonly unknown[], v: unknown): boolean {
	return list.some((x) => x === v);
}
const EMPTY: Snapshot = { things: [], groups: [], events: [] };
export function planImport(
	envelope: unknown,
	current: Snapshot,
	mode: string,
	overwrite: boolean,
): Plan {
	const format = get(envelope, "format");
	const replace = mode === "replace" && format === BACKUP;
	const base = replace ? EMPTY : current;
	const newThings: unknown[] = [];
	const updatedThings: unknown[] = [];
	let unchanged = 0;
	const newGroups: unknown[] = [];
	const merges: Merge[] = [];
	const newEvents: unknown[] = [];
	let skipped = 0;
	const warnings: string[] = [];
	for (const t of itemsOf(get(envelope, "things"))) {
		const id = get(t, "id");
		const local = base.things.find((x) => x.id === id);
		const updatedAt = get(t, "updatedAt");
		if (local === undefined) newThings.push(t);
		else if (overwrite || (format === BACKUP && typeof updatedAt === "number" && updatedAt > 0))
			updatedThings.push(spread(thingRecord(local), t));
		else unchanged += 1;
	}
	const known: unknown[] = [];
	for (const t of base.things) known.push(t.id);
	for (const t of newThings) known.push(get(t, "id"));
	let sortOrder = Math.max(-1, ...base.groups.map((g) => g.sortOrder));
	for (const g of itemsOf(get(envelope, "groups"))) {
		const ids = itemsOf(get(g, "thingIds"));
		const missing = ids.filter((id) => !isIn(known, id));
		if (missing.length > 0) {
			warnings.push(
				`“${String(get(g, "title"))}” refers to ${plural(missing.length, "thing")} the file doesn't include; they'll be skipped.`,
			);
		}
		const members = ids.filter((id) => isIn(known, id));
		const id = get(g, "id");
		const local = base.groups.find((x) => x.id === id);
		if (local === undefined) {
			sortOrder += 1;
			const record = spread({}, g);
			record["thingIds"] = members;
			record["sortOrder"] = sortOrder;
			newGroups.push(record);
		} else {
			const added = members.filter((m) => !isIn(local.thingIds, m));
			if (added.length > 0) merges.push({ id: local.id, title: local.title, added });
		}
	}
	for (const e of itemsOf(get(envelope, "events"))) {
		const id = get(e, "id");
		if (base.events.some((x) => x.id === id)) skipped += 1;
		else newEvents.push(e);
	}
	if (replace) {
		warnings.unshift(
			`Replaces everything on this device: ${plural(current.things.length, "thing")}, ${plural(current.groups.length, "tag")} and ${pluralOf(current.events.length, "entry", "entries")} will be deleted.`,
		);
	}
	const lines: string[] = [];
	if (newThings.length > 0) lines.push(plural(newThings.length, "new thing"));
	if (updatedThings.length > 0) lines.push(`${plural(updatedThings.length, "thing")} updated`);
	if (unchanged > 0) lines.push(`${unchanged} already yours`);
	if (newGroups.length > 0) lines.push(plural(newGroups.length, "new tag"));
	for (const m of merges) lines.push(`${plural(m.added.length, "thing")} added to “${m.title}”`);
	if (newEvents.length > 0)
		lines.push(`${pluralOf(newEvents.length, "entry", "entries")} restored`);
	if (skipped > 0) lines.push(`${pluralOf(skipped, "entry", "entries")} already present`);
	const isNoop =
		!replace &&
		newThings.length +
			updatedThings.length +
			newGroups.length +
			merges.length +
			newEvents.length ===
			0;
	if (lines.length === 0) lines.push("Nothing to change — you already have all of this.");
	return {
		newThings,
		updatedThings,
		unchanged,
		newGroups,
		merges,
		newEvents,
		skipped,
		replace,
		isNoop,
		lines,
		warnings,
		canOverwrite: unchanged > 0 && format === PACK,
	};
}
/** The app's data with plan applied, as records (a file's among them, so unknown). */
export type Planned = { things: unknown[]; groups: unknown[]; events: unknown[] };
export function applyPlan(plan: Plan, current: Snapshot): Planned {
	const base = plan.replace ? EMPTY : current;
	const things: unknown[] = [];
	for (const t of base.things) {
		// The last of an id, as a Map of them keeps it.
		let updated: unknown = thingRecord(t);
		for (const u of plan.updatedThings) if (get(u, "id") === t.id) updated = u;
		things.push(updated);
	}
	const groups: unknown[] = [];
	for (const g of base.groups) {
		const record = tagRecord(g);
		for (const m of plan.merges) {
			if (m.id !== g.id) continue;
			const ids: unknown[] = g.thingIds.slice();
			record["thingIds"] = ids.concat(m.added);
		}
		groups.push(record);
	}
	const events: unknown[] = [];
	for (const e of base.events)
		events.push({
			id: e.id,
			thingId: e.thingId,
			recordedAt: e.recordedAt,
			actualAt: e.actualAt,
			measurements: e.measurements.map((m) => ({ measurementId: m.measurementId, value: m.value })),
			notes: e.notes,
		});
	return {
		things: things.concat(plan.newThings),
		groups: groups.concat(plan.newGroups),
		events: events.concat(plan.newEvents),
	};
}
export function importedText(plan: Readonly<Plan>): string {
	const parts: string[] = [];
	if (plan.newThings.length > 0) parts.push(plural(plan.newThings.length, "thing"));
	if (plan.newGroups.length > 0) parts.push(plural(plan.newGroups.length, "tag"));
	if (plan.newEvents.length > 0) parts.push(pluralOf(plan.newEvents.length, "entry", "entries"));
	return parts.length === 0 ? "Everything was already here." : `Added ${parts.join(", ")}.`;
}
const SLUG_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";
/** normalize(s) with each run of other characters a "-", none at the ends, 40 at most. */
export function slugify(s: string): string {
	let out = "";
	let dash = false;
	for (const c of normalize(s).split("")) {
		if (SLUG_CHARS.includes(c)) {
			if (dash && out !== "") out += "-";
			dash = false;
			out += c;
		} else dash = true;
	}
	const slug = out.slice(0, 40);
	return slug === "" ? "untitled" : slug;
}
