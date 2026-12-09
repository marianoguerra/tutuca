// An editor of CodeMirror, for a playground: what `definePlaygroundElement` is given as
// `editor`. Each file keeps its own state, so what was undone in one is still there after
// another was looked at. It is black and white, and follows the page's scheme, light or dark,
// as its colours are each a light-dark() of two.
import {
	basicSetup,
	EditorState,
	EditorView,
	HighlightStyle,
	indentUnit,
	indentWithTab,
	javascript,
	keymap,
	syntaxHighlighting,
	tags as t,
} from "../../dist/codemirror.js";

const FG = "var(--fg, light-dark(#171717, #ededed))";
const MUTED = "var(--muted, light-dark(#666, #a1a1a1))";

const LOOK = EditorView.theme({
	"&": { height: "100%", fontSize: "12.5px", backgroundColor: "transparent", color: FG },
	".cm-scroller": {
		fontFamily: "var(--font-mono, ui-monospace, Menlo, Consolas, monospace)",
		lineHeight: "1.6",
	},
	".cm-content": { caretColor: FG },
	".cm-cursor, .cm-dropCursor": { borderLeftColor: FG },
	".cm-gutters": { backgroundColor: "transparent", border: "none", color: MUTED },
	".cm-lineNumbers .cm-gutterElement": { padding: "0 0.75rem 0 0.5rem", opacity: "0.6" },
	".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "light-dark(#00000008, #ffffff0a)" },
	"&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
		backgroundColor: "light-dark(#0000001a, #ffffff26) !important",
	},
	".cm-matchingBracket, &.cm-focused .cm-matchingBracket": {
		backgroundColor: "light-dark(#0000001a, #ffffff26)",
		outline: "none",
	},
	".cm-foldPlaceholder": { backgroundColor: "transparent", border: "none", color: MUTED },
	".cm-tooltip": {
		backgroundColor: "var(--bg, light-dark(#fff, #0a0a0a))",
		border: "1px solid var(--line-strong, light-dark(#d4d4d4, #3d3d3d))",
		borderRadius: "6px",
	},
	".cm-panels": { backgroundColor: "var(--subtle, light-dark(#fafafa, #111))", color: FG },
	"&.cm-focused": { outline: "none" },
});

// The code in shades of grey: keywords in bold, what is literal a step lighter than the rest,
// and comments and punctuation lighter still.
const SHADES = HighlightStyle.define([
	{ tag: [t.keyword, t.modifier, t.controlKeyword, t.operatorKeyword], fontWeight: "600" },
	{ tag: [t.definition(t.variableName), t.function(t.definition(t.variableName))], color: FG },
	{
		tag: [t.string, t.special(t.string), t.regexp, t.number, t.bool, t.null, t.atom],
		color: "light-dark(#4d4d4d, #c2c2c2)",
	},
	{ tag: [t.propertyName, t.definition(t.propertyName)], color: "light-dark(#333, #d6d6d6)" },
	{ tag: [t.comment, t.lineComment, t.blockComment], color: MUTED },
	{ tag: [t.punctuation, t.operator, t.bracket, t.separator], color: MUTED },
	{ tag: t.invalid, color: "var(--bad, light-dark(#d93036, #ff6166))" },
]);

export class CodeMirrorEditor {
	constructor(document) {
		this.element = document.createElement("div");
		this.element.style.cssText = "height:100%;min-height:0;overflow:hidden";
		this.states = new Map(); // The state of each file that isn't the one shown.
		this.shown = null;
		this.onRun = () => {};
		this.extensions = [
			keymap.of([{ key: "Mod-Enter", run: () => this.run() }, indentWithTab]),
			basicSetup,
			javascript(),
			indentUnit.of("\t"),
			EditorState.tabSize.of(2),
			LOOK,
			syntaxHighlighting(SHADES),
		];
		this.view = new EditorView({ parent: this.element, root: document });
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
		this.view.destroy();
		this.element.remove();
	}
}
