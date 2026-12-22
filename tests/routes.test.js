// The ways a handler sends: down (sendAt, forwardAt), back (reply), up the scopes (ask), up
// the tree to the host (notify). And turns. All headless: no view, no target.
import assert from "node:assert/strict";
import { test } from "node:test";
import { AnswerHandler, Ask } from "../src/ask.js";
import { ComponentScope, ComponentType } from "../src/component.js";
import { Address, componentPathAt } from "../src/deliver.js";
import { Host } from "../src/host.js";
import { Message } from "../src/message.js";
import { AbstractPath, FieldStep, IndexStep, Path, SelectedItemStep } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { ProvidedStep } from "../src/provide.js";
import { infoOf, update } from "../src/record.js";
import { ArrayType, NumberType, StringType } from "../src/schema.js";
import { ReplyTask } from "../src/tasks.js";

const ASKS = ["now", "boom", "later", "laterFail", "missing", "hang"];
// For every ask, the same three handlers: what came, by how it came out.
const answers = ASKS.map(
	(name) =>
		new AnswerHandler(new Ask(name), {
			ok: (draft, value) => {
				draft.got = String(value);
			},
			error: (draft, error) => {
				draft.error = error.message;
			},
			unhandled: (draft) => {
				draft.error = "nobody answers";
			},
			timeout: (draft, milliseconds) => {
				draft.error = `no answer in ${milliseconds} ms`;
			},
		}),
);

const itemSpec = component({
	name: "Item",
	model: Schema.Struct({
		n: new NumberType(),
		pongs: new NumberType(),
		got: new StringType(),
		error: new StringType(),
	}),
}).make({
	on: {
		bump: (draft) => {
			draft.n += 1;
		},
		ping: (_draft, _args, context) => {
			context.reply(new Message("pong"));
		},
		pong: (draft) => {
			draft.pongs += 1;
		},
		wantPing: (_draft, _args, context) => {
			context.notify(new Message("pingFirst", { forward: true }));
		},
		wantPingSent: (_draft, _args, context) => {
			context.notify(new Message("pingFirst", { forward: false }));
		},
		shout: (_draft, _args, context) => {
			context.notify(new Message("heard", { what: "shout" }));
		},
		askFor: (_draft, args, context) => {
			context.ask(new Ask(args.name), args.args, { timeout: args.timeout ?? null });
		},
		cancel: (_draft, args, context) => {
			context.cancelAsk(new Ask(args.name));
		},
		// Only the latest ask counts: the one before it is given up.
		askInstead: (_draft, args, context) => {
			context.cancelAsk(new Ask(args.name));
			context.ask(new Ask(args.name), args.args);
		},
	},
	answers,
});

const first = new AbstractPath([new IndexStep("items", 0)]);
const boxSpec = component({
	name: "Box",
	model: Schema.Struct({
		items: new ArrayType(new ComponentType(itemSpec)),
		current: new NumberType(),
		pongs: new NumberType(),
	}),
}).make({
	on: {
		// Asks for the bump first, then changes which item is the current one.
		pokeCurrentThenMove: (draft, _args, context) => {
			context.sendAt(
				new AbstractPath([new SelectedItemStep("items", "current")]),
				new Message("bump"),
			);
			draft.current = 1;
		},
		pokeMissing: (_draft, _args, context) => {
			context.sendAt(new AbstractPath([new IndexStep("items", 9)]), new Message("bump"));
		},
		pingFirst: (_draft, args, context) => {
			if (args.forward) context.forwardAt(first, new Message("ping"));
			else context.sendAt(first, new Message("ping"));
			context.stopNotification();
		},
		pong: (draft) => {
			draft.pongs += 1;
		},
		relay: (_draft, _args, context) => {
			context.forwardAt(first, new Message("ping"));
		},
		removeFirst: (draft) => {
			draft.items.shift();
		},
		addItem: (draft, args, context) => {
			draft.items.push(args.bySpec === true ? context.make(itemSpec) : context.make("Item"));
		},
		quiet: (_draft, _args, context) => {
			context.stopNotification();
		},
	},
});

