// The notes of two-views.js, written with Effect's schemas: only the imports differ, and a
// field holding components is a `Component` of tutuca.effect.js. `Schema.Literals` is
// Effect's, and is the same type Tutuca's is.
import { Schema } from "effect";
import { Component, component, messages } from "../../dist/tutuca.effect.js";

const NoteMsg = messages({ rename: { text: Schema.String } });

export const noteSpec = component({
	name: "Note",
	model: Schema.Struct({ text: Schema.String }),
	messages: NoteMsg,
}).make({
	on: {
		rename: (draft, { text }) => {
			draft.text = text;
		},
	},
	// By name: `main` is the one shown when nothing says another.
	views: {
		main: (h, m) => h.li(m.text),
		edit: (h, m) =>
			h.li(
				h.input({
					"aria-label": "Note",
					value: m.text,
					"on:input": NoteMsg.rename.with({ text: h.event.value }),
				}),
			),
	},
});

const Msg = messages({ toggle: {} });

export const folderSpec = component({
	name: "Folder",
	model: Schema.Struct({
		mode: Schema.Literals(["main", "edit"]),
		notes: Schema.Array(Component(noteSpec)),
	}),
	messages: Msg,
	queries: { isEditing: Schema.Boolean },
}).make({
	queries: {
		get isEditing() {
			return this.mode === "edit";
		},
	},
	on: {
		toggle: (draft) => {
			draft.mode = draft.mode === "edit" ? "main" : "edit";
		},
	},
	view: (h, m) =>
		h.section(
			h.button({ "on:click": Msg.toggle() }, h.if(m.isEditing, "Done", "Edit")),
			h.ul(h.pushView(m.mode, m.notes.renderEach())),
		),
});

const makeRoot = () =>
	folderSpec.make({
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
	book: folderBook,
	styles: `
		ul { padding-left: 1.2rem; }
		li { margin: 0.3rem 0; }
	`,
};
