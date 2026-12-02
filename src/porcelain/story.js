import {
	Answers,
	Applies,
	Asks,
	Book,
	Elapses,
	Fires,
	Holds,
	Inside,
	Receives,
	Sends,
	Shows,
	ShowsNo,
	Story,
} from "../extra/story.js";
import { Message } from "../message.js";
import { Path } from "../path.js";
import {
	ByAttr,
	ByLabel,
	ByPlaceholder,
	ByRole,
	ByTag,
	ByText,
	Nth,
	Within,
} from "../util/find.js";

// A story and a book, written short.
export const story = (title, said) => new Story(title, said);
export const book = (title, said = {}) => new Book(title, said);

// What is found.
export const byRole = (role, name = null) => new ByRole(role, { name });
export const byLabel = (text) => new ByLabel(text);
export const byText = (text) => new ByText(text);
export const byPlaceholder = (text) => new ByPlaceholder(text);
export const byAttr = (name, value = null) => new ByAttr(name, value);
export const byTag = (tag) => new ByTag(tag);
export const within = (outer, inner) => new Within(outer, inner);
export const nth = (locator, index) => new Nth(locator, index);

// What is done. A message is said by its name and args, or given.
const toMessage = (named, args) => (typeof named === "string" ? new Message(named, args) : named);
// A message that is given takes the path as what follows it: `sends(Msg.inc(), at)`.
export const sends = (named, ...rest) =>
	typeof named === "string"
		? new Sends(new Message(named, rest[0] ?? {}), rest[1] ?? new Path())
		: new Sends(named, rest[0] ?? new Path());
export const applies = (path, messageName, args = {}) => new Applies(path, messageName, args);
export const fires = (locator, type, event = {}) => new Fires(locator, type, event);
export const clicks = (locator) => new Fires(locator, "click");
// What a user typing does: the value changes, and an input event says so.
export const types = (locator, text) => new Fires(locator, "input", { value: text });
// A key, with what the element holds when the reaction reads it:
// `presses(box, "Enter", { value })`.
export const presses = (locator, key, event = {}) =>
	new Fires(locator, "keydown", { key, ...event });
export const checks = (locator, checked = true) => new Fires(locator, "change", { checked });
export const elapses = (milliseconds) => new Elapses(milliseconds);
// The answer to an ask: `answers(now).ok("12:00")`, `.error(new Error("No"))`, `.unhandled()`.
export const answers = (ask) => ({
	ok: (value) => new Answers(ask, "ok", value),
	error: (error) => new Answers(ask, "error", error),
	unhandled: () => new Answers(ask, "unhandled"),
});
export const inside = (locator, ...acts) => new Inside(locator, acts.flat());

// What is expected.
export const shows = (locator, expected = {}) => new Shows(locator, expected);
export const showsNo = (locator) => new ShowsNo(locator);
export const holds = (label, check) => new Holds(label, check);
export const receives = (named, args = {}) => new Receives(toMessage(named, args));
export const asks = (ask, args = null) => new Asks(ask, args);
