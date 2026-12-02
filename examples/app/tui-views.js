// The app in a terminal: every component of the example, with views for a terminal target.
// The components are the ones the page shows, unchanged: their fields, their handlers, their
// loops, what they provide. Only what they look like is said again, in boxes and text.
//
// What isn't the same as on the page is what a terminal doesn't have: a double click (a todo
// has an "edit" button), a select (the books' orders are buttons) and the address bar (the
// todos' filters send their message themselves). A todo is dragged with the mouse, as there.
import {
	$if,
	abstractPath,
	dropHalf,
	each,
	eventChecked,
	eventDrag,
	eventValue,
	field,
	local,
	loopOf,
	on,
	property,
	provided,
	pushView,
	render,
	renderEach,
	renderItem,
	selectedItem,
	send,
	tui,
	withLocals,
} from "../../dist/tutuca.tui.js";
import { defineTuiViews as defineCounterTuiViews } from "../counters/tui-views.js";
import { bookListSpec } from "./books.js";
import {
	CHOICES,
	jsonArraySpec,
	jsonBoolSpec,
	jsonEditorSpec,
	jsonEntrySpec,
	jsonNullSpec,
	jsonNumberSpec,
	jsonObjectSpec,
	jsonSelectorSpec,
	jsonStringSpec,
} from "./json.js";
import { pickerSpec } from "./picker.js";
import { searchBoardSpec, searchSpec } from "./search.js";
import {
	cartLineSpec,
	cartSpec,
	catalogSpec,
	productSpec,
	shopPairSpec,
	shopSpec,
} from "./shop.js";
import { Equals, tabsSpec } from "./tabs.js";
import { todoAppSpec, todoSpec } from "./todos.js";
import { sectionSpec, thingSpec, trackerSpec } from "./tracker.js";

const { box, text, button, checkbox, input } = tui.tags;

const row = (attrs, ...children) => box({ direction: "row", gap: 1, ...attrs }, ...children);
const heading = (...children) => text({ bold: true }, ...children);
const click = (name, args) => ({ click: send(name, args) });

// Tabs

const defineTabsTuiViews = (target) => {
	target.define(tabsSpec, {
		main: box(
			{ gap: 1 },
			row(
				{},
				each(
					"titles",
					button(
						{
							class: "tab",
							// The tab showing is the one written the other way around.
							inverse: new Equals(local("key"), field("current")),
							on: click("select", { index: local("key") }),
						},
						local("value"),
					),
				),
			),
			render(abstractPath(selectedItem("panels", "current"))),
		),
	});
};

// Todos

const filterButton = (label, filter, classField) =>
	// On the page the filters are links, and the address bar's change is the message. Here the
	// button sends it. `allClass` and the others are "selected" or "".
	button({ bold: field(classField), on: click("setFilter", { filter }) }, label);

const defineTodoTuiViews = (target) => {
	target.define(todoSpec, {
		main: row(
			{
				class: "todo",
				// What can be dragged, and of what kind; and what a drop on it becomes.
				draggable: true,
				dragtype: "todo",
				on: { drop: send("dropOn", { drag: eventDrag(), half: dropHalf() }) },
			},
			checkbox({ checked: field("completed"), on: { change: send("toggle") } }),
			$if(
				field("editing"),
				input({
					width: 32,
					value: field("draft"),
					focused: true,
					on: {
						input: send("typeEdit", { text: eventValue() }),
						keydown: [
							on(send("commitEdit", { text: eventValue() }), { key: "Enter" }),
							on(send("cancelEdit"), { key: "Escape" }),
						],
						blur: send("finishEdit", { text: eventValue() }),
					},
				}),
				box({ width: 32 }, text({ dim: field("completed") }, field("title"))),
			),
			button({ on: click("startEdit") }, "edit"),
			button({ on: click("remove") }, "×"),
		),
	});
	target.define(todoAppSpec, {
		main: box(
			{ class: "todoapp", border: true, title: "todos", padding: 1, gap: 1 },
			input({
				width: 40,
				placeholder: "What needs to be done?",
				value: field("newTitle"),
				on: {
					input: send("typeNew", { text: eventValue() }),
					keydown: on(send("addTodo", { text: eventValue() }), {
						key: "Enter",
						prevent: true,
					}),
				},
			}),
			$if(field("hasTodos"), [
				checkbox(
					{ checked: field("allCompleted"), on: { change: send("toggleAll") } },
					"Mark all as complete",
				),
				box({ class: "todo-list" }, renderEach(loopOf("visible"), "main")),
				row(
					{ gap: 2 },
					text({}, field("itemsLeftText")),
					row(
						{},
						filterButton("All", "all", "allClass"),
						filterButton("Active", "active", "activeClass"),
						filterButton("Completed", "completed", "completedClass"),
					),
					$if(field("hasCompleted"), button({ on: click("clearCompleted") }, "Clear completed")),
				),
			]),
		),
	});
};