// app answers now, boom, later and laterFail; app/demo answers now its own way; app/plain
// answers nothing itself.
const makeScopes = () => {
	const app = new ComponentScope("app");
	app.registerComponent(itemSpec);
	app.registerComponent(boxSpec);
	app.registerAskHandler(new Ask("now"), () => 100);
	app.registerAskHandler(new Ask("boom"), () => {
		throw new Error("it broke");
	});
	app.registerAskHandler(new Ask("later"), () => Promise.resolve("in a while"));
	app.registerAskHandler(new Ask("laterFail"), () => Promise.reject(new Error("never")));
	// hang: answered when a test says so. hanging holds, for each time it was asked, what it was
	// asked with, its signal, and how to answer it.
	const hanging = [];
	app.registerAskHandler(
		new Ask("hang"),
		(args, { signal }) =>
			new Promise((resolve) => {
				hanging.push({ args, signal, resolve });
			}),
	);
	const demo = app.child("demo");
	demo.registerAskHandler(new Ask("now"), () => 7);
	const plain = app.child("plain");
	return { app, demo, plain, hanging };
};

// How time passes for asks with a time limit, in a test: nothing happens until elapse().
const makeWait = () => {
	const timers = [];
	return {
		timers,
		wait: (milliseconds, callback) => {
			const timer = { milliseconds, callback, live: true };
			timers.push(timer);
			return () => {
				timer.live = false;
			};
		},
		elapse: () => {
			for (const timer of timers.splice(0)) if (timer.live) timer.callback();
		},
	};
};

const start = (options = {}) => {
	const scopes = makeScopes();
	const root = scopes.app.make("Box", {
		items: [
			scopes.app.make("Item"),
			scopes.demo.make("Item"),
			scopes.plain.make("Item"),
			itemSpec.make(),
		],
	});
	const received = [];
	const host = new Host(root, {
		on: {
			pong: () => received.push("pong"),
			heard: (args) => received.push(`heard ${args.what}`),
		},
		...options,
	});
	const item = (index) => new Path([new IndexStep("items", index)]);
	return { host, scopes, received, item, items: () => host.root.items, hanging: scopes.hanging };
};
// Lets promises that are already settled run what waits on them.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test("sendAt: the abstract path is resolved when the message is about to be delivered", () => {
	const { host, items } = start();
	host.send(new Path(), new Message("pokeCurrentThenMove"));
	host.turn();
	// current was 0 when the handler ran, and 1 by the time the bump was delivered.
	assert.deepEqual(
		items().map((item) => item.n),
		[0, 1, 0, 0],
	);
});

test("sendAt to where nothing is: nothing happens", () => {
	const { host } = start();
	const before = host.root;
	host.send(new Path(), new Message("pokeMissing"));
	host.turn();
	assert.equal(host.root, before);
});

test("reply goes to whoever sent the message", () => {
	const { host, item, items } = start();
	// Item 2 asks, upwards, for the first item to be pinged. The box sends the ping, so the
	// box is the sender, and the pong comes to the box.
	host.send(item(2), new Message("wantPingSent"));
	host.turn();
	assert.equal(host.root.pongs, 1);
	assert.equal(items()[2].pongs, 0);
});

test("forwardAt keeps the sender, so a reply goes back to where things started", () => {
	const { host, item, items } = start();
	// The same, but the box forwards: the ping goes on as item 2's, and the pong comes to it.
	host.send(item(2), new Message("wantPing"));
	host.turn();
	assert.equal(host.root.pongs, 0);
	assert.equal(items()[2].pongs, 1);
});

test("a reply to a message the host sent comes to the host", () => {
	const { host, received, item } = start();
	host.send(item(0), new Message("ping"));
	host.turn();
	assert.deepEqual(received, ["pong"]);
	// Through a forward too: the host is still the sender.
	host.send(new Path(), new Message("relay"));
	host.turn();
	assert.deepEqual(received, ["pong", "pong"]);
});

test("a notification nobody stops reaches the host; one that is stopped doesn't", () => {
	const { host, received, item } = start();
	host.send(item(0), new Message("shout"));
	host.turn();
	assert.deepEqual(received, ["heard shout"]);
	host.send(item(0), new Message("wantPing"));
	host.turn();
	// pingFirst was stopped by the box; only the pong... went to item 0, not the host.
	assert.deepEqual(received, ["heard shout"]);
	assert.equal(host.receive(new Message("unknown")), false);
});

test("ask: answered by the scope the component was made in, or one above it", () => {
	const { host, item, items } = start();
	for (const index of [0, 1, 2]) host.send(item(index), new Message("askFor", { name: "now" }));
	host.turn();
	// app's own, demo's own, and plain finding app's.
	assert.deepEqual(
		items().map((it) => it.got),
		["100", "7", "100", ""],
	);
});

test("ask: nobody answers, or the component was made in no scope", () => {
	const { host, item, items } = start();
	host.send(item(0), new Message("askFor", { name: "missing" }));
	host.send(item(3), new Message("askFor", { name: "now" }));
	host.turn();
	assert.equal(items()[0].error, "nobody answers");
	assert.equal(items()[3].error, "nobody answers");
});

