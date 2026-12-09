import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentScope } from "../src/component.js";
import { apply } from "../src/extra/component.js";
import { Memory, Tree } from "../src/extra/environment.js";
import {
	Coverage,
	check,
	Drawn,
	Exploration,
	Explorer,
	Report,
	VOCABULARY,
} from "../src/extra/explore.js";
import { Run, Story } from "../src/extra/story.js";
import { TextTarget } from "../src/extra/to-html.js";
import { component, defineViews } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import {
	always,
	anyMessage,
	book,
	byRole,
	byText,
	canAlways,
	clicks,
	has,
	holds,
	leadsTo,
	never,
	onlyAfter,
	sends,
	shows,
	sourceOf,
	start,
	story,
	when,
} from "../src/porcelain/story.js";
import { html } from "../src/porcelain/tags.js";
import { field, send } from "../src/porcelain/view.js";

const { div, button, span } = html.tags;

// A counter, with a bug planted in it: nothing keeps it from going above three.
const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: Schema.Int }),
	messages: { inc: {}, dec: {}, reset: {} },
}).make({
	on: {
		inc: (draft) => {
			draft.count += 1;
		},
		dec: (draft) => {
			if (draft.count > 0) draft.count -= 1;
		},
		reset: (draft) => {
			draft.count = 0;
		},
	},
	renders: {
		text: div(
			span({ class: "count" }, field("count")),
			button({ on: { click: send("inc") } }, "+"),
			button({ on: { click: send("dec") } }, "-"),
			button({ on: { click: send("reset") } }, "Reset"),
		),
	},
});
const counterScope = new ComponentScope("app");
counterScope.registerComponent(counterSpec);
const counterBook = (said = {}) =>
	book("Counter", {
		target: () => defineViews(new TextTarget(), [counterSpec]),
		scope: counterScope,
		stories: [
			story("it counts", {
				make: () => counterSpec.make(),
				acts: [clicks(byRole("button", "+")), shows(byText("1")), has({ count: 1 })],
			}),
		],
		rules: [never(has({ count: 4 }))],
		...said,
	});
const actsOf = (run) => run.actions.map(String);

test("at random: a run nobody wrote breaks a rule, and is made as simple as can be", () => {
	const explorer = new Explorer(counterBook());
	assert.equal(explorer.environment.level, "tree");
	assert.equal(explorer.starts.length, 2);
	const found = explorer.random({ seed: 3, runs: 200 });
	assert.ok(found instanceof Exploration);
	assert.equal(found.mode, "random");
	assert.equal(found.ok, false);
	assert.equal(found.verdict, "broken");
	assert.ok(found.failure instanceof Run);
	// From where the story ends, three more: no shorter run breaks it.
	assert.deepEqual(actsOf(found.failure), [
		'fires click on the button "+"',
		'fires click on the text "+"',
		'fires click on the text "+"',
		'fires click on the text "+"',
	]);
	assert.equal(found.failure.failure.why, 'never has {"count":4}: it does');
	assert.match(String(found), /^random: \d+ runs, then\nCounter › explored\n {2}1\. fires click/);
	// The same seed finds the same, and its choices make it again.
	const again = new Explorer(counterBook()).random({ seed: 3, runs: 200 });
	assert.deepEqual(again.failure.choices, found.failure.choices);
	assert.deepEqual(actsOf(explorer.replay(found.failure.choices)), actsOf(found.failure));
	// With the bug away, nothing is found.
	const sound = new Explorer(counterBook({ rules: [never(has({ count: -1 }))] })).random({
		runs: 50,
	});
	assert.equal(sound.ok, true);
	assert.equal(sound.runs, 50);
	assert.equal(String(sound), "random: nothing wrong in 50 runs");
});

