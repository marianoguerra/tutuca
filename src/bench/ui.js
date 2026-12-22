// A bench, as components: what a subject says of itself (`bench/subject`), shown, and what is
// done to it, asked. Its state is only data. It does nothing to the subject itself: each thing
// done is an ask (`BenchAsk`, `{ op, args }`) whoever has the subject answers with what the
// subject says after, so a bench is an app as any other, run and tested with no page.
// A panel is there when what it shows is: the stories of a book that has some, the rules of
// one that says some, what waits when something does.
import { ComponentScope } from "../component.js";
import { component } from "../porcelain/component.js";
import { ask, messages } from "../porcelain/message.js";
import { Schema } from "../porcelain/schema.js";
import { html } from "../porcelain/tags.js";

// What an app is shown in: a custom element, so none of html's tags.
const tutucaApp = html.tagFunction("tutuca-app");

const Act = Schema.Struct({ text: Schema.String, outcome: Schema.String, why: Schema.String });
const RunSaid = { title: Schema.String, ok: Schema.Boolean, acts: Schema.Array(Act) };
const Issue = Schema.Struct({
	level: Schema.String,
	place: Schema.String,
	message: Schema.String,
});
const Asked = Schema.Struct({ ask: Schema.String, args: Schema.String, at: Schema.String });
const Rule = Schema.Struct({
	text: Schema.String,
	remembers: Schema.String,
	broken: Schema.Boolean,
});
const Found = Schema.Struct({
	mode: Schema.String,
	ok: Schema.Boolean,
	text: Schema.String,
	source: Schema.String,
});
// What a subject says of itself: `Subject.said()`.
const Said = {
	titles: Schema.Array(Schema.String),
	shown: Schema.String,
	level: Schema.String,
	carried: Schema.Boolean,
	changes: Schema.Array(Schema.String),
	live: Schema.Boolean,
	holding: Schema.Boolean,
	cursor: Schema.Int,
	acts: Schema.Array(Act),
	broken: Schema.Array(Schema.String),
	ok: Schema.Boolean,
	source: Schema.String,
	text: Schema.String,
	state: Schema.String,
	records: Schema.Array(Schema.String),
	asked: Schema.Array(Asked),
	timers: Schema.Array(Schema.Number),
	now: Schema.Number,
	rules: Schema.Array(Rule),
	stories: Schema.Array(Schema.Struct(RunSaid)),
	covered: Schema.Array(Schema.String),
	missing: Schema.Array(Schema.String),
	explorations: Schema.Array(Found),
	issues: Schema.Array(Issue),
};
export const BENCH_TABS = ["stage", "stories", "state", "records", "explore", "lint"];
const Tab = Schema.Literals(BENCH_TABS);

// What is asked of whoever has the subject: something done to it, by name. The answer is what
// the subject says of itself after.
export const BenchAsk = ask("bench/Do", {
	args: { op: Schema.String, args: Schema.Any },
	success: Schema.Struct(Said),
});

const Msg = messages({
	// The subject changed, or is another: it is looked at again. `stage` says which it is.
	subject: { stage: Schema.Int },
	look: {},
	showTab: { tab: Tab },
	showStory: { title: Schema.String },
	// A story as it ran asks to be the one on the stage.
	storyWanted: { title: Schema.String },
	step: {},
	back: {},
	play: {},
	restart: {},
	typeAnswer: { text: Schema.String },
	answer: { ask: Schema.String, outcome: Schema.Literals(["ok", "error", "unhandled"]) },
	letPass: {},
	setLive: { on: Schema.Boolean },
	setHolding: { on: Schema.Boolean },
	explore: { mode: Schema.Literals(["random", "exhaustive"]) },
	keep: { mode: Schema.String },
	// Why nothing can be shown: said by whoever has the subject, and "" when it can.
	failed: { why: Schema.String },
});