test("ask: a throw is an answer too, an error", () => {
	const { host, item, items } = start();
	host.send(item(0), new Message("askFor", { name: "boom" }));
	host.turn();
	assert.equal(items()[0].error, "it broke");
	assert.equal(items()[0].got, "");
});

test("ask: a promise is answered when it settles", async () => {
	const { host, item, items } = start();
	host.send(item(0), new Message("askFor", { name: "later" }));
	host.send(item(1), new Message("askFor", { name: "laterFail" }));
	host.turn();
	assert.equal(items()[0].got, "");
	assert.equal(host.queue.isEmpty, true);
	await settle();
	// The answers are waiting; nothing runs by itself without a requestTurn.
	assert.equal(host.queue.size, 2);
	host.turn();
	assert.equal(items()[0].got, "in a while");
	assert.equal(items()[1].error, "never");
});

test("with a requestTurn, an answer that comes later asks for its own turn", async () => {
	const requested = [];
	const { host, item, items } = start({ requestTurn: (run) => requested.push(run) });
	host.send(item(0), new Message("askFor", { name: "later" }));
	assert.equal(requested.length, 1);
	requested.shift()();
	assert.equal(requested.length, 0);
	await settle();
	assert.equal(requested.length, 1);
	requested.shift()();
	assert.equal(items()[0].got, "in a while");
});

test("ask: past its time limit the answer is timeout, and what comes later is dropped", async () => {
	const time = makeWait();
	const { host, item, items, hanging } = start({ wait: time.wait });
	host.send(item(0), new Message("askFor", { name: "hang", timeout: 50 }));
	host.turn();
	assert.equal(time.timers[0].milliseconds, 50);
	assert.equal(host.asks.size, 1);
	time.elapse();
	host.turn();
	assert.equal(items()[0].error, "no answer in 50 ms");
	// Whoever was answering is told it needn't.
	assert.equal(hanging[0].signal.aborted, true);
	assert.equal(host.asks.size, 0);
	hanging[0].resolve("too late");
	await settle();
	assert.equal(host.queue.isEmpty, true);
	assert.equal(items()[0].got, "");
});

test("ask: an answer in time stops the waiting", async () => {
	const time = makeWait();
	const { host, item, items, hanging } = start({ wait: time.wait });
	host.send(item(0), new Message("askFor", { name: "hang", timeout: 50 }));
	host.turn();
	hanging[0].resolve("in time");
	await settle();
	host.turn();
	assert.equal(items()[0].got, "in time");
	assert.equal(time.timers[0].live, false);
	assert.equal(hanging[0].signal.aborted, false);
});

