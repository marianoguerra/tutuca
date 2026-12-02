// An editor of CodeMirror, for a playground: what `definePlaygroundElement` is given as
// `editor`. Each file keeps its own state, so what was undone in one is still there after
// another was looked at. It follows the page's scheme, light or dark.
import {
	basicSetup,
	Compartment,
	EditorState,
	EditorView,
	indentUnit,
	indentWithTab,
	javascript,
	keymap,
	oneDark,
} from "../../dist/codemirror.js";

const LOOK = EditorView.theme({
	"&": { height: "100%", fontSize: "12px", backgroundColor: "transparent" },
	".cm-scroller": { fontFamily: "ui-monospace, Menlo, Consolas, monospace", lineHeight: "1.5" },
	".cm-gutters": { backgroundColor: "transparent", border: "none" },
	"&.cm-focused": { outline: "none" },
});

export class CodeMirrorEditor {
	constructor(document) {
		const window = document.defaultView;
		this.element = document.createElement("div");
		this.element.style.cssText = "height:100%;min-height:0;overflow:hidden";
		this.states = new Map(); // The state of each file that isn't the one shown.
		this.shown = null;
		this.onRun = () => {};
		const dark = window.matchMedia("(prefers-color-scheme: dark)");
		this.scheme = new Compartment();
		this.extensions = [
			keymap.of([{ key: "Mod-Enter", run: () => this.run() }, indentWithTab]),
			basicSetup,
			javascript(),
			indentUnit.of("\t"),
			EditorState.tabSize.of(2),
			LOOK,
			this.scheme.of(dark.matches ? oneDark : []),
		];
		this.view = new EditorView({ parent: this.element, root: document });
		this.dark = dark;
		this.onScheme = () => {
			const effects = this.scheme.reconfigure(dark.matches ? oneDark : []);
			this.view.dispatch({ effects });
		};
		dark.addEventListener("change", this.onScheme);
	}
	// Ctrl+Enter is handled here: the key does nothing else.
	run() {
		this.onRun();
		return true;
	}
	stateOf(text) {
		return EditorState.create({ doc: text, extensions: this.extensions });
	}
	setText(name, text) {
		if (name === this.shown) this.view.setState(this.stateOf(text));
		else this.states.set(name, this.stateOf(text));
	}
	textOf(name) {
		const state = name === this.shown ? this.view.state : this.states.get(name);
		return state?.doc.toString();
	}
	show(name) {
		if (name === this.shown) return;
		if (this.shown !== null) this.states.set(this.shown, this.view.state);
		this.shown = name;
		this.view.setState(this.states.get(name) ?? this.stateOf(""));
		this.states.delete(name);
	}
	clear() {
		this.states.clear();
		this.shown = null;
		this.view.setState(this.stateOf(""));
	}
	destroy() {
		this.dark.removeEventListener("change", this.onScheme);
		this.view.destroy();
		this.element.remove();
	}
}
