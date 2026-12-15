// An app: an Adwaita application, one window, a host and a GTK target joined as on a page.
//   await runGtk({ applicationId: "org.example.Counters", root, views: defineGtkViews });
// It ends when the window is closed. `css` is GTK CSS for the whole app. onStart is given the
// app, its window, the target, the host and `stop()`, which parts them and stops the host.

import process from "node:process";
import * as Adw from "@gtkx/gi/adw";
import * as Gdk from "@gtkx/gi/gdk";
import * as Gtk from "@gtkx/gi/gtk";
import { Host, join } from "tutuca";
import { GiBackend } from "./backend-gi.js";
import { GtkTarget } from "./target.js";

export const runGtk = ({
	applicationId,
	root,
	views,
	title = "",
	width = 480,
	height = 640,
	css = null,
	argv = process.argv.slice(2),
	onStart = null,
}) => {
	const app = new Adw.Application({ applicationId });
	let started = null;
	app.on("activate", () => {
		if (started !== null) {
			started.window.present();
			return;
		}
		if (css !== null) {
			const provider = new Gtk.CssProvider();
			provider.loadFromString(css);
			Gtk.StyleContext.addProviderForDisplay(
				Gdk.Display.getDefault(),
				provider,
				Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION,
			);
		}
		const window = new Adw.ApplicationWindow({
			application: app,
			title,
			defaultWidth: width,
			defaultHeight: height,
		});
		const target = new GtkTarget(window, new GiBackend());
		views(target);
		// A turn runs from Node's loop, which gtkx keeps GLib's running in.
		const host =
			root instanceof Host ? root : new Host(root, { requestTurn: (run) => setTimeout(run, 0) });
		const stop = join(host, target);
		window.present();
		started = { app, window, target, host, stop };
		onStart?.(started);
	});
	return app.runAsync([applicationId, ...argv]);
};
