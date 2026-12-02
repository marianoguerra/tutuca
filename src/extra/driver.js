import { EventContext, Message } from "../message.js";
import { Element, messageAt, nodeAt, pathAt } from "../node.js";
import { Path } from "../path.js";
import { infoOf } from "../record.js";
import { AskTask, PendingAsk } from "../tasks.js";
import { Checks } from "./checks.js";
import { Host, Transition } from "./host.js";
import { lint } from "./lint.js";
import { Seeded } from "./seeded.js";

// An ask the driver holds: it waits, with nobody answering it, until the test says its answer.
export class HeldAskTask extends AskTask {
	run() {
		const pending = this.wait(new PendingAsk(this.host, this.asker, this.name, this.group));
		this.host.held.push({ ask: this.name, args: this.args, path: this.asker.path, pending });
	}
}

// The host a driver drives: `extra/host`'s, which holds the asks it was told to instead of
// handing them to whoever answers.
export class DrivenHost extends Host {
	constructor(root, { holds = [], ...options } = {}) {
		super(root, options);
		this.holds = holds; // The names of the asks it holds.
		this.held = []; // Those it held, each with its args, where it was asked and its PendingAsk.
	}
	push(task) {
		if (!(task instanceof AskTask) || !this.holds.includes(task.name)) return super.push(task);
		const held = new HeldAskTask(this, task.asker, task.name, task.args, task.timeout);
		held.group = task.group;
		return super.push(held);
	}
}

// What an ask is called, said as the Ask or as its name.
export const nameOfAsk = (ask) => (typeof ask === "string" ? ask : ask.name);

// A host and what it is given, joined for a test. Nothing runs later and nothing is read
// from the world: tasks run when the driver says, time passes when it is told to, and what
// goes out (asks it holds, what reaches the host) stays to be looked at. With a target it
// shows the root after each change, and events are fired through the tree it shows.
export class Driver {
	constructor(root, { target = null, seeded = new Seeded(), on = {}, hold = [] } = {}) {
		this.seeded = seeded;
		this.target = target;
		this.timers = []; // What waits for time to pass: when it is due, and what to call.
		this.records = []; // Every Transition and HostEvent, as the host reported them.
		this.problems = []; // Failed transitions, the checks' issues, and lint's errors.
		this.host = new DrivenHost(root, {
			on,
			...seeded.given,
			session: seeded.uuid(),
			clock: () => seeded.now(),
			wait: (milliseconds, callback) => this.wait(milliseconds, callback),
			holds: hold.map(nameOfAsk),
		});
		this.host.listen((record) => {
			this.records.push(record);
			if (record.isProblem) this.problems.push(record);
		});
		this.checks = new Checks(this.host, { on: { issue: (issue) => this.problems.push(issue) } });
		// What lint found in the target's views: its errors are problems.
		this.lint = target === null ? [] : lint(target, { scope: infoOf(root)?.scope ?? null });
		for (const issue of this.lint) if (issue.level === "error") this.problems.push(issue);
		if (target === null) return;
		target.render(this.host.root);
		this.host.afterTurn((shown) => target.render(shown));
		// What happens on the target itself (a page's own events) is driven the same.
		target.onMessage = (path, message) => {
			this.host.arrive(path, message);
			this.settle();
		};
	}
	get root() {
		return this.host.root;
	}
	// What the target shows now.
	get tree() {
		if (this.target === null) throw new Error("This driver has no target: nothing is shown");
		return this.target.tree;
	}
	// The messages that reached the host: what the root notified and nobody stopped, and the
	// replies to what the host sent. Whether the host handles them or not.
	get received() {
		return this.records
			.filter((record) => record instanceof Transition)
			.filter(({ kind }) => kind === "hostNotify" || kind === "hostReply")
			.filter(({ outcome }) => outcome === "handled" || outcome === "unhandled")
			.map(({ name, args }) => new Message(name, args));
	}
	// The asks waiting for the test to answer them: `{ ask, args, path }`.
	get asked() {
		return this.host.held
			.filter(({ pending }) => pending.outcome === null)
			.map(({ ask, args, path }) => ({ ask, args, path }));
	}
	wait(milliseconds, callback) {
		const timer = { due: this.seeded.now() + milliseconds, callback };
		this.timers.push(timer);
		return () => {
			const at = this.timers.indexOf(timer);
			if (at !== -1) this.timers.splice(at, 1);
		};
	}
	// Runs everything that waits, and what it causes, until nothing does.
	settle() {
		while (!this.host.queue.isEmpty && !this.host.isStopped) this.host.turn();
	}
	send(message, path = new Path()) {
		this.host.send(path, message);
		this.settle();
	}
	apply(path, messageName, args = {}) {
		this.host.apply(path, messageName, args);
		this.settle();
	}
	query(path, queryName, ...args) {
		return this.host.query(path, queryName, ...args);
	}
	// Time passes: what was waiting for it runs, the earliest first, the clock at when each was
	// due; then the clock is at the end of it.
	elapse(milliseconds) {
		const until = this.seeded.now() + milliseconds;
		for (;;) {
			const due = this.timers.filter((timer) => timer.due <= until);
			if (due.length === 0) break;
			const [next] = due.sort((a, b) => a.due - b.due);
			this.timers.splice(this.timers.indexOf(next), 1);
			// The clock says when it was due while it runs, so what it waits for in turn
			// is due from then.
			this.seeded.advance(Math.max(0, next.due - this.seeded.now()));
			next.callback();
			this.settle();
		}
		this.seeded.advance(until - this.seeded.now());
	}
	// The answer to an ask the driver holds, as whoever answers would have given it: "ok" with
	// its value, "error" with what was thrown, "unhandled", which says the ask's name as it does
	// when nobody answers.
	answer(ask, outcome = "ok", value = undefined) {
		const name = nameOfAsk(ask);
		const held = this.host.held.find((one) => one.ask === name && one.pending.outcome === null);
		if (held === undefined) throw new Error(`No ask ${name} is waiting for an answer`);
		held.pending.settle(outcome, outcome === "unhandled" ? name : value);
		this.settle();
	}
	// What is found in what is shown: by a locator (`util/find`), or already found.
	find(locator) {
		return typeof locator.one === "function" ? locator.one(this.tree) : locator;
	}
	// An event on something shown: the message the tree says for it there, or at the nearest
	// element around it that reacts to it, delivered where that is. `event` is what it
	// carries: `{ value }`, `{ key, ctrl }`, `{ checked }`. What reacts gives its own `value`
	// and `checked` when the event doesn't say them. Nothing reacting throws.
	fire(locator, type, event = {}) {
		const { location } = this.find(locator);
		for (let depth = location.length; depth >= 0; depth -= 1) {
			const at = location.slice(0, depth);
			const node = nodeAt(this.tree, at);
			if (!(node instanceof Element)) continue;
			const { value, checked } = node.attrs;
			const context = new EventContext({ type, value, checked, ...event });
			const message = messageAt(this.tree, at, type, context);
			if (message === null) continue;
			this.host.arrive(pathAt(this.tree, at), message);
			this.settle();
			return message;
		}
		throw new Error(`Nothing reacts to ${type} at ${locator}`);
	}
	// The end of it: nothing more is checked, run or shown.
	stop() {
		this.checks.detach();
		this.host.stop();
	}
}
