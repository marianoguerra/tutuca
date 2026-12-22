// Keeps a host's root the same as what is kept elsewhere: a storage, a remote, other clients.
import { diff } from "./sync-diff.js";
import { hydrate, Levels, overlay, Plain } from "./sync-plain.js";

export class Engine {
	constructor(name = "engine", level = "shared") {
		this.name = name;
		this.level = level;
	}
	load() {
		return null;
	}
	attach(_link) {}
	prepare(_change) {
		return null;
	}
	commit(_change, _prepared) {}
	detach() {}
}

export class SyncChange {
	// source: the engine it came from, null for a change made here.
	constructor(prev, next, source = null) {
		this.prev = prev;
		this.next = next;
		this.source = source;
		this.opsByLevel = new Map();
	}
	opsAt(plain) {
		if (!this.opsByLevel.has(plain.level))
			this.opsByLevel.set(plain.level, diff(this.prev, this.next, plain));
		return this.opsByLevel.get(plain.level);
	}
}

export class Link {
	constructor(sync, engine) {
		this.sync = sync;
		this.engine = engine;
		this.plain = sync.plain(engine.level, sync.levels);
	}
	get root() {
		return this.sync.host.root;
	}
	project() {
		return this.plain.project(this.root);
	}
	apply(change) {
		this.sync.apply(this.engine, change);
	}
	applyOps(ops) {
		this.apply((root) => this.plain.applyTo(root, ops, this.sync.scope, this.report));
	}
	// The ops between two trees of plain data.
	diff(before, after) {
		return diff(before, after, this.plain, (value) => structuredClone(value));
	}
	applyPlain(data) {
		this.apply((root) => {
			const ops = this.diff(this.plain.project(root), data);
			return this.plain.applyTo(root, ops, this.sync.scope, this.report);
		});
	}
	// What a plain that makes what comes fit says it did (extra/sync-versions).
	get report() {
		return (migration) => this.sync.on.migrated({ engine: this.engine, migration });
	}
	failed(error) {
		this.sync.on.failed({ engine: this.engine, error });
	}
	rejected(ops) {
		this.sync.on.rejected({ engine: this.engine, ops });
	}
}

export class Sync {
	constructor(
		host,
		{ scope, levels = new Levels(), plain = (level, of) => new Plain(level, of), on = {} },
	) {
		this.host = host;
		this.scope = scope;
		this.levels = levels;
		this.plain = plain;
		this.on = {
			failed: on.failed ?? (() => {}),
			rejected: on.rejected ?? (() => {}),
			migrated: on.migrated ?? (() => {}),
		};
		this.engines = [];
		this.stops = [];
		this.source = null; // The engine the change being made came from: it isn't told of it.
		// The changes made that engines are still to be told of, each with what they prepared: one
		// made while they are told of another waits its turn.
		this.changes = [];
		this.isCommitting = false;
		this.deferred = []; // What engines asked to apply while they were being told of a change.
	}
	attach(...engines) {
		if (this.stops.length === 0) {
			const { state } = this.host;
			this.stops = [
				state.before((next, prev) => this.prepare(prev, next)),
				state.subscribe(() => this.commit()),
			];
		}
		for (const engine of engines) {
			this.engines.push(engine);
			engine.attach(new Link(this, engine));
		}
	}
	detach() {
		for (const stop of this.stops) stop();
		this.stops = [];
		for (const engine of this.engines.splice(0)) {
			try {
				engine.detach();
			} catch (error) {
				this.on.failed({ engine, error });
			}
		}
	}
	prepare(prev, next) {
		const { source } = this;
		// What is changed because of this one didn't come from there.
		this.source = null;
		const change = new SyncChange(prev, next, source);
		const prepared = [];
		for (const engine of this.engines) {
			if (engine === source) continue;
			try {
				prepared.push([engine, engine.prepare(change)]);
			} catch (error) {
				// A task's change it can't write down doesn't happen. One that came from an engine has
				// happened elsewhere already.
				if (source === null) throw error;
				this.on.failed({ engine, error });
			}
		}
		// One prepared that didn't lead here was never made: something refused it after this.
		while (this.changes.length > 0 && this.changes.at(-1).change.next !== prev) this.changes.pop();
		this.changes.push({ change, prepared });
	}
	commit() {
		if (this.isCommitting) return;
		this.isCommitting = true;
		try {
			while (this.changes.length > 0) {
				const { change, prepared } = this.changes.shift();
				for (const [engine, made] of prepared) {
					try {
						engine.commit(change, made);
					} catch (error) {
						this.on.failed({ engine, error });
					}
				}
			}
		} finally {
			this.isCommitting = false;
		}
		while (this.deferred.length > 0) this.deferred.shift()();
	}
	apply(source, change) {
		if (this.isCommitting) {
			this.deferred.push(() => this.apply(source, change));
			return;
		}
		this.source = source;
		try {
			this.host.change(change);
		} finally {
			this.source = null;
		}
	}
}

// What the engines keep, the shared over the local, and the level of what that has: "local"
// when a local engine had something, else "shared". stored is null when none had anything.
// An engine of the level "none" keeps nothing to start from, and isn't asked.
export const loadPlain = async (engines) => {
	let stored = null;
	let level = "shared";
	const at = (level) => engines.filter((engine) => engine.level === level);
	for (const engine of [...at("local"), ...at("shared")]) {
		const loaded = await engine.load();
		if (loaded === null) continue;
		if (engine.level === "local") level = "local";
		stored = stored === null ? loaded : overlay(stored, loaded);
	}
	return { stored, level };
};

// The root to start from: what the engines keep, made again in scope, or what make gives when
// they keep nothing. remake(stored, level) says how what is kept is made again, for whoever
// does more than hydrate it (extra/sync-versions' loadFitted).
export const loadRoot = async (
	engines,
	{ scope, make, remake = (stored) => hydrate(stored, scope) },
) => {
	const { stored, level } = await loadPlain(engines);
	return stored === null ? make() : remake(stored, level);
};

export class StorageEngine extends Engine {
	constructor(storage, key, level = "local") {
		super("storage", level);
		this.storage = storage;
		this.key = key;
		this.link = null;
	}
	load() {
		const text = this.storage.getItem(this.key);
		return text === null ? null : JSON.parse(text);
	}
	attach(link) {
		this.link = link;
	}
	prepare(change) {
		return JSON.stringify(this.link.plain.project(change.next));
	}
	commit(_change, text) {
		this.storage.setItem(this.key, text);
	}
	detach() {
		this.link = null;
	}
}
