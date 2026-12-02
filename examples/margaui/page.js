// A page whose views are styled by margaui: `app()` (porcelain/app: a host and a DOM target,
// joined as ../counters/main.js writes it out), and one thing more. The class names the views
// use are read from the views (util/margaui), margaui compiles the css for exactly those, and
// it goes in the page's <style id="margaui">. Nothing is rendered to find them out.
import { compile } from "margaui";
import { app, MargauiStyles, TextTarget } from "../../dist/tutuca.full.js";
import { pageSync } from "../sync/sync.js";

// What `app()` takes, but for `views`, which is asked for: what gives a target the views.
// `extra` is the class names the page itself uses, outside any view. It gives what `app()`
// does, and the styles.
const styledApp = async ({ views, extra = [], ...options }) => {
	// compile is given: the module that reads the views knows nothing of the package.
	const styles = new MargauiStyles(compile, document.getElementById("margaui"), { extra });
	// The css is wanted before anything is shown, and `app()` shows the root at once: so the
	// views are read first, from a target that shows nothing.
	const read = new TextTarget("dom");
	const unwatch = styles.watch(read);
	views(read);
	unwatch();
	await styles.ready;
	const made = app({
		// For how long a turn may run before the page gets to paint.
		budget: 16,
		...options,
		// Watched before the views are defined: these, and any defined later, are compiled the
		// same way.
		views: (target) => {
			styles.watch(target);
			views(target);
		},
	});
	return { ...made, styles };
};

// A page of an example, as each of them starts: its root kept and shared as the page's ?sync=
// says (examples/sync), shown in the page's #app with the css margaui makes, and its host,
// target and styles on globalThis, to look around from the console. `key`, `scope` and `make`
// are what pageSync takes; the rest is what styledApp does. It gives what styledApp does, and
// `synced`: with no ?sync=, its `mode` is null and nothing keeps the root.
export const styledPage = async ({ key, scope, make, ...options }) => {
	const synced = await pageSync(window, { key, scope, make });
	const made = await styledApp({
		root: synced.root,
		container: document.getElementById("app"),
		...options,
	});
	synced.attach(made.host);
	globalThis.host = made.host;
	globalThis.target = made.target;
	globalThis.styles = made.styles;
	return { ...made, synced };
};

// What the page's storage keeps under key, a list: `otherwise` when it keeps nothing there, or
// what it keeps isn't JSON, or isn't a list (written by hand, or by another version).
export const readSaved = (key, otherwise) => {
	try {
		const saved = JSON.parse(localStorage.getItem(key));
		return Array.isArray(saved) ? saved : otherwise;
	} catch {
		return otherwise;
	}
};

// Keeps data under key in the page's storage. Storage that is full, or that the browser keeps
// none of, keeps nothing: the page goes on without it.
export const writeSaved = (key, data) => {
	try {
		localStorage.setItem(key, JSON.stringify(data));
	} catch (error) {
		console.warn(`${key} isn't kept: ${error}`);
	}
};
