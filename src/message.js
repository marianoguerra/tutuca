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