// A story as it ran: its title, which puts it on the stage, and what became of each act.
const StoryMsg = messages({ open: {} });
const StoryWanted = messages({ storyWanted: { title: Schema.String } });
export const storyRunSpec = component({
	name: "StoryRun",
	model: Schema.Struct(RunSaid),
	messages: StoryMsg,
	notifies: StoryWanted,
}).make({
	on: {
		open: (draft, _args, context) => {
			context.notify(StoryWanted.storyWanted({ title: draft.title }));
		},
	},
	view: (h, m) =>
		h.div(
			{ class: h.if(m.ok, "story ok", "story failed") },
			h.h3(
				h.button({ class: "open", "on:click": StoryMsg.open() }, h.if(m.ok, "✓ ", "✗ "), m.title),
			),
			h.ul(
				m.acts.each((act) =>
					h.li(
						{ class: h.among(act.outcome, ["ok", "failed", "error", "skipped", "pending"]) },
						h.span({ class: "act" }, act.text),
						h.if(act.why, h.span({ class: "why" }, act.why)),
					),
				),
			),
		),
});

const OfName = { args: [Schema.String], returns: Schema.Boolean };
const OfIndex = { args: [Schema.Number], returns: Schema.Boolean };

export const benchSpec = component({
	name: "Bench",
	model: Schema.Struct({
		...Said,
		// Each story of the book as it ran, as a component of its own.
		stories: Schema.Array(Schema.Component(storyRunSpec)),
		tab: Tab,
		// Which subject is on it: another number, another place asked for.
		stage: Schema.Int,
		// What an answer given by hand is typed as, and why what was asked last failed.
		answerText: Schema.String,
		failure: Schema.String,
	}),
	messages: Msg,
	uses: { bench: BenchAsk },
	queries: {
		isTab: OfName,
		hidesTab: OfName,
		isShown: OfName,
		isNext: OfIndex,
		stageName: Schema.String,
		hasSubject: Schema.Boolean,
		hasChoice: Schema.Boolean,
		hasStories: Schema.Boolean,
		hasActs: Schema.Boolean,
		hasText: Schema.Boolean,
		hasAsked: Schema.Boolean,
		hasTimers: Schema.Boolean,
		hasRules: Schema.Boolean,
		hasBroken: Schema.Boolean,
		hasIssues: Schema.Boolean,
		hasFound: Schema.Boolean,
		hasMissing: Schema.Boolean,
		hasChanges: Schema.Boolean,
		atStart: Schema.Boolean,
		atEnd: Schema.Boolean,
		storiesLabel: Schema.String,
		lintLabel: Schema.String,
		runLabel: Schema.String,
		timeLabel: Schema.String,
	},
}).make({
	queries: {
		isTab(tab) {
			return this.tab === tab;
		},
		hidesTab(tab) {
			return this.tab !== tab;
		},
		isShown(title) {
			return this.shown === title;
		},
		// Whether an act is the one a step takes.
		isNext(index) {
			return index === this.cursor;
		},
		// The name the place asks with: another for each subject.
		get stageName() {
			return `stage ${this.stage}`;
		},
		get hasSubject() {
			return this.stage > 0;
		},
		// One alone is shown without saying which.
		get hasChoice() {
			return this.titles.length > 1;
		},
		get hasStories() {
			return this.stories.length > 0;
		},
		get hasActs() {
			return this.acts.length > 0;
		},
		get hasText() {
			return this.text !== "";
		},
		get hasAsked() {
			return this.asked.length > 0;
		},
		get hasTimers() {
			return this.timers.length > 0;
		},
		get hasRules() {
			return this.rules.length > 0;
		},
		get hasBroken() {
			return this.broken.length > 0;
		},
		get hasIssues() {
			return this.issues.length > 0;
		},
		get hasFound() {
			return this.explorations.length > 0;
		},
		get hasMissing() {
			return this.missing.length > 0;
		},
		get hasChanges() {
			return this.changes.length > 0;
		},
		get atStart() {
			return this.cursor === 0;
		},
		get atEnd() {
			return this.cursor >= this.acts.length;
		},
		get storiesLabel() {
			const ok = this.stories.filter((story) => story.ok).length;
			return this.hasStories ? `Stories ${ok}/${this.stories.length}` : "Stories";
		},
		get lintLabel() {
			return this.hasIssues ? `Lint ${this.issues.length}` : "Lint";
		},
		get runLabel() {
			return `${this.cursor} of ${this.acts.length}`;
		},
		get timeLabel() {
			const next = this.timers[0] ?? 0;
			return `${this.timers.length} waiting for time, the first for ${next} ms`;
		},
	},
	on: {
		subject: (draft, { stage }, context) => {
			draft.stage = stage;
			draft.failure = "";
			context.uses.bench({ op: "look", args: {} });
		},
		look: (_draft, _args, context) => context.uses.bench({ op: "look", args: {} }),
		showTab: (draft, { tab }) => {
			draft.tab = tab;
		},
		showStory: (draft, { title }, context) => {
			if (draft.titles.includes(title)) context.uses.bench({ op: "start", args: { title } });
		},
		storyWanted: (draft, { title }, context) => {
			context.stopNotification();
			draft.tab = "stage";
			if (draft.titles.includes(title)) context.uses.bench({ op: "start", args: { title } });
		},
		step: (_draft, _args, context) => context.uses.bench({ op: "step", args: {} }),
		back: (_draft, _args, context) => context.uses.bench({ op: "back", args: {} }),
		play: (_draft, _args, context) => context.uses.bench({ op: "play", args: {} }),
		restart: (_draft, _args, context) => context.uses.bench({ op: "restart", args: {} }),
		typeAnswer: (draft, { text }) => {
			draft.answerText = text;
		},
		answer: (draft, { ask: name, outcome }, context) => {
			context.uses.bench({ op: "answer", args: { ask: name, outcome, text: draft.answerText } });
			draft.answerText = "";
		},
		letPass: (_draft, _args, context) => context.uses.bench({ op: "letPass", args: {} }),
		setLive: (_draft, { on }, context) => context.uses.bench({ op: "live", args: { on } }),
		setHolding: (_draft, { on }, context) => context.uses.bench({ op: "holding", args: { on } }),
		explore: (_draft, { mode }, context) => context.uses.bench({ op: "explore", args: { mode } }),
		keep: (draft, { mode }, context) => {
			draft.tab = "stage";
			context.uses.bench({ op: "keep", args: { mode } });
		},
		failed: (draft, { why }) => {
			draft.failure = why;
		},
	},
	answers: {
		bench: {
			// What the subject says of itself is what the bench shows: all of it, each time.
			ok: (draft, { stories, ...said }) => {
				Object.assign(draft, said);
				draft.stories = stories.map((story) => storyRunSpec.make(story));
				draft.failure = "";
			},
			error: (draft, error) => {
				draft.failure = String(error?.message ?? error);
			},
		},
	},
	view: (h, m) => {
		const tab = (name, label) =>
			h.button(
				{
					class: h.if(m.isTab(name), "tab current", "tab"),
					"on:click": Msg.showTab({ tab: name }),
				},
				label,
			);
		const lines = (list, name) =>
			h.ul(
				{ class: name },
				list.each((line) => h.li(line)),
			);
		return h.div(
			{ class: "bench" },
			h.nav(
				{ class: "tabs" },
				tab("stage", "Stage"),
				h.if(m.hasStories, tab("stories", m.storiesLabel)),
				tab("state", "State"),
				tab("records", "Records"),
				tab("explore", "Explore"),
				tab("lint", m.lintLabel),
			),
			h.if(m.failure, h.pre({ class: "failure", role: "alert" }, m.failure)),
			// The stage stays where it is while another panel is looked at: hidden, not gone.
			h.div(
				{ class: "panel stage", hidden: m.hidesTab("stage") },
				h.div(
					{ class: "controls" },
					h.if(
						m.hasChoice,
						h.select(
							{
								class: "story-shown",
								"aria-label": "Story shown",
								"on:change": Msg.showStory.with({ title: h.event.value }),
							},
							m.titles.each((title) => h.option({ selected: m.isShown(title) }, title)),
						),
					),
					h.if(
						m.hasActs,
						h.span(
							{ class: "stepper" },
							h.button(
								{ title: "Start again", disabled: m.atStart, "on:click": Msg.restart() },
								"⏮",
							),
							h.button({ title: "Back one act", disabled: m.atStart, "on:click": Msg.back() }, "◀"),
							h.span({ class: "at" }, m.runLabel),
							h.button(
								{ title: "Take the next act", disabled: m.atEnd, "on:click": Msg.step() },
								"▶",
							),
							h.button({ title: "Take every act", disabled: m.atEnd, "on:click": Msg.play() }, "⏭"),
						),
					),
					h.label(
						h.input({
							type: "checkbox",
							checked: m.live,
							"on:change": Msg.setLive.with({ on: h.event.checked }),
						}),
						" Time passes",
					),
					h.label(
						h.input({
							type: "checkbox",
							checked: m.holding,
							"on:change": Msg.setHolding.with({ on: h.event.checked }),
						}),
						" Hold asks",
					),
				),
				h.if(m.carried, h.p({ class: "note" }, "It goes on from where it was left.")),
				h.if(m.hasChanges, lines(m.changes, "carried")),
				h.if(m.hasSubject, tutucaApp({ name: m.stageName })),
				h.if(m.hasText, h.pre({ class: "text" }, m.text)),
				h.if(
					m.hasAsked,
					h.div(
						{ class: "asked" },
						h.h3("Waiting for an answer"),
						h.input({
							"aria-label": "The answer",
							placeholder: "The answer, as JSON or text",
							value: m.answerText,
							"on:input": Msg.typeAnswer.with({ text: h.event.value }),
						}),
						h.ul(
							m.asked.each((one) =>
								h.li(
									h.span({ class: "act" }, one.ask, " ", one.args, " at ", one.at),
									h.button(
										{ "on:click": Msg.answer.with({ ask: one.ask, outcome: "ok" }) },
										"Answer",
									),
									h.button(
										{ "on:click": Msg.answer.with({ ask: one.ask, outcome: "error" }) },
										"Fail",
									),
									h.button(
										{ "on:click": Msg.answer.with({ ask: one.ask, outcome: "unhandled" }) },
										"Nobody",
									),
								),
							),
						),
					),
				),
				h.if(
					m.hasTimers,
					h.div(
						{ class: "clock" },
						h.span(m.timeLabel),
						h.button({ "on:click": Msg.letPass() }, "Let it pass"),
					),
				),
				h.if(m.hasBroken, lines(m.broken, "broken")),
				h.if(
					m.hasActs,
					h.ol(
						{ class: "run" },
						m.acts.each((act, index) =>
							h.li(
								{
									class: h.among(act.outcome, ["ok", "failed", "error", "skipped", "pending"]),
									"aria-current": m.isNext(index),
								},
								h.span({ class: "act" }, act.text),
								h.if(act.why, h.span({ class: "why" }, act.why)),
							),
						),
					),
				),
			),
			h.div({ class: "panel stories", hidden: m.hidesTab("stories") }, m.stories.renderEach()),
			h.div(
				{ class: "panel state", hidden: m.hidesTab("state") },
				h.if(
					m.hasRules,
					h.div(
						h.h3("Rules"),
						h.ul(
							{ class: "rules" },
							m.rules.each((rule) =>
								h.li(
									{ class: h.if(rule.broken, "failed", "ok") },
									h.span({ class: "act" }, rule.text),
									h.if(rule.remembers, h.span({ class: "why" }, "remembers ", rule.remembers)),
								),
							),
						),
					),
				),
				h.h3("State"),
				h.pre({ class: "data" }, m.state),
				h.h3("As a story"),
				h.pre({ class: "data source" }, m.source),
			),
			h.div({ class: "panel records", hidden: m.hidesTab("records") }, lines(m.records, "records")),
			h.div(
				{ class: "panel explore", hidden: m.hidesTab("explore") },
				h.div(
					{ class: "controls" },
					h.button({ "on:click": Msg.explore({ mode: "random" }) }, "Explore at random"),
					h.button({ "on:click": Msg.explore({ mode: "exhaustive" }) }, "Explore every way"),
				),
				h.if(
					m.hasFound,
					h.div(
						m.explorations.each((found) =>
							h.div(
								{ class: h.if(found.ok, "story ok", "story failed") },
								h.pre({ class: "data" }, found.text),
								h.if(
									found.source,
									h.div(
										h.pre({ class: "data source" }, found.source),
										h.button(
											{ "on:click": Msg.keep.with({ mode: found.mode }) },
											"Keep it as a story",
										),
									),
								),
							),
						),
					),
					h.p(
						{ class: "none" },
						"What can be done is done, by runs nobody wrote, and held to the book's rules.",
					),
				),
				h.h3("Covered by the stories"),
				lines(m.covered, "covered"),
				h.if(m.hasMissing, h.div(h.h3("Never happened"), lines(m.missing, "missing"))),
			),
			h.div(
				{ class: "panel lint", hidden: m.hidesTab("lint") },
				h.if(
					m.hasIssues,
					h.ul(
						m.issues.each((issue) =>
							h.li(
								{ class: h.among(issue.level, ["error", "warning"]) },
								h.span({ class: "place" }, issue.place),
								h.span({ class: "why" }, issue.message),
							),
						),
					),
					h.p({ class: "none" }, "Lint found nothing wrong."),
				),
			),
		);
	},
});

