// The time helpers of components/thing-tracker/time.js, for the app's port to import for their
// values. Timestamps are epoch ms; tz is the offset of local time from UTC in minutes. Where
// time.js reads a Date's UTC fields at ts + tz minutes, these read dateParts there, and
// daysFromCivil stands for Date.UTC. fromDatetimeLocal is the event editor's own.
import { civilFromDays, dateParts, daysFromCivil } from "tutuca/data";

export const DAY = 86400000;
export const MINUTE = 60000;
export const HOUR = 3600000;
const WEEKDAYS: string[] = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS: string[] = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];
const LONG_MONTHS: string[] = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
];

export type Civil = {
	year: number;
	month: number;
	day: number;
	hours: number;
	minutes: number;
	weekday: number;
};

/** common/calendar.js's pad: two digits at least. */
export function pad(n: number): string {
	return String(n).padStart(2, "0");
}
/** The local time of ts, as a Date's UTC fields read it there (month 1 to 12). */
function localTime(ts: number, tz: number): Civil {
	const d = dateParts(ts + tz * MINUTE);
	if (d === null) return { year: 0, month: 1, day: 1, hours: 0, minutes: 0, weekday: 4 };
	return {
		year: d.year,
		month: d.month,
		day: d.day,
		hours: d.hours,
		minutes: d.minutes,
		weekday: d.weekday,
	};
}
/** The moment of local midnight of day number days (from 1970-01-01). */
function fromLocalDays(days: number, tz: number): number {
	return days * DAY - tz * MINUTE;
}
function monthName(month: number): string {
	return MONTHS[month - 1] ?? "";
}

export function startOfDay(ts: number, tz: number): number {
	const d = localTime(ts, tz);
	return fromLocalDays(daysFromCivil(d.year, d.month, d.day), tz);
}
export function startOfIsoWeek(ts: number, tz: number): number {
	const dow = localTime(ts, tz).weekday === 0 ? 7 : localTime(ts, tz).weekday;
	return startOfDay(ts, tz) - (dow - 1) * DAY;
}
export function startOfMonth(ts: number, tz: number): number {
	const d = localTime(ts, tz);
	return fromLocalDays(daysFromCivil(d.year, d.month, 1), tz);
}
/** The start of the next bucket, by calendar. */
export function bucketEnd(start: number, granularity: string, tz: number): number {
	if (granularity === "day") return startOfDay(start + DAY + 2 * HOUR, tz);
	if (granularity === "week") return startOfDay(start + 7 * DAY + 2 * HOUR, tz);
	const d = localTime(start, tz);
	return fromLocalDays(daysFromCivil(d.year, d.month + 1, 1), tz);
}
export function dayKey(ts: number, tz: number): string {
	const d = localTime(ts, tz);
	return `${d.year}-${pad(d.month)}-${pad(d.day)}`;
}
export function monthKey(ts: number, tz: number): string {
	return dayKey(ts, tz).slice(0, 7);
}
export function isoWeekKey(ts: number, tz: number): string {
	const d = localTime(startOfDay(ts, tz), tz);
	const dow = d.weekday === 0 ? 7 : d.weekday;
	const thursday = daysFromCivil(d.year, d.month, d.day) + 4 - dow;
	const y = civilFromDays(thursday).year;
	const week = Math.ceil((thursday - daysFromCivil(y, 1, 1) + 1) / 7);
	return `${y}-W${pad(week)}`;
}

/** 24 hour "HH:MM", where the original used the locale's format. */
export function formatTime(ts: number, tz: number): string {
	const d = localTime(ts, tz);
	return `${pad(d.hours)}:${pad(d.minutes)}`;
}
/** "Fri 16 Oct", with the year when it isn't now's; weekday false leaves it out. */
export function formatDate(ts: number, tz: number, weekday: boolean, now: number): string {
	const d = localTime(ts, tz);
	const head = `${weekday ? `${WEEKDAYS[d.weekday] ?? ""} ` : ""}${d.day} ${monthName(d.month)}`;
	return localTime(now, tz).year === d.year ? head : `${head} ${d.year}`;
}
export function formatRelative(ts: number, now: number, tz: number): string {
	const diff = now - ts;
	if (diff < 0) return "scheduled";
	if (diff < 45000) return "just now";
	if (diff < HOUR) return `${Math.round(diff / MINUTE)}m ago`;
	if (diff < DAY) return `${Math.round(diff / HOUR)}h ago`;
	const days = Math.round((startOfDay(now, tz) - startOfDay(ts, tz)) / DAY);
	if (days === 1) return "yesterday";
	if (days < 7) return `${days}d ago`;
	return formatDate(ts, tz, false, ts);
}
export function formatBucketLabel(
	start: number,
	granularity: string,
	now: number,
	tz: number,
): string {
	const d = localTime(start, tz);
	if (granularity === "month") return `${LONG_MONTHS[d.month - 1] ?? ""} ${d.year}`;
	if (granularity === "week") {
		const end = localTime(start + 6 * DAY + 2 * HOUR, tz);
		const sameMonth = end.month === d.month;
		const from = sameMonth ? `${d.day}` : `${d.day} ${monthName(d.month)}`;
		return `${from} – ${end.day} ${monthName(end.month)}`;
	}
	const diffDays = Math.round((startOfDay(now, tz) - start) / DAY);
	if (diffDays === 0) return "Today";
	if (diffDays === 1) return "Yesterday";
	return formatDate(start, tz, true, now);
}
export function toDatetimeLocal(ts: number, tz: number): string {
	const d = localTime(ts, tz);
	return `${dayKey(ts, tz)}T${pad(d.hours)}:${pad(d.minutes)}`;
}
/** "today", "yesterday" or "N days ago", for backups. */
export function daysAgo(ts: number, now: number): string {
	const days = Math.floor((now - ts) / DAY);
	return days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}
