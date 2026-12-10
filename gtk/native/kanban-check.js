// The board on real widgets: clicks and activations, typing (an entry's text written, which
// GTK says changed, as a key does) and Enter (entry-activated), then what GTK shows read back.
// node native/kanban-check.js [out.png]
import process from "node:process";
import { defineKanbanGtkViews } from "../../examples/kanban/gtk-views.js";
import { makeBoard, makeScope } from "../../examples/kanban/kanban.js";
import { runGtk } from "../src/run.js";
import { byAttr, checker, screenshot, turn, widgets } from "./check.js";

const { check, failures } = checker();

await runGtk({
	applicationId: "dev.tutuca.KanbanCheck",
	title: "Kanban",
	root: makeBoard({}, makeScope()),
	views: defineKanbanGtkViews,
	width: 1040,
	height: 600,
	argv: [],
	onStart: async ({ app, window, target, host }) => {
		const entryRow = (title) => byAttr(target, "title", title)[0];
		const firstList = () => host.root.lists[0];
		await turn();
		const cardsBefore = firstList().cards.length;

		widgets(target, (node) => node.text === "Add a card")[0]
			.getParent()
			.emit("clicked");
		await turn();
		const composer = entryRow("New card");
		check("the composer opens, focused", composer.getFocusChild() !== null, true);
		composer.text = "Write the GTK target";
		await turn();
		check("typing reaches the model", firstList().newTitle, "Write the GTK target");
		composer.emit("entry-activated");
		await turn();
		check(
			"Enter adds the card",
			[firstList().cards.length, firstList().cards.at(-1).title],
			[cardsBefore + 1, "Write the GTK target"],
		);
		check("the composer stays, emptied, for the next one", entryRow("New card").text, "");

		byAttr(target, "title", firstList().cards[0].title)[0].emit("activated");
		await turn();
		check("activating a card's row edits it", firstList().cards[0].editing, true);
		const toggles = widgets(target, (node) => node.tag === "GtkToggleButton");
		check("six label toggles", toggles.length, 6);
		const red = toggles.find((toggle) => toggle.label === "red");
		const wasOn = red.active;
		red.active = !wasOn;
		await turn();
		check("a toggle flips the label", firstList().cards[0].labels.includes("red"), !wasOn);
		const title = entryRow("Title");
		title.text = "Renamed";
		title.emit("entry-activated");
		await turn();
		check(
			"Enter commits the edit",
			[firstList().cards[0].title, firstList().cards[0].editing],
			["Renamed", false],
		);

		byAttr(target, "tooltipText", "Add a list")[0].emit("clicked");
		await turn();
		const listsBefore = host.root.lists.map((list) => list.title);
		entryRow("New list").text = "Blocked";
		entryRow("New list").emit("entry-activated");
		await turn();
		check(
			"a list is added",
			host.root.lists.map((list) => list.title),
			[...listsBefore, "Blocked"],
		);

		// A drag, on the real controllers: the card row's drag source begins, the list's drop
		// target takes the drop (GTK's own pointer handling is what isn't run here).
		const shown = (widget) => target.shownOf.get(widget);
		const cardRow = byAttr(target, "dragtype", "card")[0];
		const moved = firstList().cards[0].title;
		const doing = widgets(target, (node) => Object.hasOwn(node.element.events, "drop"))[1];
		const doingCards = host.root.lists[1].cards.length;
		try {
			shown(cardRow).dragSource.emit("drag-begin", null);
		} catch (error) {
			console.log(
				`(drag-begin can't be emitted from here: ${error.message.split("\n")[0]}; begun by the target)`,
			);
			target.dragBegin(cardRow);
		}
		check("a drag of a card is the card's", target.drag?.type, "card");
		const below = doing.getHeight() - 5;
		const taken = shown(doing).dropTarget.emit("drop", "tutuca", 20, below);
		await turn();
		check("the drop is taken", taken, true);
		check(
			"the card is at the end of the other list",
			[host.root.lists[1].cards.length, host.root.lists[1].cards.at(-1).title],
			[doingCards + 1, moved],
		);
		check(
			"and gone from the first",
			firstList().cards.some((card) => card.title === moved),
			false,
		);

		if (process.argv[2]) {
			await turn(400);
			screenshot(window, process.argv[2]);
		}
		const lists = host.root.lists.length;
		byAttr(target, "tooltipText", "Remove the list").at(-1).emit("clicked");
		await turn();
		check("a list is removed", host.root.lists.length, lists - 1);
		app.quit();
	},
});
console.log(failures.length === 0 ? "all good" : `${failures.length} failed`);
process.exitCode = failures.length === 0 ? 0 : 1;