test("ask: a time limit needs a host that can wait, and an ask that can't wait holds nothing", () => {
	const { host, item, hanging } = start();
	const told = [];
	host.send(item(0), new Message("askFor", { name: "hang", timeout: 50 }), {
		settled: (report) => told.push(report.outcome),
	});
	assert.throws(() => host.turn(), /can't wait/);
	// Nobody was asked, the host waits for no answer and the group isn't kept open by it.
	assert.equal(hanging.length, 0);
	assert.equal(host.asks.size, 0);
	assert.equal(host.groups.byId.size, 0);
	assert.deepEqual(told, ["ok"]);
});

test("cancelAsk: the asks given up get no answer, and whoever answers is told", async () => {
	const { host, item, items, hanging } = start();
	host.send(item(0), new Message("askFor", { name: "hang" }));
	host.send(item(1), new Message("askFor", { name: "hang" }));
	host.send(item(0), new Message("cancel", { name: "hang" }));
	host.turn();
	assert.equal(hanging[0].signal.aborted, true);
	// Only item 0's: an id says whose an ask is.
	assert.equal(hanging[1].signal.aborted, false);
	assert.equal(host.asks.size, 1);
	hanging[0].resolve("dropped");
	hanging[1].resolve("kept");
	await settle();
	host.turn();
	assert.equal(items()[0].got, "");
	assert.equal(items()[0].error, "");
	assert.equal(items()[1].got, "kept");
});

test("cancelAsk then ask, in one handler: the latest ask is the one answered", async () => {
	const { host, item, items, hanging } = start();
	host.send(item(0), new Message("askInstead", { name: "hang", args: { q: "te" } }));
	host.send(item(0), new Message("askInstead", { name: "hang", args: { q: "tea" } }));
	host.turn();
	assert.deepEqual(
		hanging.map((each) => [each.args.q, each.signal.aborted]),
		[
			["te", true],
			["tea", false],
		],
	);
	// The answer to the first comes last, as answers may.
	hanging[1].resolve("tea");
	hanging[0].resolve("te");
	await settle();
	host.turn();
	assert.equal(items()[0].got, "tea");
});

test("an answer for a component that was removed isn't delivered", async () => {
	const { host, item, items, hanging } = start();
	const second = infoOf(items()[1]);
	host.send(item(0), new Message("askFor", { name: "hang" }));
	host.turn();
	// The asker is removed: the item that was second is at its path now.
	host.send(new Path(), new Message("removeFirst"));
	host.turn();
	assert.equal(infoOf(items()[0]).sameAs(second), true);
	hanging[0].resolve("for the first");
	await settle();
	assert.equal(host.queue.size, 1);
	const answer = host.queue.tasks[0];
	host.turn();
	assert.equal(answer.handled, null);
	assert.equal(items()[0].got, "");
});

test("an answer follows its asker when others leave its list or it is sorted", async () => {
	const { host, item, items, hanging } = start();
	const asker = infoOf(items()[1]);
	host.send(item(1), new Message("askFor", { name: "hang" }));
	host.turn();
	host.send(new Path(), new Message("removeFirst"));
	host.turn();
	assert.equal(infoOf(items()[0]).sameAs(asker), true);
	hanging[0].resolve("for the second");
	await settle();
	const answer = host.queue.tasks[0];
	host.turn();
	assert.equal(answer.handled, true);
	// Where it was delivered is where the asker is now.
	assert.equal(answer.path.equals(item(0)), true);
	assert.deepEqual(
		items().map((each) => each.got),
		[
			"for the second",
			...items()
				.slice(1)
				.map(() => ""),
		],
	);
	// What it changed is the same component still.
	assert.equal(infoOf(items()[0]).sameAs(asker), true);
});

test("a reply follows its sender when others leave its list", () => {
	const { host, item, items } = start();
	host.send(item(2), new Message("wantPing"));
	const next = () => host.queue.caused[0] ?? host.queue.tasks[0];
	while (!(next() instanceof ReplyTask)) assert.equal(host.step(), true);
	host.state.update((root) =>
		update(root, (draft) => {
			draft.items.splice(0, 1);
		}),
	);
	host.turn();
	assert.equal(items()[1].pongs, 1);
});

test("a reply for a component that was removed isn't delivered", () => {
	const { host, item, items } = start();
	// Item 2 asks the box to have the first item pinged, as item 2's. The pong comes back to
	// item 2, unless by then something else is there.
	host.send(item(2), new Message("wantPing"));
	// The pong is caused by the ping, which wantPing caused: it waits with what was caused.
	const next = () => host.queue.caused[0] ?? host.queue.tasks[0];
	while (!(next() instanceof ReplyTask)) assert.equal(host.step(), true);
	host.state.update((root) =>
		update(root, (draft) => {
			draft.items.splice(2, 1);
		}),
	);
	const reply = next();
	assert.equal(reply.shouldRun, false);
	host.turn();
	assert.deepEqual(
		items().map((each) => each.pongs),
		[0, 0, 0],
	);
});

test("context.make makes in the scope of the component handling the message", () => {
	const { host, scopes, items } = start();
	host.send(new Path(), new Message("addItem"));
	host.turn();
	assert.equal(items().length, 5);
	assert.equal(infoOf(items()[4]).scope, scopes.app);
	// By its spec, too.
	host.send(new Path(), new Message("addItem", { bySpec: true }));
	host.turn();
	assert.equal(infoOf(items()[5]).isOf(itemSpec), true);
	assert.equal(infoOf(items()[5]).scope, scopes.app);
	// A component made in no scope has nowhere to make from.
	const loose = new Host(boxSpec.make());
	loose.send(new Path(), new Message("addItem"));
	assert.throws(() => loose.turn(), /made in no scope/);
});

// Turns

const runBumps = (budget) => {
	let now = 0;
	const requested = [];
	const { host, item } = start({
		budget,
		// Every look at the clock finds it 10 ms later.
		clock: () => {
			now += 10;
			return now;
		},
		requestTurn: (run) => requested.push(run),
	});
	let afterTurns = 0;
	host.afterTurn(() => {
		afterTurns += 1;
	});
	for (let i = 0; i < 6; i++) host.send(item(i % 3), new Message("bump"));
	host.send(item(0), new Message("shout"));
	// One turn was asked for, however many tasks were pushed.
	assert.equal(requested.length, 1);
	let turns = 0;
	while (requested.length > 0) {
		requested.shift()();
		turns += 1;
	}
	return { counts: host.root.items.map((it) => it.n), afterTurns, turns };
};

test("the same tasks give the same root, in one turn or in many", () => {
	const oneAtATime = runBumps(0);
	const allAtOnce = runBumps(Number.POSITIVE_INFINITY);
	const someAtATime = runBumps(25);
	assert.deepEqual(oneAtATime.counts, [2, 2, 2, 0]);
	assert.deepEqual(allAtOnce.counts, oneAtATime.counts);
	assert.deepEqual(someAtATime.counts, oneAtATime.counts);
	// 7 sends; the 2 hops of the shout are caused by it, and run in its turn.
	assert.equal(oneAtATime.turns, 7);
	assert.equal(allAtOnce.turns, 1);
	assert.equal(allAtOnce.afterTurns, 1);
	assert.ok(someAtATime.turns > 1 && someAtATime.turns < 7);
	assert.equal(someAtATime.afterTurns, someAtATime.turns);
});

test("arrive tells whoever listens after a turn at once, with what it caused done", () => {
	const { host, item, received } = start();
	const seen = [];
	const stop = host.afterTurn((root) => seen.push(root.items[0].n));
	host.arrive(item(0), new Message("bump"));
	assert.deepEqual(seen, [1]);
	host.arrive(item(0), new Message("shout"));
	assert.deepEqual(seen, [1, 1]);
	assert.deepEqual(received, ["heard shout"]);
	assert.equal(host.queue.isEmpty, true);
	stop();
	host.arrive(item(0), new Message("bump"));
	assert.deepEqual(seen, [1, 1]);
});

// Provided values and messages. A tracker holds the things; two sections show them, one of
// them in both. A path through a section says how a thing was reached.
const trackedSpec = component({
	name: "Tracked",
	model: Schema.Struct({ id: new StringType(), count: new NumberType() }),
}).make({
	on: {
		log: (draft, _args, context) => {
			draft.count += 1;
			context.notify(new Message("logged", { id: draft.id }));
		},
	},
});
const shelfOfThingsSpec = component({
	name: "ThingSection",
	model: Schema.Struct({
		ids: new ArrayType(new StringType()),
		taps: new NumberType(),
		from: new StringType(),
		total: new NumberType(),
	}),
}).make({
	on: {
		// It counts what was logged through it, and doesn't stop it.
		logged: (draft, _args, context) => {
			draft.taps += 1;
			draft.from = String(context.sourceStep);
			// What the tracker provides, read from a handler, as the views read it.
			draft.total = context
				.provided("things")
				.filter((thing) => draft.ids.includes(thing.id))
				.reduce((sum, thing) => sum + thing.count, 0);
		},
	},
});
const trackerOfThingsSpec = component({
	name: "ThingTracker",
	model: Schema.Struct({
		things: new ArrayType(new ComponentType(trackedSpec)),
		sections: new ArrayType(new ComponentType(shelfOfThingsSpec)),
		last: new StringType(),
		hops: new ArrayType(new StringType()),
	}),
	provides: { things: new AbstractPath([new FieldStep("things")]) },
}).make({
	on: {
		logged: (draft, args, context) => {
			draft.last = args.id;
			context.stopNotification();
		},
		reverse: (draft) => {
			draft.things.reverse();
		},
	},
});
const startTracker = () => {
	const root = trackerOfThingsSpec.make({
		things: ["water", "walk", "stretch"].map((id) => trackedSpec.make({ id })),
		sections: [
			shelfOfThingsSpec.make({ ids: ["water", "walk"] }),
			shelfOfThingsSpec.make({ ids: ["water", "stretch"] }),
		],
	});
	const received = [];
	const host = new Host(root, { on: { logged: () => received.push("logged") } });
	// The thing at index, as section shows it.
	const shown = (section, index) =>
		new Path([new IndexStep("sections", section), new ProvidedStep("things", index)]);
	return { host, received, shown };
};

test("a message through a provided path is delivered where the thing really is", () => {
	const { host, shown } = startTracker();
	const before = host.root;
	host.send(shown(0, 1), new Message("log"));
	host.turn();
	assert.equal(host.root.things[1].count, 1);
	assert.equal(infoOf(host.root.things[1]).sameAs(infoOf(before.things[1])), true);
});

test("a notification goes up the way the thing was reached: the section it was shown in", () => {
	const { host, received, shown } = startTracker();
	// Water, as the second section shows it.
	host.send(shown(1, 0), new Message("log"));
	host.turn();
	const [first, second] = host.root.sections;
	assert.equal(second.taps, 1);
	assert.equal(first.taps, 0);
	// The step towards where it came from is the provided one.
	assert.equal(second.from, "⟨things⟩[0]");
	// Read from the handler: water 1 and stretch 0, after the log.
	assert.equal(second.total, 1);
	// Then the tracker, which stops it.
	assert.equal(host.root.last, "water");
	assert.deepEqual(received, []);
	// The same thing through the other section: that one counts it.
	host.send(shown(0, 0), new Message("log"));
	host.turn();
	assert.equal(host.root.sections[0].taps, 1);
	assert.equal(host.root.sections[0].total, 2);
	assert.equal(host.root.things[0].count, 2);
});

test("an address through a provided path checks, by id, that it still leads to the same one", () => {
	const { host, shown } = startTracker();
	const walk = Address.of(host.root, shown(0, 1));
	assert.equal(walk.leadsTo(host.root), true);
	// The tracker reorders its things: index 1 is still walk (the middle of three).
	host.send(new Path(), new Message("reverse"));
	host.turn();
	assert.equal(walk.leadsTo(host.root), true);
	const water = Address.of(host.root, shown(0, 2));
	host.send(new Path(), new Message("reverse"));
	host.turn();
	// Water went back to index 0: what is at index 2 now is another thing.
	assert.equal(water.leadsTo(host.root), false);
	assert.equal(water.find(host.root).getIn(host.root).id, "water");
	assert.equal(componentPathAt(host.root, shown(0, 1)).equals(shown(0, 1)), true);
});

// TaskGroups: a job hands out work to its workers, watches all that comes of it, and may give it
// up. A worker does its part, may ask the scope for something slow, and tells upwards.
const fetchPart = new Ask("fetchPart");
const workerSpec = component({
	name: "Worker",
	model: Schema.Struct({ done: new NumberType(), fetched: new StringType() }),
}).make({
	on: {
		work: (draft, _args, context) => {
			draft.done += 1;
			context.notify(new Message("worked"));
		},
		workSlowly: (_draft, _args, context) => {
			context.ask(fetchPart);
		},
		workThenRest: (draft, _args, context) => {
			draft.done += 1;
			context.sendAt(new AbstractPath([]), new Message("work"));
		},
	},
	answers: [
		new AnswerHandler(fetchPart, {
			ok: (draft, value) => {
				draft.fetched = value;
			},
		}),
	],
});
const allWorkers = [0, 1].map((index) => new AbstractPath([new IndexStep("workers", index)]));
const jobSpec = component({
	name: "Job",
	model: Schema.Struct({
		workers: new ArrayType(new ComponentType(workerSpec)),
		job: new StringType(),
		worked: new NumberType(),
		log: new ArrayType(new StringType()),
	}),
}).make({
	on: {
		start: (draft, args, context) => {
			draft.job = context.sendAt(new AbstractPath([]), new Message("handOut", args), {
				settled: new Message("jobSettled", { what: "job" }),
				progress: args.progress === true ? new Message("jobProgress") : null,
				timeout: args.timeout ?? null,
			});
		},
		startAndGiveUp: (draft, args, context) => {
			draft.job = context.sendAt(new AbstractPath([]), new Message("handOut", args), {
				settled: new Message("jobSettled", { what: "job" }),
			});
			context.cancelGroup(draft.job);
		},
		handOut: (_draft, args, context) => {
			for (const worker of allWorkers) {
				if (args.inner === true)
					context.sendAt(worker, new Message(args.work), {
						settled: new Message("jobSettled", { what: "part" }),
					});
				else context.sendAt(worker, new Message(args.work));
			}
		},
		giveUp: (draft, args, context) => {
			context.cancelGroup(args.id ?? draft.job);
		},
		worked: (draft, _args, context) => {
			draft.worked += 1;
			if (draft.worked === 1) context.sendAt(allWorkers[1], new Message("work"));
			context.stopNotification();
		},
		jobSettled: (draft, { what, report }) => {
			draft.log.push(`${what} ${report.outcome} ${report.tasks}`);
			if (what === "job" && report.id !== draft.job) draft.log.push("not mine");
		},
		jobProgress: (draft, { report }) => {
			draft.log.push(`${report.tasks - report.open} of ${report.tasks}`);
		},
		dismiss: (draft) => {
			draft.workers = [];
		},
	},
});

const startJob = (options = {}) => {
	const parts = [];
	const scope = new ComponentScope("jobs");
	scope.registerAskHandler(
		fetchPart,
		(_args, { signal }) =>
			new Promise((resolve) => {
				parts.push({ signal, resolve });
			}),
	);
	scope.registerComponent(workerSpec);
	scope.registerComponent(jobSpec);
	const root = scope.make(jobSpec, { workers: [scope.make(workerSpec), scope.make(workerSpec)] });
	const received = [];
	const host = new Host(root, {
		session: "test",
		on: { worked: () => received.push("worked") },
		...options,
	});
	return { host, parts, received, log: () => [...host.root.log] };
};

test("context.message is the message being handled: for a settled group, the one with its report", () => {
	const watcherSpec = component({
		name: "Watcher",
		model: Schema.Struct({ told: new StringType(), isSame: Schema.Boolean }),
	}).make({
		on: {
			start: (_draft, _args, context) => {
				context.sendAt(new AbstractPath([]), new Message("rest"), {
					settled: new Message("over", { what: "rest" }),
				});
			},
			rest: () => {},
			over: (draft, args, context) => {
				const { name, args: said } = context.message;
				draft.told = `${name} ${said.what} ${said.report.outcome} ${said.report.tasks}`;
				draft.isSame = said.report === args.report;
			},
		},
	});
	const host = new Host(watcherSpec.make(), { session: "test" });
	host.send(new Path(), new Message("start"));
	host.turn();
	assert.equal(host.root.told, "over rest ok 1");
	assert.equal(host.root.isSame, true);
});

test("a watched send settles once, after all it caused, with how many tasks there were", () => {
	const { host, log, received } = startJob();
	host.send(new Path(), new Message("start", { work: "work" }));
	host.turn();
	assert.equal(host.root.job, "test:1");
	// handOut, two works, each with a hop to the job and one to the host (stopped), and the
	// work the first hop asked for with its two hops: 1 + 2 + 4 + 1 + 2.
	assert.deepEqual(log(), ["job ok 10"]);
	assert.equal(host.root.worked, 3);
	assert.deepEqual(received, []);
	assert.equal(host.groups.byId.size, 0);
});

test("stopNotification() skips the hops after it, and nothing else of the group", () => {
	const { host, received } = startJob();
	host.send(new Path([new IndexStep("workers", 0)]), new Message("work"));
	host.turn();
	// The job stopped it before the host. What the job's handler asked for, the other
	// worker's work, was still done, and its own notification stopped as well.
	assert.deepEqual(received, []);
	assert.equal(host.root.workers[1].done, 1);
	assert.equal(host.root.worked, 2);
});

test("an ask keeps its group open until its answer has been handled", async () => {
	const { host, parts, log } = startJob();
	host.send(new Path(), new Message("start", { work: "workSlowly" }));
	host.turn();
	assert.deepEqual(log(), []);
	parts[0].resolve("a");
	await settle();
	host.turn();
	assert.deepEqual(log(), []);
	parts[1].resolve("b");
	await settle();
	host.turn();
	// handOut, two works, their two asks and the two answers.
	assert.deepEqual(log(), ["job ok 7"]);
	assert.equal(host.root.workers[1].fetched, "b");
});

test("a group inside another settles first, and the outer one waits for its watcher", () => {
	const { host, log } = startJob();
	host.send(new Path(), new Message("start", { work: "workThenRest", inner: true }));
	host.turn();
	// A part: workThenRest, work, its two hops. The first to tell the job has three more: the
	// work the job then asks for, and its hops, are in the group the notification was sent
	// in. The job: handOut, the parts, and the two messages telling that the parts settled.
	assert.deepEqual(log(), ["part ok 4", "part ok 7", "job ok 14"]);
});

test("cancel: what waits is not run, the asks are given up, late answers are dropped", async () => {
	const { host, parts, log } = startJob();
	host.send(new Path(), new Message("start", { work: "workSlowly" }));
	host.turn();
	host.send(new Path(), new Message("giveUp"));
	host.turn();
	assert.equal(parts[0].signal.aborted, true);
	assert.equal(parts[1].signal.aborted, true);
	assert.equal(host.asks.size, 0);
	assert.deepEqual(log(), ["job cancelled 5"]);
	parts[0].resolve("late");
	await settle();
	host.turn();
	assert.equal(host.root.workers[0].fetched, "");
	assert.deepEqual(log(), ["job cancelled 5"]);
});

test("cancel while its tasks wait: they are taken and not run", () => {
	const { host, log } = startJob();
	host.send(new Path(), new Message("start", { work: "work" }));
	host.step(); // start
	host.step(); // handOut: the two works wait
	// A message would wait behind all the job caused; the host gives it up now.
	assert.equal(host.cancelGroup(host.root.job), true);
	host.turn();
	assert.deepEqual(
		host.root.workers.map((worker) => worker.done),
		[0, 0],
	);
	assert.equal(host.root.worked, 0);
	assert.deepEqual(log(), ["job cancelled 3"]);
});

test("a group opened and cancelled by the same handler does nothing", () => {
	const { host, log } = startJob();
	host.send(new Path(), new Message("startAndGiveUp", { work: "work" }));
	host.turn();
	assert.deepEqual(
		host.root.workers.map((worker) => worker.done),
		[0, 0],
	);
	assert.deepEqual(log(), ["job cancelled 1"]);
});

test("an id of another session, or of a group that is done, cancels nothing", () => {
	const { host, log } = startJob();
	host.send(new Path(), new Message("start", { work: "workThenRest" }));
	host.step();
	host.send(new Path(), new Message("giveUp", { id: "yesterday:1" }));
	host.turn();
	host.send(new Path(), new Message("giveUp"));
	host.turn();
	assert.deepEqual(log(), ["job ok 12"]);
});

test("a group with a time limit is given up when it runs out", async () => {
	const time = makeWait();
	const { host, parts, log } = startJob({ wait: time.wait });
	host.send(new Path(), new Message("start", { work: "workSlowly", timeout: 50 }));
	host.turn();
	assert.equal(time.timers[0].milliseconds, 50);
	time.elapse();
	assert.equal(parts[0].signal.aborted, true);
	host.turn();
	assert.deepEqual(log(), ["job timeout 5"]);
	await settle();
	// In time: nothing is left waiting.
	host.send(new Path(), new Message("start", { work: "work", timeout: 50 }));
	host.turn();
	assert.equal(time.timers[0].live, false);
	assert.deepEqual(log(), ["job timeout 5", "job ok 10"]);
});

test("a group with a time limit needs a host that can wait", () => {
	const { host } = startJob();
	host.send(new Path(), new Message("start", { work: "work", timeout: 50 }));
	assert.throws(() => host.turn(), /can't wait/);
});

test("progress is told once for what ran since it was last told, as it is when read", () => {
	const { host, log } = startJob();
	host.send(new Path(), new Message("start", { work: "workThenRest", progress: true }));
	host.turn();
	const told = log();
	assert.equal(told.at(-1), "job ok 12");
	const progress = told.slice(0, -1);
	// Fewer tellings than tasks, each further than the one before.
	assert.ok(progress.length > 1 && progress.length < 12);
	const ran = progress.map((each) => Number.parseInt(each, 10));
	assert.deepEqual(
		ran,
		[...ran].sort((a, b) => a - b),
	);
	assert.equal(progress.at(-1), "12 of 12");
});

test("a watcher that is gone is not told, and the group around it still settles", () => {
	const { host, log } = startJob();
	const settled = [];
	host.send(new Path(), new Message("start", { work: "work", inner: true }), {
		settled: (report) => settled.push(report),
	});
	host.step(); // start
	host.step(); // handOut
	const worker = Address.of(host.root, new Path([new IndexStep("workers", 0)]));
	host.send(new Path(), new Message("dismiss"));
	host.turn();
	assert.equal(worker.leadsTo(host.root), false);
	assert.equal(settled.length, 1);
	assert.equal(settled[0].outcome, "ok");
	assert.equal(log().at(-1).startsWith("job ok"), true);
});

test("the host watches what it sends, and gives it up", async () => {
	const { host, parts } = startJob();
	const told = [];
	const id = host.send(new Path(), new Message("handOut", { work: "workSlowly" }), {
		settled: (report) => told.push(`settled ${report.outcome} ${report.tasks}`),
		progress: (report) => told.push(`${report.tasks - report.open} of ${report.tasks}`),
	});
	assert.equal(id, "test:1");
	assert.equal(host.send(new Path(), new Message("dismiss")), null);
	const waited = new Promise((resolve) => {
		host.send(new Path([new IndexStep("workers", 0)]), new Message("work"), { settled: resolve });
	});
	host.step();
	assert.deepEqual(told, ["0 of 3"]);
	assert.equal(host.cancelGroup(id), true);
	assert.equal(host.cancelGroup(id), false);
	host.turn();
	assert.deepEqual(told, ["0 of 3", "settled cancelled 3"]);
	assert.equal(parts.length, 0);
	assert.equal((await waited).id, "test:2");
});
