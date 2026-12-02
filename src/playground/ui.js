// What a playground shows around its editor, as components: the files of the example, the
// tabs, the app of the story shown and which that is, each story as it ran, what lint found,
// and why the source failed when it did.
// No DOM is touched here: it is an app as any other, shown by whoever has a page
// (playground/element), which is told what it can't do itself with a notification:
// `runWanted`, `resetWanted`, `fileOpened`.
import { component } from "../porcelain/component.js";
import { messages } from "../porcelain/message.js";
import { Schema } from "../porcelain/schema.js";
import { html } from "../porcelain/tags.js";

// What an app is shown in: a custom element, so none of html's tags.
const tutucaApp = html.tagFunction("tutuca-app");

// A story as it ran, as values: what became of each act, and why.
export const storySaid = (run) => ({
	title: run.story.title,
	ok: run.ok,
	acts: run.results.map((result) => ({
		text: result.act === null ? "at the start" : `${result.number}. ${result.act}`,
		outcome: result.outcome,
		why: result.why,
	})),
});
// Something lint found, as values.
export const issueSaid = (issue) => ({
	level: issue.level,
	place: issue.place,
	message: issue.message,
});

const Act = Schema.Struct({ text: Schema.String, outcome: Schema.String, why: Schema.String });
const StoryRun = { title: Schema.String, ok: Schema.Boolean, acts: Schema.Array(Act) };
const Issue = Schema.Struct({
	level: Schema.String,
	place: Schema.String,
	message: Schema.String,
});
const Tab = Schema.Literals(["app", "stories", "lint"]);

export const storyRunSpec = component({
	name: "StoryRun",
	model: Schema.Struct(StoryRun),
}).make({
	view: (h, m) =>
		h.div(
			{ class: h.if(m.ok, "story ok", "story failed") },
			h.h3(h.if(m.ok, "✓ ", "✗ "), m.title),
			h.ul(
				m.acts.each((act) =>
					h.li(
						{ class: h.among(act.outcome, ["ok", "failed", "skipped"]) },
						h.span({ class: "act" }, act.text),
						h.if(act.why, h.span({ class: "why" }, act.why)),
					),
				),
			),
		),
});

// What whoever has the page tells it, and what it does itself.
const Msg = messages({
	sourced: { files: Schema.Array(Schema.String) },
	ran: {
		stories: Schema.Array(Schema.Struct(StoryRun)),
		issues: Schema.Array(Issue),
		titles: Schema.Array(Schema.String),
	},
	showStory: { title: Schema.String },
	carried: { changes: Schema.Array(Schema.String) },
	failed: { why: Schema.String },
	openFile: { name: Schema.String },
	run: {},
	reset: {},
	showTab: { tab: Tab },
	toggleCode: {},
});
// What it wants of whoever has the page.
const Wanted = messages({ runWanted: {}, resetWanted: {}, fileOpened: { name: Schema.String } });

// A query that says yes or no of a name.
const OfName = { args: [Schema.String], returns: Schema.Boolean };

