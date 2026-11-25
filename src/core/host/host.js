// The host: registers components in scopes, renders the root and runs tasks against its state.
// Everything from outside the tree comes in through send: DOM events, and the messages of
// whatever drives the app (an agent, a test, a bar). Without a document it is headless: it
// renders nothing and listens to no events, and the tree runs the same.
import { current, isDraft, produce } from "../../../deps/immer.js";
import {
	Address,
	DispatchPath,
	HOST,
	selectorOfPath,
	Target,
	Transition,
} from "../../tree/index.js";
import { morph, toVChildren } from "../../vdom/index.js";
import { apply, checkInvariants, query } from "../model/contract.js";
import { Scope } from "../model/scope.js";
import { specOf, withEnv } from "../model/spec.js";
import { CopyCache, NULL_CACHE } from "../view/render-cache.js";
import { RenderContext, renderView } from "../view/view.js";
import { DRAG_EVENTS, DROP_EVENTS, DragTracker } from "./drag.js";
import { eventSend } from "./events.js";
import { HostEvent } from "./host-event.js";
import { SyncEngines } from "./sync-engines.js";
import { HostTask, schedulerFor } from "./tree-binding.js";

// What handlers read from the world, through ctx.now(), ctx.random() and ctx.uuid(): the
// clock in ms since the epoch, a number in [0, 1) and a new id. Each mirrors the global it
// stands for, so a host can swap them for ones that repeat (testEnv in tutuca/testing).
export const browserEnv = {
	now: () => Date.now(),
	random: () => Math.random(),
	uuid: () => globalThis.crypto.randomUUID(),
};

// How a host runs its next tick of tasks: later, in a task of the event loop. Returns what
// cancels it.
const inNextTask = (fn) => {
	const id = setTimeout(fn, 0);
	return () => clearTimeout(id);
};

