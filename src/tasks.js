import { Answer } from "./ask.js";
import { Address, deliverAnswer, deliverMessage } from "./deliver.js";
import { Message } from "./message.js";
import { Path } from "./path.js";
import { providedAt } from "./provide.js";
import { Task } from "./queue.js";
import { infoOf } from "./record.js";
import { TaskGroup, Watcher } from "./task-group.js";

export class DeliveryTask extends Task {
	constructor(host, from) {
		super();
		this.host = host;
		this.from = from;
		this.path = null; // Where it delivers; null while it doesn't know, and for nowhere.
		this.message = null; // The message it delivers; null when it delivers something else.
		this.handled = null; // Whether a handler ran; null until the task has.
	}
	// The group of what its handler asks for.
	get groupOfEffects() {
		return this.group;
	}
	// The hops of the notification it is one of; null when it is none.
	get notification() {
		return null;
	}
	// The one component it is for, wherever that is by now; null when it is for whoever is at
	// its path.
	get addressee() {
		return null;
	}
	get shouldRun() {
		return this.addressee === null || this.addressee.find(this.host.state.get()) !== null;
	}
	pathIn(root) {
		if (this.addressee !== null) this.path = this.addressee.find(root);
		return this.path;
	}
	// The message its handler gets, said as the task runs: the one it has, unless it has more
	// to say by then.
	messageNow() {
		return this.message;
	}
	deliverIn(root, path, context) {
		return deliverMessage(root, path, context.message, context);
	}
	run() {
		const root = this.host.state.get();
		const path = this.pathIn(root);
		if (path === null) {
			this.handled = false;
			return;
		}
		const scope = infoOf(path.getIn(root))?.scope ?? null;
		const { host, from, groupOfEffects: group, notification } = this;
		const message = this.messageNow();
		const context = new HandlerContext(host, path, from, group, notification, scope, message);
		this.host.state.update((root) => {
			const delivery = this.deliverIn(root, path, context);
			this.handled = delivery.handled;
			return delivery.root;
		});
		for (const task of context.tasks) this.host.push(task);
		// After the push: a group opened and cancelled by the same handler is one to cancel.
		for (const id of context.cancels) this.host.groups.cancel(id);
	}
}

export class SendTask extends DeliveryTask {
	constructor(host, path, message, from) {
		super(host, from);
		this.path = path;
		this.message = message;
	}
}

export class SendAtTask extends DeliveryTask {
	constructor(host, basePath, abstractPath, message, from) {
		super(host, from);
		this.basePath = basePath;
		this.abstractPath = abstractPath;
		this.message = message;
	}
	// Where it delivers is found as it runs: its path is null until then.
	pathIn(root) {
		const base = this.basePath.getIn(root);
		if (infoOf(base) === undefined) return null;
		this.path = this.basePath.concat(this.abstractPath.resolve(base));
		return this.path;
	}
}

// The hops of a notification, one per ancestor and one for the host: a group of their own, so
// that stopping it gives up the hops still waiting and nothing else.
export class Notification extends TaskGroup {}

export class NotifyTask extends SendTask {
	get groupOfEffects() {
		return this.group?.outer ?? null;
	}
	get notification() {
		return this.group;
	}
}

export class HostReceiveTask extends Task {
	constructor(host, message) {
		super();
		this.host = host;
		this.message = message;
		this.handled = null;
	}
	run() {
		this.handled = this.host.receive(this.message);
	}
}

export class HostNotifyTask extends HostReceiveTask {}

export class ReplyTask extends SendTask {
	constructor(host, to, message, from) {
		super(host, to.path, message, from);
		this.to = to;
	}
	get addressee() {
		return this.to;
	}
}

// What the host receives is a reply to it, or the last hop of a notification.
export class HostReplyTask extends HostReceiveTask {}

export class AnswerTask extends DeliveryTask {
	constructor(host, asker, answer) {
		super(host, host);
		this.asker = asker;
		this.path = asker.path;
		this.answer = answer;
	}
	get addressee() {
		return this.asker;
	}
	deliverIn(root, path, context) {
		return deliverAnswer(root, path, this.answer, context);
	}
}

