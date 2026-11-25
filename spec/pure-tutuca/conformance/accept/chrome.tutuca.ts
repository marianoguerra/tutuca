// Helpers and constants other modules import for their values (framed.tutuca.ts): a module
// with no components, whose code uses its own host imports, constants, unexported helpers and
// a type it imports from another module (parts.tutuca.ts).
import { div, h2, span } from "tutuca/view";
import type { Tag } from "./parts.tutuca.ts";

type Tone = "info" | "warn";
const TONES: { [tone: string]: string } = { info: "text-info", warn: "text-warning" };

function toneOf(tone: string): string {
	return TONES[tone] ?? "";
}
export function badge(text: string, tone: Tone): string {
	return `${toneOf(tone)}: ${text}`;
}
export function labels(tags: Readonly<Tag[]>): string {
	return tags.map((tag) => tag.label).join(", ");
}
export const CARD = "rounded-box border p-4";
/** A view constant: the heading a framed component shows. */
export const HEADING = div({ class: CARD }, h2({}, span({}, "Framed")));
