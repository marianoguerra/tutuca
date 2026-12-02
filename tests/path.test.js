import assert from "node:assert/strict";
import { test } from "node:test";
import {
	AbstractPath,
	FieldStep,
	IndexStep,
	KeyStep,
	Path,
	SelectedItemStep,
} from "../src/path.js";

const app = () => ({
	title: "Trips",
	current: 1,
	currentUser: "bo",
	trips: [{ city: "Lima" }, { city: "Oslo", stops: [{ name: "Fjord" }] }],
	users: { ana: { age: 30 }, bo: { age: 40 } },
	settings: { theme: "dark" },
});

test("each step reads what it names", () => {
	assert.equal(new FieldStep("title").get(app()), "Trips");
	assert.deepEqual(new IndexStep("trips", 0).get(app()), { city: "Lima" });
	assert.deepEqual(new KeyStep("users", "bo").get(app()), { age: 40 });
	assert.equal(new IndexStep("trips", 9).get(app()), undefined);
	assert.equal(new KeyStep("users", "zed").get(app()), undefined);
});

test("a path reads through its steps", () => {
	const path = new Path([new IndexStep("trips", 1), new IndexStep("stops", 0)]);
	assert.deepEqual(path.getIn(app()), { name: "Fjord" });
	assert.equal(new Path().getIn("root"), "root");
	assert.equal(new Path([new FieldStep("nope"), new FieldStep("deeper")]).getIn(app()), undefined);
});

test("a path writes where it leads, in place", () => {
	const draft = app();
	const root = new Path([new FieldStep("settings")]).setIn(draft, { theme: "light" });
	assert.equal(root, draft);
	assert.deepEqual(draft.settings, { theme: "light" });
	new Path([new IndexStep("trips", 1), new IndexStep("stops", 0)]).setIn(draft, { name: "Pier" });
	assert.deepEqual(draft.trips[1].stops, [{ name: "Pier" }]);
	new Path([new KeyStep("users", "ana")]).setIn(draft, { age: 31 });
	assert.deepEqual(draft.users.ana, { age: 31 });
});

test("writing at the root's path replaces the root", () => {
	assert.equal(new Path().setIn(app(), "new root"), "new root");
});

test("parent and ancestors walk up to the root", () => {
	const path = new Path([new IndexStep("trips", 1), new IndexStep("stops", 0)]);
	assert.equal(String(path), ".trips[1].stops[0]");
	assert.equal(String(path.parent()), ".trips[1]");
	assert.deepEqual(path.ancestors().map(String), [".trips[1]", "·"]);
	assert.equal(new Path().parent(), null);
	assert.deepEqual(new Path().ancestors(), []);
});

test("concat and equals", () => {
	const a = new Path([new IndexStep("trips", 1)]);
	const b = new Path([new IndexStep("stops", 0)]);
	assert.equal(String(a.concat(b)), ".trips[1].stops[0]");
	assert.equal(
		a.concat(b).equals(new Path([new IndexStep("trips", 1), new IndexStep("stops", 0)])),
		true,
	);
	assert.equal(a.equals(b), false);
	assert.equal(
		new Path([new KeyStep("users", "bo")]).equals(new Path([new IndexStep("users", "bo")])),
		false,
	);
});

test("a selected item step resolves to the item the key field names now", () => {
	const abstractPath = new AbstractPath([new SelectedItemStep("trips", "current")]);
	const before = app();
	assert.equal(String(abstractPath), ".trips[.current]");
	assert.equal(String(abstractPath.resolve(before)), ".trips[1]");
	const after = { ...before, current: 0 };
	assert.equal(String(abstractPath.resolve(after)), ".trips[0]");
	assert.deepEqual(abstractPath.resolve(after).getIn(after), { city: "Lima" });
});

test("a selected item of a map resolves to a key step", () => {
	const path = new AbstractPath([new SelectedItemStep("users", "currentUser")]).resolve(app());
	assert.equal(path.steps[0] instanceof KeyStep, true);
	assert.deepEqual(path.getIn(app()), { age: 40 });
});

test("each step of an abstract path is resolved against what the one before leads to", () => {
	const root = {
		current: 1,
		trips: [
			{ current: 0, stops: [{ name: "a" }] },
			{ current: 1, stops: [{ name: "b" }, { name: "c" }] },
		],
	};
	const abstractPath = new AbstractPath([
		new SelectedItemStep("trips", "current"),
		new SelectedItemStep("stops", "current"),
	]);
	assert.equal(String(abstractPath.resolve(root)), ".trips[1].stops[1]");
	assert.deepEqual(new AbstractPath().resolve(root).steps, []);
});

test("a path holds only concrete steps", () => {
	assert.throws(() => new Path([new SelectedItemStep("trips", "current")]), TypeError);
});
