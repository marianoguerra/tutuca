import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentType } from "../src/component.js";
import { Checks, findForeignWrites, findInvalid, Issue } from "../src/extra/checks.js";
import { apply, Change, Contract, PureChange } from "../src/extra/component.js";
import { Host as ReportingHost } from "../src/extra/host.js";
import {
	ArrayType,
	GreaterThanOrEqualTo,
	NumberType,
	RecordType,
	StringType,
	StructType,
} from "../src/extra/schema.js";
import { Host } from "../src/host.js";
import { Message } from "../src/message.js";
import { AbstractPath, FieldStep, IndexStep, Path } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { infoOf, update } from "../src/record.js";

const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: new NumberType({ checks: [new GreaterThanOrEqualTo(0)] }) }),
	messages: { add: new StructType({ amount: new NumberType() }), spoil: null, overshoot: null },
}).make({
	invariants: {
		small() {
			return this.count < 10;
		},
	},
	on: {
		add: {
			run: (draft, args) => {
				draft.count += args.amount;
			},
			pure: true,
		},
		spoil: (draft) => {
			draft.count = "many";
			draft.extra = true;
		},
		// Leaves the invariant broken for a moment: what it causes mends it.
		overshoot: (draft, _args, context) => {
			draft.count += 20;
			context.sendAt(new AbstractPath(), new Message("add", { amount: -20 }));
		},
	},
});
const boardSpec = component({
	name: "Board",
	model: Schema.Struct({
		main: new ComponentType(counterSpec),
		counters: new ArrayType(new ComponentType(counterSpec)),
		byName: new RecordType(new ComponentType(counterSpec)),
		rows: new ArrayType(new ArrayType(new ComponentType(counterSpec))),
	}),
}).make({
	invariants: {
		hasMain() {
			return this.main.count >= 0;
		},
	},
	on: {
		// Changes what its counters hold itself: their fields are theirs.
		meddle: (draft) => {
			draft.main.count = 5;
			draft.counters[1].count = 6;
			draft.byName.ana.count = 7;
			draft.rows[0][0].count = 8;
		},
		pureMeddle: new PureChange((draft) => {
			draft.main.count = 5;
		}),
		// What a holder may do: apply a message, put another in its place, take one out.
		proper: (draft) => {
			apply(draft.main, "add", { amount: 1 });
			draft.counters[1] = counterSpec.make({ count: 6 });
			draft.counters.shift();
			delete draft.byName.ana;
		},
	},
});

// Made again from what was written down, as stored data is: a new instance that breaks an
// invariant isn't made at all.
const makeBoard = (counts = {}) =>
	boardSpec.make({
		main: counterSpec.remake({ count: counts.main ?? 1 }),
		counters: [counterSpec.make(), counterSpec.remake({ count: counts.second ?? 2 })],
		byName: { ana: counterSpec.remake({ count: counts.ana ?? 3 }) },
		rows: [[counterSpec.remake({ count: counts.inRow ?? 4 })]],
	});

test("findInvalid: nothing in a tree where everything holds", () => {
	assert.deepEqual(findInvalid(makeBoard()), []);
});

test("findInvalid: broken invariants, each where its component is", () => {
	const issues = findInvalid(makeBoard({ main: 50, second: 60, ana: 70, inRow: 80 }));
	assert.deepEqual(issues.map(String), [
		"Counter at .main: invariant:small",
		"Counter at .counters[1]: invariant:small",
		'Counter at .byName{"ana"}: invariant:small',
		"Counter at .rows[0][0]: invariant:small",
	]);
	assert.ok(issues[0] instanceof Issue);
	// The path leads to the component.
	assert.equal(issues[1].path.getIn(makeBoard({ second: 60 })).count, 60);
	assert.deepEqual(
		[issues[0].field, issues[0].reason, issues[0].error],
		[null, "invariant:small", null],
	);
});

test("findInvalid: fields that aren't valid, or that the spec doesn't have", () => {
	const board = makeBoard();
	const spoiled = update(board, (draft) => {
		draft.counters[0].count = -1;
		draft.main.extra = 1;
	});
	// A field that holds a component is valid for one of its spec: what is wrong in it is its own.
	assert.deepEqual(findInvalid(spoiled).map(String), [
		"Counter at .main extra: undeclared",
		"Counter at .counters[0] count: invalid",
	]);
	assert.deepEqual(findInvalid(spoiled, undefined, { fields: false }), []);
	assert.equal(findInvalid(spoiled, undefined, { invariants: false }).length, 2);
});

