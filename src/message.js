// A name and named arguments. `expects` is what whoever made it says its args look like: null
// when nothing is said. This module has no types: it only keeps it, for whoever delivers the
// message to compare with what the receiver takes.
export class Message {
	constructor(name, args = {}, expects = null) {
		this.name = name;
		this.args = args;
		this.expects = expects;
	}
}

// What every event says, as the data an `EventArg` reads, when the target has nothing to say of
// it: so an arg reads the same field on any target, and null (or false) where it can't say.
export const EVENT_DEFAULTS = Object.freeze({
	type: null,
	key: null,
	ctrl: false,
	alt: false,
	shift: false,
	meta: false,
	value: null,
	checked: null,
	pointer: null,
	rect: null,
	drag: null,
});
// An event as data: what a target says of it, over the defaults. What it says is undefined is
// not said.
export const eventData = (data) => {
	const event = { ...EVENT_DEFAULTS };
	for (const [name, value] of Object.entries(data)) if (value !== undefined) event[name] = value;
	return event;
};

export class EventContext {
	constructor(event) {
		this.event = event;
	}
}

export class EventArg {
	constructor(name) {
		this.name = name;
	}
	resolve(context) {
		return context.event[this.name];
	}
}

const isAbstract = (v) => v !== null && typeof v === "object" && typeof v.resolve === "function";

export class AbstractMessage {
	constructor(name, args = {}, expects = null) {
		this.name = name;
		this.args = args;
		this.expects = expects;
	}
	takes(_event) {
		return true;
	}
	resolve(context) {
		const args = {};
		for (const [name, value] of Object.entries(this.args))
			args[name] = isAbstract(value) ? value.resolve(context) : value;
		return new Message(this.name, args, this.expects);
	}
}

export class Reaction {
	constructor(message, { key = null, held = [], prevent = false, stop = false } = {}) {
		this.message = message;
		this.key = key;
		this.held = held;
		this.prevent = prevent;
		this.stop = stop;
	}
	takes(event) {
		const keyMatches = this.key === null || event.key === this.key;
		return keyMatches && this.held.every((name) => event[name] === true);
	}
	resolve(context) {
		return this.message.resolve(context);
	}
}

export const reactionTo = (reactions, event) => {
	if (reactions === undefined || reactions === null) return null;
	const found = [reactions].flat().find((reaction) => reaction.takes(event)) ?? null;
	return found === null || found instanceof Reaction ? found : new Reaction(found);
};
