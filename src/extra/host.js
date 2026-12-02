import { isComponent } from "../component.js";
import { Address } from "../deliver.js";
import { Host as CoreHost } from "../host.js";
import { TaskQueue } from "../queue.js";
import { TaskGroups } from "../task-group.js";
import {
	AnswerTask,
	AskTask,
	CancelAskTask,
	DeliveryTask,
	HostNotifyTask,
	HostReceiveTask,
	HostReplyTask,
	NotifyTask,
	ProgressTask,
	ReplyTask,
	SettledTask,
} from "../tasks.js";
import { applyAt, query } from "./component.js";

// What a record refers to and is no part of what it says: kept out of sight, so that looking
// at one, comparing two or writing one down doesn't walk a tree.
const hide = (record, references) => {
	for (const [name, value] of Object.entries(references))
		Object.defineProperty(record, name, { value, enumerable: false });
};

// How a task ended, one for each task the host is done with:
// - "handled": a handler ran.
// - "passed": a hop of a notification that nobody handles there; it goes on up.
// - "unhandled": nobody handles it.
// - "asked": an ask, handed to whoever answers; its answer is a task of its own.
// - "failed": it threw; `error` is what.
// - "stale": another component is where it was going. "orphaned": none is.
// - "lost": where it was to go couldn't be found.
// - "dropped": its group was given up before it ran.
export const OUTCOMES = [
	"handled",
	"passed",
	"unhandled",
	"asked",
	"failed",
	"stale",
	"orphaned",
	"lost",
	"dropped",
];

// What became of a task. `seq` numbers the tasks of a host in the order they were made, and
// `cause` is the `seq` of the task that made this one: null when it came from outside.
export class Transition {
	constructor(said, { task = null, before = null, after = null } = {}) {
		this.n = null; // Its place among what the host reported; given as it is reported.
		this.seq = said.seq;
		this.cause = said.cause;
		this.kind = said.kind;
		this.name = said.name;
		this.args = said.args;
		this.from = said.from;
		this.to = said.to;
		this.outcome = said.outcome;
		this.error = said.error ?? null;
		this.group = said.group ?? null;
		hide(this, { task, before, after });
	}
	get isProblem() {
		return this.outcome === "failed";
	}
	get changed() {
		return this.before !== this.after;
	}
	toString() {
		const at = this.to === null ? "" : ` at ${this.to}`;
		const why = this.error === null ? "" : ` (${this.error?.message ?? this.error})`;
		return `#${this.seq} ${this.kind} ${this.name}${at}: ${this.outcome}${why}`;
	}
	toJSON() {
		const { n, seq, cause, kind, name, outcome, group } = this;
		return {
			record: "transition",
			n,
			seq,
			cause,
			kind,
			name,
			from: this.from === null ? null : String(this.from),
			to: this.to === null ? null : String(this.to),
			outcome,
			error: this.error === null ? null : String(this.error?.message ?? this.error),
			group,
		};
	}
}

// What a host reports besides what became of its tasks, told apart by `type`:
// - "settled": the queue is empty; `upTo` is the last task that ran.
// - "externalChange": the root was changed with no task (`host.change`); `before` and `after`
//   are out of sight.
// - "groupOpened": `group`, its id, and its `timeout`.
// - "groupSettled": `group`, its `outcome` and how many `tasks` there were in it.
// - "stopped": the host was stopped.
// And whatever a page reports of its own with `host.report(type, said)`: "rendered".
export class HostEvent {
	constructor(type, said = {}, references = {}) {
		this.n = null;
		this.type = type;
		Object.assign(this, said);
		hide(this, references);
	}
	get isProblem() {
		return this.error !== undefined && this.error !== null;
	}
	toString() {
		const said = Object.entries(this)
			.filter(([name]) => name !== "n" && name !== "type")
			.map(([name, value]) => `${name}: ${value}`);
		return said.length === 0 ? this.type : `${this.type} (${said.join(", ")})`;
	}
	toJSON() {
		return { record: "hostEvent", ...this };
	}
}

