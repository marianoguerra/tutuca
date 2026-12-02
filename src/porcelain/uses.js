import { Ask } from "../ask.js";
import { AskUse, ComponentUse, MessageUse, ProvidedUse, Use } from "../extra/uses.js";
import { ask, shapeOf } from "./message.js";

// What a component needs from others, written short. Each says by name what it needs and the
// shape it expects it to have, and takes `{ optional: true }` when it may not be met.
// - `uses.message("Logged", { text: Schema.String })`: a message it sends to someone it may
//   not know.
// - `uses.ask("jar/Save", { args, success, error })`: an ask it asks.
// - `uses.component("Jar", { implements: JarLike })`: a component its scope has under a name.
// - `uses.provided("theme", Schema.Literals(["light", "dark"]))`: a value provided from above.
export const uses = {
	message: (name, shape = null, options = {}) => new MessageUse(name, shapeOf(shape), options),
	ask: (name, types = {}, options = {}) => new AskUse(ask(name, types), options),
	component: (name, options = {}) => new ComponentUse(name, options),
	provided: (name, type = null, options = {}) => new ProvidedUse(name, type, options),
};

// A use, from how it was written in a declaration: a use is itself, an `Ask` one that asks
// it, and what `messages` gave for a name one that sends it.
export const toUse = (said, key) => {
	if (said instanceof Use) return said;
	if (said instanceof Ask) return new AskUse(said);
	if (typeof said === "function" && "shape" in said) return new MessageUse(said.name, said.shape);
	throw new TypeError(`uses.${key} is a use, an ask or a message of messages`);
};