// Picker

const definePickerTuiViews = (target) => {
	target.define(pickerSpec, {
		main: box(
			{ gap: 1 },
			text({}, "Pick what this tab becomes:"),
			each(
				"options",
				button(
					{ disabled: field("isMaking"), on: click("pick", { index: local("key") }) },
					property(local("value"), "label"),
				),
			),
			$if(field("making"), text({ dim: true }, "Making ", field("making"), "…")),
			$if(field("error"), text({ color: "red" }, field("error"))),
		),
	});
};

// Shops

const defineShopTuiViews = (target) => {
	target.define(productSpec, {
		main: row(
			{},
			box({ width: 8 }, text({}, field("name"))),
			box({ width: 4 }, text({}, field("priceText"))),
			button({ on: click("add") }, "Add"),
			$if(field("isInCart"), text({ color: "green" }, "in cart: ", field("inCart"))),
		),
	});
	target.define(catalogSpec, {
		main: box(
			{},
			heading("Catalog"),
			renderEach("products"),
			button({ on: click("addAll") }, "Add all"),
		),
	});
	target.define(cartLineSpec, {
		main: row(
			{},
			box({ width: 13 }, text({}, field("name"), " × ", field("quantity"))),
			text({}, field("lineTotalText")),
		),
	});
	target.define(cartSpec, {
		main: box(
			{},
			heading("Cart"),
			$if(field("isEmpty"), text({ dim: true }, "Nothing yet.")),
			renderEach("lines"),
			text({}, "Total: ", field("totalText")),
			button(
				{ disabled: field("cannotCheckout"), on: click("checkout") },
				$if(field("placing"), "Placing…", "Checkout"),
			),
			$if(
				field("lastOrder"),
				text({}, "Order ", field("lastOrder"), " placed at ", field("orderedAt")),
			),
			$if(field("error"), text({ color: "red" }, field("error"))),
		),
	});
	target.define(shopSpec, {
		main: box(
			// The title on the border is the shop's: an attr is an expression like any other.
			{ border: true, title: field("title"), padding: 1, gap: 1, width: 38 },
			render(abstractPath("catalog")),
			render(abstractPath("cart")),
		),
	});
	target.define(shopPairSpec, {
		main: row({ gap: 2 }, render(abstractPath("left")), render(abstractPath("right"))),
	});
};

// Search

const defineSearchTuiViews = (target) => {
	target.define(searchSpec, {
		main: box(
			{ class: "search" },
			row(
				{},
				input({
					width: 40,
					placeholder: "Search teas and coffees… (try “slow”)",
					value: field("query"),
					on: { input: send("type", { text: eventValue() }) },
				}),
				$if(field("removable"), button({ on: click("remove") }, "×")),
			),
			row(
				{},
				$if(field("searching"), text({ color: "yellow" }, "Searching…")),
				$if(field("status"), text({ color: "red" }, field("status"))),
				text({ dim: true }, field("counts")),
			),
			$if(field("hasMatches"), [
				text({}, "Matches for “", field("matchesFor"), "”"),
				each("matches", text({}, "  ", local("value"))),
			]),
		),
	});
	target.define(searchBoardSpec, {
		main: box(
			{ gap: 1 },
			heading("Pinned"),
			render(abstractPath("pinned")),
			heading("Others"),
			box({ gap: 1 }, renderEach("others")),
			row(
				{},
				button({ on: click("add") }, "Add a search"),
				button({ on: click("removeFirst") }, "Remove the first of the others"),
			),
		),
	});
};

