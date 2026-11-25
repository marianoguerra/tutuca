// The thing tracker app (components/thing-tracker/index.js and views.js) as a pure-tutuca
// module: tap an emoji to log a thing, see what you did by day, week or month, manage things,
// tags, bundles and backups. The app owns all data; panels and children notify it with what to
// change. Time is state (now, tz) the host keeps current, so every view is a function of it.
//
// What index.js derives on each change (refresh), its toasts and its ids are helpers given the
// draft and the handler's ctx (MakeCtx), as there. The domain logic is model.tutuca.ts's, the
// time helpers time.tutuca.ts's and the measurements measure.tutuca.ts's. records.js's
// readers of a file's records are here: they make the app's components.
//
// Differences, all on input the app's own panels never send:
// - The handlers' record args (saveThing's thing, saveEntry's entry, commitLog's values) are
//   checked by their types, not their members' ranges (an emoji's length, a value's minimum).
// - commitLog with a measurement id no measurement has logs it with "" for its text, where JS
//   throws.
// - A file's field of the wrong type is read with String where records.js keeps it as it is
//   (a numeric measurement id), and a version or updatedAt that isn't a number counts as none.
import { compareText, fieldsOf, get, itemsOf, nameOf, toJson } from "tutuca/data";
import {
	button,
	div,
	each,
	field,
	h1,
	h2,
	h3,
	input,
	label,
	li,
	lookupBind,
	main,
	nav,
	p,
	pushView,
	render,
	renderEach,
	section,
	send,
	sourceKey,
	span,
	targetFiles,
	targetValue,
	textarea,
	ul,
	when,
} from "tutuca/view";
import { BANNER, ICON_TOGGLE, LINK, MUTED, pick, SEG, STICKY, seg } from "./common.tutuca.ts";
import type { EmojiPicker } from "./emoji-picker.tutuca.ts";
import {
	findMeasurement,
	findUnit,
	firstUnit,
	formatMeasurement,
	MEASUREMENTS,
	textIn,
} from "./measure.tutuca.ts";
import {
	applyFrozenOrder,
	applyPlan,
	BACKUP,
	BUNDLES,
	bucketEvents,
	buildBackup,
	buildPack,
	buildRows,
	countMark,
	importedText,
	measurementHistory,
	parseEnvelope,
	planImport,
	plural,
	rankThings,
	slugify,
	usageOf,
	withGaps,
} from "./model.tutuca.ts";
import type { EntryList } from "./panels/entry-list.tutuca.ts";
import type { EventEditor } from "./panels/event-editor.tutuca.ts";
import type { MeasurementWizard } from "./panels/measurement-wizard.tutuca.ts";
import type { TagEditor } from "./panels/tag-editor.tutuca.ts";
import type { ThingEditor } from "./panels/thing-editor.tutuca.ts";
import type { Prompt } from "./prompt.tutuca.ts";
import type { Bucket, Section, Tag, Thing } from "./rows.tutuca.ts";
import { filterThings, matchesQuery } from "./search.tutuca.ts";
import {
	DAY,
	dayKey,
	daysAgo,
	formatBucketLabel,
	formatDate,
	formatRelative,
	formatTime,
	toDatetimeLocal,
} from "./time.tutuca.ts";

// -- what the app shares (common.js) ---------------------------------------------------------

export type Interval = 7 | 1 | 3 | 14 | 30 | 90 | 0;
export type IntervalChoice = { days: Interval; text: string };
const INTERVALS: IntervalChoice[] = [
	{ days: 1, text: "day" },
	{ days: 3, text: "3d" },
	{ days: 7, text: "week" },
	{ days: 14, text: "14d" },
	{ days: 30, text: "month" },
	{ days: 90, text: "90d" },
	{ days: 0, text: "never" },
];
export type ManageTab = "things" | "groups" | "units" | "bundles" | "data";
export type ManageChoice = { id: ManageTab; text: string };
const MANAGE_TABS: ManageChoice[] = [
	{ id: "things", text: "Things" },
	{ id: "groups", text: "Tags" },
	{ id: "units", text: "Units" },
	{ id: "bundles", text: "Bundles" },
	{ id: "data", text: "Data" },
];
export type TabId = "track" | "insights" | "manage";
export type TabChoice = { id: TabId; icon: string; text: string };
const TABS: TabChoice[] = [
	{ id: "track", icon: "⚡", text: "Track" },
	{ id: "insights", icon: "🗓", text: "Insights" },
	{ id: "manage", icon: "⚙", text: "Manage" },
];

const TAB_BUTTON =
	"flex h-full w-full flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium";
const COMPACT_ON = `${ICON_TOGGLE} border-transparent bg-primary text-primary-content`;
const COMPACT_OFF = `${ICON_TOGGLE} border-base-300 ${MUTED}`;
const TOAST_INFO =
	"flex items-start gap-3 rounded-lg border border-base-300 bg-base-100 p-3 text-sm shadow-lg";
const TOAST_ERROR =
	"flex items-start gap-3 rounded-lg border border-error/40 bg-base-100 p-3 text-sm shadow-lg";
const GRANULARITY_ON = "flex-1 rounded-md px-3 py-1.5 bg-base-100 shadow-sm";
const GRANULARITY_OFF = `flex-1 rounded-md px-3 py-1.5 ${MUTED}`;
const BUNDLE_ADDED = "btn btn-outline btn-sm";
const BUNDLE_ADD = "btn btn-primary btn-sm";
const MODE_ON = "flex-1 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-content";
const MODE_OFF = "flex-1 rounded-md border border-base-300 px-3 py-1.5 text-sm font-medium";
const CONFIRM_REPLACE = "btn btn-error btn-sm";
const CONFIRM_IMPORT = "btn btn-primary btn-sm";

// -- records (records.js) --------------------------------------------------------------------