test("every way: the nearest failure is found first, and is what random was made as simple as", () => {
	const explorer = new Explorer(counterBook());
	const found = explorer.exhaustive({ depth: 6 });
	assert.equal(found.mode, "exhaustive");
	assert.equal(found.verdict, "broken");
	assert.deepEqual(actsOf(found.failure), actsOf(explorer.random({ seed: 3, runs: 200 }).failure));
	// What was found is a story: written down, read again, it fails as it did.
	const asStory = found.failure.asStory("above three");
	assert.ok(asStory instanceof Story);
	const read = VOCABULARY.read(JSON.parse(JSON.stringify(VOCABULARY.said(asStory))));
	const names = explorer.names;
	const rerun = read.run({ names, environment: new Tree(names.target) });
	assert.deepEqual(actsOf(rerun), actsOf(found.failure));
	assert.match(
		sourceOf(asStory),
		/^story\("above three", \{\n\tstart: new NamedStart\("it counts"\),/,
	);
	// In memory it is messages that are sent, and the same is found.
	const inMemory = new Explorer(counterBook(), { environment: new Memory() }).exhaustive();
	assert.deepEqual(actsOf(inMemory.failure), [
		"sends inc at ·",
		"sends inc at ·",
		"sends inc at ·",
		"sends inc at ·",
	]);
});

test("every state there is is reached once: what bounds it, and how deep", () => {
	const bounded = (most, said = {}) =>
		counterBook({
			rules: [never(has({ count: 5 }))],
			bounds: holds(`at most ${most}`, (root) => root.count <= most),
			...said,
		});
	const memory = { environment: new Memory() };
	// Past the bound nothing more is done, but where it is passed is still looked at.
	const within = new Explorer(bounded(3), memory).exhaustive({ depth: 20 });
	assert.equal(within.ok, true);
	assert.equal(within.states, 5);
	assert.equal(within.complete, true);
	assert.equal(String(within), "exhaustive: nothing wrong in 5 states, which is all there are");
	const oneStepPast = new Explorer(bounded(4), memory).exhaustive({ depth: 20 });
	assert.equal(oneStepPast.failure.failure.why, 'never has {"count":5}: it does');
	// No deeper than is said, and no more states: then it doesn't say it saw them all.
	const shallow = new Explorer(bounded(9), memory).exhaustive({ depth: 2 });
	assert.equal(shallow.ok, true);
	assert.equal(shallow.complete, false);
	assert.equal(
		new Explorer(bounded(9), memory).exhaustive({ depth: 20, states: 3 }).complete,
		false,
	);
	// The bound holds at random too.
	assert.equal(new Explorer(bounded(3), memory).random({ runs: 100, steps: 30 }).ok, true);
});

// A walk through rooms: what is said of it over time.
const ROOMS = ["start", "hall", "attic", "cellar", "vault"];
const DOORS = {
	start: ["hall", "attic"],
	hall: ["vault"],
	attic: ["cellar"],
	cellar: ["vault", "attic"],
	vault: [],
};
const walkSpec = component({
	name: "Walk",
	model: Schema.Struct({
		room: Schema.Literals(ROOMS),
		marked: Schema.Boolean,
		ids: Schema.Array(Schema.String),
	}),
	messages: { go: { to: Schema.Literals(ROOMS) }, mark: {}, note: {}, forget: {} },
}).make({
	on: {
		go: (draft, { to }) => {
			if (DOORS[draft.room].includes(to)) draft.room = to;
		},
		mark: (draft) => {
			if (draft.room === "vault") draft.marked = true;
		},
		// An id nobody else has, two at most: which ones they are is no part of the state.
		note: (draft, _args, context) => {
			if (draft.ids.length < 2) draft.ids.push(context.uuid());
		},
		forget: (draft) => {
			draft.ids.shift();
		},
	},
});
const walkBook = (rules, said = {}) =>
	book("Walk", {
		stories: [
			story("it starts", {
				make: () => walkSpec.make({ room: "start" }),
				acts: [has({ room: "start" })],
			}),
		],
		rules,
		moves: [anyMessage()],
		...said,
	});
const everyWay = (rules, said = {}) =>
	new Explorer(walkBook(rules)).exhaustive({ depth: 12, ...said });

test("ids that are made are told apart by where they first appear, not by which they are", () => {
	const found = everyWay([]);
	assert.equal(found.ok, true);
	assert.equal(found.complete, true);
	// Five rooms, the vault marked or not, and none, one or two ids.
	assert.equal(found.states, 18);
});

test("what came before is part of where a run is: two ways to one state are two", () => {
	// The vault is marked only by who came through the hall: by the attic it is reached later,
	// in a state the other way reached first.
	const rule = onlyAfter(has({ marked: true }), has({ room: "hall" }));
	const found = everyWay([rule]);
	assert.equal(found.verdict, "broken");
	assert.deepEqual(actsOf(found.failure), [
		'sends go {"to":"attic"} at ·',
		'sends go {"to":"cellar"} at ·',
		'sends go {"to":"vault"} at ·',
		"sends mark at ·",
	]);
	assert.match(found.failure.failure.why, /only after .*: nothing came before it$/);
	assert.equal(new Explorer(walkBook([rule])).random({ runs: 300, steps: 12 }).ok, false);
});

test("what can always be got to, and what leads where, are told from every run there is", () => {
	assert.equal(everyWay([canAlways(has({ room: "vault" }))]).ok, true);
	const stuck = everyWay([canAlways(has({ room: "start" }))]);
	assert.equal(stuck.verdict, "broken");
	assert.equal(stuck.failure.actions.length, 1);
	assert.match(
		String(stuck.failure.failure),
		/^at the end: failed: can always get to: has \{"room":"start"\}: nothing that can be done from here leads to it$/,
	);
	// With nothing noted, from the hall there is nowhere to go but the vault: what changes
	// nothing is no step.
	const unnoted = { bounds: has({ ids: [] }) };
	const told = (rule) => new Explorer(walkBook([rule], unnoted)).exhaustive({ depth: 12 });
	assert.equal(told(leadsTo(has({ room: "hall" }), has({ room: "vault" }))).ok, true);
	assert.equal(told(leadsTo(has({ room: "vault" }), has({ marked: true }))).ok, true);
	// Noting and forgetting is going round, as is going between the attic and the cellar.
	const noting = everyWay([leadsTo(has({ room: "hall" }), has({ room: "vault" }))]);
	assert.match(noting.failure.failure.why, /what can be done goes round, and never gets there$/);
	const round = told(leadsTo(has({ room: "attic" }), has({ room: "vault" })));
	assert.match(round.failure.failure.why, /what can be done goes round, and never gets there$/);
	// With nothing to do once something is noted, it ends there.
	const moves = [when(has({ ids: [] }), anyMessage())];
	const rule = leadsTo(has({ marked: true }), has({ room: "start" }));
	const end = new Explorer(walkBook([rule], { moves })).exhaustive({ depth: 12 });
	assert.match(end.failure.failure.why, /nothing more can be done, and it never did$/);
	// A run that merely stops says nothing of it: at random it isn't judged.
	assert.equal(
		new Explorer(walkBook([leadsTo(has({ room: "attic" }), has({ room: "vault" }))])).random({
			runs: 40,
		}).ok,
		true,
	);
	// What isn't seen whole says nothing: no deeper than one step, nothing is known to be stuck.
	assert.equal(everyWay([canAlways(has({ room: "start" }))], { depth: 1 }).ok, true);
});

test("from anywhere a component may be: what is found is looked for from the stories", () => {
	// A real bug: where it starts is where a story leads, in so many acts.
	const real = new Explorer(counterBook()).anywhere("Counter", { seed: 1, runs: 200 });
	assert.equal(real.mode, "anywhere");
	assert.equal(real.verdict, "broken");
	assert.ok(real.failure.story.start instanceof Drawn);
	assert.equal(typeof real.reachable, "number");
	assert.match(String(real), /a story leads to where it starts, in \d acts$/);
	// What always holds and nobody said: no story leads there.
	const loose = new Explorer(counterBook({ rules: [never(has({ count: -1 }))] })).anywhere(
		counterSpec,
		{
			runs: 200,
		},
	);
	assert.equal(loose.verdict, "broken");
	assert.equal(loose.reachable, false);
	assert.match(
		String(loose),
		/no story was found to lead to where it starts: something that always holds may be unsaid$/,
	);
	const sound = new Explorer(counterBook({ rules: [] })).anywhere("Counter", { runs: 30 });
	assert.equal(sound.ok, true);
	assert.equal(sound.reachable, null);
	// What it starts from is data, made again from its choices.
	const drawn = real.failure.story.start;
	assert.equal(String(drawn), "some Counter");
	assert.deepEqual(VOCABULARY.read(VOCABULARY.said(drawn)), drawn);
	assert.equal(
		drawn.make(real.failure.story.book.names).count,
		real.failure.driver.root.count - real.failure.actions.length,
	);
});

test("a pure message a handler applies to what it holds is covered", () => {
	const part = component({ name: "Part", model: Schema.Struct({ count: Schema.Int }) }).make({
		on: {
			bump: {
				pure: true,
				run: (draft) => {
					draft.count += 1;
				},
			},
		},
	});
	const whole = component({
		name: "Whole",
		model: Schema.Struct({ part: Schema.Component(part) }),
	}).make({
		on: {
			go: (draft) => {
				apply(draft.part, "bump");
			},
		},
	});
	const scope = new ComponentScope("covered");
	scope.registerComponent(part);
	scope.registerComponent(whole);
	const covering = book("Whole", {
		scope,
		cover: "messages",
		stories: [story("it goes", { start: start("Whole"), acts: [sends("go")] })],
	});
	const told = check(covering);
	assert.deepEqual(told.coverage.messages, { Whole: ["go"], Part: ["bump"] });
	assert.deepEqual(told.missing, []);
});

test("what was covered: the messages handled and the fields that changed", () => {
	const covering = counterBook({ rules: [], cover: "messages" });
	const told = check(covering);
	assert.ok(told instanceof Report);
	assert.ok(told.coverage instanceof Coverage);
	assert.deepEqual(told.coverage.messages, { Counter: ["inc"] });
	assert.deepEqual(told.coverage.fields, { Counter: ["count"] });
	assert.deepEqual(told.missing, [
		"Counter.dec was never handled",
		"Counter.reset was never handled",
	]);
	assert.equal(told.verdict, "broken");
	assert.equal(told.ok, false);
	// Exploring covers what no story does.
	const explored = check(covering, { explore: { random: { runs: 30 } } });
	assert.deepEqual(explored.missing, []);
	assert.equal(explored.verdict, "ok");
	assert.deepEqual(told.coverage.missing("none"), []);
	assert.equal(check(counterBook({ rules: [] })).verdict, "ok");
});

test("a book is checked with nothing but itself: its stories, and what exploring finds", () => {
	const told = check(counterBook(), {
		explore: { random: { seed: 3, runs: 200 }, exhaustive: true },
	});
	assert.equal(told.level, "tree");
	assert.equal(told.verdict, "broken");
	assert.deepEqual(
		told.stories.map((run) => run.ok),
		[true],
	);
	assert.deepEqual(
		told.explorations.map((one) => one.mode),
		["random", "exhaustive"],
	);
	assert.equal(
		String(told).split("\n").slice(0, 3).join("\n"),
		["Counter: broken, at tree", "  ✓ it counts", "  random: 30 runs, then"]
			.join("\n")
			.replace("30", String(told.explorations[0].runs)),
	);
	// In memory what needs a tree is left out, and said so: nothing fails for want of one.
	const inMemory = check(counterBook({ rules: [] }), { environment: new Memory() });
	assert.equal(inMemory.level, "memory");
	assert.equal(inMemory.verdict, "ok");
	assert.deepEqual(inMemory.stories[0].results.map(String), [
		'1. fires click on the button "+": skipped: needs tree',
		'2. shows the text "1": skipped: follows what needs tree',
		'3. has {"count":1}: skipped: follows what needs tree',
	]);
	assert.equal(inMemory.skipped, 3);
	assert.match(String(inMemory), /\n {2}3 acts need more than memory$/);
	// A report is data: what a page shows, and what is kept.
	const said = JSON.parse(JSON.stringify(VOCABULARY.said(told)));
	assert.equal(said.$, "Report");
	const back = VOCABULARY.read(said, { scope: counterScope });
	assert.ok(back instanceof Report);
	assert.equal(back.verdict, "broken");
	// (A run read alone has no book to say the title of.)
	assert.equal(`Counter › ${back.explorations[1].failure}`, String(told.explorations[1].failure));
	// A story that is to break a rule, and an error, say so in the verdict.
	const erring = counterBook({
		rules: [always(holds("it reads what isn't there", (root) => root.gone.length === 0))],
	});
	assert.equal(check(erring).verdict, "error");
	const anywhere = check(counterBook(), { explore: { anywhere: { spec: "Counter", runs: 100 } } });
	assert.equal(anywhere.explorations[0].mode, "anywhere");
	assert.equal(
		check(counterBook({ stories: [], rules: [] }), { explore: { random: true } }).verdict,
		"ok",
	);
	assert.equal(start("Counter").spec, "Counter");
	assert.ok(sends("inc"));
});
