// The search of components/thing-tracker/model.js, for the ports to import for its values: the
// emoji picker, the tag editor and the app (model.tutuca.ts). It imports no other module of
// this folder, so the panels can import it (see model.tutuca.ts).
import { foldText, words } from "tutuca/data";

/** What model.js reads of a thing. */
export type ThingKey = { id: string; emoji: string; title: string; description: string };

/** s as model.js's normalize gives it: lowercased, without its diacritics, trimmed. */
export function normalize(s: string): string {
	return foldText(s);
}
/** The words of a query, normalized (model.js's terms). */
export function terms(q: string): string[] {
	return words(foldText(q));
}
/** All terms must match; an exact emoji query wins outright. */
export function scoreThing(thing: Readonly<ThingKey>, rawQuery: string): number {
	if (thing.emoji === rawQuery.trim()) return 100;
	const title = normalize(thing.title);
	const description = normalize(thing.description);
	let score = 0;
	for (const part of terms(rawQuery)) {
		if (title === part) score += 40;
		else if (title.startsWith(part)) score += 25;
		else if (title.includes(part)) score += 12;
		else if (description.includes(part)) score += 4;
		else return 0;
	}
	return score;
}
/** The indexes of the things the query finds, best first (model.js's filterThings). */
export function filterThings(things: Readonly<ThingKey[]>, query: string): number[] {
	return things
		.map((thing, i) => ({ i, score: scoreThing(thing, query) }))
		.filter((r) => r.score > 0)
		.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.i - b.i))
		.map((r) => r.i);
}
/** Every term in the joined, normalized fields. */
export function matchesQuery(fields: readonly string[], query: string): boolean {
	const hay = normalize(fields.filter((f) => f !== "").join(" "));
	return terms(query).every((t) => hay.includes(t));
}
