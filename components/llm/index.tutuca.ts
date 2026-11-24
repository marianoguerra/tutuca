// The part of components/llm/index.js pure-tutuca can say today: the system, user and
// assistant message cards, each its text, read in main and typed in edit. The tool, structured
// output, request and response cards hold components/json's JsonRoot and components/
// json-schema's JsonSchemaEditor (no pure-tutuca port), tell parts apart by specOf, and make
// parts in pure messages (scopeOf): see the report.
import { div, field, header, p, send, span, targetValue, textarea, when } from "tutuca/view";

const BADGE = "badge badge-sm badge-soft font-semibold";
const TEXTAREA = "textarea textarea-bordered textarea-sm min-h-24 w-full text-sm";
const CARD =
	"llm-card flex flex-col gap-2 rounded-md border border-base-300 bg-base-100 p-3 text-sm";

/** About how many tokens text is: a rough rule of thumb of 4 characters to a token. */
function approxTokens(text: string): number {
	return text === "" ? 0 : Math.max(1, Math.round(text.length / 4));
}
/** A card's header: its badge and, at the end, about how many tokens it is (common/card.js). */
function cardHeader(badge: string, badgeClass: string): unknown {
	return header(
		{ class: "flex flex-wrap items-center gap-2" },
		span({ class: `${BADGE} ${badgeClass}` }, badge),
		span({ class: "ml-auto text-xs tabular-nums opacity-50" }, "≈ ", field("tokens"), " tokens"),
	);
}

export type Message = { role: string; content: string };

/** How the model should behave. */
export type SystemMessage = { text: string; readonly tokens: number; readonly isEmpty: boolean };
export const SystemMessage = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "System message",
			icon: "⚙️",
			description: "How the model should behave.",
		},
		"https://tutuca.dev/meta/canvas": { width: 420 },
	},
	defaults: { text: "" },
	queries: {
		get tokens(): number {
			return approxTokens(this.text);
		},
		get isEmpty(): boolean {
			return this.text === "";
		},
		/** The message as pi-ai's transcript has it. */
		toJson(): Message {
			return { role: "system", content: this.text };
		},
	},
	view: div(
		{ class: `${CARD} llm-system` },
		cardHeader("System", "badge-warning"),
		when(
			field("isEmpty"),
			p(
				{ class: "italic opacity-50" },
				"How the model should behave, before the conversation starts.",
			),
			p({ class: "whitespace-pre-wrap" }, field("text")),
		),
	),
	views: {
		edit: div(
			{ class: `${CARD} llm-system` },
			cardHeader("System", "badge-warning"),
			textarea({
				class: TEXTAREA,
				"aria-label": "system message",
				placeholder: "How the model should behave, before the conversation starts.",
				value: field("text"),
				"on:input": send("setText", targetValue()),
			}),
		),
	},
	on: {
		setText: {
			changes: ["text"],
			run(next, [text]: [string]) {
				next.text = text;
			},
		},
	},
};

/** What the user asks. */
export type UserMessage = { text: string; readonly tokens: number; readonly isEmpty: boolean };
export const UserMessage = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "User message",
			icon: "👤",
			description: "What the user asks.",
		},
		"https://tutuca.dev/meta/canvas": { width: 420 },
	},
	defaults: { text: "" },
	queries: {
		get tokens(): number {
			return approxTokens(this.text);
		},
		get isEmpty(): boolean {
			return this.text === "";
		},
		/** The message as pi-ai's transcript has it. */
		toJson(): Message {
			return { role: "user", content: this.text };
		},
	},
	view: div(
		{ class: `${CARD} llm-user` },
		cardHeader("User", "badge-primary"),
		when(
			field("isEmpty"),
			p({ class: "italic opacity-50" }, "What the user asks."),
			p({ class: "whitespace-pre-wrap" }, field("text")),
		),
	),
	views: {
		edit: div(
			{ class: `${CARD} llm-user` },
			cardHeader("User", "badge-primary"),
			textarea({
				class: TEXTAREA,
				"aria-label": "user message",
				placeholder: "What the user asks.",
				value: field("text"),
				"on:input": send("setText", targetValue()),
			}),
		),
	},
	on: {
		setText: {
			changes: ["text"],
			run(next, [text]: [string]) {
				next.text = text;
			},
		},
	},
};

/** What the model answers. */
export type AssistantMessage = { text: string; readonly tokens: number; readonly isEmpty: boolean };
export const AssistantMessage = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Assistant message",
			icon: "🤖",
			description: "What the model answers.",
		},
		"https://tutuca.dev/meta/canvas": { width: 420 },
	},
	defaults: { text: "" },
	queries: {
		get tokens(): number {
			return approxTokens(this.text);
		},
		get isEmpty(): boolean {
			return this.text === "";
		},
		/** The message as pi-ai's transcript has it. */
		toJson(): Message {
			return { role: "assistant", content: this.text };
		},
	},
	view: div(
		{ class: `${CARD} llm-assistant` },
		cardHeader("Assistant", "badge-secondary"),
		when(
			field("isEmpty"),
			p({ class: "italic opacity-50" }, "What the model answers."),
			p({ class: "whitespace-pre-wrap" }, field("text")),
		),
	),
	views: {
		edit: div(
			{ class: `${CARD} llm-assistant` },
			cardHeader("Assistant", "badge-secondary"),
			textarea({
				class: TEXTAREA,
				"aria-label": "assistant message",
				placeholder: "What the model answers.",
				value: field("text"),
				"on:input": send("setText", targetValue()),
			}),
		),
	},
	on: {
		setText: {
			changes: ["text"],
			run(next, [text]: [string]) {
				next.text = text;
			},
		},
	},
};

export const register = {
	SystemMessage: "SystemMessage",
	UserMessage: "UserMessage",
	AssistantMessage: "AssistantMessage",
};
