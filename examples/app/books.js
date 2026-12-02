// Books: a list of plain data, filtered as you type, sorted, and shown a page at a time. No DOM
// is touched here.
//
// What it is there to show, the hooks of one Loop:
//   - prepare: once per render, what the other hooks share: which books match, in which order,
//     and where the page starts and ends.
//   - iter: the books of the page, in that order. Each keeps the step of where a book really is,
//     so a click on the first row of page 3 reaches the book it shows.
//   - identity: a book is known by its id, so when the order changes its row moves rather
//     than being rewritten.
//   - enrich: what a row needs besides the book: its rank in the whole order, and its title cut
//     around what was typed, to mark it.
// And `locals`: the three numbers of "6–10 of 22", worked out together once and named, for the
// part of the view that says it (WithLocals).
import {
	$if,
	component,
	each,
	eventChecked,
	eventValue,
	field,
	html,
	Loop,
	local,
	loopOf,
	property,
	Schema,
	send,
	withLocals,
} from "../../dist/tutuca.full.js";

export const PAGE_SIZE = 5;

const bookType = Schema.Struct({
	id: Schema.String,
	title: Schema.String,
	author: Schema.String,
	year: Schema.Number,
	favorite: Schema.Boolean,
});

const matches = (book, query) => {
	const lower = query.trim().toLowerCase();
	return (
		lower === "" ||
		book.title.toLowerCase().includes(lower) ||
		book.author.toLowerCase().includes(lower)
	);
};
const COMPARE = {
	title: (a, b) => a.title.localeCompare(b.title),
	year: (a, b) => a.year - b.year || a.title.localeCompare(b.title),
	author: (a, b) => a.author.localeCompare(b.author) || a.title.localeCompare(b.title),
};

// The keys of the books shown, in order, over every page: what both the loop and the pager
// need. A plain function of the list, so both ask it the same thing.
const orderOf = (list) =>
	[...list.books.keys()]
		.filter((key) => matches(list.books[key], list.query))
		.filter((key) => !list.favoritesOnly || list.books[key].favorite)
		.sort((a, b) => COMPARE[list.sortBy](list.books[a], list.books[b]));

// A title cut around the first place the query is, to mark it.
const cutAround = (text, query) => {
	const at = query.trim() === "" ? -1 : text.toLowerCase().indexOf(query.trim().toLowerCase());
	if (at === -1) return { before: text, match: "", after: "" };
	const end = at + query.trim().length;
	return { before: text.slice(0, at), match: text.slice(at, end), after: text.slice(end) };
};

export const bookListSpec = component({
	name: "BookList",
	model: Schema.Struct({
		books: Schema.Array(bookType),
		query: Schema.String.annotate({ "tutuca/sync": "local" }),
		sortBy: Schema.String.annotate({ "tutuca/sync": "local" }),
		favoritesOnly: Schema.Boolean.annotate({ "tutuca/sync": "local" }),
		page: Schema.Number.annotate({ "tutuca/sync": "local" }),
	}),
	messages: {
		setQuery: { text: Schema.String },
		setSort: { by: Schema.String },
		setFavoritesOnly: { checked: Schema.Boolean },
		goTo: { page: Schema.Int },
		next: {},
		previous: {},
		toggleFavorite: { key: Schema.Int },
	},
	queries: {
		shownCount: Schema.Int,
		pageCount: Schema.Int,
		pages: Schema.Array(Schema.Int),
		isFirstPage: Schema.Boolean,
		isLastPage: Schema.Boolean,
		isEmpty: Schema.Boolean,
	},
}).make({
	queries: {
		get shownCount() {
			return orderOf(this).length;
		},
		get pageCount() {
			return Math.max(1, Math.ceil(this.shownCount / PAGE_SIZE));
		},
		// The page numbers, for the pager to go over.
		get pages() {
			return Array.from({ length: this.pageCount }, (_, index) => index);
		},
		get isFirstPage() {
			return this.page === 0;
		},
		get isLastPage() {
			return this.page >= this.pageCount - 1;
		},
		get isEmpty() {
			return this.shownCount === 0;
		},
	},
	on: {
		// What changes what is shown starts again from the first page.
		setQuery: (draft, args) => {
			draft.query = args.text;
			draft.page = 0;
		},
		setSort: (draft, args) => {
			draft.sortBy = args.by;
			draft.page = 0;
		},
		setFavoritesOnly: (draft, args) => {
			draft.favoritesOnly = args.checked;
			draft.page = 0;
		},
		goTo: (draft, args) => {
			draft.page = Math.min(Math.max(0, args.page), draft.pageCount - 1);
		},
		next: (draft) => {
			if (!draft.isLastPage) draft.page += 1;
		},
		previous: (draft) => {
			if (draft.page > 0) draft.page -= 1;
		},
		// key: where the book is in books, which is what a row's Local("key") is.
		toggleFavorite: (draft, args) => {
			draft.books[args.key].favorite = !draft.books[args.key].favorite;
			// With only favorites shown, the last one of the last page can go, and the page with it.
			draft.page = Math.min(draft.page, draft.pageCount - 1);
		},
	},
	locals: {
		// Which of the books shown are on this page: the first, the last, and of how many.
		shown: (list) => {
			const count = list.shownCount;
			const first = list.page * PAGE_SIZE + 1;
			return { count, first, last: Math.min(count, first + PAGE_SIZE - 1) };
		},
	},
	loops: {
		page: new Loop({
			of: "books",
			prepare: (list) => {
				const order = orderOf(list);
				const first = list.page * PAGE_SIZE;
				return { order, first, last: Math.min(order.length, first + PAGE_SIZE) };
			},
			iter: (_list, books, { order, first, last }) =>
				order.slice(first, last).map((key) => [key, books[key]]),
			identity: (_list, book) => book.id,
			enrich: (list, book, key, { order }) => ({
				rank: order.indexOf(key) + 1,
				...cutAround(book.title, list.query),
			}),
		}),
		// The pager's page numbers: the one showing is marked.
		pages: new Loop({
			of: "pages",
			enrich: (list, page) => ({
				label: String(page + 1),
				isCurrent: page === list.page,
			}),
		}),
	},
});

