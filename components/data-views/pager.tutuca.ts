// The pager of components/data-views/index.js (pagerFields, pagerQueries, pagerHandlers,
// pagerView) as a pure-tutuca module of helpers: what any component that pages a list shares.
// A component's fields, queries and handlers are data a module writes itself, so a component
// that pages declares the pager's fields (page, pageSize, pagerOpen) and queries (pagerTotal,
// pageCount, pageNow, pagedRows, pagerLabel, noPrev, noNext, hasPager, pageSizes,
// pageSizeText) and handlers (page_first, page_prev, page_next, page_last, toggle_pager,
// set_page_size), and gives them these helpers' answers; PAGER is the bar its view shows.
// JS's prefix (several pagers in one component) isn't here: no port pages two lists.
import {
	button,
	div,
	each,
	field,
	option,
	select,
	send,
	span,
	targetValue,
	when,
} from "tutuca/view";

export const PAGE_SIZES = [5, 10, 25, 50, 100];

/** How many pages total rows make, at least 1. */
export function pageCountOf(total: number, pageSize: number): number {
	return Math.max(1, Math.ceil(total / pageSize));
}
/** The page shown: page, or the last when it's past it. */
export function pageNowOf(page: number, pageCount: number): number {
	return Math.min(page, pageCount - 1);
}
/** "11–20 of 120", or "nothing". */
export function pagerLabelOf(pageNow: number, pageSize: number, total: number): string {
	if (total === 0) return "nothing";
	const start = pageNow * pageSize;
	return `${start + 1}–${Math.min(start + pageSize, total)} of ${total}`;
}
/** The ⚙ select's options. */
export function pageSizeOptions(): { value: string; label: string }[] {
	return PAGE_SIZES.map((v) => ({ value: String(v), label: `${v} per page` }));
}
/** set_page_size's text as a page size, or null when it isn't one. */
export function pageSizeOf(text: string): number | null {
	const size = Number(text);
	return Number.isInteger(size) && size >= 1 ? size : null;
}
/** The page that keeps the first row of page pageNow (of pageSize rows) shown at size. */
export function pageKeeping(pageNow: number, pageSize: number, size: number): number {
	return Math.floor((pageNow * pageSize) / size);
}

// The pager bar: first, previous, the rows shown, next, last, and ⚙ for the page size. It shows
// only when there are more rows than fit in a page.
export const PAGER = when(
	field("hasPager"),
	div(
		{ class: "flex flex-wrap items-center gap-1 text-xs" },
		div(
			{ class: "join" },
			button(
				{
					class: "btn btn-xs join-item",
					title: "First page",
					disabled: field("noPrev"),
					"on:click": send("page_first"),
				},
				"«",
			),
			button(
				{
					class: "btn btn-xs join-item",
					title: "Previous page",
					disabled: field("noPrev"),
					"on:click": send("page_prev"),
				},
				"‹",
			),
			button(
				{
					class: "btn btn-xs join-item",
					title: "Next page",
					disabled: field("noNext"),
					"on:click": send("page_next"),
				},
				"›",
			),
			button(
				{
					class: "btn btn-xs join-item",
					title: "Last page",
					disabled: field("noNext"),
					"on:click": send("page_last"),
				},
				"»",
			),
		),
		span({ class: "px-2 opacity-70" }, field("pagerLabel")),
		span({ class: "flex-1" }),
		when(
			field("pagerOpen"),
			select(
				{
					class: "select select-xs select-bordered w-32",
					"aria-label": "Rows per page",
					value: field("pageSizeText"),
					"on:change": send("set_page_size", targetValue()),
				},
				each(field("pageSizes"), option({ value: field("value") }, field("label"))),
			),
			"",
		),
		button(
			{
				class: "btn btn-ghost btn-xs btn-circle",
				title: "Rows per page",
				"on:click": send("toggle_pager"),
			},
			"⚙",
		),
	),
	"",
);