function plainThing(t: Readonly<Thing>): PlainThing {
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
function plainTag(g: Readonly<Tag>): PlainTag {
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
function plainEvent(e: Readonly<EventRecord>): EventRecord {
	return {
		id: e.id,
		thingId: e.thingId,
		recordedAt: e.recordedAt,
		actualAt: e.actualAt,
		measurements: e.measurements.map((m) => ({ measurementId: m.measurementId, value: m.value })),
		notes: e.notes,
	};
}
function snapshotOf(app: Readonly<TrackerApp>): Snapshot {
	return {
		things: app.things.map((t) => plainThing(t)),
		groups: app.groups.map((g) => plainTag(g)),
		events: app.events.map((e) => plainEvent(e)),
	};
}
/** String(v ?? fallback). */
function textOf(v: unknown, fallback: string): string {
	return v === undefined || v === null ? fallback : String(v);
}
/** v ?? fallback, as a field takes it (checked where it's made). */
function orElse(v: unknown, fallback: unknown): unknown {
	return v === undefined || v === null ? fallback : v;
}
/** Boolean(v). */
function truthy(v: unknown): boolean {
	return !(v === undefined || v === null || v === false || v === 0 || v === "" || Number.isNaN(v));
}
/** Math.trunc(v), as JS coerces what isn't a number. */
function truncOf(v: unknown): number {
	if (typeof v === "number") return Math.trunc(v);
	if (typeof v === "string") return Math.trunc(Number(v));
	if (typeof v === "boolean") return v ? 1 : 0;
	return v === null ? 0 : Number.NaN;
}
function holds(list: readonly unknown[], v: unknown): boolean {
	return list.some((x) => x === v);
}
/** A Thing from a file's record, with the fields the app's records require. */
function thingFrom(ctx: Readonly<MakeCtx>, t: unknown): Thing {
	const emoji = textOf(get(t, "emoji"), "⭐");
	return ctx.make("Thing", {
		id: String(get(t, "id")),
		emoji: emoji === "" ? "⭐" : emoji,
		title: textOf(get(t, "title"), "").slice(0, 120),
		description: textOf(get(t, "description"), ""),
		measurements: itemsOf(orElse(get(t, "measurements"), []))
			.filter((m) => {
				const id = get(m, "measurementId");
				return typeof id === "string" && findMeasurement(id) !== undefined;
			})
			.map((m) => ({ measurementId: get(m, "measurementId"), unit: orElse(get(m, "unit"), "") })),
		color: textOf(get(t, "color"), ""),
		archived: truthy(get(t, "archived")),
		bundleId: textOf(get(t, "bundleId"), ""),
	});
}
/** A Tag from a file's record, holding thingIds. */
function tagFrom(
	ctx: Readonly<MakeCtx>,
	g: unknown,
	sortOrder: number,
	thingIds: readonly unknown[],
): Tag {
	return ctx.make("Tag", {
		id: String(get(g, "id")),
		title: textOf(get(g, "title"), "").slice(0, 120),
		emoji: textOf(get(g, "emoji"), ""),
		description: textOf(get(g, "description"), ""),
		sortOrder: orElse(get(g, "sortOrder"), sortOrder),
		thingIds: thingIds.map((id) => String(id)),
		bundleId: textOf(get(g, "bundleId"), ""),
	});
}
function eventFrom(e: unknown): EventRecord {
	return {
		id: String(get(e, "id")),
		thingId: String(get(e, "thingId")),
		recordedAt: truncOf(orElse(get(e, "recordedAt"), get(e, "actualAt"))),
		actualAt: truncOf(get(e, "actualAt")),
		measurements: itemsOf(orElse(get(e, "measurements"), []))
			.filter((m) => {
				const v = get(m, "value");
				return typeof v === "number" && v >= 0;
			})
			.map((m) => {
				const v = get(m, "value");
				return {
					measurementId: String(get(m, "measurementId")),
					value: typeof v === "number" ? v : 0,
				};
			}),
		notes: textOf(get(e, "notes"), ""),
	};
}

// -- what the app derives (index.js) ---------------------------------------------------------

function thingKeys(things: Readonly<Thing[]>): ThingKey[] {
	return things.map((t) => ({
		id: t.id,
		emoji: t.emoji,
		title: t.title,
		description: t.description,
	}));
}
function tagKeys(groups: Readonly<Tag[]>): TagKey[] {
	return groups.map((g) => ({
		id: g.id,
		title: g.title,
		emoji: g.emoji,
		sortOrder: g.sortOrder,
		thingIds: g.thingIds.slice(),
	}));
}
/** Rebuilds what the app derives from its data and time: thing stats, Track's sections,
 * Insights' buckets and an open entry list. */
function refresh(next: TrackerApp, ctx: Readonly<MakeCtx>): void {
	const now = next.now;
	const tz = next.tz;
	const usage = usageOf(next.events);
	const groups = next.groups;
	next.things = next.things.map((thing) => {
		const u = usage[thing.id];
		const tags = groups.flatMap((g) =>
			g.thingIds.filter((id) => id === thing.id).map(() => g.title),
		);
		return tutuca.apply(
			thing,
			"setStats",
			u === undefined ? 0 : u.total,
			u === undefined ? "never" : formatRelative(u.lastAt, now, tz),
			tags.length === 0 ? "No tags" : tags.join(" · "),
		);
	});
	const visible = next.things.filter((thing) => !thing.archived);
	const searching = next.query.trim() !== "";
	const keys = thingKeys(visible);
	const ordered = searching ? filterThings(keys, next.query) : applyFrozenOrder(keys, next.order);
	const ids = ordered.map((i) => {
		const v = visible[i];
		return v === undefined ? "" : v.id;
	});
	const collapsed = next.collapsed;
	const compact = next.compact;
	next.sections = buildRows(tagKeys(next.groups), ids).map((row) =>
		ctx.make("Section", {
			id: row.id,
			title: row.title,
			emoji: row.emoji,
			memberIds: row.memberIds,
			isOpen: searching || !collapsed.includes(row.id),
			compact,
		}),
	);
	const filter = next.groupFilter;
	const group = next.groups.find((g) => g.id === filter);
	const events =
		group === undefined
			? next.events
			: next.events.filter((e) => group.thingIds.includes(e.thingId));
	const granularity = next.granularity;
	const buckets = bucketEvents(events, granularity, tz);
	const rows: DayRow[] =
		granularity === "day" ? withGaps(buckets) : buckets.map((b) => ({ gap: 0, bucket: b }));
	const things = next.things;
	next.buckets = rows.map((r) => {
		const b = r.bucket;
		if (b === null) return ctx.make("Bucket", { gap: r.gap });
		return ctx.make("Bucket", {
			label: formatBucketLabel(b.start, granularity, now, tz),
			start: b.start,
			end: b.end,
			total: b.total,
			chips: b.chips.map((c) => {
				const thing = things.find((x) => x.id === c.thingId);
				const title = thing === undefined ? "Deleted thing" : thing.title;
				return {
					thingId: c.thingId,
					emoji: thing === undefined ? "❔" : thing.emoji,
					aria: `${title}, ${plural(c.count, "time")}`,
					tip: `${title} · ${c.count}`,
					mark: countMark(c.count),
				};
			}),
		});
	});
	if (next.listContext !== null) refreshList(next);
}
function entryLine(
	e: Readonly<EventRecord>,
	tz: number,
	mixed: boolean,
	thing: Readonly<Thing> | undefined,
): EntryRow {
	const values = e.measurements.map((m) => {
		const measurement = findMeasurement(m.measurementId);
		return measurement === undefined ? "" : ` · ${formatMeasurement(measurement, m.value, "")}`;
	});
	return {
		id: e.id,
		head: mixed ? (thing === undefined ? "❔ Deleted thing" : `${thing.emoji} ${thing.title}`) : "",
		line: `${formatDate(e.actualAt, tz, true, e.actualAt)} · ${formatTime(e.actualAt, tz)}${values.join("")}`,
		notes: e.notes,
		recorded:
			Math.abs(e.recordedAt - e.actualAt) > 60000 ? `recorded ${formatTime(e.recordedAt, tz)}` : "",
	};
}
function refreshList(next: TrackerApp): void {
	const lc = next.listContext;
	const panel = next.panel;
	if (lc === null || panel === null || nameOf(panel) !== "EntryList") {
		next.listContext = null;
		return;
	}
	const filter = next.groupFilter;
	const group = next.groups.find((g) => g.id === filter);
	const all = next.events
		.filter((e) =>
			lc.thingId === ""
				? group === undefined || group.thingIds.includes(e.thingId)
				: e.thingId === lc.thingId && e.actualAt >= lc.start && e.actualAt < lc.end,
		)
		.sort((a, b) => b.actualAt - a.actualAt);
	const shown = lc.thingId === "" ? all.slice(0, next.shownEntries) : all;
	const mixed = lc.thingId === "";
	const tz = next.tz;
	const things = next.things;
	const rows = shown.map((e) =>
		entryLine(
			e,
			tz,
			mixed,
			things.find((x) => x.id === e.thingId),
		),
	);
	const subtitle: string | null = mixed ? `${shown.length} of ${all.length}, newest first` : null;
	const r = tutuca.applyNamed(panel, "showRows", [rows, all.length - shown.length, subtitle]);
	if (r.ok !== undefined) next.panel = r.ok;
}
/** Shows a toast, gone after a while unless another replaces it first. */
function toast(
	next: TrackerApp,
	ctx: Readonly<MakeCtx>,
	title: string,
	text: string,
	eventId: string,
	kind: "info" | "logged" | "error",
): void {
	next.toastSeq += 1;
	next.toast = { id: next.toastSeq, title, text, eventId, kind };
	ctx.ask("wait", [4000, next.toastSeq]);
}
function newId(ctx: Readonly<MakeCtx>, prefix: string): string {
	return `${prefix}-${ctx.uuid()}`;
}
function openImport(next: TrackerApp, ctx: Readonly<MakeCtx>, title: string, text: string): void {
	const parsed = parseEnvelope(text);
	if (parsed.error !== "") {
		toast(next, ctx, "Couldn't read that file", parsed.error, "", "error");
		return;
	}
	const bundleTitle = get(get(parsed.envelope, "bundle"), "title");
	next.importSource = text;
	next.importTitle =
		title !== ""
			? title
			: get(parsed.envelope, "format") === BACKUP
				? "Restore backup"
				: textOf(bundleTitle, "Import tags");
	next.overwrite = false;
	next.showPreview = true;
}
/** measure.js's preferredUnit: the thing's unit, else the measurement's default. */
function preferredUnit(m: Readonly<Measurement>, thingUnit: string): Readonly<Unit> {
	return findUnit(m.units, thingUnit) ?? findUnit(m.units, m.defaultUnit) ?? firstUnit(m);
}
/** prompt.js's makePrompt: the prompt of measurement m at base, in the thing's unit. */
function makePrompt(
	ctx: Readonly<MakeCtx>,
	m: Readonly<Measurement>,
	thingUnit: string,
	base: number,
	history: number[],
	blank: boolean,
): Prompt {
	const u = preferredUnit(m, thingUnit);
	return ctx.make("Prompt", {
		measurementId: m.id,
		unitId: u.id,
		base,
		text: blank && base === 0 ? "" : textIn(base, u),
		history,
	});
}
/** The event editor on entry id. */
function openEntry(next: TrackerApp, ctx: Readonly<MakeCtx>, id: string): void {
	const e = next.events.find((x) => x.id === id);
	if (e === undefined) return;
	const thing = next.things.find((x) => x.id === e.thingId);
	const ids: string[] = [];
	const none: string[] = [];
	const refs = thing === undefined ? none : thing.measurements.map((r) => r.measurementId);
	for (const mid of refs.concat(e.measurements.map((m) => m.measurementId)))
		if (!ids.includes(mid)) ids.push(mid);
	const events = next.events;
	const values = ids.flatMap((mid) => {
		const m = findMeasurement(mid);
		const skip: Prompt[] = [];
		if (m === undefined) return skip;
		const found = e.measurements.find((x) => x.measurementId === mid);
		const base = found === undefined ? 0 : found.value;
		const ref =
			thing === undefined ? undefined : thing.measurements.find((r) => r.measurementId === mid);
		const unit = ref === undefined ? "" : ref.unit;
		return [makePrompt(ctx, m, unit, base, measurementHistory(events, e.thingId, mid), true)];
	});
	next.listContext = null;
	next.panel = ctx.make("EventEditor", {
		mode: "edit",
		eventId: e.id,
		thingId: e.thingId,
		heading: thing === undefined ? "Entry" : `${thing.emoji} ${thing.title}`,
		subtitle: `Recorded ${formatRelative(e.recordedAt, next.now, next.tz)}`,
		recordedAt: e.recordedAt,
		when: toDatetimeLocal(e.actualAt, next.tz),
		tz: next.tz,
		notes: e.notes,
		values,
	});
}
function openTagEditor(next: TrackerApp, ctx: Readonly<MakeCtx>, tag: Readonly<Tag | null>): void {
	const members = next.things
		.slice()
		.sort((a, b) => compareTitles(a.title, b.title))
		.map((thing) => ({
			id: thing.id,
			emoji: thing.emoji,
			title: thing.title,
			checked: tag === null ? false : tag.thingIds.includes(thing.id),
		}));
	next.panel = ctx.make("TagEditor", {
		mode: tag === null ? "create" : "edit",
		tagId: tag === null ? "" : tag.id,
		emoji: tag === null ? "" : tag.emoji,
		title: tag === null ? "" : tag.title,
		members,
	});
}
function logEvent(
	next: TrackerApp,
	ctx: Readonly<MakeCtx>,
	thing: Readonly<Thing>,
	measurements: Readonly<MeasureValue[]>,
): void {
	const id = newId(ctx, "event");
	const now = next.now;
	const tz = next.tz;
	next.events.push({
		id,
		thingId: thing.id,
		recordedAt: now,
		actualAt: now,
		measurements: measurements.map((m) => ({ measurementId: m.measurementId, value: m.value })),
		notes: "",
	});
	const text =
		measurements.length === 0
			? `Logged at ${formatTime(now, tz)}`
			: `${measurements
					.map((v) => {
						const m = findMeasurement(v.measurementId);
						return m === undefined ? "" : formatMeasurement(m, v.value, "");
					})
					.join(" · ")} at ${formatTime(now, tz)}`;
	toast(next, ctx, `${thing.emoji} ${thing.title}`, text, id, "logged");
	refresh(next, ctx);
}
/** The import a pasted or read text would make, or null when it doesn't read as one. */
function planOf(app: Readonly<TrackerApp>): Plan | null {
	const parsed = parseEnvelope(app.importSource);
	if (parsed.error !== "") return null;
	return planImport(parsed.envelope, snapshotOf(app), app.importMode, app.overwrite);
}
function errorMessage(error: unknown): string {
	return textOf(orElse(get(error, "message"), error), "undefined");
}
function compareTitles(a: string, b: string): number {
	return compareText(a, b);
}

// -- views (views.js) ------------------------------------------------------------------------

function trackView(): unknown {
	return when(
		field("isTrack"),
		div(
			{},
			when(
				field("hasThings"),
				div(
					{},
					div(
						{ class: `${STICKY} flex items-center gap-2` },
						div(
							{ class: "relative flex-1" },
							span({ class: `absolute top-1/2 left-2.5 -translate-y-1/2 text-sm ${MUTED}` }, "⌕"),
							input({
								type: "search",
								class: "input input-sm w-full pl-8",
								placeholder: "Search things…",
								"aria-label": "Search things",
								value: field("query"),
								"on:input": send("setQuery", targetValue()),
							}),
						),
						button(
							{
								class: `${ICON_TOGGLE} border-base-300 ${MUTED}`,
								"aria-label": field("collapseLabel"),
								title: field("collapseLabel"),
								"on:click": send("toggleAllSections"),
							},
							field("collapseIcon"),
						),
						button(
							{
								class: field("compactClass"),
								"aria-label": field("compactLabel"),
								title: field("compactLabel"),
								"aria-pressed": when(field("compact"), "true", "false"),
								"on:click": send("toggleCompact"),
							},
							"▦",
						),
					),
					when(
						field("backupDue"),
						div(
							{ class: BANNER },
							p({ class: "font-medium" }, field("backupTitle")),
							p({ class: `mt-0.5 ${MUTED}` }, field("backupText")),
							div(
								{ class: "mt-1 flex gap-3" },
								button({ class: LINK, "on:click": send("backupNow") }, "Back up now"),
								button({ class: LINK, "on:click": send("backupLater") }, "Later"),
							),
						),
						"",
					),
					when(
						field("noMatches"),
						div(
							{ class: "space-y-3 px-4 py-10 text-center" },
							p({ class: `text-sm ${MUTED}` }, field("noMatchText")),
							button(
								{ class: "btn btn-primary btn-sm", "on:click": send("newThingFromQuery") },
								field("createText"),
							),
						),
						div({ class: "pb-4" }, pushView(field("gridView"), renderEach(field("sections")))),
					),
				),
				div(
					{ class: "flex flex-col items-center gap-6 px-6 py-16 text-center" },
					div({ class: "text-5xl" }, "⚡"),
					div(
						{ class: "space-y-1.5" },
						h1({ class: "text-lg font-semibold" }, "Nothing to track yet"),
						p(
							{ class: `max-w-xs text-sm ${MUTED}` },
							"Start from a ready-made bundle, or add your own thing. Either way, one tap logs it.",
						),
					),
					div(
						{ class: "flex w-full max-w-xs flex-col gap-2" },
						button(
							{ class: "btn btn-primary", "on:click": send("browseBundles") },
							"Browse bundles",
						),
						button(
							{ class: "btn btn-outline", "on:click": send("newThing", "") },
							"Create a thing",
						),
					),
				),
			),
		),
		"",
	);
}
function insightsView(): unknown {
	return when(
		field("isInsights"),
		div(
			{},
			div(
				{ class: `${STICKY} space-y-2` },
				div(
					{ class: "flex items-center gap-2" },
					div(
						{ class: `${SEG} flex-1`, role: "group", "aria-label": "Granularity" },
						each(
							field("granularityButtons"),
							button(
								{
									class: field("cls"),
									value: field("value"),
									"on:click": send("setGranularity", targetValue()),
								},
								field("text"),
							),
						),
					),
					button(
						{
							class: `size-9 rounded-md border border-base-300 ${MUTED}`,
							"aria-label": "All entries",
							title: "All entries",
							"on:click": send("openAllEntries"),
						},
						"☰",
					),
				),
				when(
					field("hasUsedGroups"),
					div(
						{ class: "-mx-1 flex gap-1.5 overflow-x-auto px-1" },
						button({ class: field("allChipClass"), "on:click": send("clearGroupFilter") }, "All"),
						each(
							field("groups"),
							button(
								{ class: lookupBind("chip"), "on:click": send("setGroupFilter", sourceKey()) },
								field("title"),
							),
							"usedGroups",
						),
					),
					"",
				),
			),
			when(
				field("noEvents"),
				div(
					{ class: "flex flex-col items-center gap-3 px-6 py-16 text-center" },
					div({ class: "text-4xl" }, "🗓️"),
					p(
						{ class: `text-sm ${MUTED}` },
						"Nothing logged yet. Entries show up here grouped by day, week or month.",
					),
				),
				div(renderEach(field("buckets"))),
			),
		),
		"",
	);
}
function searchBox(placeholder: string): unknown {
	return input({
		type: "search",
		class: "input input-sm mb-3 w-full",
		placeholder,
		"aria-label": placeholder,
		value: field("manageQuery"),
		"on:input": send("setManageQuery", targetValue()),
	});
}
function manageView(): unknown {
	return when(
		field("isManage"),
		div(
			{},
			div(
				{ class: STICKY },
				div(
					{ class: SEG, role: "tablist" },
					each(
						field("manageTabs"),
						button(
							{
								class: field("cls"),
								role: "tab",
								value: field("id"),
								"on:click": send("setManageTab", targetValue()),
							},
							field("text"),
						),
					),
				),
			),
			when(
				field("isThingsTab"),
				div(
					{ class: "p-4" },
					button(
						{ class: "btn btn-primary mb-3 w-full", "on:click": send("newThing", "") },
						"＋ New thing",
					),
					when(
						field("thingsEmpty"),
						p({ class: `text-sm ${MUTED}` }, "No things yet. Add one, or load a bundle."),
						div(
							searchBox("Search things…"),
							ul(
								{ class: "divide-y divide-base-300/60" },
								renderEach(field("things"), "manageThings"),
							),
						),
					),
				),
				"",
			),
			when(
				field("isGroupsTab"),
				div(
					{ class: "p-4" },
					button(
						{ class: "btn btn-primary mb-3 w-full", "on:click": send("newTag") },
						"＋ New tag",
					),
					searchBox("Search tags…"),
					p(
						{ class: `mb-3 text-xs ${MUTED}` },
						"Tags are yours alone — they organise your things and are what you share. Someone importing your tags can file the same things however they like.",
					),
					when(
						field("groupsEmpty"),
						p(
							{ class: `text-sm ${MUTED}` },
							"No tags yet. Things without tags still show up under “Ungrouped”.",
						),
						ul(
							{ class: "divide-y divide-base-300/60" },
							renderEach(field("groups"), "manageGroups"),
						),
					),
				),
				"",
			),
			when(
				field("isUnitsTab"),
				div(
					{ class: "p-4" },
					p(
						{ class: `mb-3 text-xs ${MUTED}` },
						"Quantities a thing can record. Metric and imperial units sit inside the same measurement, so values are stored once and everyone reads them in whichever unit they think in.",
					),
					searchBox("Search measurements…"),
					ul(
						{ class: "divide-y divide-base-300/60" },
						each(
							field("unitRows"),
							li(
								{ class: "py-2.5" },
								div(
									{ class: "flex items-center gap-3" },
									span({ class: "emoji text-xl" }, field("emoji")),
									span({ class: "flex-1 text-sm font-medium" }, field("name")),
									span({ class: `text-xs ${MUTED}` }, field("usage")),
								),
								div({ class: `pl-8 text-xs ${MUTED}` }, field("units")),
							),
						),
					),
				),
				"",
			),
			when(
				field("isBundlesTab"),
				div(
					{ class: "p-4" },
					p(
						{ class: `mb-3 text-xs ${MUTED}` },
						"Ready-made sets of things to track. Everyone who loads a bundle gets the same identifiers, so data recorded against it can be compared later.",
					),
					searchBox("Search bundles…"),
					div(
						{ class: "flex flex-col gap-2" },
						each(
							field("bundleCards"),
							div(
								{
									class:
										"flex items-start gap-3 rounded-xl border border-base-300/60 bg-base-100 p-3",
								},
								span({ class: "emoji text-2xl" }, field("emoji")),
								div(
									{ class: "min-w-0 flex-1" },
									h3(
										{ class: "flex items-baseline gap-2 truncate text-sm font-medium" },
										field("title"),
										when(field("added"), span({ class: `text-[0.6875rem] ${MUTED}` }, "added"), ""),
									),
									p({ class: `text-xs ${MUTED}` }, field("description")),
									p({ class: "text-[0.6875rem] opacity-50" }, field("counts")),
								),
								button(
									{
										class: field("cls"),
										value: field("id"),
										"on:click": send("addBundle", targetValue()),
									},
									field("action"),
								),
							),
						),
					),
				),
				"",
			),
			when(field("isDataTab"), dataView(), ""),
		),
		"",
	);
}
function heading(text: string): unknown {
	return h2({ class: "text-sm font-medium" }, text);
}
const HR = div({ class: "h-px w-full bg-base-300" });
function dataView(): unknown {
	return div(
		{ class: "space-y-5 p-4" },
		section(
			{ class: "space-y-1" },
			heading("On this device"),
			p({ class: "text-sm" }, field("countsText")),
			p(
				{ class: `text-xs ${MUTED}` },
				"Everything lives in this browser. No account, no server — which also means a backup is the only copy that survives clearing site data.",
			),
		),
		HR,
		section(
			{ class: "space-y-2" },
			heading("Backup"),
			p(
				{ class: `text-xs ${MUTED}` },
				"A single JSON file with every thing, tag and entry — for safekeeping or for analysing elsewhere.",
			),
			button(
				{ class: "btn btn-primary w-full", "on:click": send("exportAll") },
				"⤓ Export everything",
			),
			p({ class: `text-xs ${MUTED}` }, field("backupStatus")),
			div(
				{ class: "flex flex-wrap items-center gap-1.5" },
				span({ class: `text-xs ${MUTED}` }, "Remind me every"),
				each(
					field("intervalChips"),
					button(
						{
							class: field("cls"),
							value: field("value"),
							"on:click": send("setInterval", targetValue()),
						},
						field("text"),
					),
				),
			),
		),
		HR,
		section(
			{ class: "space-y-2" },
			heading("Restore or import"),
			p(
				{ class: `text-xs ${MUTED}` },
				"Open a backup or a shared tag pack. You'll see exactly what changes before anything is written.",
			),
			div(
				{ class: "flex gap-2" },
				each(
					field("modeButtons"),
					button(
						{
							class: field("cls"),
							value: field("value"),
							"on:click": send("setImportMode", targetValue()),
						},
						field("text"),
					),
				),
			),
			p({ class: `text-xs ${MUTED}` }, field("modeText")),
			label(
				{ class: "btn btn-outline w-full" },
				"⤒ Choose a file",
				input({
					type: "file",
					accept: "application/json,.json",
					class: "hidden",
					"on:change": send("chooseFile", targetFiles()),
				}),
			),
			textarea({
				class: "textarea w-full font-mono text-xs",
				rows: "3",
				placeholder: "…or paste a backup or tag pack",
				"aria-label": "Paste a file",
				value: field("importText"),
				"on:input": send("setImportText", targetValue()),
			}),
			button(
				{ class: "btn btn-outline btn-sm w-full", "on:click": send("previewImport") },
				"Preview import",
			),
		),
	);
}
function importDialog(): unknown {
	return div(
		{ class: "absolute inset-0 z-50 flex items-center justify-center bg-black/50 p-4" },
		div(
			{
				class:
					"grid w-full max-w-md gap-4 rounded-lg border border-base-300 bg-base-100 p-6 shadow-lg",
				role: "dialog",
				"aria-label": "Import preview",
			},
			div(
				{ class: "flex flex-col gap-2" },
				h2({ class: "text-lg leading-none font-semibold" }, field("importTitle")),
				p({ class: `text-sm ${MUTED}` }, field("previewDescription")),
			),
			ul(
				{ class: "space-y-1 text-sm" },
				each(field("previewLines"), li({}, "· ", lookupBind("value"))),
			),
			ul(
				{ class: `space-y-1 text-xs ${MUTED}` },
				each(field("previewWarnings"), li({}, "⚠ ", lookupBind("value"))),
			),
			when(
				field("previewCanOverwrite"),
				label(
					{ class: "flex items-start gap-2 text-sm" },
					input({
						type: "checkbox",
						class: "checkbox checkbox-sm",
						checked: field("overwrite"),
						"on:change": send("setOverwrite", targetValue()),
					}),
					span(
						{},
						"Update details of things I already have",
						span(
							{ class: `block text-xs ${MUTED}` },
							"Names, emoji and what gets recorded — so ticking this is how an updated bundle adds a measurement to a thing you already have. Off by default: your own edits win. Ids never change either way, so entries you've already recorded stay attached.",
						),
					),
				),
				"",
			),
			div(
				{ class: "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end" },
				button({ class: "btn btn-outline btn-sm", "on:click": send("cancelImport") }, "Cancel"),
				button(
					{
						class: field("confirmImportClass"),
						disabled: field("previewNoop"),
						"on:click": send("confirmImport"),
					},
					field("confirmImportLabel"),
				),
			),
		),
	);
}

// -- the app ---------------------------------------------------------------------------------

export type EntryRow = { id: string; head: string; line: string; notes: string; recorded: string };
export type Toast = {
	id: number;
	title: string;
	text: string;
	eventId: string;
	kind: "info" | "logged" | "error";
};
export type BackupState = {
	/** 0 when never. */
	lastAt: number;
	intervalDays: Interval;
	dismissedAt: number;
	rangeText: string;
};
export type ListContext = { thingId: string; start: number; end: number };
export type TabButton = { id: string; icon: string; text: string; cls: string; current: string };
export type Choice = { value: string; text: string; cls: string };
export type ManageButton = { id: string; text: string; cls: string };
export type UnitRow = { emoji: string; name: string; usage: string; units: string };
export type BundleCard = {
	id: string;
	emoji: string;
	title: string;
	description: string;
	counts: string;
	added: boolean;
	action: string;
	cls: string;
};
export type SavedThing = {
	id: string;
	emoji: string;
	title: string;
	description: string;
	measurements: MeasureRef[];
};
export type SavedTag = { id: string; title: string; emoji: string; thingIds: string[] };
export type SavedEntry = {
	mode: "create" | "edit";
	id: string;
	thingId: string;
	recordedAt: number;
	actualAt: number;
	notes: string;
	measurements: MeasureValue[];
};

export type TrackerApp = {
	now: number;
	tz: number;
	tab: TabId;
	things: Thing[];
	groups: Tag[];
	events: EventRecord[];
	order: string[];
	collapsed: string[];
	query: string;
	compact: boolean;
	sections: Section[];
	granularity: "day" | "week" | "month";
	groupFilter: string;
	buckets: Bucket[];
	shownEntries: number;
	listContext: ListContext | null;
	manageTab: ManageTab;
	manageQuery: string;
	panel: MeasurementWizard | EventEditor | ThingEditor | TagEditor | EntryList | null;
	toast: Toast | null;
	toastSeq: number;
	hintShown: boolean;
	backup: BackupState;
	importMode: "merge" | "replace";
	importText: string;
	importSource: string;
	importTitle: string;
	showPreview: boolean;
	overwrite: boolean;
	readonly summary: string;
	readonly isTrack: boolean;
	readonly isInsights: boolean;
	readonly isManage: boolean;
	readonly tabButtons: TabButton[];
	readonly hasPanel: boolean;
	readonly hasThings: boolean;
	readonly searching: boolean;
	readonly noMatches: boolean;
	readonly noMatchText: string;
	readonly createText: string;
	readonly anyOpen: boolean;
	readonly collapseLabel: string;
	readonly collapseIcon: string;
	readonly compactClass: string;
	readonly compactLabel: string;
	readonly gridView: string;
	readonly backupDue: boolean;
	readonly backupTitle: string;
	readonly backupText: string;
	readonly hasToast: boolean;
	readonly toastCanEdit: boolean;
	readonly toastTitle: string;
	readonly toastText: string;
	readonly toastClass: string;
	readonly granularityButtons: Choice[];
	readonly hasUsedGroups: boolean;
	readonly allChipClass: string;
	readonly noEvents: boolean;
	readonly manageTabs: ManageButton[];
	readonly isThingsTab: boolean;
	readonly isGroupsTab: boolean;
	readonly isUnitsTab: boolean;
	readonly isBundlesTab: boolean;
	readonly isDataTab: boolean;
	readonly manageNoMatch: string;
	readonly thingsEmpty: boolean;
	readonly groupsEmpty: boolean;
	readonly unitRows: UnitRow[];
	readonly bundleCards: BundleCard[];
	readonly countsText: string;
	readonly backupStatus: string;
	readonly intervalChips: Choice[];
	readonly modeButtons: Choice[];
	readonly modeText: string;
	readonly previewLines: string[];
	readonly previewWarnings: string[];
	readonly previewDescription: string;
	readonly previewNoop: boolean;
	readonly previewCanOverwrite: boolean;
	readonly confirmImportLabel: string;
	readonly confirmImportClass: string;
};
export interface TrackerAppAsks {
	now(): number;
	wait(ms: number, id: number): number;
	saveFile(name: string, text: string, type: string, kind: string): string;
	readText(file: FileRef): string;
}

export const TrackerApp = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Thing tracker",
			icon: "📈",
			description: "Things you log with a tap, and how often they happen.",
		},
		"https://tutuca.dev/meta/classes": {
			classes:
				"flex h-full w-full flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium text-base-content/60 flex size-9 shrink-0 items-center justify-center rounded-md border border-transparent bg-primary text-primary-content flex size-9 shrink-0 items-center justify-center rounded-md border border-base-300 text-base-content/60 flex items-start gap-3 rounded-lg border border-base-300 bg-base-100 p-3 text-sm shadow-lg flex items-start gap-3 rounded-lg border border-error/40 bg-base-100 p-3 text-sm shadow-lg flex-1 rounded-md px-3 py-1.5 bg-base-100 shadow-sm flex-1 rounded-md px-3 py-1.5 text-base-content/60 rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 border-transparent bg-primary text-primary-content rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 border-base-300 text-base-content/60 flex-1 rounded-md px-1.5 py-1.5 text-xs sm:text-sm bg-base-100 shadow-sm flex-1 rounded-md px-1.5 py-1.5 text-xs sm:text-sm text-base-content/60 btn btn-outline btn-sm btn btn-primary btn-sm flex-1 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-content flex-1 rounded-md border border-base-300 px-3 py-1.5 text-sm font-medium btn btn-error btn-sm btn btn-primary btn-sm",
		},
		"https://tutuca.dev/meta/agent": {
			prompt:
				"A tracker of things a person logs as they happen (habits, moods, drinks): each thing has an id, an emoji and a title, and some take measurements (an amount, a rating) when logged. Entries are when a thing was logged. Log a thing that takes no measurements with log_thing, one that takes them with log_measured (each measurement by the id the summary lists).",
			tools: [
				{
					name: "log_thing",
					kind: "message",
					target: "logThing",
					description: "Log a thing now, by its id.",
					params: ["thing"],
					result: null,
				},
				{
					name: "log_measured",
					kind: "message",
					target: "commitLog",
					description: "Log a thing now with its measurements: [{ measurementId, value }].",
					params: ["thing", "measurements"],
					result: null,
				},
				{
					name: "delete_entry",
					kind: "message",
					target: "deleteEntry",
					description: "Delete a logged entry, by its id.",
					params: ["entry"],
					result: null,
				},
				{
					name: "open_tab",
					kind: "message",
					target: "setTab",
					description: "Show the track, insights or manage tab.",
					params: ["tab"],
					result: null,
				},
				{
					name: "search",
					kind: "message",
					target: "setQuery",
					description: "Filter the things by text ('' for all).",
					params: ["text"],
					result: null,
				},
			],
		},
	},
	defaults: {
		now: 0,
		tz: 0,
		tab: "track",
		things: [],
		groups: [],
		events: [],
		order: [],
		collapsed: [],
		query: "",
		compact: false,
		sections: [],
		granularity: "day",
		groupFilter: "",
		buckets: [],
		shownEntries: 200,
		listContext: null,
		manageTab: "things",
		manageQuery: "",
		panel: null,
		toast: null,
		toastSeq: 0,
		hintShown: false,
		backup: { lastAt: 0, intervalDays: 7, dismissedAt: 0, rangeText: "" },
		importMode: "merge",
		importText: "",
		importSource: "",
		importTitle: "",
		showPreview: false,
		overwrite: false,
	},
	constraints: {
		now: { int: true, min: 0 },
		tz: { int: true, min: -840, max: 840 },
		shownEntries: { int: true, min: 1 },
		toastSeq: { int: true, min: 0 },
	},
	sync: {
		query: "none",
		manageQuery: "none",
		importText: "none",
		importSource: "none",
		importTitle: "none",
		showPreview: "none",
		overwrite: "none",
	},
	invariants: {
		statsMatchEvents() {
			const usage = usageOf(this.events);
			return this.things.every((thing) => {
				const u = usage[thing.id];
				return thing.total === (u === undefined ? 0 : u.total);
			});
		},
		eventsKnowTheirThing() {
			const ids = this.things.map((thing) => thing.id);
			return this.events.every((e) => ids.includes(e.thingId));
		},
		uniqueIds() {
			const ids = this.things
				.map((x) => x.id)
				.concat(this.groups.map((x) => x.id))
				.concat(this.events.map((x) => x.id));
			return ids.every((id, i) => ids.indexOf(id) === i);
		},
	},
	provides: { things: "things" },
	queries: {
		/** The things by id, what each measures and how often it was logged, and the last entries. */
		get summary(): string {
			const things = this.things.map((x) => {
				const measures = x.measurements.map((m) => m.measurementId).join(", ");
				return `${x.id} ${x.emoji} ${x.title}: ${x.total} logged, last ${x.lastText}${measures === "" ? "" : `; measures ${measures}`}`;
			});
			const tz = this.tz;
			const tabName: string = this.tab;
			const recent = this.events
				.slice()
				.sort((a, b) => b.actualAt - a.actualAt)
				.slice(0, 8)
				.map((e) => `${e.id} ${e.thingId} at ${formatTime(e.actualAt, tz)}`);
			return [
				`Tab: ${tabName}.`,
				`Things:\n${things.length === 0 ? "none" : things.join("\n")}`,
				`Last entries:\n${recent.length === 0 ? "none" : recent.join("\n")}`,
			].join("\n");
		},
		get isTrack(): boolean {
			return this.tab === "track";
		},
		get isInsights(): boolean {
			return this.tab === "insights";
		},
		get isManage(): boolean {
			return this.tab === "manage";
		},
		get tabButtons(): TabButton[] {
			const tab = this.tab;
			return TABS.map((t) => ({
				id: t.id,
				icon: t.icon,
				text: t.text,
				cls: `${TAB_BUTTON} ${t.id === tab ? "" : MUTED}`,
				current: t.id === tab ? "page" : "false",
			}));
		},
		get hasPanel(): boolean {
			return this.panel !== null;
		},
		get hasThings(): boolean {
			return this.things.some((thing) => !thing.archived);
		},
		get searching(): boolean {
			return this.query.trim() !== "";
		},
		get noMatches(): boolean {
			return this.hasThings && this.sections.length === 0;
		},
		get noMatchText(): string {
			return `Nothing matches “${this.query.trim()}”.`;
		},
		get createText(): string {
			return `Create “${this.query.trim()}”`;
		},
		get anyOpen(): boolean {
			return this.sections.some((s) => s.isOpen);
		},
		get collapseLabel(): string {
			return this.anyOpen ? "Collapse all sections" : "Expand all sections";
		},
		get collapseIcon(): string {
			return this.anyOpen ? "⇡" : "⇣";
		},
		get compactClass(): string {
			return this.compact ? COMPACT_ON : COMPACT_OFF;
		},
		get compactLabel(): string {
			return this.compact ? "Show labels" : "Hide labels";
		},
		get gridView(): string {
			return this.compact ? "compact" : "main";
		},
		get backupDue(): boolean {
			const b = this.backup;
			if (b.intervalDays === 0) return false;
			const interval = b.intervalDays * DAY;
			if (b.dismissedAt > 0 && this.now - b.dismissedAt < interval) return false;
			return b.lastAt === 0 || this.now - b.lastAt >= interval;
		},
		get backupTitle(): string {
			return this.backup.lastAt === 0 ? "You haven't backed up yet" : "Time for a backup";
		},
		get backupText(): string {
			return this.backup.lastAt === 0
				? "Everything you've logged lives only in this browser. One file keeps it safe."
				: `Your last backup was ${daysAgo(this.backup.lastAt, this.now)}.`;
		},
		get hasToast(): boolean {
			return this.toast !== null;
		},
		get toastCanEdit(): boolean {
			return this.toast !== null && this.toast.kind === "logged";
		},
		get toastTitle(): string {
			return this.toast === null ? "" : this.toast.title;
		},
		get toastText(): string {
			return this.toast === null ? "" : this.toast.text;
		},
		get toastClass(): string {
			return this.toast !== null && this.toast.kind === "error" ? TOAST_ERROR : TOAST_INFO;
		},
		get granularityButtons(): Choice[] {
			const granularity = this.granularity;
			const all: string[] = ["day", "week", "month"];
			return all.map((g) => ({
				value: g,
				text: g.slice(0, 1).toUpperCase() + g.slice(1),
				cls: g === granularity ? GRANULARITY_ON : GRANULARITY_OFF,
			}));
		},
		get hasUsedGroups(): boolean {
			const ids = this.things.map((thing) => thing.id);
			return this.groups.some((g) => g.thingIds.some((id) => ids.includes(id)));
		},
		get allChipClass(): string {
			return pick(this.groupFilter === "");
		},
		get noEvents(): boolean {
			return this.buckets.length === 0;
		},
		get manageTabs(): ManageButton[] {
			const tab = this.manageTab;
			return MANAGE_TABS.map((t) => ({ id: t.id, text: t.text, cls: seg(t.id === tab) }));
		},
		get isThingsTab(): boolean {
			return this.manageTab === "things";
		},
		get isGroupsTab(): boolean {
			return this.manageTab === "groups";
		},
		get isUnitsTab(): boolean {
			return this.manageTab === "units";
		},
		get isBundlesTab(): boolean {
			return this.manageTab === "bundles";
		},
		get isDataTab(): boolean {
			return this.manageTab === "data";
		},
		get manageNoMatch(): string {
			return `Nothing matches “${this.manageQuery.trim()}”.`;
		},
		get thingsEmpty(): boolean {
			return this.things.length === 0;
		},
		get groupsEmpty(): boolean {
			return this.groups.length === 0;
		},
		get unitRows(): UnitRow[] {
			const query = this.manageQuery;
			const things = this.things;
			return MEASUREMENTS.filter((m) =>
				matchesQuery([m.name, m.emoji].concat(m.units.flatMap((u) => [u.label, u.symbol])), query),
			)
				.sort((a, b) => compareTitles(a.name, b.name))
				.map((m) => {
					const n = things.filter((thing) =>
						thing.measurements.some((r) => r.measurementId === m.id),
					).length;
					return {
						emoji: m.emoji,
						name: m.name,
						usage: n === 0 ? "unused" : plural(n, "thing"),
						units: m.units
							.map((u) => (u.symbol.trim() !== "" ? u.symbol.trim() : u.label))
							.join(" · "),
					};
				});
		},
		get bundleCards(): BundleCard[] {
			const query = this.manageQuery;
			const things = this.things;
			return BUNDLES.filter((b) => matchesQuery([b.title, b.description, b.emoji], query)).map(
				(b) => {
					const added = things.some((thing) => thing.bundleId === b.id);
					return {
						id: b.id,
						emoji: b.emoji,
						title: b.title,
						description: b.description,
						counts: `${b.thingCount} things · ${plural(b.groupCount, "tag")}`,
						added,
						action: added ? "Re-check" : "Add",
						cls: added ? BUNDLE_ADDED : BUNDLE_ADD,
					};
				},
			);
		},
		get countsText(): string {
			return `${this.things.length} things · ${this.groups.length} tags · ${this.events.length} entries`;
		},
		get backupStatus(): string {
			const b = this.backup;
			if (b.lastAt === 0) return "No backup made yet.";
			return `Last backup ${daysAgo(b.lastAt, this.now)}${b.rangeText !== "" ? `, covering ${b.rangeText}` : ""}.`;
		},
		get intervalChips(): Choice[] {
			const days = this.backup.intervalDays;
			return INTERVALS.map((i) => ({
				value: String(i.days),
				text: i.text,
				cls: pick(i.days === days),
			}));
		},
		get modeButtons(): Choice[] {
			const mode = this.importMode;
			const all: string[] = ["merge", "replace"];
			return all.map((m) => ({
				value: m,
				text: m === "merge" ? "Merge" : "Replace",
				cls: m === mode ? MODE_ON : MODE_OFF,
			}));
		},
		get modeText(): string {
			return this.importMode === "merge"
				? "Keeps what's here and adds what's missing. Entries are never duplicated."
				: "Deletes everything on this device first. Only applies to full backups.";
		},
		get previewLines(): string[] {
			const plan = planOf(this);
			return plan === null ? [] : plan.lines;
		},
		get previewWarnings(): string[] {
			const plan = planOf(this);
			return plan === null ? [] : plan.warnings;
		},
		get previewDescription(): string {
			const plan = planOf(this);
			if (plan === null) return "";
			return plan.isNoop
				? "You already have every thing in this file."
				: "Here's what will change on this device.";
		},
		get previewNoop(): boolean {
			const plan = planOf(this);
			return plan === null ? true : plan.isNoop;
		},
		get previewCanOverwrite(): boolean {
			const plan = planOf(this);
			return plan === null ? false : plan.canOverwrite;
		},
		get confirmImportLabel(): string {
			const plan = planOf(this);
			return plan !== null && plan.replace ? "Replace everything" : "Import";
		},
		get confirmImportClass(): string {
			const plan = planOf(this);
			return plan !== null && plan.replace ? CONFIRM_REPLACE : CONFIRM_IMPORT;
		},
	},
	loops: {
		usedGroups: {
			iter(items: Tag[]): [number, Tag][] {
				const ids = this.things.map((thing) => thing.id);
				const used: [number, Tag][] = [];
				items.forEach((g, i) => {
					if (g.thingIds.some((id) => ids.includes(id))) used.push([i, g]);
				});
				return used.sort((a, b) =>
					a[1].sortOrder !== b[1].sortOrder
						? a[1].sortOrder - b[1].sortOrder
						: compareTitles(a[1].title, b[1].title),
				);
			},
			enrich(key: number, value: Tag) {
				return { chip: pick(value.id === this.groupFilter) };
			},
		},
		manageThings: {
			view: "row",
			iter(items: Thing[]): [number, Thing][] {
				const out: [number, Thing][] = [];
				if (this.manageQuery.trim() !== "") {
					for (const i of filterThings(thingKeys(items), this.manageQuery)) {
						const thing = items[i];
						if (thing !== undefined) out.push([i, thing]);
					}
					return out;
				}
				items.forEach((thing, i) => {
					out.push([i, thing]);
				});
				return out.sort((a, b) => compareTitles(a[1].title, b[1].title));
			},
		},
		manageGroups: {
			view: "row",
			iter(items: Tag[]): [number, Tag][] {
				const query = this.manageQuery;
				const kept: [number, Tag][] = [];
				items.forEach((g, i) => {
					if (matchesQuery([g.title, g.description, g.emoji], query)) kept.push([i, g]);
				});
				return kept.sort((a, b) =>
					a[1].sortOrder !== b[1].sortOrder
						? a[1].sortOrder - b[1].sortOrder
						: compareTitles(a[1].title, b[1].title),
				);
			},
		},
	},
	view: div(
		{
			class:
				"relative mx-auto flex min-h-[40rem] w-full max-w-2xl flex-col overflow-hidden bg-base-100 text-base-content",
		},
		main(
			{ class: "min-h-0 flex-1 overflow-y-auto pb-20" },
			trackView(),
			insightsView(),
			manageView(),
		),
		nav(
			{
				class:
					"absolute inset-x-0 bottom-0 z-30 border-t border-base-300 bg-base-100/85 backdrop-blur-lg",
			},
			ul(
				{ class: "mx-auto flex h-16 max-w-2xl" },
				each(
					field("tabButtons"),
					li(
						{ class: "flex-1" },
						button(
							{
								class: field("cls"),
								"aria-current": field("current"),
								value: field("id"),
								"on:click": send("setTab", targetValue()),
							},
							span({ class: "text-lg leading-none" }, field("icon")),
							field("text"),
						),
					),
				),
			),
		),
		when(
			field("hasToast"),
			div(
				{ class: "absolute inset-x-0 bottom-20 z-30 flex justify-center px-4", role: "status" },
				div(
					{ class: field("toastClass") },
					div(
						{ class: "min-w-0 flex-1" },
						div({ class: "font-medium" }, field("toastTitle")),
						div(
							{ class: `text-xs ${MUTED}` },
							field("toastText"),
							when(
								field("toastCanEdit"),
								button({ class: `ml-1 ${LINK}`, "on:click": send("editToast") }, "Edit"),
								"",
							),
						),
					),
					when(
						field("toastCanEdit"),
						button({ class: "btn btn-xs", "on:click": send("undoToast") }, "Undo"),
						"",
					),
					button(
						{
							class: "btn btn-ghost btn-xs",
							"aria-label": "Dismiss",
							"on:click": send("dismissToast"),
						},
						"✕",
					),
				),
			),
			"",
		),
		when(field("showPreview"), importDialog(), ""),
		when(field("hasPanel"), render(field("panel")), ""),
	),
	on: {
		setTab: {
			run(next, [tab]: [string]) {
				const found = TABS.find((t) => t.id === tab);
				if (found !== undefined) next.tab = found.id;
			},
		},
		/** Time: the host asks for it, or sends it. */
		syncNow: {
			run(next, []: [], ctx) {
				ctx.ask("now", []);
			},
		},
		setNow: {
			constraints: { now: { int: true, min: 0 } },
			run(next, [now]: [number], ctx) {
				next.now = now;
				refresh(next, ctx);
			},
		},
		/** Re-sorts Track by use; the original does it when the app comes back to the front. */
		reorder: {
			run(next, []: [], ctx) {
				next.order = rankThings(
					thingKeys(this.things.filter((thing) => !thing.archived)),
					usageOf(this.events),
				);
				refresh(next, ctx);
			},
		},
		setQuery: {
			run(next, [query]: [string], ctx) {
				next.query = query;
				refresh(next, ctx);
			},
		},
		toggleCompact: {
			run(next, []: [], ctx) {
				next.compact = !this.compact;
				refresh(next, ctx);
			},
		},
		toggleSection: {
			run(next, [id]: [string], ctx) {
				ctx.stopNext();
				if (this.searching) return;
				next.collapsed = this.collapsed.includes(id)
					? this.collapsed.filter((c) => c !== id)
					: this.collapsed.concat([id]);
				refresh(next, ctx);
			},
		},
		/** Collapses all when any is open, else expands all; keeps ids not on screen. */
		toggleAllSections: {
			run(next, []: [], ctx) {
				ctx.stopNext();
				const ids = this.sections.map((s) => s.id);
				if (this.anyOpen) {
					const all = this.collapsed.concat(ids);
					next.collapsed = all.filter((id, i) => all.indexOf(id) === i);
				} else next.collapsed = this.collapsed.filter((id) => !ids.includes(id));
				refresh(next, ctx);
			},
		},
		logThing: {
			run(next, [id]: [string], ctx) {
				ctx.stopNext();
				const thing = this.things.find((x) => x.id === id);
				if (thing === undefined) return;
				const events = this.events;
				const prompts = thing.measurements.flatMap((ref) => {
					const m = findMeasurement(ref.measurementId);
					const skip: Prompt[] = [];
					if (m === undefined) return skip;
					const history = measurementHistory(events, thing.id, m.id);
					const u = preferredUnit(m, ref.unit);
					return [makePrompt(ctx, m, ref.unit, history[0] ?? u.factor, history, false)];
				});
				if (prompts.length === 0) logEvent(next, ctx, thing, []);
				else
					next.panel = ctx.make("MeasurementWizard", {
						thingId: thing.id,
						emoji: thing.emoji,
						title: thing.title,
						prompts,
					});
			},
		},
		commitLog: {
			run(next, [thingId, values]: [string, MeasureValue[]], ctx) {
				ctx.stopNext();
				const thing = this.things.find((x) => x.id === thingId);
				next.panel = null;
				if (thing !== undefined) logEvent(next, ctx, thing, values);
			},
		},
		/** Opens the editor on an unsaved entry for now, with last time's values. */
		backdateThing: {
			run(next, [id]: [string], ctx) {
				ctx.stopNext();
				const thing = this.things.find((x) => x.id === id);
				if (thing === undefined) return;
				const events = this.events;
				const values = thing.measurements.flatMap((ref) => {
					const m = findMeasurement(ref.measurementId);
					const skip: Prompt[] = [];
					if (m === undefined) return skip;
					const history = measurementHistory(events, thing.id, m.id);
					return [makePrompt(ctx, m, ref.unit, history[0] ?? 0, history, true)];
				});
				next.panel = ctx.make("EventEditor", {
					mode: "create",
					thingId: thing.id,
					heading: `${thing.emoji} ${thing.title}`,
					subtitle: "Set when this happened.",
					recordedAt: this.now,
					when: toDatetimeLocal(this.now, this.tz),
					tz: this.tz,
					values,
				});
			},
		},
		saveEntry: {
			run(next, [entry]: [SavedEntry], ctx) {
				ctx.stopNext();
				if (entry.mode === "create" && !this.things.some((x) => x.id === entry.thingId)) return;
				const notes = entry.notes.trim() !== "" ? entry.notes : "";
				if (entry.mode === "create")
					next.events.push({
						id: newId(ctx, "event"),
						thingId: entry.thingId,
						recordedAt: entry.recordedAt,
						actualAt: entry.actualAt,
						notes,
						measurements: entry.measurements,
					});
				else {
					const e = next.events.find((x) => x.id === entry.id);
					if (e !== undefined) {
						e.actualAt = entry.actualAt;
						e.notes = notes;
						e.measurements = entry.measurements.filter((m) => m.value > 0);
					}
				}
				next.panel = null;
				next.listContext = null;
				refresh(next, ctx);
			},
		},
		editEntry: {
			run(next, [id]: [string], ctx) {
				ctx.stopNext();
				openEntry(next, ctx, id);
			},
		},
		deleteEntry: {
			run(next, [id]: [string], ctx) {
				ctx.stopNext();
				next.events = next.events.filter((e) => e.id !== id);
				if (get(fieldsOf(this.panel), "eventId") === id) next.panel = null;
				refresh(next, ctx);
			},
		},
		closePanel: {
			run(next, []: [], ctx) {
				ctx.stopNext();
				next.panel = null;
				next.listContext = null;
			},
		},
		undoToast: {
			run(next, []: [], ctx) {
				const id = this.toast === null ? "" : this.toast.eventId;
				next.toast = null;
				if (id === "") return;
				next.events = next.events.filter((e) => e.id !== id);
				refresh(next, ctx);
			},
		},
		editToast: {
			run(next, []: [], ctx) {
				const id = this.toast === null ? "" : this.toast.eventId;
				next.toast = null;
				if (id !== "") openEntry(next, ctx, id);
			},
		},
		dismissToast: {
			run(next, []: []) {
				next.toast = null;
			},
		},
		setGranularity: {
			run(next, [granularity]: [string], ctx) {
				if (granularity === "day" || granularity === "week" || granularity === "month") {
					next.granularity = granularity;
					refresh(next, ctx);
				}
			},
		},
		setGroupFilter: {
			constraints: { i: { keyOf: "groups" } },
			run(next, [i]: [number], ctx) {
				const g = this.groups[i];
				if (g === undefined) return;
				next.groupFilter = g.id === this.groupFilter ? "" : g.id;
				refresh(next, ctx);
			},
		},
		clearGroupFilter: {
			run(next, []: [], ctx) {
				next.groupFilter = "";
				refresh(next, ctx);
			},
		},
		openChip: {
			run(next, [thingId, start, end, bucketLabel]: [string, number, number, string], ctx) {
				ctx.stopNext();
				const thing = this.things.find((x) => x.id === thingId);
				next.panel = ctx.make("EntryList", {
					heading: thing === undefined ? "❔ Deleted thing" : `${thing.emoji} ${thing.title}`,
					subtitle: bucketLabel,
				});
				next.listContext = { thingId, start, end };
				refresh(next, ctx);
			},
		},
		openAllEntries: {
			run(next, []: [], ctx) {
				next.shownEntries = 200;
				next.panel = ctx.make("EntryList", { heading: "All entries" });
				next.listContext = { thingId: "", start: 0, end: 0 };
				refresh(next, ctx);
			},
		},
		moreEntries: {
			run(next, []: [], ctx) {
				ctx.stopNext();
				next.shownEntries = this.shownEntries + 200;
				refresh(next, ctx);
			},
		},
		newThing: {
			run(next, [title]: [string], ctx) {
				next.panel = ctx.make("ThingEditor", { mode: "create", title, pickerOpen: true });
			},
		},
		newThingFromQuery: {
			run(next, []: [], ctx) {
				next.panel = ctx.make("ThingEditor", {
					mode: "create",
					title: this.query.trim(),
					pickerOpen: true,
				});
			},
		},
		editThing: {
			run(next, [id]: [string], ctx) {
				ctx.stopNext();
				const thing = this.things.find((x) => x.id === id);
				if (thing === undefined) return;
				// The same emoji as a thing sharing one of its tags.
				const peers = this.groups
					.filter((g) => g.thingIds.includes(thing.id))
					.flatMap((g) => g.thingIds);
				const other = this.things.find(
					(x) => x.id !== thing.id && x.emoji === thing.emoji && peers.includes(x.id),
				);
				next.panel = ctx.make("ThingEditor", {
					mode: "edit",
					thingId: thing.id,
					emoji: thing.emoji,
					title: thing.title,
					description: thing.description,
					measurements: thing.measurements.map((r) => ({
						measurementId: r.measurementId,
						unit: r.unit,
					})),
					clash:
						other === undefined
							? ""
							: `${thing.emoji} is already used by ${other.title} in one of the same groups — still fine, just harder to tell apart at a glance.`,
				});
			},
		},
		saveThing: {
			run(next, [mode, thing]: ["create" | "edit", SavedThing], ctx) {
				ctx.stopNext();
				if (mode === "create") {
					const id = newId(ctx, "thing");
					next.things.push(
						ctx.make("Thing", {
							id,
							emoji: thing.emoji,
							title: thing.title,
							description: thing.description,
							measurements: thing.measurements,
						}),
					);
					next.order.push(id);
				} else {
					const i = next.things.findIndex((x) => x.id === thing.id);
					const found = next.things[i];
					if (found !== undefined)
						next.things[i] = tutuca.apply(
							found,
							"edited",
							thing.emoji,
							thing.title,
							thing.description,
							thing.measurements,
						);
				}
				next.panel = null;
				refresh(next, ctx);
			},
		},
		/** Its entries go too, and it leaves every tag. */
		deleteThing: {
			run(next, [id]: [string], ctx) {
				ctx.stopNext();
				next.events = next.events.filter((e) => e.thingId !== id);
				next.groups = next.groups.map((g) =>
					g.thingIds.includes(id) ? tutuca.apply(g, "dropThing", id) : g,
				);
				next.things = next.things.filter((x) => x.id !== id);
				next.panel = null;
				refresh(next, ctx);
			},
		},
		newTag: {
			run(next, []: [], ctx) {
				openTagEditor(next, ctx, null);
			},
		},
		editTag: {
			sourceKey: { keyOf: "groups" },
			run(next, []: [], ctx) {
				ctx.stopNext();
				const k = ctx.sourceKey;
				const g = k === undefined ? undefined : this.groups[k];
				if (g !== undefined) openTagEditor(next, ctx, g);
			},
		},
		saveTag: {
			run(next, [mode, given]: ["create" | "edit", SavedTag], ctx) {
				ctx.stopNext();
				const known = this.things.map((x) => x.id);
				const thingIds = given.thingIds.filter((id) => known.includes(id));
				if (mode === "create") {
					const sortOrder = Math.max(-1, ...this.groups.map((g) => g.sortOrder)) + 1;
					next.groups.push(
						ctx.make("Tag", {
							id: newId(ctx, "tag"),
							title: given.title,
							emoji: given.emoji,
							thingIds,
							sortOrder,
						}),
					);
				} else {
					const i = next.groups.findIndex((g) => g.id === given.id);
					const found = next.groups[i];
					if (found !== undefined)
						next.groups[i] = tutuca.apply(found, "edited", given.title, given.emoji, thingIds);
				}
				next.panel = null;
				refresh(next, ctx);
			},
		},
		deleteTag: {
			run(next, [id]: [string], ctx) {
				ctx.stopNext();
				next.groups = next.groups.filter((g) => g.id !== id);
				if (this.groupFilter === id) next.groupFilter = "";
				next.panel = null;
				refresh(next, ctx);
			},
		},
		shareTag: {
			sourceKey: { keyOf: "groups" },
			run(next, []: [], ctx) {
				ctx.stopNext();
				const k = ctx.sourceKey;
				const g = k === undefined ? undefined : this.groups[k];
				if (g === undefined) return;
				const pack = buildPack(
					[plainTag(g)],
					this.things.map((t) => plainThing(t)),
					this.now,
				);
				const slug = g.bundleId !== "" ? g.bundleId : slugify(g.title);
				const file = `thing-tracker-pack-${slug}-${dayKey(this.now, this.tz)}.json`;
				ctx.ask("saveFile", [file, toJson(pack, 2), "application/json", "share"]);
			},
		},
		setManageTab: {
			run(next, [tab]: [string]) {
				const found = MANAGE_TABS.find((t) => t.id === tab);
				if (found === undefined) return;
				next.manageTab = found.id;
				next.manageQuery = "";
			},
		},
		setManageQuery: {
			run(next, [text]: [string]) {
				next.manageQuery = text;
			},
		},
		browseBundles: {
			run(next, []: []) {
				next.tab = "manage";
				next.manageTab = "bundles";
				next.manageQuery = "";
			},
		},
		backupNow: {
			run(next, []: []) {
				next.tab = "manage";
				next.manageTab = "data";
			},
		},
		backupLater: {
			run(next, []: []) {
				next.backup.dismissedAt = this.now;
			},
		},
		setInterval: {
			run(next, [days]: [string]) {
				const n = Number(days);
				const found = INTERVALS.find((i) => i.days === n);
				if (found === undefined) return;
				next.backup.intervalDays = found.days;
				next.backup.dismissedAt = 0;
			},
		},
		exportAll: {
			run(next, []: [], ctx) {
				const backup = buildBackup(snapshotOf(this), this.now);
				const from = backup.range.from;
				const to = backup.range.to;
				const name =
					from === null || to === null
						? dayKey(this.now, this.tz)
						: `${dayKey(from, this.tz)}_to_${dayKey(to, this.tz)}`;
				ctx.ask("saveFile", [
					`thing-tracker-backup-${name}.json`,
					toJson(backup, 2),
					"application/json",
					"backup",
				]);
			},
		},
		setImportMode: {
			run(next, [mode]: [string]) {
				if (mode === "merge" || mode === "replace") next.importMode = mode;
			},
		},
		setImportText: {
			run(next, [text]: [string]) {
				next.importText = text;
			},
		},
		previewImport: {
			run(next, []: [], ctx) {
				openImport(next, ctx, "", this.importText);
			},
		},
		/** The file input's first file, read by the page (JS reads the change event's files). */
		chooseFile: {
			run(next, [files]: [FileRef[]], ctx) {
				const file = files[0];
				if (file !== undefined) ctx.ask("readText", [file]);
			},
		},
		addBundle: {
			run(next, [id]: [string], ctx) {
				const bundle = BUNDLES.find((b) => b.id === id);
				if (bundle === undefined) return;
				next.importMode = "merge";
				openImport(next, ctx, bundle.title, toJson(bundle.pack, 0));
			},
		},
		setOverwrite: {
			run(next, [overwrite]: [boolean]) {
				next.overwrite = overwrite;
			},
		},
		cancelImport: {
			run(next, []: []) {
				next.showPreview = false;
				next.importSource = "";
			},
		},
		confirmImport: {
			run(next, []: [], ctx) {
				const plan = planOf(this);
				next.showPreview = false;
				next.importSource = "";
				if (plan === null || plan.isNoop) return;
				const planned = applyPlan(plan, snapshotOf(this));
				const known = planned.things.map((x) => get(x, "id"));
				next.things = planned.things.map((x) => thingFrom(ctx, x));
				next.groups = planned.groups.map((g, i) =>
					tagFrom(
						ctx,
						g,
						i,
						itemsOf(get(g, "thingIds")).filter((id) => holds(known, id)),
					),
				);
				next.events = planned.events
					.filter((e) => holds(known, get(e, "thingId")))
					.map((e) => eventFrom(e));
				next.importText = "";
				toast(next, ctx, "Imported", importedText(plan), "", "info");
				refresh(next, ctx);
			},
		},
	},
	answers: {
		now: {
			ok(next, [now]: [number], ctx) {
				if (!Number.isInteger(now) || now < 0) return;
				next.now = now;
				refresh(next, ctx);
			},
			error(next, [error]: [unknown]) {},
			unhandled(next, []: []) {},
		},
		/** A toast's timer ran out; the first log's is followed by a tip. */
		wait: {
			ok(next, [id]: [number], ctx) {
				const shown = this.toast;
				if (shown === null || shown.id !== id) return;
				next.toast = null;
				if (!this.hintShown && shown.kind === "logged") {
					next.hintShown = true;
					toast(
						next,
						ctx,
						"Tip",
						"Press and hold a thing to log it at a different time, or a section header to collapse everything.",
						"",
						"info",
					);
					ctx.ask("wait", [6000, next.toastSeq]);
				}
			},
			error(next, [error]: [unknown]) {},
			unhandled(next, []: []) {},
		},
		saveFile: {
			ok(next, [kind]: [string], ctx) {
				if (kind !== "backup") {
					toast(next, ctx, "Shared", "The pack is ready to send.", "", "info");
					return;
				}
				const times = this.events.map((e) => e.actualAt);
				const tz = this.tz;
				const range =
					times.length === 0
						? ""
						: `${formatDate(Math.min(...times), tz, false, 0)} – ${formatDate(Math.max(...times), tz, false, 0)}`;
				next.backup.lastAt = this.now;
				next.backup.dismissedAt = 0;
				next.backup.rangeText = range;
				toast(next, ctx, "Backup ready", "", "", "info");
			},
			error(next, [error]: [unknown], ctx) {
				toast(next, ctx, "Export failed", errorMessage(error), "", "error");
			},
			unhandled(next, []: [], ctx) {
				toast(next, ctx, "Export failed", "This page can't save files.", "", "error");
			},
		},
		readText: {
			ok(next, [text]: [string], ctx) {
				openImport(next, ctx, "", String(text));
			},
			error(next, [error]: [unknown], ctx) {
				toast(next, ctx, "Couldn't read that file", errorMessage(error), "", "error");
			},
			unhandled(next, []: []) {},
		},
	},
};

export const register = { TrackerApp: "TrackerApp" };
