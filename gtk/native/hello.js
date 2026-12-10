// Phase 0 spike: gtkx's generated bindings, no React. A window with a button and a label; a
// click asks for a turn (setTimeout, as tutuca's Host does), and the turn writes the label.
// With --auto it clicks itself, checks the label, and quits: node native/hello.js --auto

import process from "node:process";
import * as Adw from "@gtkx/gi/adw";
import * as Gtk from "@gtkx/gi/gtk";

const auto = process.argv.includes("--auto");
const app = new Adw.Application({ applicationId: "dev.tutuca.GtkSpike" });

app.on("activate", () => {
	let count = 0;
	const label = new Gtk.Label({ label: "0" });
	const button = new Gtk.Button({ label: "+1" });
	const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 6 });
	box.append(label);
	box.append(button);
	const window = new Adw.ApplicationWindow({ application: app, title: "spike", content: box });
	button.on("clicked", () => {
		// The turn: later, from Node's loop, as a Host's requestTurn would run it.
		setTimeout(() => {
			count += 1;
			label.label = String(count);
		}, 0);
	});
	window.present();
	if (auto)
		setTimeout(() => {
			button.emit("clicked");
			button.emit("clicked");
			setTimeout(() => {
				console.log(`label after two clicks: ${label.label}`);
				process.exitCode = label.label === "2" ? 0 : 1;
				app.quit();
			}, 50);
		}, 200);
});

const status = await app.runAsync(["spike"]);
console.log(`runAsync ended: ${status}`);
