import assert from "node:assert/strict";
import test from "node:test";
import { Driver, testEnv } from "../../src/testing/driver.js";
import { component, t, withEnv } from "../../src/tutuca.js";
import { scopeWith } from "../helpers.js";

const Stamp = component({
	name: "Stamp",
	fields: { at: t.number(), roll: t.number(), id: t.string() },
	on: {
		stamp(next, _args, ctx) {
			next.at = ctx.now();
			next.roll = ctx.random();
			next.id = ctx.uuid();
		},
	},
	view: "stamp",
});
const stamped = (env) => {
	const driver = new Driver({ root: scopeWith({ Stamp }).components.Stamp(), env });
	driver.send("stamp", []);
	return driver;
};

test("handlers read the world through ctx, so a Driver's runs repeat", () => {
	const [a, b] = [stamped(), stamped()];
	const fields = ({ at, roll, id }) => ({ at, roll, id });
	assert.deepEqual(fields(a.state), fields(b.state));
	assert.equal(a.state.at, Date.UTC(2026, 0, 1));
	assert.ok(a.state.roll >= 0 && a.state.roll < 1);
	assert.equal(a.state.id, "00000000-0000-4000-8000-000000000001");
	assert.notEqual(stamped(testEnv({ seed: 2 })).state.roll, a.state.roll);
});

test("a test env's clock only moves when advanced", () => {
	const env = testEnv({ start: 1000 });
	const driver = stamped(env);
	assert.equal(driver.state.at, 1000);
	env.advance(250);
	driver.send("stamp", []);
	assert.equal(driver.state.at, 1250);
	assert.equal(driver.state.id, "00000000-0000-4000-8000-000000000002");
});

test("init reads the time from the env of the host making the component, or withEnv's", () => {
	const Made = component({
		name: "Made",
		fields: { at: t.number(), kids: t.array(t.component("Made")) },
		init(next, ctx) {
			next.at = ctx.now();
		},
		on: {
			add(next, _args, ctx) {
				next.kids.push(ctx.make("Made"));
			},
		},
		view: "made",
	});
	const scope = scopeWith({ Made });
	const env = testEnv({ start: 5000 });
	const root = withEnv(env, () => scope.components.Made());
	assert.equal(root.at, 5000);
	const driver = new Driver({ root, env });
	env.advance(10);
	driver.send("add", []);
	assert.equal(driver.state.kids[0].at, 5010);
});
