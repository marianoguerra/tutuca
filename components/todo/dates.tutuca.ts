// dates.js as pure-tutuca helpers: calendar dates as ISO strings, YYYY-MM-DD, in UTC, computed
// from the civil calendar (tutuca/data's daysFromCivil and civilFromDays) as Date.UTC does, and
// the due words quick add reads ("tomorrow", "next week", "in 3 days", "jan 5").
import { civilFromDays, daysFromCivil } from "tutuca/data";

export type DueTone = "overdue" | "today" | "tomorrow" | "week" | "later" | "none";
export const MONTHS = [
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
export const WEEKDAYS = [
	"sunday",
	"monday",
	"tuesday",
	"wednesday",
	"thursday",
	"friday",
	"saturday",
];
export const DIGITS = "0123456789";
export const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const LOWER = "abcdefghijklmnopqrstuvwxyz";
// The day it is ms milliseconds after 1970-01-01, in UTC (dates.js's isoToday).
export function isoOfTime(ms: number): string {
	return isoOfDays(Math.floor(ms / 86400000));
}

export function isDigits(s: string): boolean {
	return s.length > 0 && s.split("").every((c) => DIGITS.includes(c));
}
export function pad2(n: number): string {
	return n < 10 ? `0${n}` : `${n}`;
}
// The ISO date days after 1970-01-01 (tutuca/data's civilFromDays; daysFromCivil counts them as
// Date.UTC does, a day or month past the end running into the next).
export function isoOfDays(days: number): string {
	const { year, month, day } = civilFromDays(days);
	return `${`000${year}`.slice(-4)}-${pad2(month)}-${pad2(day)}`;
}
export function yearOf(iso: string): number {
	return Number(iso.slice(0, 4));
}
export function monthOf(iso: string): number {
	return Number(iso.slice(5, 7));
}
export function dayOf(iso: string): number {
	return Number(iso.slice(8, 10));
}
export function daysOf(iso: string): number {
	return daysFromCivil(yearOf(iso), monthOf(iso), dayOf(iso));
}
export function isIso(s: string): boolean {
	if (s.length !== 10 || s.slice(4, 5) !== "-" || s.slice(7, 8) !== "-") return false;
	if (!isDigits(s.slice(0, 4)) || !isDigits(s.slice(5, 7)) || !isDigits(s.slice(8, 10)))
		return false;
	// Date.UTC reads the years 0 to 99 as 1900 to 1999.
	if (yearOf(s) < 100) return false;
	return isoOfDays(daysOf(s)) === s;
}
export function addDays(iso: string, n: number): string {
	return isoOfDays(daysOf(iso) + n);
}
export function daysBetween(from: string, to: string): number {
	return daysOf(to) - daysOf(from);
}
export function weekdayOf(iso: string): number {
	return (((daysOf(iso) + 4) % 7) + 7) % 7;
}
export function capitalize(s: string): string {
	return s.slice(0, 1).toUpperCase() + s.slice(1);
}
export function weekdayName(iso: string): string {
	return WEEKDAYS[weekdayOf(iso)] ?? "";
}
export function monthName(iso: string): string {
	return MONTHS[monthOf(iso) - 1] ?? "";
}

// "Today", "Tomorrow", "Yesterday", a weekday within the week, else "Oct 17" (with the year
// when it isn't today's).
export function dueLabel(due: string, today: string): string {
	if (!isIso(due) || !isIso(today)) return due;
	const n = daysBetween(today, due);
	if (n === 0) return "Today";
	if (n === 1) return "Tomorrow";
	if (n === -1) return "Yesterday";
	if (n > 1 && n < 7) return capitalize(weekdayName(due));
	const short = `${monthName(due)} ${dayOf(due)}`;
	return due.slice(0, 4) === today.slice(0, 4) ? short : `${short} ${due.slice(0, 4)}`;
}
// How urgent a due date is, for its color.
export function dueTone(due: string, today: string): DueTone {
	if (!isIso(due) || !isIso(today)) return "none";
	const n = daysBetween(today, due);
	if (n < 0) return "overdue";
	if (n === 0) return "today";
	if (n === 1) return "tomorrow";
	return n < 7 ? "week" : "later";
}
// Whether a label reads like "Oct 17": a capital, two small letters, a space and a digit.
export function isMonthDay(s: string): boolean {
	return (
		UPPER.includes(s.slice(0, 1)) &&
		s.slice(0, 1) !== "" &&
		s.slice(1, 3).length === 2 &&
		s
			.slice(1, 3)
			.split("")
			.every((c) => LOWER.includes(c)) &&
		s.slice(3, 4) === " " &&
		s.slice(4, 5) !== "" &&
		DIGITS.includes(s.slice(4, 5))
	);
}
// A day header for the upcoming view: "Fri 17 Oct · Today".
export function dayHeader(due: string, today: string): string {
	const head = `${capitalize(weekdayName(due)).slice(0, 3)} ${dayOf(due)} ${monthName(due)}`;
	const relative = dueLabel(due, today);
	return isMonthDay(relative) ? head : `${head} · ${relative}`;
}

export type DueWords = { due: string; used: number };
// The date a run of words starting at words[i] names, with the number of words it took, or
// null. Understands today/tod, tomorrow/tom, yesterday, weekday names and their first three
// letters (the next one, today included), "next week" (next Monday), "in N days", "in N weeks"
// and ISO dates.
export function parseDueWords(
	words: Readonly<string[]>,
	i: number,
	today: string,
): DueWords | null {
	const word = words[i];
	if (word === undefined) return null;
	const w = word.toLowerCase();
	if (w === "today" || w === "tod") return { due: today, used: 1 };
	if (w === "tomorrow" || w === "tom") return { due: addDays(today, 1), used: 1 };
	if (w === "yesterday") return { due: addDays(today, -1), used: 1 };
	if (isIso(w)) return { due: w, used: 1 };
	const day = WEEKDAYS.findIndex((name) => name === w || name.slice(0, 3) === w);
	if (day >= 0) return { due: addDays(today, (day - weekdayOf(today) + 7) % 7), used: 1 };
	const nextWord = words[i + 1];
	const next = nextWord === undefined ? "" : nextWord.toLowerCase();
	if (w === "next" && next === "week") {
		const ahead = (1 - weekdayOf(today) + 7) % 7;
		return { due: addDays(today, ahead === 0 ? 7 : ahead), used: 2 };
	}
	const unitWord = words[i + 2];
	const unit = unitWord === undefined ? "" : unitWord.toLowerCase();
	const isUnit = unit === "day" || unit === "days" || unit === "week" || unit === "weeks";
	if (w === "in" && isDigits(next) && isUnit) {
		const n = Number(next) * (unit.startsWith("week") ? 7 : 1);
		return { due: addDays(today, n), used: 3 };
	}
	return null;
}