// Books

const book = (name) => property(local("value"), name);

const defineBookTuiViews = (target) => {
	target.define(bookListSpec, {
		main: box(
			{ class: "books", gap: 1 },
			row(
				{},
				input({
					width: 30,
					placeholder: "Filter by title or author",
					value: field("query"),
					on: { input: send("setQuery", { text: eventValue() }) },
				}),
				// A page has a select for this. Here each order is a button.
				text({ dim: true }, "by"),
				button({ on: click("setSort", { by: "title" }) }, "Title"),
				button({ on: click("setSort", { by: "author" }) }, "Author"),
				button({ on: click("setSort", { by: "year" }) }, "Year"),
				checkbox(
					{
						checked: field("favoritesOnly"),
						on: { change: send("setFavoritesOnly", { checked: eventChecked() }) },
					},
					"Favorites only",
				),
			),
			$if(field("isEmpty"), text({ dim: true }, "No book matches.")),
			box(
				{ class: "book-list" },
				each(
					loopOf("page"),
					row(
						{ class: "book" },
						box({ width: 3 }, text({ dim: true }, local("rank"))),
						// The title, cut around what was typed: three texts side by side.
						row(
							{ gap: 0, width: 28 },
							text({}, local("before")),
							text({ inverse: true }, local("match")),
							text({}, local("after")),
						),
						box({ width: 28 }, text({}, book("author"))),
						box({ width: 5 }, text({}, book("year"))),
						button(
							{ on: click("toggleFavorite", { key: local("key") }) },
							$if(book("favorite"), "★", "☆"),
						),
					),
				),
			),
			row(
				{ class: "pager" },
				button({ disabled: field("isFirstPage"), on: click("previous") }, "‹"),
				each(
					loopOf("pages"),
					button(
						{ inverse: local("isCurrent"), on: click("goTo", { page: local("value") }) },
						local("label"),
					),
				),
				button({ disabled: field("isLastPage"), on: click("next") }, "›"),
				withLocals(
					"shown",
					text(
						{ class: "summary" },
						$if(field("isEmpty"), "No book matches", [
							local("first"),
							"–",
							local("last"),
							" of ",
							local("count"),
						]),
					),
				),
			),
		),
	});
};

// JSON

const value = abstractPath("value");
const punct = (...children) => text({ dim: true }, ...children);
const action = (name, label) => button({ on: click(name) }, label);
const line = (...children) => row({ gap: 0 }, ...children);
// What opens or closes a collection: a text that can have the focus, so no brackets around it.
const toggle = (label) => text({ focusable: true, bold: true, on: click("toggle") }, label);

const collectionView = (open, close, rowExtras, addLabel) =>
	$if(
		field("isEmpty"),
		line(punct(open + close), addLabel === null ? null : action("add", addLabel)),
		$if(
			field("closed"),
			line(toggle(`${open}…${close}`), punct(" ", field("summary"))),
			box(
				{},
				toggle(open),
				// Two cells in: what is inside a collection is under it and to the right.
				row(
					{ gap: 0 },
					text({}, "  "),
					box(
						{},
						each(
							loopOf("rows"),
							// The comma goes after the last line of the item, not the first.
							row({ gap: 0, align: "end" }, renderItem(), ...rowExtras, punct(local("comma"))),
						),
						addLabel === null ? null : action("add", addLabel),
					),
				),
				punct(close),
			),
		),
	);

const itemActions = [action("moveUp", "↑"), action("remove", "×")];

