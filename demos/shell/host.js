// What every demo page repeats around its hosts: a dev Host that logs its problems, the
// components' classes compiled into the page's margaui style, elements made by hand and what
// the page remembers in localStorage.
import { compile } from "margaui";
import { ClassCompiler, classNamesOf } from "../../src/css/classes.js";
import { DevChecks } from "../../src/tutuca.dev.js";
import { Host, isProblem } from "../../src/tutuca.js";

// Logs a host's problems (failed tasks, broken checks) to the console.
export const logProblems = (host) =>
	host.listen((record) => {
		if (isProblem(record)) console.error(record.outcome ?? record.type, record);
	});

// A Host on rootNode with checks (dev ones by default) that logs its problems.
export const devHost = (document, rootNode, { checks = DevChecks } = {}) => {
	const host = new Host({ document, rootNode, checks });
	logProblems(host);
	return host;
};

// The classes of specs (and of extra, class strings of what isn't a component) compiled into
// the page's <style id="margaui">, kept up as more are added (classes.add(specs)); null on a page
// without one.
export const compileClasses = (document, specs, extra = []) => {
	const styleNode = document.getElementById("margaui");
	if (styleNode === null) return null;
	const classes = new ClassCompiler(compile, classNamesOf(specs, extra));
	classes.update().catch((error) => console.error("margaui compile failed", error));
	classes.watch(styleNode);
	return classes;
};

export const el = (document, name, className = "", text = "") => {
	const node = document.createElement(name);
	if (className !== "") node.className = className;
	if (text !== "") node.textContent = text;
	return node;
};

// What the page remembers under key, or null where there's no storage (or it can't be read).
export const stored = (window, key) => {
	try {
		return window?.localStorage.getItem(key) ?? null;
	} catch {
		return null;
	}
};
// Remembers value under key; a page without storage forgets it.
export const store = (window, key, value) => {
	try {
		window?.localStorage.setItem(key, value);
	} catch {}
};