// Many books, and a bench for the one that is open: a storybook. What it lists is given
// (`listed`), and opening one asks whoever has the page for it (`bookWanted`), who puts it on
// the bench.
const BookMsg = messages({
	listed: { books: Schema.Array(Schema.Struct({ title: Schema.String, src: Schema.String })) },
	open: { src: Schema.String },
});
const BookWanted = messages({ bookWanted: { src: Schema.String } });
export const storybookSpec = component({
	name: "Storybook",
	model: Schema.Struct({
		books: Schema.Array(Schema.Struct({ title: Schema.String, src: Schema.String })),
		open: Schema.String,
		bench: Schema.Component(benchSpec),
	}),
	messages: BookMsg,
	notifies: BookWanted,
	queries: { isOpen: OfName },
}).make({
	queries: {
		isOpen(src) {
			return this.open === src;
		},
	},
	on: {
		// The books there are: the first is opened.
		listed: (draft, { books }, context) => {
			draft.books = books;
			draft.open = books[0]?.src ?? "";
			if (draft.open !== "") context.notify(BookWanted.bookWanted({ src: draft.open }));
		},
		open: (draft, { src }, context) => {
			if (!draft.books.some((book) => book.src === src)) return;
			draft.open = src;
			context.notify(BookWanted.bookWanted({ src }));
		},
	},
	view: (h, m) =>
		h.div(
			{ class: "storybook" },
			h.nav(
				{ class: "books", "aria-label": "Books" },
				m.books.each((book) =>
					h.button(
						{
							class: h.if(m.isOpen(book.src), "book current", "book"),
							"on:click": BookMsg.open.with({ src: book.src }),
						},
						book.title,
					),
				),
			),
			m.bench.render(),
		),
});