export const playgroundSpec = component({
	name: "Playground",
	model: Schema.Struct({
		// The files of the example by name, and the one in the editor.
		files: Schema.Array(Schema.String),
		open: Schema.String,
		isCollapsed: Schema.Boolean,
		tab: Tab,
		// How many times the source ran: the app shown is the last run's.
		runs: Schema.Int,
		// What can be shown of the example, by name (its stories), and the one that is.
		titles: Schema.Array(Schema.String),
		shown: Schema.String,
		// What making the state of the run before again did to what didn't fit, a line each.
		carried: Schema.Array(Schema.String),
		stories: Schema.Array(Schema.Component(storyRunSpec)),
		issues: Schema.Array(Issue),
		// Why the source as it is now gives nothing to show: "" when it does.
		failure: Schema.String,
	}),
	messages: Msg,
	notifies: Wanted,
	queries: {
		isOpen: OfName,
		appName: Schema.String,
		isShown: OfName,
		hasChoice: Schema.Boolean,
		hasCarried: Schema.Boolean,
		hasRun: Schema.Boolean,
		isTab: OfName,
		hidesTab: OfName,
		hasStories: Schema.Boolean,
		hasIssues: Schema.Boolean,
		storiesLabel: Schema.String,
		lintLabel: Schema.String,
	},
}).make({
	queries: {
		isOpen(name) {
			return this.open === name;
		},
		// The name the place asks with: another each run and each story, so each is asked for.
		get appName() {
			return `run ${this.runs}: ${this.shown}`;
		},
		isShown(title) {
			return this.shown === title;
		},
		// One alone is shown without saying which.
		get hasChoice() {
			return this.titles.length > 1;
		},
		get hasCarried() {
			return this.carried.length > 0;
		},
		get hasRun() {
			return this.runs > 0;
		},
		isTab(tab) {
			return this.tab === tab;
		},
		hidesTab(tab) {
			return this.tab !== tab;
		},
		get hasStories() {
			return this.stories.length > 0;
		},
		get hasIssues() {
			return this.issues.length > 0;
		},
		get storiesLabel() {
			const ok = this.stories.filter((story) => story.ok).length;
			return this.hasStories ? `Stories ${ok}/${this.stories.length}` : "Stories";
		},
		get lintLabel() {
			return this.hasIssues ? `Lint ${this.issues.length}` : "Lint";
		},
	},
	on: {
		// The files of an example, as they were fetched: the first is the one edited.
		sourced: (draft, { files }) => {
			draft.files = files;
			draft.open = files[0] ?? "";
		},
		// The source ran: what its stories did and what lint found in it.
		// The story shown stays the one shown when the source still has it.
		ran: (draft, { stories, issues, titles }) => {
			draft.runs += 1;
			draft.failure = "";
			draft.titles = titles;
			if (!titles.includes(draft.shown)) draft.shown = titles[0] ?? "";
			draft.carried = [];
			draft.stories = stories.map((story) => storyRunSpec.make(story));
			draft.issues = issues;
		},
		// Another story is the one shown.
		showStory: (draft, { title }) => {
			if (!draft.titles.includes(title)) return;
			draft.shown = title;
			draft.carried = [];
		},
		// What was shown was made again from the run before: what that did.
		carried: (draft, { changes }) => {
			draft.carried = changes;
		},
		// It didn't: what was shown stays, with why beside it.
		failed: (draft, { why }) => {
			draft.failure = why;
		},
		openFile: (draft, { name }, context) => {
			draft.open = name;
			context.notify(Wanted.fileOpened({ name }));
		},
		run: (_draft, _args, context) => {
			context.notify(Wanted.runWanted());
		},
		reset: (_draft, _args, context) => {
			context.notify(Wanted.resetWanted());
		},
		showTab: (draft, { tab }) => {
			draft.tab = tab;
		},
		toggleCode: (draft) => {
			draft.isCollapsed = !draft.isCollapsed;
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
		return h.div(
			{ class: h.if(m.isCollapsed, "playground collapsed", "playground") },
			h.section(
				{ class: "code", hidden: m.isCollapsed },
				h.nav(
					{ class: "files" },
					m.files.each((name) =>
						h.button(
							{
								class: h.if(m.isOpen(name), "file open", "file"),
								"on:click": Msg.openFile.with({ name }),
							},
							name,
						),
					),
				),
				// The editor is the page's to give: whatever it puts in this slot.
				h.div({ class: "editor" }, h.slot({ name: "editor" })),
				h.div(
					{ class: "bar" },
					h.button({ class: "run", title: "Ctrl+Enter", "on:click": Msg.run() }, "Run"),
					h.button({ "on:click": Msg.reset() }, "Reset"),
					h.span({ class: "hint" }, "Ctrl+Enter runs"),
				),
			),
			h.section(
				{ class: "shown" },
				h.nav(
					{ class: "tabs" },
					h.button(
						{ class: "toggle", "on:click": Msg.toggleCode() },
						h.if(m.isCollapsed, "Show code", "Hide code"),
					),
					tab("app", "App"),
					tab("stories", m.storiesLabel),
					tab("lint", m.lintLabel),
				),
				h.if(m.failure, h.pre({ class: "failure", role: "alert" }, m.failure)),
				// The app stays where it is while another tab is looked at: hidden, not gone.
				h.div(
					{ class: "panel app", hidden: m.hidesTab("app") },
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
						m.hasCarried,
						h.ul(
							{ class: "carried" },
							m.carried.each((line) => h.li(line)),
						),
					),
					h.if(m.hasRun, tutucaApp({ name: m.appName })),
				),
				h.div(
					{ class: "panel stories", hidden: m.hidesTab("stories") },
					h.if(
						m.hasStories,
						h.div(m.stories.renderEach()),
						h.p({ class: "none" }, "No stories: the example says no book."),
					),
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
			),
		);
	},
});

// The components of the playground: what its app is given the views of.
export const playgroundSpecs = [storyRunSpec, playgroundSpec];

// How it looks. It takes the colours of the page it is in (the text's, and the page's own
// scheme, light or dark), so it says none but for what failed and what passed.
export const playgroundStyles = `
:host { display: block; container-type: inline-size; font: 14px/1.4 system-ui, sans-serif; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
.playground {
	--line: color-mix(in srgb, currentColor 22%, transparent);
	--bad: light-dark(#b3261e, #f2b8b5);
	--good: light-dark(#1e6b3a, #8fd6a8);
	display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
	height: var(--playground-height, 24rem); border: 1px solid var(--line);
}
.playground.collapsed { grid-template-columns: minmax(0, 1fr); }
.code, .shown { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.code { border-right: 1px solid var(--line); }
nav, .bar { display: flex; flex-wrap: wrap; gap: 0.25rem; align-items: center; padding: 0.3rem; }
nav { border-bottom: 1px solid var(--line); }
.bar { border-top: 1px solid var(--line); }
button {
	font: inherit; color: inherit; background: none; cursor: pointer;
	border: 1px solid transparent; border-radius: 3px; padding: 0.15rem 0.55rem;
}
button:hover { border-color: var(--line); }
.file.open, .tab.current, .run { border-color: currentColor; }
.toggle { margin-right: auto; }
.hint, .none, .skipped { opacity: 0.6; }
.hint { margin-left: auto; font-size: 0.85em; }
.editor { flex: 1; min-height: 0; overflow: auto; display: flex; }
::slotted(*) { flex: 1; min-width: 0; }
.panel { flex: 1; min-height: 0; overflow: auto; padding: 0.8rem; }
.failure {
	margin: 0; padding: 0.5rem 0.8rem; max-height: 40%; overflow: auto; white-space: pre-wrap;
	color: var(--bad); border-bottom: 1px solid var(--line); font: 12px/1.4 ui-monospace, monospace;
}
h3 { margin: 0 0 0.3rem; font: inherit; font-weight: 600; }
ul { margin: 0 0 1rem; padding: 0; list-style: none; }
li { padding: 0.1rem 0 0.1rem 1.2rem; }
.why { display: block; }
select { font: inherit; color: inherit; background: none; max-width: 100%; margin: 0 0 0.8rem; }
.carried { font-size: 0.85em; opacity: 0.75; }
.carried li { padding-left: 0; }
.story.ok h3 { color: var(--good); }
.story.failed h3, .failed, .error .place { color: var(--bad); }
.place { display: block; font: 12px/1.4 ui-monospace, monospace; }
@container (max-width: 640px) {
	.playground { grid-template-columns: minmax(0, 1fr); height: auto; }
	.code { border-right: none; border-bottom: 1px solid var(--line); }
	.editor { height: var(--playground-height, 24rem); flex: none; }
	.panel { min-height: 8rem; }
}
`;