const defineJsonTuiViews = (target) => {
	target.define(jsonNullSpec, { main: text({ color: "magenta" }, "null") });
	target.define(jsonBoolSpec, {
		main: text({ color: "magenta" }, $if(field("value"), "true", "false")),
		edit: button({ on: click("toggle") }, $if(field("value"), "true", "false")),
	});
	target.define(jsonNumberSpec, {
		main: text({ color: "cyan" }, field("value")),
		edit: input({
			width: 10,
			color: $if(field("is"), null, "red"),
			value: field("text"),
			on: { input: send("setText", { text: eventValue() }) },
		}),
	});
	target.define(jsonStringSpec, {
		main: text({ color: "green" }, '"', field("value"), '"'),
		edit: line(
			punct('"'),
			input({
				width: 16,
				value: field("value"),
				on: { input: send("setValue", { text: eventValue() }) },
			}),
			punct('"'),
		),
	});
	target.define(jsonSelectorSpec, {
		main: punct("…"),
		edit: line(
			...Object.entries(CHOICES).map(([type, [, label]]) =>
				button({ on: click("setTo", { type }) }, label),
			),
		),
	});
	target.define(jsonArraySpec, {
		main: collectionView("[", "]", [], null),
		edit: collectionView("[", "]", itemActions, "+ item"),
	});
	target.define(jsonEntrySpec, {
		main: line(text({ color: "blue" }, field("quotedKey")), punct(": "), render(value)),
		edit: line(
			punct('"'),
			input({
				width: 12,
				value: field("key"),
				on: { input: send("setKey", { text: eventValue() }) },
			}),
			punct('": '),
			render(value),
			...itemActions,
		),
	});
	target.define(jsonObjectSpec, {
		main: collectionView("{", "}", [], null),
		edit: collectionView("{", "}", [], "+ key"),
	});
	target.define(jsonEditorSpec, {
		main: box(
			{ class: "json-editor", gap: 1 },
			row(
				{},
				button(
					{
						inverse: $if(field("isEdit"), false, true),
						on: click("setMode", { mode: "view" }),
					},
					"View",
				),
				button({ inverse: field("isEdit"), on: click("setMode", { mode: "edit" }) }, "Edit"),
				checkbox(
					{
						checked: field("showText"),
						on: { change: send("setShowText", { checked: eventChecked() }) },
					},
					"JSON text",
				),
			),
			row(
				{ gap: 2 },
				// The whole tree is shown with the view the editor's mode names.
				pushView(field("mode"), render(value)),
				$if(
					field("isEdit"),
					box(
						{ border: true, title: "Preview" },
						pushView(field("mode"), pushView("main", render(value))),
					),
				),
			),
			$if(field("showText"), text({ dim: true }, field("text"))),
		),
	});
};

// Tracker

const defineTrackerTuiViews = (target) => {
	target.define(thingSpec, {
		main: button(
			{ on: click("log") },
			field("title"),
			" ",
			field("count"),
			// The goal of the nearest provider above where it is shown.
			" / ",
			provided("goal"),
			$if(field("last"), [" at ", field("last")]),
		),
	});
	target.define(sectionSpec, {
		main: box(
			{ border: true, title: field("title"), padding: 1, width: 38 },
			text({ dim: true }, "goal ", field("goal")),
			renderEach(loopOf("mine")),
			text({}, field("taps"), " taps here · ", field("total"), " logged in all"),
		),
	});
	target.define(trackerSpec, {
		main: box(
			{ gap: 1 },
			text({}, $if(field("last"), ["Last logged: ", field("last")], "Nothing logged yet.")),
			row({ gap: 2 }, renderEach("sections")),
		),
	});
};

export const defineAppTuiViews = (target) => {
	defineCounterTuiViews(target);
	defineTabsTuiViews(target);
	defineTodoTuiViews(target);
	definePickerTuiViews(target);
	defineShopTuiViews(target);
	defineSearchTuiViews(target);
	defineBookTuiViews(target);
	defineJsonTuiViews(target);
	defineTrackerTuiViews(target);
};