// What a task is, in a word, and the name it goes by: a message's, or an ask's.
const kindOf = (task) => {
	if (task instanceof ProgressTask) return "progress";
	if (task instanceof SettledTask) return "settled";
	if (task instanceof AnswerTask) return "answer";
	if (task instanceof ReplyTask) return "reply";
	if (task instanceof NotifyTask) return "notify";
	if (task instanceof HostNotifyTask) return "hostNotify";
	if (task instanceof HostReplyTask) return "hostReply";
	if (task instanceof AskTask) return "ask";
	if (task instanceof CancelAskTask) return "cancelAsk";
	return "send";
};
const nameOf = (task) => {
	if (task instanceof AnswerTask) return `${task.answer.askName}.${task.answer.outcome}`;
	return task.message?.name ?? task.name ?? task.constructor.name;
};
const argsOf = (task) =>
	task instanceof AnswerTask ? task.answer.value : (task.message?.args ?? task.args ?? null);
// Whom a task is for when it is for one component and no other: who is replied to, who asked.
const addresseeOf = (task) => task.to ?? task.asker ?? null;

// The queue of a host that reports: every task gets its number as it is pushed, and a
// `Transition` when the host is done with it.
export class ReportingQueue extends TaskQueue {
	constructor(host) {
		super();
		this.host = host;
		this.seqs = new WeakMap(); // The number of each task, and of the task that made it.
		this.lastSeq = 0;
		this.running = null; // The task running now: what is pushed meanwhile, it made.
		this.asked = new Map(); // The asks waiting for an answer, each with the number of its task.
	}
	number(task) {
		if (this.seqs.has(task)) return;
		this.lastSeq += 1;
		this.seqs.set(task, { seq: this.lastSeq, cause: this.causeOf(task) });
	}
	// What made a task: the one running as it is pushed. An answer that comes later was made by
	// its ask.
	causeOf(task) {
		if (this.running !== null) return this.seqs.get(this.running).seq;
		if (!(task instanceof AnswerTask)) return null;
		for (const [pending, seq] of this.asked) {
			if (pending.asker !== task.asker || pending.name !== task.answer.askName) continue;
			if (pending.outcome === null) continue;
			this.asked.delete(pending);
			return seq;
		}
		return null;
	}
	// An ask given up has no answer to come: it waits for nothing.
	forgetCancelled() {
		for (const pending of this.asked.keys())
			if (pending.outcome === "cancelled") this.asked.delete(pending);
	}
	transition(task, outcome, { error = null, before = this.host.root } = {}) {
		const { seq, cause } = this.seqs.get(task);
		const addressee = addresseeOf(task);
		const said = {
			seq,
			cause,
			kind: kindOf(task),
			name: nameOf(task),
			args: argsOf(task),
			from: task.from instanceof Address ? task.from : null,
			to: task.path ?? addressee?.path ?? null,
			outcome,
			error,
			group: task.group?.id ?? null,
		};
		this.host.publish(new Transition(said, { task, before, after: this.host.root }));
	}
	push(task) {
		this.number(task);
		const isQueued = super.push(task);
		// Refused: its group was given up before it was pushed.
		if (!isQueued) this.transition(task, "dropped");
		return isQueued;
	}
	runNow(task) {
		this.number(task);
		if (this.enter(task)) this.run(task);
		else this.transition(task, "dropped");
	}
	// Why a task that won't run won't: null when it will.
	outcomeBefore(task, root) {
		if (task.group?.isCancelled === true) return "dropped";
		if (task.shouldRun) return null;
		return isComponent(addresseeOf(task)?.path.getIn(root)) ? "stale" : "orphaned";
	}
	outcomeAfter(task, before) {
		if (task instanceof AskTask) return task.pending === null ? "unhandled" : "asked";
		if (task instanceof DeliveryTask) {
			if (task.handled) return "handled";
			// No path, or no component where it leads: there was nowhere to deliver it.
			if (task.path === null || !isComponent(task.path.getIn(before))) return "lost";
			return task instanceof NotifyTask ? "passed" : "unhandled";
		}
		if (task instanceof HostReceiveTask) return task.handled ? "handled" : "unhandled";
		return "handled";
	}
	run(task) {
		const before = this.host.root;
		const outer = this.running;
		const skipped = this.outcomeBefore(task, before);
		this.running = task;
		try {
			super.run(task);
		} catch (error) {
			// With someone listening a task that threw is a transition, and the queue goes on. With
			// no one, it is thrown as `host`'s does.
			if (!this.host.isListenedTo) throw error;
			this.transition(task, "failed", { error, before });
			return;
		} finally {
			this.running = outer;
		}
		if (task instanceof AskTask && task.pending !== null && task.pending.outcome === null)
			this.asked.set(task.pending, this.seqs.get(task).seq);
		this.forgetCancelled();
		this.transition(task, skipped ?? this.outcomeAfter(task, before), { before });
	}
}