// The components of a bench: what its app is given the views of.
export const benchSpecs = [storyRunSpec, benchSpec, storybookSpec];
// A scope with the bench's components, or with those given: what a root that asks is made
// in, since who answers an ask is said in the scope its root was made in.
export const benchScope = (specs = benchSpecs) => {
	const scope = new ComponentScope("bench");
	for (const spec of specs) scope.registerComponent(spec);
	return scope;
};

// The colours and the faces of the page it is in, from the custom properties a page may set
// (--fg, --bg, --muted, --line, --line-strong, --subtle, --hover, --bad, --good, --font-mono), and
// from its text and scheme when the page sets none. What a bench and a playground are drawn with.
export const paletteStyles = `	--pg-fg: var(--fg, CanvasText);
	--pg-bg: var(--bg, Canvas);
	--pg-muted: var(--muted, color-mix(in srgb, currentColor 60%, transparent));
	--pg-line: var(--line, color-mix(in srgb, currentColor 12%, transparent));
	--pg-strong: var(--line-strong, color-mix(in srgb, currentColor 22%, transparent));
	--pg-subtle: var(--subtle, color-mix(in srgb, currentColor 3%, transparent));
	--pg-hover: var(--hover, color-mix(in srgb, currentColor 7%, transparent));
	--pg-bad: var(--bad, light-dark(#d93036, #ff6166));
	--pg-good: var(--good, light-dark(#297a3a, #62c073));
	--pg-mono: var(--font-mono, ui-monospace, Menlo, Consolas, monospace);
`;

