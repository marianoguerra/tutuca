// The tour, in the order the landing page tells it: the examples of examples/tour/, each by
// the name of its files and what it is about. And the list a page picks one from, which is in
// the address, after the #, so a link opens it.
export const EXAMPLES = [
	["counter", "A component"],
	["swap", "A component becomes another"],
	["counters", "Components in a component"],
	["todos", "Events as messages"],
	["reply", "A reply"],
	["board", "Drag and drop"],
	["search", "An ask"],
	["group", "A task group"],
	["two-views", "Two views of one component"],
	["contracts", "Contracts and invariants"],
];

// Fills a <select> with the examples and shows the one the address names, now and as it
// changes: the first, when it names none of them. `show(name)` is the page's. The examples are
// the tour's, unless the page has others.
export const pickExample = (select, show, examples = EXAMPLES) => {
	for (const [name, title] of examples) select.append(new Option(title, name));
	const shown = () => {
		const name = location.hash.slice(1);
		select.value = examples.some(([example]) => example === name) ? name : examples[0][0];
		return show(select.value);
	};
	select.addEventListener("change", () => {
		location.hash = select.value;
	});
	window.addEventListener("hashchange", () => void shown());
	return shown();
};
