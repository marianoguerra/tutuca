// quickadd.js as pure-tutuca helpers: parses a quick add line as Todoist does: "Buy milk
// tomorrow p1 #Errands @shop" is the task "Buy milk", due tomorrow, priority 1, in the Errands
// project, labelled shop. Words split on spaces, tabs and line breaks (the original on any \s).
import { range } from "tutuca/data";
import { parseDueWords } from "./dates.tutuca.ts";

export type QuickAddParse = {
	title: string;
	due: string;
	dueText: string;
	priority: number;
	project: string | null;
	labels: string[];
};
// The words of text, split at spaces, tabs and line breaks.
export function wordsOf(text: string): string[] {
	return text
		.replaceAll("\t", " ")
		.replaceAll("\n", " ")
		.replaceAll("\r", " ")
		.split(" ")
		.filter((w) => w !== "");
}
// Parses a quick add line as Todoist does: "Buy milk tomorrow p1 #Errands @shop" is the
// task "Buy milk", due tomorrow, priority 1, in the Errands project, labelled shop.
// projects are the known project names; a #name that isn't one stays in the title.
// Without a today, due words are kept as dueText but not resolved.
export function parseQuickAdd(
	text: string,
	today: string | null,
	projects: Readonly<string[]>,
): QuickAddParse {
	const words = wordsOf(text.trim());
	const title: string[] = [];
	const labels: string[] = [];
	let due = "";
	let dueText = "";
	let priority = 4;
	let project: string | null = null;
	let skip = 0;
	for (const i of range(0, words.length)) {
		if (skip > 0) {
			skip -= 1;
			continue;
		}
		const word = words[i];
		if (word === undefined) continue;
		const first = word.slice(0, 1);
		if (word.length === 2 && (first === "p" || first === "P") && "1234".includes(word.slice(1))) {
			priority = Number(word.slice(1));
			continue;
		}
		if (word.length > 1 && word.startsWith("@")) {
			const name = word.slice(1).toLowerCase();
			if (!labels.includes(name)) labels.push(name);
			continue;
		}
		if (word.length > 1 && word.startsWith("#")) {
			const name = word.slice(1).toLowerCase();
			const match = projects.find((known) => known.toLowerCase() === name);
			if (match !== undefined || today === null) {
				project = match === undefined ? word.slice(1) : match;
				continue;
			}
		}
		const date = parseDueWords(words, i, today === null ? "2000-01-03" : today);
		if (date !== null && dueText === "") {
			dueText = words.slice(i, i + date.used).join(" ");
			if (today !== null) due = date.due;
			skip = date.used - 1;
			continue;
		}
		title.push(word);
	}
	return { title: title.join(" "), due, dueText, priority, project, labels };
}