export class Host {
	// checks is what dev mode runs: DevChecks from tutuca/dev (src/dev/checks.js) checks the state
	// against the schemas on start and after each task, and what it finds is in the issues of
	// what the host reports. Null outside dev mode, so the core doesn't carry them.
	// publish(record) gets each record the host reports as it reports it, instead of the
	// listeners getting it after the current task; schedule(fn) runs the next tick of tasks and
	// returns what cancels it. A Driver (tutuca/testing) gives both, to keep the records and run
	// the tasks itself.
	constructor({
		document = null,
		rootNode = null,
		checks = null,
		env = browserEnv,
		publish = null,
		schedule = inNextTask,
		renderTarget = null,
		renderCache = null,
	} = {}) {
		this.document = document;
		// The RenderTarget whose renders it shows (tutuca/tui's tuiTarget for its terminal DOM);
		// null for the components' views.
		this.renderTarget = renderTarget;
		this.rootNode = rootNode;
		// The RenderCache it renders with (view/render-cache.js): CopyCache, the default, and
		// WeakMapCache reuse what didn't change, NullCache renders everything, CheckCache checks
		// one of them. Only the page's views are cached for now, so a render target takes none.
		if (renderTarget !== null && renderCache !== null) {
			throw new Error(`a Host with a render target (${renderTarget.name}) takes no renderCache`);
		}
		this.renderCache = renderTarget !== null ? NULL_CACHE : (renderCache ?? new CopyCache());
		this.checks = checks === null ? null : new checks();
		this.env = env; // What handlers read from the world, through ctx.
		this.root = null;
		// Delivers the tasks against the root (src/tree): this host renders, listens and syncs.
		this.scheduler = schedulerFor(this);
		this.scope = new Scope((spec) => this.addEventListeners(spec.eventTypes));
		this._listeners = new Set();
		this.handleTasks = this.handleTasks.bind(this);
		this._curVDom = null;
		this._publish = publish;
		this._schedule = schedule;
		this._cancelTick = null; // Cancels the tick scheduled, if one is.
		this._handlingTasks = false;
		this._eventsAdded = new Set();
		this._idleWaiters = [];
		this._watchTimers = new Map();
		this.drags = new DragTracker(rootNode);
		this.engines = new SyncEngines((type, fields) => this.report(type, fields));
		this._reported = 0; // How many reports were made, to number the next one.
		this._lastSeq = null; // The seq of the last task the scheduler was done with.
		this._settledRoot = null; // The root as of the last settled report.
	}
	// What the scheduler tells the host (tree-binding.js's schedulerFor): what became of a task,
	// there are tasks to run, and a watch opened or settled.
	// A task whose handler ran (ctx) is checked in dev mode, and what's wrong is in its issues.
	transitioned(record, ctx) {
		if (record.seq !== null) this._lastSeq = record.seq;
		// A message refused before it ran (tree-binding.js) has its reasons as its issues.
		const { error } = record;
		if (error?.refused === true) {
			for (const reason of error.issues)
				record.issues.push({ check: "message", message: error.operation, reason });
		}
		if (this.checks !== null && ctx !== undefined && record.committed) {
			const { task, before, after, instance } = record;
			record.issues.push(
				...this.checks.state(task, before, after),
				...this.checks.message(ctx, instance, record.to.keyPath.getIn(after)),
			);
		}
		this.announce(record);
	}
	wake() {
		if (!this._handlingTasks) this.scheduleNextTaskTick();
	}
	watchOpened(watch) {
		this.startWatchTimer(watch);
		const { id, watcher, timeout } = watch;
		this.report("watchOpened", { watch: id, watcher, timeout });
	}
	watchSettled(watch) {
		this.stopWatchTimer(watch);
		const { id, ...report } = watch.report();
		this.report("watchSettled", { watch: id, ...report });
	}
	// A watch with a timeout is cancelled with timeout once it's up.
	startWatchTimer(watch) {
		if (watch.timeout === null) return;
		const timer = setTimeout(() => {
			this._watchTimers.delete(watch.id);
			if (this.scheduler.cancelWatch(watch.id, "timeout")) this.scheduleNextTaskTick();
		}, watch.timeout);
		this._watchTimers.set(watch.id, timer);
	}
	stopWatchTimer(watch) {
		clearTimeout(this._watchTimers.get(watch.id));
		this._watchTimers.delete(watch.id);
	}
	// The element being dragged, from dragstart to dragend.
	get drag() {
		return this.drags.drag;
	}
	start(root) {
		this.root = root;
		this._settledRoot = root;
		this.report("started", {}, { root }, this.checks?.start(root) ?? []);
		this.render();
	}
	render() {
		if (this.document === null) return;
		const { root, renderTarget, renderCache: cache } = this;
		cache.begin();
		const ctx = RenderContext.root(root, { renderTarget, cache });
		const curVDom = this._curVDom;
		const newVDom = toVChildren(renderView(root, ctx));
		cache.end(root, renderTarget, newVDom);
		morph(this.document, this.rootNode, newVDom, curVDom);
		this._curVDom = newVDom;
		this.report("rendered", { upTo: this._lastSeq }, { ctx, newVDom, curVDom });
	}
	handleEvent(e) {
		if (this.root === null) return;
		const { type } = e;
		const bubbles = DROP_EVENTS.has(type);
		this.drags.beforeEvent(e, this.root);
		let sent = null;
		try {
			sent = eventSend(e, this.rootNode, this.root, this.drag, bubbles);
		} catch (error) {
			// The DOM doesn't match the root it routes against (a render that failed), or an event
			// arg failed: reported, as a failed task is, instead of escaping the listener.
			this.report("eventFailed", { eventType: type, error }, { event: e });
		}
		if (sent !== null) {
			const { name, args, to, node } = sent;
			this.send(name, args, { to, now: true, event: e, node, drag: this.drag });
		}
		this.drags.afterEvent(e);
	}
	// Sends name(...args) from the host to the component at to: an Address, a DispatchPath or a
	// path (as ctx.sendAt takes it) from the root; the root by default. One
	// sent now (as a DOM event is: spec/tree's env rule) has run when send returns: it goes ahead
	// of the queue, behind the ones sent now before it and a bubble under way. Any other waits at
	// the back of the queue for the next tick. event, node and drag are what the handler reads as
	// ctx.event, ctx.node and ctx.drag. Returns the task.
	send(name, args = [], { to, now = false, event = null, node = null, drag = null } = {}) {
		const task = new HostTask(name, args, destinationOf(to), { now, event, node, drag });
		task.prepare(this.root);
		if (now) {
			this.scheduler.arrive(task);
			this.handleTasks();
		} else this.scheduler.push(task);
		return task;
	}
	// Applies the pure message name(...args) to the component at to (as send takes it) at once,
	// as an external change: no task, no queue, rendered when it returns. Throws a ContractError
	// if the component there doesn't support it.
	// Nothing changes if it breaks the component's invariants.
	// It's reported as a transition (mode apply), failed when it throws.
	apply(name, args = [], { to } = {}) {
		const address = this.addressOf(to);
		const at = address.keyPath;
		const seq = this.scheduler.nextSeq();
		const fields = { seq, origin: seq, mode: "apply", name, args, from: HOST, to: address };
		const before = this.root;
		let writeIssues = [];
		const produceWith =
			this.checks === null
				? produce
				: (root, fn) => {
						const [next, issues] = this.checks.applied(name, root, at, fn);
						writeIssues = issues;
						return next;
					};
		const report = (curRoot, newRoot, stateIssues) => {
			const instance = at.getIn(curRoot);
			const record = new Transition(fields, { before: curRoot, after: newRoot, instance });
			record.issues.push(...writeIssues, ...stateIssues);
			this._lastSeq = seq;
			this.announce(record);
		};
		const producer = (root) => {
			const instance = at.getIn(root);
			const next = apply(instance, name, ...args);
			checkInvariants(specOf(instance), name, isDraft(next) ? current(next) : next);
			return at.setIn(root, next);
		};
		try {
			withEnv(this.env, () => this.applyChange(producer, { produceWith, report }));
		} catch (error) {
			const failed = { ...fields, outcome: "failed", error };
			this.announce(new Transition(failed, { before, after: before, instance: at.getIn(before) }));
			throw error;
		}
	}
	// What the query name(...args) of the component at to returns, read from the current root.
	query(name, args = [], { to } = {}) {
		return query(this.addressOf(to).keyPath.getIn(this.root), name, ...args);
	}
	// The Address to (as send takes it) reaches in the current root.
	addressOf(to) {
		const where = destinationOf(to);
		return where instanceof Address ? where : Address.ofTarget(where, this.root);
	}
	// Resolves once nothing is left to run: no task queued and no ask waiting for its answer.
	whenIdle() {
		if (this.root === null || this.scheduler.isIdle) return Promise.resolve();
		return new Promise((resolve) => this._idleWaiters.push(resolve));
	}
	// A stopped host (force) runs nothing more, so whoever waits stops waiting.
	resolveIdle(force = false) {
		if (this._idleWaiters.length === 0 || !(force || this.scheduler.isIdle)) return;
		const waiters = this._idleWaiters;
		this._idleWaiters = [];
		for (const resolve of waiters) resolve();
	}
	// Listens on the root node to the events of eventTypes. A drop target needs the drag from
	// its start, which the host tracks: with drop, to all the drag events.
	addEventListeners(eventTypes) {
		if (this.rootNode === null) return;
		const types = eventTypes.has("drop") ? [...eventTypes, ...DRAG_EVENTS] : eventTypes;
		for (const type of types) {
			if (this._eventsAdded.has(type)) continue;
			this._eventsAdded.add(type);
			this.rootNode.addEventListener(type, this);
		}
	}
	get tasks() {
		return this.scheduler.tasks;
	}
	pushTask(task) {
		this.scheduler.push(task);
	}
	scheduleNextTaskTick() {
		if (this._cancelTick !== null) return;
		this._cancelTick = this._schedule(this.handleTasks);
	}
	// Drops the queued tasks and the pending tick. An async ask reply in flight still arrives;
	// a stopped host drops it.
	clearTasks() {
		this.scheduler.clear();
		for (const timer of this._watchTimers.values()) clearTimeout(timer);
		this._watchTimers.clear();
		this.cancelTick();
	}
	cancelTick() {
		this._cancelTick?.();
		this._cancelTick = null;
	}
	// Stops handling events and tasks: handleEvent ignores events without a root.
	stop() {
		this.clearTasks();
		this.engines.detach();
		this.root = null;
		this.report("stopped");
		this.resolveIdle(true);
	}
	// Engines see every committed change and can apply changes from elsewhere (see sync-engines.js).
	attachSync(...engines) {
		for (const engine of engines) {
			this.engines.attach(engine, {
				host: this,
				root: () => this.root,
				// Reports a HostEvent about the engine: syncFailed, syncRejected, migrated.
				report: (type, fields) =>
					this.report(type, { engine: this.engines.nameOf(engine), ...fields }),
				apply: (producer, info = null) => this.applyChange(producer, { source: engine, info }),
			});
		}
	}
	// Applies a change made elsewhere (by source, an engine) as a producer on the root, at once,
	// so it applies to the state it was made against. Renders unless a task run will. During
	// the engines' commit it waits for them to finish, so every engine sees changes in order.
	// produceWith makes the new root (host.apply's records who wrote what in dev). It's reported
	// as an externalChange, unless report(curRoot, newRoot, issues) reports it (host.apply's,
	// which hears about a producer that changed nothing too).
	applyChange(producer, { source = null, info = null, produceWith = produce, report = null } = {}) {
		const again = () => this.applyChange(producer, { source, info, produceWith, report });
		if (this.engines.deferWhileCommitting(again)) return;
		const curRoot = this.root;
		if (curRoot === null) return;
		const newRoot = produceWith(curRoot, producer);
		if (newRoot === curRoot) return report?.(curRoot, newRoot, []);
		const commit = this.engines.prepare(curRoot, newRoot, null, source);
		this.root = newRoot;
		commit();
		const issues = this.checks?.state(null, curRoot, newRoot) ?? [];
		if (report !== null) report(curRoot, newRoot, issues);
		else {
			const fields = { source: this.engines.nameOf(source) };
			this.report("externalChange", fields, { info, before: curRoot, after: newRoot }, issues);
		}
		if (this._handlingTasks) return;
		this.render();
		this.reportSettled();
	}
	// The root settled: nothing is left to run. Reported, with the invariants it breaks, once per
	// root that settles.
	reportSettled() {
		if (this.root === this._settledRoot) return;
		const issues = this.checks?.settled(this._settledRoot, this.root) ?? [];
		this._settledRoot = this.root;
		this.report("settled", { upTo: this._lastSeq }, {}, issues);
	}
	handleTasks() {
		if (this._handlingTasks) return;
		if (this.root === null) return this.clearTasks();
		this._handlingTasks = true;
		this.cancelTick();
		const t1 = Date.now();
		const oldRoot = this.root;
		try {
			// What the tasks make reads the host's env (an init's ctx.now()).
			withEnv(this.env, () => {
				while (!this.scheduler.isEmpty) {
					this.scheduler.step();
					if (Date.now() - t1 > 16) break;
				}
			});
		} finally {
			try {
				if (oldRoot !== this.root) this.render();
			} catch (error) {
				// Reported as a failed task is, instead of escaping the tick that rendered.
				this.report("renderFailed", { error, upTo: this._lastSeq });
			} finally {
				this._handlingTasks = false;
				if (!this.scheduler.isEmpty) this.scheduleNextTaskTick();
				else {
					this.reportSettled();
					this.resolveIdle();
				}
			}
		}
	}
	// fn(record) hears what the host reports, each after what caused it, in the order they were
	// added: a Transition (src/tree/transition.js) for what became of each task and each
	// host.apply, a HostEvent (host-event.js) for the rest (started, rendered, settled, a sync
	// engine that failed, ...). Returns a function that stops it.
	listen(fn) {
		this._listeners.add(fn);
		return () => this._listeners.delete(fn);
	}
	// Reports a HostEvent of type: fields plain, heavy hidden, issues what dev checks found.
	report(type, fields = {}, heavy = {}, issues = []) {
		const record = new HostEvent(type, fields, heavy);
		record.issues.push(...issues);
		this.announce(record);
		return record;
	}
	// Numbers record, stamps it with the clock and publishes it.
	announce(record) {
		record.n = ++this._reported;
		record.at = this.env.now();
		this.publish(record);
	}
	// Tells the listeners, after the current task; the publish the host was made with hears it at
	// once instead.
	publish(record) {
		if (this._publish !== null) return this._publish(record);
		if (this._listeners.size === 0) return;
		setTimeout(() => {
			for (const fn of this._listeners) fn(record);
		}, 0);
	}
}
// Where a message from the host goes: to as it is, if it is an Address; otherwise a Target from
// the root, fixed when it is sent. The root, without one.
const destinationOf = (to = new DispatchPath()) => {
	if (to instanceof Address) return to;
	if (to instanceof DispatchPath) return new Target(to);
	return new Target(new DispatchPath(), selectorOfPath(to));
};