export class PendingAsk {
	constructor(host, asker, name, group = null) {
		this.host = host;
		this.asker = asker;
		this.name = name;
		this.group = group; // The group it keeps open until its answer is pushed.
		this.controller = new AbortController(); // For whoever answers: aborted when the answer is no longer wanted.
		this.outcome = null;
		this.stopWaiting = null;
	}
	get signal() {
		return this.controller.signal;
	}
	waitAtMost(timeout) {
		if (this.host.wait === null)
			throw new Error(`ask(${this.name}) has a time limit, and this host can't wait`);
		this.stopWaiting = this.host.wait(timeout, () => {
			this.settle("timeout", timeout);
		});
	}
	answerWith(handler, args) {
		let result;
		try {
			result = handler(args, { signal: this.signal });
		} catch (error) {
			this.settle("error", error);
			return;
		}
		if (typeof result?.then === "function")
			result.then(
				(value) => this.settle("ok", value),
				(error) => this.settle("error", error),
			);
		else this.settle("ok", result);
	}
	settle(outcome, value) {
		if (this.outcome !== null) return false;
		this.outcome = outcome;
		this.stopWaiting?.();
		this.host.asks.delete(this);
		if (outcome === "timeout" || outcome === "cancelled") this.controller.abort(outcome);
		if (outcome !== "cancelled") {
			const answer = new AnswerTask(this.host, this.asker, new Answer(this.name, outcome, value));
			answer.group = this.group;
			this.host.push(answer);
		}
		this.group?.letGo(this);
		return true;
	}
}

export class AskTask extends Task {
	constructor(host, asker, name, args, timeout = null) {
		super();
		this.host = host;
		this.asker = asker;
		this.name = name;
		this.args = args;
		this.timeout = timeout;
		this.pending = null; // The PendingAsk, once the task has run and found someone to answer.
	}
	get shouldRun() {
		return this.asker.find(this.host.state.get()) !== null;
	}
	run() {
		const root = this.host.state.get();
		const handler = infoOf(this.asker.find(root).getIn(root)).lookup("asks", this.name);
		const pending = new PendingAsk(this.host, this.asker, this.name, this.group);
		// Nobody to wait for: it is settled before anything holds it.
		if (handler === null) {
			pending.settle("unhandled", this.name);
			return;
		}
		this.wait(pending).answerWith(handler, this.args);
	}
	// The ask waits for its answer, whoever gives it: its time limit starts, and the host and
	// the group know of it. A time limit that can't be kept throws before anything holds it.
	wait(pending) {
		if (this.timeout !== null) pending.waitAtMost(this.timeout);
		this.pending = pending;
		this.host.asks.add(pending);
		this.group?.hold(pending);
		return pending;
	}
}

export class CancelAskTask extends Task {
	constructor(host, asker, name) {
		super();
		this.host = host;
		this.asker = asker;
		this.name = name;
		this.cancelled = null; // How many it gave up; null until it has run.
	}
	run() {
		const waiting = [...this.host.asks].filter(
			(pending) => pending.asker.id === this.asker.id && pending.name === this.name,
		);
		for (const pending of waiting) pending.settle("cancelled");
		this.cancelled = waiting.length;
	}
}

export class SettledTask extends DeliveryTask {
	constructor(host, to, message, of) {
		super(host, host);
		this.to = to;
		this.path = to.path;
		this.message = message;
		this.of = of; // The group it tells of. The task itself is in the one outside it.
		this.group = of.outer;
	}
	get addressee() {
		return this.to;
	}
	report() {
		return this.of.settledReport();
	}
	// What the watcher asked to be told with, and the report as it is when the task runs.
	messageNow() {
		return new Message(this.message.name, { ...this.message.args, report: this.report() });
	}
}

export class ProgressTask extends SettledTask {
	report() {
		this.of.isProgressQueued = false;
		return this.of.progressReport();
	}
}

