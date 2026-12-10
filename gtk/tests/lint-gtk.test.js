// The gtk lint rule, with no GTK: views checked against gtk-manifest.json (bin/manifest.js
// wrote it from the GTK it was run with).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { component, defineViews, field, html, Schema, send } from "tutuca";
import { defineGtkViews } from "../../examples/counters/gtk-views.js";
import { defineKanbanGtkViews } from "../../examples/kanban/gtk-views.js";
import { FakeBackend } from "../src/backend-fake.js";
import { gtk } from "../src/dialect.js";
import { lintGtk } from "../src/lint.js";
import { GtkTarget } from "../src/target.js";

const manifest = JSON.parse(readFileSync(new URL("../gtk-manifest.json", import.meta.url), "utf8"));
const { GtkBox, GtkButton, GtkLabel, GtkEntry, AdwHeaderBar, AdwToolbarView } = gtk.tags;

const newTarget = () => {
	const backend = new FakeBackend();
	return new GtkTarget(backend.window(), backend);
};
// The messages of what one view says is wrong.
const problems = (view) => {
	const spec = component({
		name: "Linted",
		model: Schema.Struct({ name: Schema.String }),
		messages: { go: {} },
	}).make({ on: { go: () => {} } });
	const target = newTarget();
	target.define(spec, { main: view });
	return lintGtk(target, manifest).map((issue) => `${issue.code}: ${issue.message}`);
};

test("the views of the examples say nothing wrong", () => {
	for (const define of [defineGtkViews, defineKanbanGtkViews]) {
		const target = newTarget();
		define(target);
		assert.deepEqual(lintGtk(target, manifest).map(String), []);
	}
});

test("a view written beside its component is linted as defineViews gives it", () => {
	const spec = component({ name: "Beside", model: Schema.Struct({}) }).make({
		renders: { gtk: (h) => h.GtkBox(h.GtkLable("hi")) },
	});
	const target = defineViews(newTarget(), spec);
	assert.deepEqual(
		lintGtk(target, manifest).map((issue) => [issue.place, issue.message]),
		[["Beside.main > GtkBox", "GtkLable is no widget of Gtk or Adw: did you mean GtkLabel?"]],
	);
});

test("an attr is a property the widget has, that can be written", () => {
	assert.deepEqual(problems(GtkBox({ spacng: 6 })), [
		"gtk-unknown-property: GtkBox has no property spacng: did you mean spacing?",
	]);
	assert.deepEqual(problems(GtkLabel({ hasFocus: true }, "x")), [
		"gtk-read-only: GtkLabel's hasFocus can't be written: it is only read",
	]);
	// What the widget has from its parents and its interfaces is its own too.
	assert.deepEqual(problems(GtkBox({ orientation: "vertical", marginTop: 4, hexpand: true })), []);
});

test("a value written out fits the property: an enum's nick, a number, a boolean", () => {
	assert.deepEqual(problems(GtkBox({ orientation: "vertcal" })), [
		'gtk-value: GtkBox\'s orientation is one of horizontal, vertical, did you mean vertical?, and it is given "vertcal"',
	]);
	assert.deepEqual(problems(GtkBox({ spacing: "6" })), [
		'gtk-value: GtkBox\'s spacing is a number, and it is given "6"',
	]);
	assert.deepEqual(problems(GtkButton({ sensitive: "no" }, "x")), [
		'gtk-value: GtkButton\'s sensitive is true or false, and it is given "no"',
	]);
	// One the component gives is checked as it runs, by GTK.
	assert.deepEqual(problems(GtkEntry({ text: field("name") })), []);
});

test("a property set only as the widget is made is given what doesn't change", () => {
	assert.deepEqual(problems(GtkEntry({ buffer: field("name") })).length, 0);
	const constructOnly = Object.entries(manifest.types)
		.flatMap(([type, { properties }]) =>
			Object.entries(properties)
				.filter(
					([, property]) =>
						property.constructOnly && property.writable && property.kind === "string",
				)
				.map(([name]) => [type, name]),
		)
		.find(([type]) => manifest.widgets.includes(type));
	assert.notEqual(constructOnly, undefined, "some widget has a construct-only string property");
	const [tag, name] = constructOnly;
	assert.deepEqual(
		problems(gtk.tags[tag]({ [name]: field("name") })).filter((p) =>
			p.startsWith("gtk-construct-only"),
		),
		[
			`gtk-construct-only: ${tag}'s ${name} is set only as the widget is made: give it a value that doesn't change, or a key that changes with it`,
		],
	);
});

test("a signal is one the widget has; notify:: names a property", () => {
	assert.deepEqual(problems(GtkButton({ on: { clickd: send("go") } }, "x")), [
		"gtk-unknown-signal: GtkButton has no signal clickd: did you mean clicked?",
	]);
	assert.deepEqual(problems(GtkEntry({ on: { "notify::txt": send("go") } })), [
		"gtk-unknown-signal: GtkEntry has no property txt to say the changes of",
	]);
	// From an interface (GtkEditable's changed), and a property's notify.
	assert.deepEqual(
		problems(GtkEntry({ on: { changed: send("go"), "notify::text": send("go") } })),
		[],
	);
});

test("children go where the parent holds them: slots, one child, text in what says it", () => {
	assert.deepEqual(problems(AdwToolbarView(AdwHeaderBar({ slot: "toop" }), GtkLabel("x"))), [
		'gtk-slot: AdwToolbarView has no slot "toop", did you mean top?: its slots are top, bottom, default',
	]);
	assert.deepEqual(problems(GtkBox(GtkLabel({ slot: "start" }, "x"))), [
		'gtk-slot: GtkBox has no slots: the slot "start" of GtkLabel says nothing there',
	]);
	assert.deepEqual(problems(GtkButton(GtkLabel("a"), GtkLabel("b"))), [
		"gtk-children: GtkButton holds one widget, as its child, and it is given 2",
	]);
	assert.deepEqual(problems(GtkLabel(GtkBox())), [
		"gtk-children: GtkLabel holds no widgets, and it is given a GtkBox",
	]);
	assert.deepEqual(problems(GtkBox("loose", field("name"))), [
		"gtk-text: GtkBox says no text (it has no label, title or text): put a GtkLabel in it",
		"gtk-text: GtkBox says no text (it has no label, title or text): put a GtkLabel in it",
	]);
	assert.deepEqual(problems(html.tags.div()), [
		"gtk-dialect: div isn't of the gtk dialect: write GTK views with gtk.tags",
	]);
});
