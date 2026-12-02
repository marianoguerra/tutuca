// What the test of an example's stories is, for every example: its module says the example
// as a playground reads one (`export default { views, book }`), lint finds nothing wrong in
// it, and each of its stories passes, on the views the example has for a page. `targets` are
// the other views it has, each by what it is called and what makes a target with them: the
// stories are run on those too, and they are linted the same.
// `test` is node:test's, given: this is no test itself.
import { lint } from "../dist/tutuca.lint.js";
import { exampleOf } from "../dist/tutuca.playground.js";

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
	for (const [views, target] of Object.entries(targets)) {
		test(`${name}: lint finds nothing wrong, with ${views}`, () => nothingWrong(lint(target())));
		for (const story of example.stories)
			test(`${name}: ${story.fullTitle}, with ${views}`, () => void story.check({ target }));
	}
};