test("findInvalid: what is shared with the tree before is skipped", () => {
	const before = makeBoard({ main: 50 });
	const after = update(before, (draft) => {
		draft.counters[1].count = 60;
	});
	assert.deepEqual(findInvalid(after, before).map(String), [
		"Counter at .counters[1]: invariant:small",
	]);
	assert.deepEqual(findInvalid(after, after), []);
});

test("findInvalid: a field that is missing is invalid, with nothing before it", () => {
	const missing = update(counterSpec.make(), (draft) => {
		draft.count = undefined;
	});
	assert.deepEqual(findInvalid(missing, undefined, { invariants: false }).map(String), [
		"Counter at · count: invalid",
	]);
	// Missing before too, in the same spec: already said.
	assert.deepEqual(findInvalid(missing, missing), []);
});

test("findInvalid: a field held as it was is checked again when another spec holds it", () => {
	const labelSpec = component({
		name: "Label",
		model: Schema.Struct({ count: new StringType() }),
	}).make({});
	const counter = counterSpec.make({ count: 5 });
	const label = update(labelSpec.make({ count: "five" }), (draft) => {
		draft.count = 5;
	});
	assert.deepEqual(findInvalid(label, counter).map(String), ["Label at · count: invalid"]);
});

test("findInvalid goes into plain data only: not into what an instance of a class holds", () => {
	class Box {
		constructor(held) {
			this.held = held;
		}
	}
	const boxSpec = component({ name: "Box", model: Schema.Struct({ data: Schema.Any }) }).make({});
	const spoiled = update(counterSpec.make(), (draft) => {
		draft.count = -1;
	});
	const reasons = (data) =>
		findInvalid(boxSpec.make({ data }), undefined, { invariants: false }).map(String);
	assert.deepEqual(reasons({ in: [spoiled] }), ['Counter at .data{"in"}[0] count: invalid']);
	assert.deepEqual(reasons(new Box(spoiled)), []);
	assert.deepEqual(reasons({ in: new Box(spoiled) }), []);
});

const checked = (root) => {
	const host = new Host(root);
	const issues = [];
	const checks = new Checks(host, { on: { issue: (issue) => issues.push(String(issue)) } });
	return { host, issues, checks };
};

test("Checks: the root it starts with is checked", () => {
	const { issues } = checked(makeBoard({ main: 50 }));
	assert.deepEqual(issues, ["Counter at .main: invariant:small"]);
});

test("Checks: a message that breaks its contract is an issue, and isn't thrown", () => {
	const { host, issues } = checked(makeBoard());
	const second = new Path([new IndexStep("counters", 1)]);
	host.send(second, new Message("add", { amount: "x" }));
	host.send(second, new Message("add", { amount: 3 }));
	host.turn();
	assert.deepEqual(issues, ["Counter at .counters[1]: args"]);
	assert.equal(host.root.counters[1].count, 5);
});

test("Checks: fields at each change, invariants at the end of the turn", () => {
	const { host, issues } = checked(makeBoard());
	const main = new Path([new FieldStep("main")]);
	// Mended within the turn: never an issue.
	host.send(main, new Message("overshoot"));
	host.turn();
	assert.deepEqual(issues, []);
	assert.equal(host.root.main.count, 1);
	host.send(main, new Message("add", { amount: 30 }));
	host.turn();
	assert.deepEqual(issues, ["Counter at .main: invariant:small"]);
	// What was broken and didn't change isn't said again.
	host.send(new Path([new IndexStep("counters", 0)]), new Message("add", { amount: 1 }));
	host.turn();
	assert.equal(issues.length, 1);
	host.send(main, new Message("spoil"));
	host.turn();
	assert.deepEqual(issues.slice(1), [
		"Counter at .main extra: undeclared",
		"Counter at .main count: invalid",
		// What is held is looked at before what holds it.
		"Counter at .main: invariant:small",
		"Board at ·: invariant:hasMain",
	]);
});

test("Checks: detached, nothing is said and a broken contract is thrown again", () => {
	const { host, issues, checks } = checked(makeBoard());
	checks.detach();
	const main = new Path([new FieldStep("main")]);
	host.send(main, new Message("add", { amount: 30 }));
	host.turn();
	assert.deepEqual(issues, []);
	host.send(main, new Message("add", { amount: "x" }));
	assert.throws(() => host.turn(), /Counter\.add: args/);
});