// How it looks. Its text is in the page's --font-sans when it sets one.
export const benchStyles = `
.bench {
${paletteStyles}	display: flex; flex-direction: column; min-width: 0; min-height: 0; height: 100%;
	color: var(--pg-fg); background: var(--pg-bg);
}
.bench * { box-sizing: border-box; }
.bench [hidden] { display: none !important; }
.bench nav {
	display: flex; align-items: stretch; gap: 0.25rem; min-height: 2.5rem; padding: 0 0.5rem;
	overflow-x: auto; border-bottom: 1px solid var(--pg-line); background: var(--pg-subtle);
}
.bench button { font: inherit; color: inherit; cursor: pointer; }
.bench nav button {
	border: 0; border-radius: 0; background: none; padding: 0 0.6rem; white-space: nowrap;
	color: var(--pg-muted); box-shadow: inset 0 -2px 0 transparent; transition: color 0.15s;
}
.bench nav button:hover, .bench .tab.current { color: var(--pg-fg); }
.bench .tab.current { box-shadow: inset 0 -2px 0 var(--pg-fg); }
.bench :focus-visible { outline: 2px solid var(--pg-fg); outline-offset: -2px; }
.bench .panel { flex: 1; min-height: 0; overflow: auto; padding: 1rem 1.25rem; }
/* The stage's acts scroll by themselves, under what is shown, which stays where it is: the
   panel scrolls only when what is shown leaves them less than a few lines. */
.bench .panel.stage { display: flex; flex-direction: column; }
.bench .panel.stage > * { flex: none; }
.bench .panel.stage > .run { flex: 1 1 0; min-height: 6rem; overflow: auto; }
.bench .failure {
	margin: 0; padding: 0.6rem 1rem; max-height: 40%; overflow: auto; white-space: pre-wrap;
	color: var(--pg-bad); background: color-mix(in srgb, var(--pg-bad) 6%, transparent);
	border-bottom: 1px solid var(--pg-line); font: 12px/1.5 var(--pg-mono);
}
.bench .controls {
	display: flex; flex-wrap: wrap; gap: 0.5rem 0.9rem; align-items: center; margin: 0 0 1rem;
	font-size: 13px;
}
.bench .controls button, .bench .asked button, .bench .clock button, .bench .explore button {
	border: 1px solid var(--pg-strong); border-radius: 6px; background: var(--pg-bg);
	padding: 0.15rem 0.6rem; transition: background 0.15s;
}
.bench .controls button:hover, .bench .asked button:hover, .bench .clock button:hover,
.bench .explore button:hover { background: var(--pg-hover); }
.bench button:disabled { cursor: default; opacity: 0.4; }
.bench .stepper { display: inline-flex; gap: 0.25rem; align-items: center; }
.bench .at { color: var(--pg-muted); padding: 0 0.3rem; font-variant-numeric: tabular-nums; }
.bench select, .bench .asked input {
	font: inherit; color: inherit; background: var(--pg-bg); max-width: 100%;
	border: 1px solid var(--pg-strong); border-radius: 6px; padding: 0.2rem 0.5rem;
}
.bench select { cursor: pointer; }
.bench .asked input { width: 100%; margin: 0 0 0.4rem; }
.bench .asked, .bench .clock, .bench .run, .bench .broken {
	margin: 1rem 0 0; padding: 0.75rem 0 0; border-top: 1px solid var(--pg-line); font-size: 13px;
}
.bench .asked li, .bench .clock { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
.bench .asked .act { flex: 1; min-width: 8rem; font-family: var(--pg-mono); font-size: 12px; }
.bench h3 { margin: 0 0 0.4rem; font: inherit; font-weight: 600; }
.bench .state h3, .bench .explore h3 { margin-top: 1rem; }
.bench .state h3:first-child { margin-top: 0; }
.bench ul, .bench ol { margin: 0; padding: 0; list-style: none; }
.bench li { padding: 0.15rem 0 0.15rem 1.2rem; }
.bench .run li[aria-current="true"] { box-shadow: inset 2px 0 0 var(--pg-fg); }
.bench .why { display: block; font-size: 13px; }
.bench .note, .bench .none, .bench .skipped, .bench .why, .bench .place { color: var(--pg-muted); }
.bench .note, .bench .carried { font-size: 13px; margin: 0 0 1rem; color: var(--pg-muted); }
.bench .carried li { padding-left: 0; }
.bench .story { padding: 0 0 0.9rem; margin: 0 0 0.9rem; border-bottom: 1px solid var(--pg-line); }
.bench .story:last-child { border-bottom: 0; margin-bottom: 0; }
.bench .story .open { border: 0; background: none; padding: 0; font-weight: 600; text-align: left; }
.bench .story.ok .open { color: var(--pg-good); }
.bench .story.failed .open, .bench .failed, .bench .error, .bench .broken, .bench .error .place {
	color: var(--pg-bad);
}
.bench pre.data, .bench pre.text, .bench .records, .bench .covered, .bench .missing {
	margin: 0; font: 12px/1.6 var(--pg-mono); white-space: pre-wrap; overflow-wrap: anywhere;
}
.bench pre.text {
	padding: 0.6rem 0.75rem; border: 1px solid var(--pg-line); border-radius: 6px;
	background: var(--pg-subtle);
}
.bench .records li, .bench .covered li, .bench .missing li { padding-left: 0; }
.bench .lint li { padding: 0.4rem 0; border-bottom: 1px solid var(--pg-line); }
.bench .place { display: block; font: 12px/1.5 var(--pg-mono); }
.storybook { display: grid; grid-template-columns: minmax(8rem, 14rem) minmax(0, 1fr); height: 100%; }
.storybook > .books {
	display: flex; flex-direction: column; align-items: stretch; gap: 0; padding: 0.5rem 0;
	overflow: auto; border-right: 1px solid var(--line, color-mix(in srgb, currentColor 12%, transparent));
}
.storybook > .books button {
	font: inherit; color: inherit; cursor: pointer; text-align: left; border: 0; background: none;
	padding: 0.35rem 1rem; opacity: 0.65;
}
.storybook > .books button:hover, .storybook > .books .current { opacity: 1; }
.storybook > .books .current { font-weight: 600; }
`;