const BOOKS = [
	["Middlemarch", "George Eliot", 1871],
	["Moby-Dick", "Herman Melville", 1851],
	["Pride and Prejudice", "Jane Austen", 1813],
	["Emma", "Jane Austen", 1815],
	["Persuasion", "Jane Austen", 1817],
	["Bleak House", "Charles Dickens", 1853],
	["Great Expectations", "Charles Dickens", 1861],
	["Jane Eyre", "Charlotte Brontë", 1847],
	["Wuthering Heights", "Emily Brontë", 1847],
	["Anna Karenina", "Leo Tolstoy", 1878],
	["War and Peace", "Leo Tolstoy", 1869],
	["Crime and Punishment", "Fyodor Dostoevsky", 1866],
	["The Brothers Karamazov", "Fyodor Dostoevsky", 1880],
	["Madame Bovary", "Gustave Flaubert", 1857],
	["Les Misérables", "Victor Hugo", 1862],
	["The Count of Monte Cristo", "Alexandre Dumas", 1844],
	["Frankenstein", "Mary Shelley", 1818],
	["Dracula", "Bram Stoker", 1897],
	["The Portrait of a Lady", "Henry James", 1881],
	["Vanity Fair", "William Makepeace Thackeray", 1848],
	["Silas Marner", "George Eliot", 1861],
	["North and South", "Elizabeth Gaskell", 1855],
];

export const makeBookList = (scope = null) =>
	bookListSpec.make(
		{
			sortBy: "title",
			books: BOOKS.map(([title, author, year], index) => ({
				id: `b${index + 1}`,
				title,
				author,
				year,
				favorite: false,
			})),
		},
		scope,
	);

const { section, div, p, ul, li, span, input, label, select, option, button, mark, nav } =
	html.tags;

const book = (name) => property(local("value"), name);

export const defineBookViews = (target) => {
	target.define(bookListSpec, {
		main: section(
			{ class: "books flex flex-col gap-3" },
			div(
				{ class: "books-controls flex flex-wrap items-center gap-2" },
				input({
					class: "books-query input input-sm min-w-48 flex-1",
					placeholder: "Filter by title or author",
					value: field("query"),
					on: { input: send("setQuery", { text: eventValue() }) },
				}),
				select(
					{
						class: "books-sort select select-sm w-auto",
						value: field("sortBy"),
						on: { change: send("setSort", { by: eventValue() }) },
					},
					option({ value: "title" }, "Title"),
					option({ value: "author" }, "Author"),
					option({ value: "year" }, "Year"),
				),
				label(
					{ class: "books-favorites label gap-2 text-sm" },
					input({
						class: "checkbox checkbox-sm",
						type: "checkbox",
						checked: field("favoritesOnly"),
						on: { change: send("setFavoritesOnly", { checked: eventChecked() }) },
					}),
					" Favorites only",
				),
			),
			$if(field("isEmpty"), p({ class: "empty text-sm opacity-60" }, "No book matches.")),
			ul(
				{ class: "book-list flex flex-col" },
				each(
					loopOf("page"),
					li(
						{
							class:
								"book grid grid-cols-[2rem_1fr_11rem_3rem_2rem] items-baseline gap-2 border-b border-base-200 py-1.5",
						},
						span({ class: "rank tabular-nums opacity-50" }, local("rank")),
						span(
							{ class: "title" },
							local("before"),
							$if(
								local("match"),
								mark({ class: "rounded-sm bg-warning/40 text-inherit" }, local("match")),
							),
							local("after"),
						),
						span({ class: "author text-sm opacity-70" }, book("author")),
						span({ class: "year tabular-nums opacity-50" }, book("year")),
						button(
							{
								class: $if(
									book("favorite"),
									"star on btn btn-ghost btn-xs btn-square text-lg text-warning",
									"star btn btn-ghost btn-xs btn-square text-lg opacity-40",
								),
								title: "Favorite",
								on: { click: send("toggleFavorite", { key: local("key") }) },
							},
							$if(book("favorite"), "★", "☆"),
						),
					),
				),
			),
			nav(
				{ class: "pager join items-center" },
				button(
					{
						class: "previous btn btn-sm join-item",
						disabled: field("isFirstPage"),
						on: { click: send("previous") },
					},
					"‹",
				),
				each(
					loopOf("pages"),
					button(
						{
							class: $if(
								local("isCurrent"),
								"page current btn btn-sm join-item btn-active",
								"page btn btn-sm join-item",
							),
							on: { click: send("goTo", { page: local("value") }) },
						},
						local("label"),
					),
				),
				button(
					{
						class: "next btn btn-sm join-item",
						disabled: field("isLastPage"),
						on: { click: send("next") },
					},
					"›",
				),
				withLocals(
					"shown",
					span(
						{ class: "summary ml-auto pl-4 text-sm opacity-60" },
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
