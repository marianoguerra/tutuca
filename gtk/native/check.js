// What the checks of the examples on real widgets share: finding a shown widget, waiting for
// a turn, saying what was checked, and drawing the window to a PNG.
import * as Gdk from "@gtkx/gi/gdk";
import * as Gsk from "@gtkx/gi/gsk";
import * as Gtk from "@gtkx/gi/gtk";

export const all = (nodes, predicate) =>
	nodes.flatMap((node) => [...(predicate(node) ? [node] : []), ...all(node.children, predicate)]);
export const widgets = (target, predicate) =>
	all(target.shown, predicate).map((node) => node.widget);
export const byAttr = (target, name, value) =>
	widgets(target, (node) => node.element.attrs[name] === value);
export const turn = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));

export const checker = () => {
	const failures = [];
	const check = (what, got, want) => {
		const ok = JSON.stringify(got) === JSON.stringify(want);
		console.log(`${ok ? "ok  " : "FAIL"} ${what}: ${JSON.stringify(got)}`);
		if (!ok) failures.push(what);
	};
	return { check, failures };
};

// Drawn by a renderer of its own, in software: the same whichever renderer the window has.
export const screenshot = (window, file) => {
	const paintable = new Gtk.WidgetPaintable({ widget: window });
	const snapshot = new Gtk.Snapshot();
	paintable.snapshot(snapshot, window.getWidth(), window.getHeight());
	const node = snapshot.toNode();
	// Broadway, with no browser attached, lays nothing out: there is nothing to draw.
	if (node === null) {
		console.log(`(no screenshot: ${Gdk.Display.getDefault().constructor.name} drew nothing)`);
		return false;
	}
	const renderer = new Gsk.CairoRenderer();
	renderer.realizeForDisplay(Gdk.Display.getDefault());
	try {
		return renderer.renderTexture(node, null).saveToPng(file);
	} finally {
		renderer.unrealize();
	}
};
