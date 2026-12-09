// The notes of two-views.js, written with the core alone. A note's two views are given to
// the target by name; a `PushView` names a view for every component below it, and each that
// has a view of that name is shown with it. The core has no literals among its types, so the
// mode is any string here.
import {
	ArrayType,
	ComponentSpec,
	ComponentType,
	Element,
	EventArg,
	Field,
	If,
	MessageHandler,
	PushView,
	RenderEach,
	Send,
	StringType,
} from "../../dist/tutuca.core.js";

export const noteSpec = new ComponentSpec("Note", {
	fields: { text: new StringType() },
	on: {
		rename: new MessageHandler((draft, { text }) => {
			draft.text = text;
		}),
	},
});

// By name: `main` is the one shown when nothing says another.
export const noteViews = {
	main: new Element("li", {}, {}, [new Field("text")]),
	edit: new Element("li", {}, {}, [
		new Element(
			"input",
			{ "aria-label": "Note", value: new Field("text") },
			{ input: new Send("rename", { text: new EventArg("value") }) },
		),
	]),
};

export const folderSpec = new ComponentSpec("Folder", {
	fields: {
		mode: new StringType(),
		notes: new ArrayType(new ComponentType(noteSpec)),
	},
	methods: {
		get isEditing() {
			return this.mode === "edit";
		},
	},
	on: {
		toggle: new MessageHandler((draft) => {
			draft.mode = draft.mode === "edit" ? "main" : "edit";
		}),
	},
});

export const folderView = new Element("section", {}, {}, [
	new Element("button", {}, { click: new Send("toggle") }, [
		new If(new Field("isEditing"), "Done", "Edit"),
	]),
	new Element("ul", {}, {}, [new PushView(new Field("mode"), new RenderEach("notes"))]),
]);

const makeRoot = () =>
	folderSpec.make({
		mode: "main",
		notes: [
			noteSpec.make({ text: "A view is a tree" }),
			noteSpec.make({ text: "A target shows it" }),
		],
	});

import {
	always,
	book,
	byAttr,
	byRole,
	byText,
	clicks,
	holds,
	nth,
	shows,
	showsNo,
	story,
	types,
} from "../../dist/tutuca.test.js";

// How each view shows a note's text: as it is read, and as what its box holds.
const shownIn = { main: byText, edit: (text) => byAttr("value", text) };

export const folderBook = book("Folder", {
	// Whichever view the folder names, it says what the notes hold.
	rules: [
		always(
			holds("each note is shown, in the view of the mode", (root, driver) =>
				root.notes.every((note) => shownIn[root.mode](note.text).all(driver.tree).length > 0),
			),
		),
	],
	cover: "messages",
	stories: [
		story("the notes are read, then edited, then read again", {
			make: makeRoot,
			acts: [
				showsNo(byRole("textbox")),
				clicks(byRole("button", "Edit")),
				shows(byRole("textbox"), { count: 2 }),
				clicks(byRole("button", "Done")),
				shows(byText("A view is a tree")),
			],
		}),
		story("what is typed in one view is what the other shows", {
			make: makeRoot,
			acts: [
				clicks(byRole("button", "Edit")),
				types(nth(byRole("textbox"), 0), "A view is evaluated"),
				clicks(byRole("button", "Done")),
				shows(byText("A view is evaluated")),
			],
		}),
	],
});

export default {
	root: makeRoot(),
	specs: [noteSpec, folderSpec],
	views: (target) => {
		target.define(noteSpec, noteViews);
		target.define(folderSpec, { main: folderView });
	},
	book: folderBook,
	styles: `
		ul { padding-left: 1.2rem; }
		li { margin: 0.3rem 0; }
	`,
};
