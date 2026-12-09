// An editor beside the app its source gives: `<tutuca-playground src="examples/tour/counter.js">`.
// It joins what the modules before it are: the files of an example (./sources.js) in an
// editor, the example they say when they are imported (./example.js), and around both the
// playground's own app (./ui.js), which shows the example's in a place (./app-element.js).
//
// What a page has is given: its window, what fetches, what edits. Nothing here reaches for one.
import { app } from "../porcelain/app.js";
import { message } from "../porcelain/message.js";
import { path } from "../porcelain/path.js";
import { APP_WANTED, defineAppElement, placeElementIn } from "./app-element.js";
import { exampleOf } from "./example.js";
import { linkSources, loadSources } from "./sources.js";
import {
	issueSaid,
	placeStyles,
	playgroundSpec,
	playgroundSpecs,
	playgroundStyles,
	storySaid,
} from "./ui.js";

// What a playground edits its files with: an `element` to put in the page, the text of each
// file by name (`setText`, `textOf`), which one is being edited (`show`), `clear` to drop
// every file before another example's are set, `destroy` when it leaves the page, and `onRun`,
// called when whoever edits asks for a run from the keyboard. This one is a `<textarea>`: what
// is used when no other is given.
export class TextareaEditor {
	constructor(document) {
		this.element = document.createElement("textarea");
		this.element.spellcheck = false;
		this.element.setAttribute("aria-label", "Source");
		this.element.style.cssText =
			"border:0;outline:0;resize:none;padding:0.6rem;tab-size:2;white-space:pre;" +
			"background:transparent;color:inherit;" +
			"font:12.5px/1.6 var(--font-mono,ui-monospace,Menlo,Consolas,monospace)";
		this.texts = new Map(); // The text of each file that isn't the one shown.
		this.shown = null;
		this.onRun = () => {};
		this.element.addEventListener("keydown", (event) => this.onKey(event));
	}
	onKey(event) {
		if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
			event.preventDefault();
			this.onRun();
		} else if (event.key === "Tab" && !event.shiftKey) {
			// A tab is written, as the source is indented with them; the focus stays.
			event.preventDefault();
			const { selectionStart, selectionEnd } = this.element;
			this.element.setRangeText("\t", selectionStart, selectionEnd, "end");
		}
	}
	setText(name, text) {
		if (name === this.shown) this.element.value = text;
		else this.texts.set(name, text);
	}
	textOf(name) {
		return name === this.shown ? this.element.value : this.texts.get(name);
	}
	show(name) {
		if (name === this.shown) return;
		if (this.shown !== null) this.texts.set(this.shown, this.element.value);
		this.shown = name;
		this.element.value = this.texts.get(name) ?? "";
		this.texts.delete(name);
	}
	clear() {
		this.texts.clear();
		this.shown = null;
		this.element.value = "";
	}
	destroy() {
		this.element.remove();
	}
}

