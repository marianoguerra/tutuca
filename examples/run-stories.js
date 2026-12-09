// What the test of an example's stories is, for every example: its module says the example
// as a playground reads one (`export default { views, book }`), lint finds nothing wrong in
// it, and each of its stories passes, on the views the example has for a page. `targets` are
// the other views it has, each by what it is called and what makes a target with them: the
// stories are run on those too, and they are linted the same. Its book is data: it is written
// down and read again. A book that says rules, moves or what is to be covered is explored too,
// and what that finds, and what was never covered, fails it.
// `test` is node:test's, given: this is no test itself.
import { lint } from "../dist/tutuca.lint.js";
import { exampleOf } from "../dist/tutuca.playground.js";
import { check, Tree, VOCABULARY } from "../dist/tutuca.test.js";

const nothingWrong = (issues) => {
	if (issues.length > 0) throw new Error(issues.map(String).join("\n"));
};

export const testExample = (test, name, module, { targets = {} } = {}) => {
	const example = exampleOf(module);
	test(`${name}: lint finds nothing wrong`, () => nothingWrong(example.lint()));
	const runs = example.runStories();
	test(`${name}: it has stories`, () => {
		if (runs.length === 0) throw new Error("It has none");
	});
	for (const run of runs)
		test(`${name}: ${run.story.fullTitle}`, () => {
			if (!run.ok) throw new Error(String(run));
		});
	const { book } = example;
	if (book !== null) {
		test(`${name}: its book is data, written down and read again`, () => {
			const said = JSON.parse(JSON.stringify(VOCABULARY.said(book)));
			const back = VOCABULARY.read(said, { scope: book.names.scope });
			if (!VOCABULARY.same(back, book)) throw new Error("What was read isn't what was written");
			const { scope } = book.names;
			const shown = VOCABULARY.fromComponent(VOCABULARY.toComponent(back, { scope }), { scope });
			if (!VOCABULARY.same(shown, book)) throw new Error("Its component says something else");
		});
		if (book.rules.length > 0 || book.moves.length > 0 || book.cover !== "none") {
			const report = check(book, {
				environment: new Tree(() => example.target()),
				explore: { random: { runs: 40 } },
			});
			for (const found of report.explorations)
				test(`${name}: nothing is found wrong ${found.mode === "random" ? "at random" : found.mode}`, () => {
					if (!found.ok) throw new Error(String(found));
				});
			test(`${name}: what its book says is covered is`, () => {
				if (report.missing.length > 0) throw new Error(report.missing.join("\n"));
			});
		}
	}
	for (const [views, target] of Object.entries(targets)) {
		test(`${name}: lint finds nothing wrong, with ${views}`, () => nothingWrong(lint(target())));
		for (const story of example.stories)
			test(`${name}: ${story.fullTitle}, with ${views}`, () =>
				void story.check({ environment: new Tree(target) }));
	}
};