// The groups of a host that reports: one is reported as it opens and as it settles.
export class ReportingTaskGroups extends TaskGroups {
	constructor(session, wait, host) {
		super(session, wait);
		this.host = host;
	}
	started(group) {
		super.started(group);
		this.host.report("groupOpened", { group: group.id, timeout: group.timeout });
	}
	ended(group) {
		super.ended(group);
		const { id, outcome, tasks } = group.settledReport();
		this.host.report("groupSettled", { group: id, outcome, tasks });
	}
}

// The complete host: `host`'s, which reports what became of each task (a `Transition`) and
// what else happened (a `HostEvent`) to whoever listens.
export class Host extends CoreHost {
	constructor(root, options = {}) {
		super(root, options);
		this.queue = new ReportingQueue(this);
		this.groups = new ReportingTaskGroups(this.groups.session, this.groups.wait, this);
		this.listeners = new Set();
		this.reported = 0;
		this.settledUpTo = 0;
	}
	get isListenedTo() {
		return this.listeners.size > 0;
	}
	listen(listener) {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}
	publish(record) {
		this.reported += 1;
		record.n = this.reported;
		for (const listener of [...this.listeners]) listener(record);
	}
	// A `HostEvent` of that type: what a page reports of its own goes through here too.
	report(type, said = {}, references = {}) {
		this.publish(new HostEvent(type, said, references));
	}
	// The queue is empty and something ran since it last was: said once.
	reportSettled() {
		const upTo = this.queue.lastSeq;
		if (this.isStopped || !this.queue.isEmpty || upTo === this.settledUpTo) return;
		this.settledUpTo = upTo;
		this.report("settled", { upTo });
	}
	arrive(path, message) {
		super.arrive(path, message);
		this.reportSettled();
	}
	turn() {
		super.turn();
		this.reportSettled();
	}
	// `host`'s change: what a change made here that says itself another way (`apply`) is made with.
	changeUnreported(change) {
		super.change(change);
	}
	change(change) {
		const before = this.root;
		this.changeUnreported(change);
		if (this.root !== before) this.report("externalChange", {}, { before, after: this.root });
	}
	// A pure message applied from outside, to the component at a path, now: no task, no queue.
	// It is checked as `extra/component`'s `apply` checks it, and reported as a transition of
	// kind "apply". What it broke is thrown, unless someone listens: then it is `failed`.
	apply(path, messageName, args = {}) {
		if (this.isStopped) return;
		const before = this.root;
		this.queue.lastSeq += 1;
		const said = {
			seq: this.queue.lastSeq,
			cause: null,
			kind: "apply",
			name: messageName,
			args,
			from: null,
			to: path,
		};
		const done = (outcome, error = null) => {
			const references = { before, after: this.root };
			this.publish(new Transition({ ...said, outcome, error }, references));
			this.reportSettled();
		};
		try {
			this.changeUnreported((root) => applyAt(this, root, path, messageName, args));
		} catch (error) {
			if (!this.isListenedTo) throw error;
			done("failed", error);
			return;
		}
		done("handled");
	}
	// What a query of the component at a path gives, checked as `extra/component`'s is.
	query(path, queryName, ...args) {
		return query(path.getIn(this.root), queryName, ...args);
	}
	stop() {
		if (this.isStopped) return;
		super.stop();
		this.queue.asked.clear();
		this.report("stopped");
	}
}