// Defines `<tutuca-playground>` in a window, once, and gives its class; and `<tutuca-app>`,
// which it shows the example in.
// - `editor(document)` gives what the files are edited with: a `TextareaEditor` unless given.
// - `fetch(url)` gets a file: the window's unless given.
// - `importModule(url)` imports what was linked, and `makeUrl(text)` and `dropUrl(url)` give
//   a text an address and take it back: `import()` and the window's `Blob` urls unless given.
export const definePlaygroundElement = (
	window,
	{
		editor = (document) => new TextareaEditor(document),
		fetch = (url) => window.fetch(url),
		importModule = (url) => import(url),
		makeUrl = (text) => {
			const blob = new window.Blob([text], { type: "text/javascript" });
			return window.URL.createObjectURL(blob);
		},
		dropUrl = (url) => window.URL.revokeObjectURL(url),
	} = {},
) => {
	const defined = window.customElements.get("tutuca-playground");
	if (defined !== undefined) return defined;
	defineAppElement(window);
	class PlaygroundElement extends placeElementIn(window) {
		ui = null; // The playground's own app: null while it is out of a page.
		editor = null;
		sources = null; // The files as they were fetched: what Reset goes back to.
		linked = null; // The addresses the example shown was imported from.
		example = null;
		// The app in the place, and where each story was left: what a run and a change of story
		// go on from. `{ title, example, app }`, and by title `{ root, example }`.
		live = null;
		left = new Map();
		started = 0; // How many runs were started: one that another overtook is left out.
		loads = 0; // How many loads were started: one that another overtook is left out too.
		// What is being fetched and run: for whoever waits for it (a test).
		ready = Promise.resolve();
		connectedCallback() {
			if (this.ui === null) this.start();
		}
		start() {
			const document = this.ownerDocument;
			const style = document.createElement("style");
			style.textContent = playgroundStyles;
			const container = this.contain(style);
			// The editor is the page's: it goes in the slot the playground's view leaves for it.
			this.editor = editor(document);
			this.editor.element.slot = "editor";
			this.editor.onRun = () => this.run();
			this.append(this.editor.element);
			const tab = this.getAttribute("tab") ?? "app";
			this.ui = app({
				root: playgroundSpec.make({ tab, isCollapsed: this.hasAttribute("collapsed") }),
				container,
				specs: playgroundSpecs,
				requestTurn: (run) => window.setTimeout(run, 0),
				on: {
					runWanted: () => this.run(),
					resetWanted: () => this.reset(),
					fileOpened: ({ name }) => this.editor.show(name),
				},
			});
			// The place in its view asks: it is answered here, and nowhere further out.
			container.addEventListener(APP_WANTED, (event) => {
				event.stopPropagation();
				this.show(event.detail);
			});
			const src = this.getAttribute("src");
			if (src !== null) void this.load(src);
		}
		leave() {
			if (this.ui === null) return;
			this.ui.stop();
			this.ui = null;
			this.editor.destroy();
			this.editor = null;
			this.linked?.drop();
			this.linked = null;
			this.example = null;
			this.forget();
		}
		// The story the playground's app says is shown, in the place that asks: from where it was
		// left, by this run or by the one before an edit, and as its story makes it when neither
		// left it. What carrying it from another run did is told.
		show(place) {
			const { example, ui } = this;
			if (example === null || ui === null) return;
			this.keep();
			const title = ui.host.root.shown;
			const { root, changes } = example.start(title, this.left.get(title) ?? null);
			// The controls as the page has them, before what the example says of its own.
			place.addStyles(placeStyles);
			this.live = { title, example, app: example.show(place, { title, root }) };
			if (changes.length > 0) this.tell("carried", { changes });
		}
		// Where the app in the place is now is where its story was left.
		keep() {
			if (this.live === null) return;
			const { title, example, app } = this.live;
			this.left.set(title, { root: app.host.root, example });
		}
		// Nothing was left anywhere: what is shown next starts as its story makes it.
		forget() {
			this.live = null;
			this.left.clear();
		}
		tell(name, args) {
			this.ui?.host.send(path(), message(name, args));
		}
		// Fetches the example at an address, relative to the page's, puts its files in the
		// editor and runs it. Another load started meanwhile wins, whichever ends first.
		load(src) {
			const entry = new URL(src, this.ownerDocument.baseURI).href;
			const at = ++this.loads;
			this.ready = loadSources(entry, { fetch }).then(
				(sources) => {
					if (at !== this.loads) return;
					this.sources = sources;
					return this.reset();
				},
				(error) => {
					if (at === this.loads) this.tell("failed", { why: String(error) });
				},
			);
			return this.ready;
		}
		// The files as they were fetched, the first in the editor, and run: nothing is carried.
		reset() {
			const { sources, editor } = this;
			if (sources === null || editor === null) return Promise.resolve();
			editor.clear();
			for (const name of sources.names) editor.setText(name, sources.textOf(name));
			editor.show(sources.names[0]);
			this.forget();
			this.tell("sourced", { files: sources.names });
			return this.run();
		}
		// The files as the editor has them, linked, imported and shown: the example they say,
		// how its stories went and what lint found. Each story goes on from where it was left.
		// What throws on the way is said instead, and what was shown stays.
		run() {
			this.ready = this.runNow();
			return this.ready;
		}
		async runNow() {
			const { sources, editor } = this;
			if (sources === null || editor === null) return;
			this.started += 1;
			const number = this.started;
			let linked = null;
			try {
				const edited = sources.names.reduce(
					(files, name) => files.withText(name, editor.textOf(name)),
					sources,
				);
				linked = linkSources(edited, { makeUrl, dropUrl });
				const example = exampleOf(await importModule(linked.entry));
				const said = {
					stories: example.runStories().map(storySaid),
					issues: example.lint().map(issueSaid),
					titles: example.titles,
				};
				// A run started after this one is the one to show, and one that left the page none.
				if (number !== this.started || this.ui === null) return linked.drop();
				this.linked?.drop();
				this.linked = linked;
				this.example = example;
				this.tell("ran", said);
			} catch (error) {
				linked?.drop();
				if (number === this.started) this.tell("failed", { why: String(error) });
			}
		}
	}
	window.customElements.define("tutuca-playground", PlaygroundElement);
	return PlaygroundElement;
};