// What every app a bench shows starts from, before its example's own styles: its controls as
// the page's (examples/site.css), so an example's styles say only how it is laid out. In a
// layer: what an app says of a control wins whatever its selector, and so does css made of its
// class names, which is layered too (Tailwind's). The layer is after Tailwind's base, which
// takes the look off every control, and before its components and utilities: an app with no
// class names of its own still has these controls where that css is beside them.
export const placeStyles = `
@layer theme, base, place, components, utilities;
@layer place {
:host { display: block; }
button, input, select, textarea { font: inherit; color: inherit; }
button, select {
	cursor: pointer; background: var(--bg, transparent); padding: 0.3rem 0.75rem;
	border: 1px solid var(--line-strong, color-mix(in srgb, currentColor 22%, transparent));
	border-radius: var(--radius, 6px); transition: background 0.15s;
}
button:hover, select:hover { background: var(--hover, color-mix(in srgb, currentColor 7%, transparent)); }
button:disabled { cursor: default; opacity: 0.5; }
input:not([type="checkbox"], [type="radio"]), textarea {
	background: var(--bg, transparent); padding: 0.3rem 0.6rem;
	border: 1px solid var(--line-strong, color-mix(in srgb, currentColor 22%, transparent));
	border-radius: var(--radius, 6px);
}
input[type="checkbox"], input[type="radio"] { accent-color: var(--fg, currentColor); }
:focus-visible { outline: 2px solid var(--fg, currentColor); outline-offset: 2px; }
h1, h2, h3 { font-weight: 600; letter-spacing: -0.02em; }
}
`;
