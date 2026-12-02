import type { HostHandlers } from "../host.js";
import type { Message } from "../message.js";
import { Path } from "../path.js";
import type { Target } from "../target.js";
import type { Asked as AskedText, Locator } from "../util/find.js";
import { type Asked, Driver, type Fired } from "./driver.js";

// biome-ignore lint/suspicious/noExplicitAny: said by whoever writes the story, not here
type Given = any;
export declare class Act {
	run(_driver: Driver): void;
	// The same act, with what it finds looked for inside what a locator finds.
	inside(_locator: Locator): Act;
}
export declare class Sends extends Act {
	message: Message;
	path: Path;
	constructor(message: Message, path?: Path);
	run(driver: Driver): void;
	toString(): string;
}
export declare class Applies extends Act {
	path: Path;
	messageName: string;
	args: Record<string, unknown>;
	constructor(path: Path, messageName: string, args?: Record<string, unknown>);
	run(driver: Driver): void;
	toString(): string;
}
export declare class Fires extends Act {
	locator: Locator;
	type: string;
	event: Fired;
	constructor(locator: Locator, type: string, event?: Fired);
	run(driver: Driver): void;
	inside(locator: Locator): Fires;
	toString(): string;
}
export declare class Answers extends Act {
	ask: Asked;
	outcome: string;
	value: unknown;
	constructor(ask: Asked, outcome?: string, value?: unknown);
	run(driver: Driver): void;
	toString(): string;
}
export declare class Elapses extends Act {
	milliseconds: number;
	constructor(milliseconds: number);
	run(driver: Driver): void;
	toString(): string;
}
export declare class Inside extends Act {
	locator: Locator;
	acts: readonly Act[];
	constructor(locator: Locator, acts: readonly Act[]);
	run(driver: Driver): void;
	inside(locator: Locator): Inside;
	toString(): string;
}
// What is expected of something shown.
export interface Shown {
	text?: AskedText | null;
	value?: unknown;
	attrs?: Record<string, unknown>;
	count?: number | null;
}
// Expected: something is shown.
export declare class Shows extends Act {
	locator: Locator;
	text: AskedText | null;
	value: unknown;
	attrs: Record<string, unknown>;
	count: number | null;
	constructor(locator: Locator, { text, value, attrs, count }?: Shown);
	run(driver: Driver): void;
	inside(locator: Locator): Shows;
	toString(): string;
}
export declare class ShowsNo extends Act {
	locator: Locator;
	constructor(locator: Locator);
	run(driver: Driver): void;
	inside(locator: Locator): ShowsNo;
	toString(): string;
}
export declare class Holds<R = Given> extends Act {
	label: string;
	check: (root: R, driver: Driver<R>) => boolean;
	constructor(label: string, check: (root: R, driver: Driver<R>) => boolean);
	run(driver: Driver): void;
	toString(): string;
}
// Expected: a message reached the host.
export declare class Receives extends Act {
	message: Message;
	constructor(message: Message);
	run(driver: Driver): void;
	toString(): string;
}
// Expected: an ask waits for its answer.
export declare class Asks extends Act {
	ask: Asked;
	args: unknown;
	constructor(ask: Asked, args?: unknown);
	run(driver: Driver): void;
	toString(): string;
}
export type ActOutcome = "ok" | "failed" | "skipped";
// What became of an act of a story. `act` is null for what was wrong before any act ran.
export declare class ActResult {
	act: Act | null;
	number: number;
	outcome: ActOutcome;
	why: string;
	constructor(act: Act | null, number: number, outcome: ActOutcome, why?: string);
	toString(): string;
}
export declare class StoryRun {
	story: Story;
	driver: Driver;
	results: ActResult[];
	constructor(story: Story, driver: Driver, results: ActResult[]);
	get failure(): ActResult | null;
	get ok(): boolean;
	toString(): string;
}
// What a story or a book says of how it is run.
export interface Staged {
	// What shows it, with its views: made anew for each run.
	target?: (() => Target) | null;
	// The asks its driver holds.
	hold?: readonly Asked[] | null;
	// The host's handlers.
	on?: HostHandlers | null;
}
export interface StorySaid<V = Record<string, unknown>> extends Staged {
	make: (values: V) => unknown;
	acts?: readonly Act[];
	values?: V;
}
// What a run may say: other values, another target.
export interface RunOptions {
	values?: Record<string, unknown>;
	target?: (() => Target) | null;
}
// Where something starts and what is done to it, as data.
export declare class Story<V = Record<string, unknown>> {
	title: string;
	make: (values: V) => unknown;
	acts: readonly Act[];
	values: V;
	target: (() => Target) | null;
	hold: readonly Asked[] | null;
	on: HostHandlers | null;
	book: Book | null;
	constructor(title: string, { make, acts, values, target, hold, on }: StorySaid<V>);
	get fullTitle(): string;
	start({ values, target }?: RunOptions): Driver;
	run(options?: RunOptions): StoryRun;
	check(options?: RunOptions): StoryRun;
}
// Stories about the same thing, and what they share.
export declare class Book {
	title: string;
	target: (() => Target) | null;
	hold: readonly Asked[];
	on: HostHandlers;
	stories: readonly Story<Given>[];
	constructor(
		title: string,
		{ stories, target, hold, on }?: Staged & { stories?: readonly Story<Given>[] },
	);
	check(options?: RunOptions): StoryRun[];
}
