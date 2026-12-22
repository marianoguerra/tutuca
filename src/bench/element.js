// A bench in a page: `<tutuca-bench src="examples/counters/stories.js">` shows the example a
// module says, live, with what is known of it around it, and `<tutuca-storybook>` one of many,
// each said by a link inside it:
//
//   <tutuca-storybook>
//     <a href="examples/counters/stories.js">Counters</a>
//     <a href="examples/kanban/stories.js">Kanban</a>
//   </tutuca-storybook>
//
// What joins them to a page is a `Stage`: it has the subject (`bench/subject`), answers what
// the bench's components ask of it (`bench/ui`), shows it in the place they leave for it, and
// lets time pass. What a page has is given: its window, and what imports a module.
import { Dom } from "../extra/environment.js";
import { answer, app, pageTarget } from "../porcelain/app.js";
import { message } from "../porcelain/message.js";
import { path } from "../porcelain/path.js";
import { MargauiStyles } from "../util/margaui.js";
import { APP_WANTED, defineAppElement, placeElementIn } from "./app-element.js";
import { exampleOf } from "./example.js";
import { Subject } from "./subject.js";
import { BENCH_TABS, BenchAsk, benchScope, benchSpecs, benchStyles, placeStyles } from "./ui.js";

// How often the time that passed is told to what is on the bench, in milliseconds.
export const TICK = 50;

// The css of the class names the views use, of every example on a page: one stylesheet,
// compiled by what the page gives (margaui's `compile`), which every place adopts. The examples
// of a page are taken to be of one project, whose class names mean one thing in all of them.
// What is read before anything is shown is compiled once; a view defined later with names it
// hadn't compiles it again, and every place has the new css.
export class ClassSheet {
	constructor(window, compile) {
		this.sheet = new window.CSSStyleSheet();
		const { sheet } = this;
		// Where MargauiStyles writes the css: here, the sheet, with the page's theme over it.
		const style = {
			set textContent(css) {
				sheet.replaceSync(`${css}\n${pageTheme(window, css)}`);
			},
		};
		this.styles = new MargauiStyles(compile, style);
	}
	// Resolves once the sheet has the css of every name read.
	get ready() {
		return this.styles.ready;
	}
	// The names of the views of each example, read from a target that shows nothing.
	read(...examples) {
		for (const example of examples) this.styles.watch(example.target())();
	}
	// The names of a target's views, and of each it is given later. Stops when what it returns
	// is called.
	watch(target) {
		return this.styles.watch(target);
	}
	// The place has the sheet, after its own styles.
	adoptBy(place) {
		const root = place.container.getRootNode();
		const adopted = root.adoptedStyleSheets ?? [];
		if (!adopted.includes(this.sheet)) root.adoptedStyleSheets = [...adopted, this.sheet];
	}
}

// The custom properties the css gives a place (`:host`) that the page says too, inherited from
// the page: margaui's css gives each shadow root its default theme, the light one, which would
// hide the page's (a dark one) from every place. Unlayered, it wins over margaui's layers; what
// the page doesn't say keeps margaui's default. `inherit` follows the page as it changes (when
// it prefers dark), and so does whether a name is said: it is read when the css is made.
export const pageTheme = (window, css) => {
	const root = window.getComputedStyle(window.document.documentElement);
	const names = new Set(css.match(/--[\w-]+(?=\s*:)/g));
	const said = [...names].filter((name) => root.getPropertyValue(name).trim() !== "");
	return said.length === 0 ? "" : `:host { ${said.map((name) => `${name}: inherit;`).join(" ")} }`;
};

