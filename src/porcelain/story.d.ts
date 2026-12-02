import type { Asked, Driver, Fired } from "../extra/driver.js";
import {
	type Act,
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
	type Shown,
	Shows,
	ShowsNo,
	type Staged,
	Story,
	type StorySaid,
} from "../extra/story.js";
import type { Message } from "../message.js";
import { Path } from "../path.js";
import {
	type Asked as AskedText,
	ByAttr,
	ByLabel,
	ByPlaceholder,
	ByRole,
	ByTag,
	ByText,
	type Locator,
	Nth,
	Within,
} from "../util/find.js";

// biome-ignore lint/suspicious/noExplicitAny: said by whoever writes the story, not here
type Given = any;
export declare const story: <V = Record<string, unknown>>(
	title: string,
	said: StorySaid<V>,
) => Story<V>;
export declare const book: (
	title: string,
	said?: Staged & { stories?: readonly Story<Given>[] },
) => Book;
export declare const byRole: (role: string, name?: AskedText | null) => ByRole;
export declare const byLabel: (text: AskedText) => ByLabel;
export declare const byText: (text: AskedText) => ByText;
export declare const byPlaceholder: (text: AskedText) => ByPlaceholder;
export declare const byAttr: (name: string, value?: AskedText | null) => ByAttr;
export declare const byTag: (tag: string) => ByTag;
export declare const within: (outer: Locator, inner: Locator) => Within;
export declare const nth: (locator: Locator, index: number) => Nth;
// A message said by its name and args, or given, and the path of the component it is sent to.
export declare const sends: {
	(name: string, args?: Record<string, unknown>, path?: Path): Sends;
	(message: Message, path?: Path): Sends;
};
export declare const applies: (
	path: Path,
	messageName: string,
	args?: Record<string, unknown>,
) => Applies;
export declare const fires: (locator: Locator, type: string, event?: Fired) => Fires;
export declare const clicks: (locator: Locator) => Fires;
export declare const types: (locator: Locator, text: string) => Fires;
// A key, with what the element holds when the reaction reads it.
export declare const presses: (locator: Locator, key: string, event?: Fired) => Fires;
export declare const checks: (locator: Locator, checked?: boolean) => Fires;
export declare const elapses: (milliseconds: number) => Elapses;
// The answer to an ask: `answers(now).ok("12:00")`.
export declare const answers: (ask: Asked) => {
	ok: (value?: unknown) => Answers;
	error: (error: unknown) => Answers;
	unhandled: () => Answers;
};
export declare const inside: (locator: Locator, ...acts: (Act | readonly Act[])[]) => Inside;
export declare const shows: (locator: Locator, expected?: Shown) => Shows;
export declare const showsNo: (locator: Locator) => ShowsNo;
export declare const holds: <R = Given>(
	label: string,
	check: (root: R, driver: Driver<R>) => boolean,
) => Holds<R>;
export declare const receives: (
	named: string | Message,
	args?: Record<string, unknown>,
) => Receives;
export declare const asks: (ask: Asked, args?: unknown) => Asks;
