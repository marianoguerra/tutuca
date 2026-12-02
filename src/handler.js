import { isRecord, update } from "./record.js";

// What handles a message for a component. It runs a function on a draft of the component,
// with the args and the context: what the function changes is kept, and what it returns, when
// it returns something, takes the component's place: what is returned is a component, or it
// throws and nothing is changed. Nothing else is checked: the kinds that say what a handler
// may do are extras (extra/component).
export class MessageHandler {
	constructor(run) {
		this.run = run;
	}
	// What the function returned, when it is to take the component's place: nothing, or a
	// component. `(draft) => draft.count++` returns a number, which was never meant to.
	replacement(result) {
		if (result !== undefined && !isRecord(result))
			throw new TypeError(
				"A handler returns the component that takes this one's place, or nothing",
			);
		return result;
	}
	handle(root, path, args, context) {
		if (!path.isRoot)
			return update(root, (draftRoot) => {
				const result = this.replacement(this.run(path.getIn(draftRoot), args, context));
				if (result !== undefined) path.setIn(draftRoot, result);
			});
		// Held, so what takes the root's place is finished as any other change is.
		return update({ root }, (held) => {
			const result = this.replacement(this.run(held.root, args, context));
			if (result !== undefined) held.root = result;
		}).root;
	}
}