// What joins a subject to the bench that shows it, in a window. `tell(name, args)` sends a
// message to the bench's component, wherever whoever made the stage keeps it.
export class Stage {
	constructor(window, { tell, live = true, classes = null }) {
		this.window = window;
		this.tell = tell;
		this.live = live;
		this.classes = classes; // The page's ClassSheet: null when its views have no css made.
		this.unwatch = null; // Stops watching the views of what is shown, while one is.
		this.subject = null;
		this.count = 0; // How many subjects it had: each is shown in a place of its own.
		// The wait for the next look at the time, while something waits for it: null when
		// nothing does, so that a page with nothing to wait for has nothing pending.
		this.ticking = null;
		this.ticked = 0;
	}
	// Who answers what a bench asks: given to the app the bench is in (`app({ asks })`).
	get asks() {
		return [answer(BenchAsk, ({ op, args }) => this.perform(op, args))];
	}
	perform(op, args) {
		if (this.subject === null) throw new Error("Nothing is on the bench");
		const said = this.subject.perform(op, args);
		this.tick();
		return said;
	}
	// An example is put on the bench, in place of the one before. `carry` says whether it
	// goes on from where that one was left, when something was done to it by hand: what
	// didn't fit the new one is said (bench/example's `start`).
	put(example, { carry = false } = {}) {
		const before = this.subject;
		const subject = new Subject(example, {
			live: this.live,
			requestTurn: (run) => this.window.setTimeout(run, 0),
		});
		const title = subject.titles.includes(before?.title) ? before.title : subject.titles[0];
		// Both may be in one scope, where one at a time says who answers.
		before?.forgetAnswerers();
		try {
			if (carry && before?.session != null && before.isTouched && title === before.title) {
				const from = { root: before.driver.root, example: before.example };
				subject.start(title, example.start(title, from));
			} else subject.start(title);
		} catch (error) {
			// The one before stays.
			subject.leave();
			before?.sayAnswerers();
			throw error;
		}
		before?.leave();
		subject.onChange = () => {
			this.tell("look", {});
			this.tick();
		};
		this.subject = subject;
		this.count += 1;
		this.tell("subject", { stage: this.count });
		this.tick();
		return subject;
	}
	// The subject, shown in the place the bench left for it: on the page, where it was.
	show(place) {
		const { subject, window } = this;
		if (subject === null || subject.session === null) return;
		const { example } = subject;
		// The controls as the page has them, before what the example says of its own.
		place.addStyles(placeStyles);
		if (example.styles !== "") place.addStyles(example.styles);
		this.classes?.adoptBy(place);
		subject.environment = new Dom(window, () => {
			place.container.replaceChildren();
			const target = pageTarget(place.container, example);
			this.unwatch?.();
			this.unwatch = this.classes?.watch(target) ?? null;
			return target;
		});
		subject.replay(subject.cursor);
		const { host, target } = subject.driver;
		place.show({ host, target, stop: () => subject.leave() });
		this.tell("look", {});
		this.tick();
	}
	// Time passes by itself while what is on it waits for some: it is looked at again in a
	// while, and told how long that was.
	tick() {
		if (this.ticking !== null || !this.subject?.isWaiting) return;
		this.ticked = this.window.performance.now();
		this.ticking = this.window.setTimeout(() => {
			this.ticking = null;
			const { subject } = this;
			if (subject?.session == null) return;
			const now = this.window.performance.now();
			if (subject.tick(Math.max(1, now - this.ticked))) this.tell("look", {});
			this.tick();
		}, TICK);
	}
	leave() {
		this.unwatch?.();
		this.unwatch = null;
		if (this.ticking !== null) this.window.clearTimeout(this.ticking);
		this.ticking = null;
		this.subject?.leave();
		this.subject = null;
	}
}

// What an element with a bench in it is made from, in a window: an app of its own components
// and the stage that has the example, shown (`showUi`) when it joins a page and stopped when
// it is out of it. One says what it shows in `start`, and where its bench is in `benchPath`.
export const stageElementIn = (window) =>
	class StageElement extends placeElementIn(window) {
		ui = null; // The app of its own components: null while it is out of a page.
		stage = null; // What has the example on it, and shows it.
		loads = 0; // How many loads were started: one that another overtook is left out.
		// What is being loaded and put on: for whoever waits for it (a test).
		ready = Promise.resolve();
		connectedCallback() {
			if (this.ui === null) this.start();
		}
		start() {
			throw new Error("It doesn't say what it shows");
		}
		// The path to the bench in the root.
		get benchPath() {
			return path();
		}
		// The bench's panel it starts on, by its name: the stage when it is of none.
		get tab() {
			const asked = this.getAttribute("tab");
			return BENCH_TABS.includes(asked) ? asked : "stage";
		}
		// Shows an app of `root` with a stage for its bench, styled by `styles`. The rest is `app`'s.
		showUi({ styles, classes = null, ...options }) {
			const style = this.ownerDocument.createElement("style");
			style.textContent = styles;
			const container = this.contain(style);
			this.stage = new Stage(window, {
				live: !this.hasAttribute("paused"),
				classes,
				tell: (name, args) => this.ui?.host.send(this.benchPath, message(name, args)),
			});
			this.ui = app({
				container,
				asks: this.stage.asks,
				requestTurn: (run) => window.setTimeout(run, 0),
				...options,
			});
			// The place in the bench's view asks: it is answered here, and nowhere further out.
			container.addEventListener(APP_WANTED, (event) => {
				event.stopPropagation();
				this.stage?.show(event.detail);
			});
		}
		leave() {
			if (this.ui === null) return;
			this.stage.leave();
			this.stage = null;
			this.ui.stop();
			this.ui = null;
		}
		// An address, relative to the page's.
		urlOf(src) {
			return new URL(src, this.ownerDocument.baseURI).href;
		}
	};

