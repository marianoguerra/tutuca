import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentType } from "../src/component.js";
import { AbstractPath, FieldStep, IndexStep, Path } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { Provided, ProvidedStep, providedAlong, providedAt } from "../src/provide.js";
import { infoOf, update } from "../src/record.js";
import { ArrayType, NumberType, StringType } from "../src/schema.js";

// A tracker holds the things; its sections only say which they show. The tracker provides the
// things and a goal; a section may provide a goal of its own.
const thingSpec = component({
	name: "Thing",
	model: Schema.Struct({ id: new StringType(), count: new NumberType() }),
}).make();
const sectionSpec = component({
	name: "Section",
	model: Schema.Struct({ ids: new ArrayType(new StringType()), goal: new NumberType() }),
	provides: { goal: new AbstractPath([new FieldStep("goal")]) },
}).make();
const trackerSpec = component({
	name: "Tracker",
	model: Schema.Struct({
		things: new ArrayType(new ComponentType(thingSpec)),
		sections: new ArrayType(new ComponentType(sectionSpec)),
		goal: new NumberType(),
	}),
	provides: {
		things: new AbstractPath([new FieldStep("things")]),
		goal: new AbstractPath([new FieldStep("goal")]),
	},
}).make();
const makeTracker = () =>
	trackerSpec.make({
		goal: 3,
		things: ["water", "walk", "stretch"].map((id) => thingSpec.make({ id })),
		sections: [sectionSpec.make({ ids: ["water", "walk"], goal: 8 })],
	});
const section = new Path([new IndexStep("sections", 0)]);
// The walk, as a section shows it: the second of the things the tracker provides.
const walkInSection = section.append(new ProvidedStep("things", 1));

test("a path through a provided value leads to it in the provider", () => {
	const tracker = makeTracker();
	assert.equal(walkInSection.getIn(tracker), tracker.things[1]);
	assert.equal(String(walkInSection), ".sections[0]⟨things⟩[1]");
	// Where it really is: only steps that say where.
	assert.equal(String(walkInSection.locate(tracker)), ".things[1]");
	assert.equal(walkInSection.locate(tracker).getIn(tracker), tracker.things[1]);
	// The value itself, not an item of it.
	assert.equal(section.append(new ProvidedStep("things")).getIn(tracker), tracker.things);
	// Its ancestors are the way it was reached: the section, then the tracker.
	assert.deepEqual(walkInSection.ancestors().map(String), [".sections[0]", "·"]);
});

test("the nearest provider above wins, and a component's own provides aren't for it", () => {
	const tracker = makeTracker();
	// Read by the section: its own goal doesn't count; the tracker's does.
	assert.equal(section.append(new ProvidedStep("goal")).getIn(tracker), 3);
	// Read by a thing below the section: the section's.
	assert.equal(walkInSection.append(new ProvidedStep("goal")).getIn(tracker), 8);
	assert.equal(
		String(walkInSection.append(new ProvidedStep("goal")).locate(tracker)),
		".sections[0].goal",
	);
	// The tracker is at the top: nothing provides to it.
	const nowhere = new Path([new ProvidedStep("things")]);
	assert.equal(nowhere.getIn(tracker), undefined);
	assert.throws(() => nowhere.locate(tracker), /leads nowhere/);
});

test("a change through a provided path is made where the value really is", () => {
	const tracker = makeTracker();
	const after = update(tracker, (draft) => {
		walkInSection.getIn(draft).count += 1;
	});
	assert.equal(after.things[1].count, 1);
	assert.equal(after.sections[0], tracker.sections[0]);
	const replaced = thingSpec.make({ id: "run" });
	const swapped = update(tracker, (draft) => {
		walkInSection.setIn(draft, replaced);
	});
	assert.equal(swapped.things[1], replaced);
});

test("providedAlong: what a value and the components the steps pass provide, the nearer winning", () => {
	const tracker = makeTracker();
	const toTracker = providedAlong({}, tracker, [new IndexStep("sections", 0)]);
	assert.deepEqual(Object.keys(toTracker).sort(), ["goal", "things"]);
	assert.equal(toTracker.goal, 3);
	assert.equal(toTracker.things, tracker.things);
	// From the section to one of its things: the section's goal hides the tracker's.
	const toThing = providedAlong(toTracker, tracker.sections[0], [new ProvidedStep("things", 0)]);
	assert.equal(toThing.goal, 8);
	assert.equal(toThing.things, tracker.things);
	// A component that provides nothing changes nothing: the very same object.
	assert.equal(providedAlong(toThing, tracker.things[0], []), toThing);
});

// A context, as a target's would be, that has the values given provided.
const contextWith = (provided) => ({
	lookupProvided: (name) => (Object.hasOwn(provided, name) ? { value: provided[name] } : null),
});

test("Provided: a value, a fallback, or an error; as a place, its steps are ProvidedSteps", () => {
	const tracker = makeTracker();
	const context = contextWith({ things: tracker.things, goal: 3 });
	assert.equal(new Provided("goal").eval(context), 3);
	assert.equal(new Provided("unit", "times").eval(context), "times");
	assert.throws(() => new Provided("unit").eval(context), /No component above provides unit/);
	const things = new Provided("things");
	assert.equal(things.collectionIn(context), tracker.things);
	assert.deepEqual(things.stepFor(tracker.things, 2), new ProvidedStep("things", 2));
	const { value, steps } = things.placeIn(context);
	assert.equal(value, tracker.things);
	assert.equal(String(new Path(steps)), "⟨things⟩");
	// As a place it must be provided: a fallback is no place.
	assert.throws(() => new Provided("unit", []).placeIn(context), /to render from/);
});

test("providedAt: what a handler reads, the same as what a view below the same path reads", () => {
	const tracker = makeTracker();
	assert.equal(providedAt(tracker, walkInSection, "goal"), 8);
	assert.equal(providedAt(tracker, section, "goal"), 3);
	assert.equal(providedAt(tracker, section, "things"), tracker.things);
	assert.throws(
		() => providedAt(tracker, new Path(), "goal"),
		/No component above · provides goal/,
	);
	assert.equal(
		infoOf(providedAt(tracker, walkInSection, "things")[1]).sameAs(infoOf(tracker.things[1])),
		true,
	);
});