export class ComponentWatcher extends Watcher {
	constructor(host, address, settled = null, progress = null) {
		super();
		this.host = host;
		this.address = address;
		this.settledMessage = settled; // The messages it is told with; null for what it isn't told.
		this.progressMessage = progress;
	}
	settled(group) {
		if (this.settledMessage === null) return;
		this.host.push(new SettledTask(this.host, this.address, this.settledMessage, group));
	}
	progressed(group) {
		if (this.progressMessage === null) return false;
		return this.host.push(new ProgressTask(this.host, this.address, this.progressMessage, group));
	}
}

export class HandlerContext {
	constructor(host, path, from, group = null, notification = null, scope = null, message = null) {
		this.host = host;
		this.path = path;
		this.from = from;
		this.group = group;
		this.notification = notification;
		this.scope = scope;
		this.message = message; // The message being handled, as its handler gets it; null for an answer.
		this.tasks = [];
		this.cancels = [];
	}
	// What the component says it uses, as its spec gives it to a handler.
	get uses() {
		const component = this.path.getIn(this.host.state.get());
		return infoOf(component)?.spec.usesIn(this) ?? {};
	}
	add(task, group = this.group) {
		task.group = group;
		this.tasks.push(task);
	}
	get address() {
		const address = Address.of(this.host.state.get(), this.path);
		if (address === null) throw new Error(`No component at ${this.path} to handle a message`);
		return address;
	}
	sendAt(abstractPath, message, watch = {}) {
		const task = new SendAtTask(this.host, this.path, abstractPath, message, this.address);
		return this.addWatched(task, watch);
	}
	forwardAt(abstractPath, message, watch = {}) {
		const task = new SendAtTask(this.host, this.path, abstractPath, message, this.from);
		return this.addWatched(task, watch);
	}
	notify(message) {
		const hops = new Notification(this.group);
		const from = this.address;
		for (const ancestor of this.path.ancestors())
			this.add(new NotifyTask(this.host, ancestor, message, from), hops);
		this.add(new HostNotifyTask(this.host, message), hops);
	}
	stopNotification() {
		if (this.notification === null)
			throw new Error("stopNotification() is for a notification's handler: this message isn't one");
		this.notification.cancel();
	}
	reply(message) {
		if (this.from instanceof Address)
			this.add(new ReplyTask(this.host, this.from, message, this.address));
		else this.add(new HostReplyTask(this.host, message));
	}
	get sourceStep() {
		return this.from instanceof Address ? this.stepTo(this.from.path) : null;
	}
	stepTo(path) {
		const depth = this.path.steps.length;
		const isBelow = new Path(path.steps.slice(0, depth)).equals(this.path);
		return isBelow ? (path.steps[depth] ?? null) : null;
	}
	ask(ask, args = {}, { timeout = null, detached = false } = {}) {
		if (typeof ask?.name !== "string") throw new TypeError("ask takes an Ask");
		const task = new AskTask(this.host, this.address, ask.name, args, timeout);
		this.add(task, detached ? null : this.group);
	}
	cancelAsk(ask) {
		if (typeof ask?.name !== "string") throw new TypeError("cancelAsk takes an Ask");
		this.add(new CancelAskTask(this.host, this.address, ask.name));
	}
	// Detached, a task is in no group of what caused it: whoever watches the cause doesn't
	// wait for it, and giving the cause up doesn't give it up.
	addWatched(task, { settled = null, progress = null, timeout = null, detached = false } = {}) {
		const outer = detached ? null : this.group;
		if (settled === null && progress === null && timeout === null) {
			this.add(task, outer);
			return null;
		}
		const watcher = new ComponentWatcher(this.host, this.address, settled, progress);
		const group = this.host.groups.open(outer, watcher, timeout);
		this.add(task, group);
		return group.id;
	}
	cancelGroup(id) {
		this.cancels.push(id);
	}
	// What the host was given for them: the time now, an id nobody else has, a number from 0 to 1.
	now() {
		return this.host.now();
	}
	uuid() {
		return this.host.uuid();
	}
	random() {
		return this.host.random();
	}
	provided(name) {
		return providedAt(this.host.state.get(), this.path, name);
	}
	make(name, values = {}) {
		if (this.scope === null)
			throw new Error(
				`make(${name?.name ?? name}): the component handling this was made in no scope`,
			);
		return this.scope.make(name, values);
	}
}
