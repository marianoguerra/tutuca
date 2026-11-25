// The demo bar above a demo and what hangs off it: the bar itself (made from the demo's entry in
// demos.js), the button that collapses it, links in it that reload the page with another query
// (the sync modes, the canvas's bundles, the agent), the time travel bar under it and the log of
// what syncs under the app. A bare page (data-chrome="none", scripts/app.js) gets none of it.
import { mountTimeTravel } from "../../src/history/bar.js";
import { demos } from "../demos.js";
import { SYNC_MODES } from "../sync/engines.js";
import { el, store, stored } from "./host.js";

// Whether the page is a demo served without the demos' chrome: its body says data-chrome="none".
export const isBare = (document) => document.body?.dataset?.chrome === "none";

// The demo in folder dir's entry in demos.js, or undefined.
export const entryOf = (dir) => demos.find((d) => d.dir === dir);

// The demo bar of the demo in folder dir, made from its entry ({ title, blurb, help,
// fullscreen }, demos.js) at the top of the page: a link back to the demos, its title and what
// it is (help, when the page says more than the index does), in one line that opens to all of it. Not on a bare page, nor where the
// page has one already. entry.fullscreen gives the app the rest of the window. Returns the bar,
// or null.
export const mountBar = (document, dir) => {
	const entry = entryOf(dir);
	if (entry?.fullscreen) document.body?.classList.add("demo-fullscreen");
	const had = document.querySelector(".demo-bar");
	if (had !== null || isBare(document) || entry === undefined) return had;
	const bar = el(document, "header", "demo-bar");
	const back = el(document, "a", "", "← All demos");
	back.href = "../";
	bar.append(back, el(document, "h1", "", entry.title), about(document, entry.help ?? entry.blurb));
	document.body.prepend(bar);
	addBarToggle(document, bar);
	return bar;
};

// What the demo is, in one line; Show more opens the rest, when there's more than fits.
const about = (document, text) => {
	const row = el(document, "div", "demo-about");
	const blurb = el(document, "p", "demo-blurb", text);
	const more = el(document, "button", "demo-more", "Show more");
	more.type = "button";
	more.hidden = true;
	more.setAttribute("aria-expanded", "false");
	more.addEventListener("click", () => {
		const open = row.classList.toggle("demo-about-open");
		more.textContent = open ? "Show less" : "Show more";
		more.setAttribute("aria-expanded", String(open));
	});
	// The button only where the line cuts the text (on a wide window, it may have none to show).
	const fits = () => {
		if (!row.classList.contains("demo-about-open")) {
			more.hidden = blurb.scrollWidth <= blurb.clientWidth;
		}
	};
	const window = document.defaultView;
	if (window?.ResizeObserver !== undefined) new window.ResizeObserver(fits).observe(blurb);
	row.append(blurb, more);
	return row;
};

// A button at the start of the demo bar that collapses it, and the time travel bar under it, to
// itself in the top left corner, so the demo has the whole window; pressed again, they're back.
// The page remembers which it was.
const COLLAPSED_KEY = "tutuca-demos:bar-collapsed";
const addBarToggle = (document, bar) => {
	const { body } = document;
	const window = document.defaultView;
	const button = el(document, "button", "demo-bar-toggle");
	button.type = "button";
	const show = (collapsed) => {
		body.classList.toggle("demo-bar-collapsed", collapsed);
		const label = collapsed ? "Show the demo bar" : "Hide the demo bar";
		button.title = label;
		button.setAttribute("aria-label", label);
		button.setAttribute("aria-expanded", collapsed ? "false" : "true");
		button.textContent = collapsed ? "☰" : "⤢";
	};
	show(stored(window, COLLAPSED_KEY) === "true");
	button.addEventListener("click", () => {
		const collapsed = !body.classList.contains("demo-bar-collapsed");
		show(collapsed);
		store(window, COLLAPSED_KEY, String(collapsed));
	});
	bar.prepend(button);
};

// The page's URL, to make the links that change its query from.
export const pageUrl = (document) =>
	new URL(document.defaultView?.location.href ?? "http://localhost/");
// A link to url as a query (?agent reads better without the = an empty value gets).
export const queryLink = (document, url, text) => {
	const link = el(document, "a", "", text);
	const search = url.search.replace(/([?&]agent)=(?=&|$)/, "$1");
	link.href = search === "" ? url.pathname : search;
	return link;
};
// A row of links in the demo bar, after label: [{ url, text, current, title, pressed }], each
// url the page's with another query. className is the nav's, besides sync-modes, whose look
// they share. Returns the nav, or null without a bar.
export const addNav = (document, label, links, className = "") => {
	const bar = document.querySelector(".demo-bar");
	if (bar === null) return null;
	const nav = el(document, "nav", className === "" ? "sync-modes" : `sync-modes ${className}`);
	const options = el(document, "span", "sync-options");
	nav.append(el(document, "span", "", label), options);
	for (const { url, text, current = false, title = "", pressed = null } of links) {
		const link = queryLink(document, url, text);
		if (current) link.setAttribute("aria-current", "page");
		if (title !== "") link.title = title;
		if (pressed !== null) link.setAttribute("aria-pressed", String(pressed));
		options.append(link);
	}
	bar.append(nav);
	return nav;
};

// Links in the demo bar to reload the page with each sync mode.
export const addSyncSwitcher = (document, mode) =>
	addNav(
		document,
		"Sync",
		[[null, "off"], ...Object.entries(SYNC_MODES)].map(([value, text]) => {
			const url = pageUrl(document);
			url.searchParams.delete("doc");
			if (value === null) url.searchParams.delete("sync");
			else url.searchParams.set("sync", value);
			return { url, text, current: value === mode };
		}),
	);

// The link that puts the app in an agent of its own (?agent), or takes it out of it.
export const addAgentLink = (document, { wrapped, what = "the app" }) => {
	const url = pageUrl(document);
	if (wrapped) url.searchParams.delete("agent");
	else url.searchParams.set("agent", "");
	const title = wrapped ? `Take ${what} out of its agent` : `Put ${what} in an agent of its own`;
	return addNav(
		document,
		"Agent",
		[{ url, text: "🤖 Agent", title, pressed: wrapped }],
		"demo-agent",
	);
};

// How many states ?history= keeps: 1000 when it's left out, 0 for none, null when it isn't a
// whole number.
export const historyOf = (window) => {
	const value = new URLSearchParams(window.location.search).get("history");
	if (value === null || value === "") return 1000;
	const n = Number(value);
	return Number.isInteger(n) && n >= 0 ? n : null;
};
// The time travel bar under the demo bar, recording host's states; nothing for 0.
export const addTimeTravel = (document, host, max) => {
	if (max === 0) return;
	const bar = document.querySelector(".demo-bar");
	if (max === null) {
		const error = el(document, "p", "demo-error");
		error.textContent = "?history= takes a whole number of states, 0 for no time travel.";
		bar?.append(error);
		return;
	}
	const rootNode = el(document, "div", "time-travel");
	if (bar === null) document.getElementById("app").before(rootNode);
	else bar.after(rootNode);
	mountTimeTravel({ document, rootNode, host, max });
};
// A list under the app for the ops that sync.
export const addSyncLog = (document) => {
	const section = el(document, "section", "sync-log");
	const list = el(document, "ol");
	section.append(el(document, "h2", "", "What syncs"), list);
	document.getElementById("app").after(section);
	return list;
};