test("Checks: a handler that changes a field of a component it holds is an issue", () => {
	const { host, issues } = checked(makeBoard());
	host.send(new Path(), new Message("meddle"));
	host.turn();
	assert.deepEqual(issues, [
		"Counter at .main count: foreign-write",
		"Counter at .counters[1] count: foreign-write",
		'Counter at .byName{"ana"} count: foreign-write',
		"Counter at .rows[0][0] count: foreign-write",
	]);
	// It is told, and the change stands.
	assert.equal(host.root.main.count, 5);
});

test("Checks: applying a message to what it holds, and putting another there, is its own", () => {
	const { host, issues } = checked(makeBoard());
	host.send(new Path(), new Message("proper"));
	// A component changes its own fields.
	host.send(new Path([new FieldStep("main")]), new Message("add", { amount: 1 }));
	host.turn();
	assert.deepEqual(issues, []);
	assert.equal(host.root.main.count, 3);
	assert.deepEqual(
		host.root.counters.map((counter) => counter.count),
		[6],
	);
});

test("Checks: what a refused handler applied isn't taken for the next handler's", () => {
	const holderSpec = component({
		name: "Holder",
		model: Schema.Struct({ main: new ComponentType(counterSpec) }),
		messages: { refused: null, meddle: null },
	}).make({
		on: {
			// Applies a message to what it holds, and its `post` refuses the change.
			refused: new Contract(
				new Change((draft) => {
					draft.main = apply(draft.main, "add", { amount: 1 });
				}),
				{ post: () => false },
			),
			meddle: (draft) => {
				draft.main.count = 5;
			},
		},
	});
	const { host, issues } = checked(holderSpec.make({ main: counterSpec.make({ count: 1 }) }));
	host.send(new Path(), new Message("refused"));
	host.turn();
	host.send(new Path(), new Message("meddle"));
	host.turn();
	assert.deepEqual(issues, ["Holder at ·: post", "Counter at .main count: foreign-write"]);
});

test("Checks: a pure message applied from outside is checked the same", () => {
	const host = new ReportingHost(makeBoard());
	const issues = [];
	new Checks(host, { on: { issue: (issue) => issues.push(String(issue)) } });
	host.apply(new Path([new FieldStep("main")]), "add", { amount: 1 });
	assert.deepEqual(issues, []);
	host.apply(new Path(), "pureMeddle");
	assert.deepEqual(issues, ["Counter at .main count: foreign-write"]);
});

test("findForeignWrites: what was there before, put back, was put and not written", () => {
	const board = makeBoard();
	const changed = update(board, (draft) => {
		draft.counters[0] = apply(board.main, "add", { amount: 1 });
	});
	// The main counter as it was is put where the main one is: the same one, by id, changed.
	const undone = update(changed, (draft) => {
		draft.main = changed.counters[0];
	});
	assert.deepEqual(findForeignWrites(changed, undone, new Path()), []);
	// One that wasn't there is a write.
	const written = update(changed, (draft) => {
		draft.main.count = 9;
	});
	assert.deepEqual(findForeignWrites(changed, written, new Path()).map(String), [
		"Counter at .main count: foreign-write",
	]);
	// Unless a message was applied to it.
	const applied = [infoOf(written.main).id];
	assert.deepEqual(findForeignWrites(changed, written, new Path(), applied), []);
	assert.deepEqual(findForeignWrites(changed, changed, new Path()), []);
});

test("Checks: a message made expecting another shape than its receiver takes is an issue", () => {
	const amount = new StructType({ amount: new NumberType() });
	// What a sender that doesn't know the counter expects: valid for the same args here, and
	// not the same type.
	const loose = new StructType({
		amount: new NumberType({ checks: [new GreaterThanOrEqualTo(0)] }),
	});
	const { host, issues } = checked(makeBoard());
	const main = new Path([new FieldStep("main")]);
	// Made of the shape the counter takes, or of none: nothing to say.
	host.send(main, new Message("add", { amount: 1 }, amount));
	host.send(main, new Message("add", { amount: 1 }));
	host.turn();
	assert.deepEqual(issues, []);
	// Of another: it runs, its args being valid for both, and it is said.
	host.send(main, new Message("add", { amount: 1 }, loose));
	host.turn();
	assert.equal(host.root.main.count, 4);
	assert.deepEqual(issues, ["Counter at .main: expects"]);
});