// Defines `<tutuca-bench>` and `<tutuca-storybook>` in a window, once, and gives their
// classes; and `<tutuca-app>`, which they show the subject in. `importModule(url)` imports a
// module: `import()` unless given. `compileClasses(names)` gives the css of class names (what
// margaui's `compile` does): given, the views of every example on the page are read and their
// css is one stylesheet, made before the first is shown (ClassSheet).
export const defineBenchElements = (
	window,
	{ importModule = (url) => import(url), compileClasses = null } = {},
) => {
	const defined = window.customElements.get("tutuca-bench");
	if (defined !== undefined)
		return {
			BenchElement: defined,
			StorybookElement: window.customElements.get("tutuca-storybook"),
		};
	defineAppElement(window);
	const classes = compileClasses === null ? null : new ClassSheet(window, compileClasses);
	// What both are: an app of the bench's components, and a module to load.
	class Holder extends stageElementIn(window) {
		// The names of the views of every example it may show, read: what is shown waits for it.
		collected = Promise.resolve();
		// What it shows, and what it does first: each says its own.
		makeRoot(_scope) {
			throw new Error("It doesn't say what it shows");
		}
		begin() {}
		start() {
			this.showUi({
				root: this.makeRoot(benchScope()),
				specs: benchSpecs,
				classes,
				styles: `:host { display: block; height: var(--bench-height, 32rem);
	font: 14px/1.5 var(--font-sans, ui-sans-serif, system-ui, sans-serif); }
:host > div { height: 100%; border: 1px solid var(--line, color-mix(in srgb, currentColor 12%, transparent));
	border-radius: 8px; overflow: hidden; }
${benchStyles}`,
				on: { bookWanted: ({ src }) => void this.load(src) },
			});
			this.begin();
		}
		// Imports the example at an address, relative to the page's, and puts it on the bench,
		// once its css is made. Another load started meanwhile wins, whichever ends first.
		load(src) {
			const url = this.urlOf(src);
			const at = ++this.loads;
			const failed = (error) => {
				if (at !== this.loads || this.stage === null) return;
				this.stage.tell("failed", { why: String(error) });
			};
			this.ready = Promise.resolve()
				.then(() => importModule(url))
				.then(async (module) => {
					const example = exampleOf(module);
					if (classes !== null) {
						await this.collected;
						// Of one read already, nothing new: the css isn't made again.
						classes.read(example);
						await classes.ready;
					}
					if (at === this.loads && this.stage !== null) this.stage.put(example);
				})
				.catch(failed);
			return this.ready;
		}
	}
	class BenchElement extends Holder {
		makeRoot(scope) {
			return scope.make("Bench", { tab: this.tab });
		}
		begin() {
			const src = this.getAttribute("src");
			if (src !== null) void this.load(src);
		}
	}
	class StorybookElement extends Holder {
		get benchPath() {
			return path("bench");
		}
		makeRoot(scope) {
			return scope.make("Storybook", { bench: scope.make("Bench", { tab: "stage" }) });
		}
		// The books are the links inside it: each by what it says and where it leads.
		begin() {
			const books = [...this.querySelectorAll("a[href]")].map((link) => ({
				title: link.textContent.trim(),
				src: link.getAttribute("href"),
			}));
			if (classes !== null) this.collected = this.collect(books);
			this.ui.host.send(path(), message("listed", { books }));
		}
		// Every book is imported, and the names of all their views read at once: their css is
		// made once. One that can't be imported is left out here, and said when it is opened.
		async collect(books) {
			const imported = await Promise.all(
				books.map(({ src }) =>
					Promise.resolve()
						.then(() => importModule(this.urlOf(src)))
						.then(exampleOf)
						.catch(() => null),
				),
			);
			classes.read(...imported.filter((example) => example !== null));
			await classes.ready.catch(() => {});
		}
	}
	window.customElements.define("tutuca-bench", BenchElement);
	window.customElements.define("tutuca-storybook", StorybookElement);
	return { BenchElement, StorybookElement };
};
