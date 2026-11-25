// Value imports: helpers and constants of another module (chrome.tutuca.ts), used as if this
// module wrote them, beside the types it imports (parts.tutuca.ts).
import { div, field } from "tutuca/view";
import { badge, CARD, HEADING, labels } from "./chrome.tutuca.ts";
import type { Tag } from "./parts.tutuca.ts";

export type Framed = {
	title: string;
	tags: Tag[];
	readonly shown: string;
	readonly tagged: string;
};
export const Framed = {
	defaults: { title: "a", tags: [{ label: "x" }, { label: "y" }] },
	queries: {
		get shown(): string {
			return badge(this.title, "warn");
		},
		get tagged(): string {
			return labels(this.tags);
		},
	},
	on: {
		retitle: {
			pure: true,
			run(next, [title]: [string]) {
				next.title = title;
			},
		},
	},
	view: div({ class: CARD }, HEADING, field("shown"), field("tagged")),
};
