// An ask is a name. It may say what it is asked with and what comes of it: the type of its
// args, of what an answer that came out ok gives (`success`), and of what one that came out
// in error gives (`error`). A type left null isn't said. This module has no types: it only
// keeps them, for whoever checks what is asked and answered.
export class Ask {
	constructor(name, { args = null, success = null, error = null } = {}) {
		this.name = name;
		this.args = args;
		this.success = success;
		this.error = error;
	}
	toString() {
		return this.name;
	}
}

// What came of an ask, for the component that asked: the name of the ask, how it came out
// ("ok", "error", "timeout", "unhandled") and the value that came with it.
export class Answer {
	constructor(askName, outcome, value) {
		this.askName = askName;
		this.outcome = outcome;
		this.value = value;
	}
}

// What a component does with the answers to an ask: a handler for each outcome it handles.
export class AnswerHandler {
	constructor(ask, handlers = {}) {
		if (!(ask instanceof Ask)) throw new TypeError("An AnswerHandler is for an Ask");
		this.ask = ask;
		this.handlers = handlers;
	}
}
