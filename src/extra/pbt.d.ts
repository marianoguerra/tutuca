// Properties of components, tried on many values: the values, the instances and the messages
// are made from what the components say they take, with fast-check given, and run on a Driver.
import type { ComponentScope, AnyComponentSpec as ComponentSpec } from "../component.js";
import { Message } from "../message.js";
import { Path } from "../path.js";
import type { Type } from "../schema.js";
import { Driver, type DriverOptions } from "./driver.js";
// What of fast-check is used: its arbitraries, and property.
export interface Arbitrary<T> {
	filter(predicate: (value: T) => boolean): Arbitrary<T>;
	map<U>(make: (value: T) => U): Arbitrary<U>;
	chain<U>(make: (value: T) => Arbitrary<U>): Arbitrary<U>;
}
export type FastCheck = {
	// biome-ignore lint/suspicious/noExplicitAny: fast-check is given, with its own types.
	[name: string]: (...args: any[]) => any;
};
export declare const componentPaths: (root: unknown) => [Path, object][];
// A message to the nth component of a spec in the root as it is then.
export declare class MessageCommand {
	spec: ComponentSpec;
	name: string;
	n: number;
	args: Record<string, unknown>;
	constructor(spec: ComponentSpec, name: string, n: number, args: Record<string, unknown>);
	sendIn(root: unknown): { path: Path; message: Message } | null;
	run(driver: Driver): boolean;
	toString(): string;
}
export declare class PropertyBroken extends Error {
	command: MessageCommand | null; // null: it was so before any command.
	problems: unknown[];
	constructor(command: MessageCommand | null, problems: unknown[]);
}
export interface ArbitrariesOptions {
	fc: FastCheck;
	scope: ComponentScope;
	maxDepth?: number;
	maxLength?: number;
	textLength?: number;
	numberRange?: number;
	messageArgs?: Record<string, Record<string, Arbitrary<Record<string, unknown>>>>;
}
export interface CommandOptions {
	specs?: ComponentSpec[];
	maxCommands?: number;
}
export declare class Arbitraries {
	fc: FastCheck;
	scope: ComponentScope;
	maxDepth: number;
	maxLength: number;
	textLength: number;
	numberRange: number;
	messageArgs: Record<string, Record<string, Arbitrary<Record<string, unknown>>>>;
	instances: Map<ComponentSpec, Map<number, Arbitrary<object>>>;
	constructor(options: ArbitrariesOptions);
	get specs(): ComponentSpec[];
	specNamed(name: string): ComponentSpec;
	// How long an array, a record or a text of type may be.
	lengths(type: Type, most: number, depth: number): { min: number; max: number };
	value(type: Type, depth?: number): Arbitrary<unknown>;
	unfiltered(type: Type, depth: number): Arbitrary<unknown>;
	instance(spec: ComponentSpec, depth?: number): Arbitrary<object>;
	// The messages of spec that can be made, as [name, arbitrary of args].
	messages(spec: ComponentSpec): [string, Arbitrary<Record<string, unknown>>][];
	command(specs?: ComponentSpec[]): Arbitrary<MessageCommand>;
	commands(options?: CommandOptions): Arbitrary<MessageCommand[]>;
	// Runs the commands on a Driver of root, and gives it back.
	run(root: unknown, commands: readonly MessageCommand[], driverOptions?: DriverOptions): Driver;
	neverBreaks(roots: Arbitrary<unknown>, options?: CommandOptions): unknown;
	// The property that the same messages to the same root make the same root, every time.
	isDeterministic(roots: Arbitrary<unknown>, options?: CommandOptions): unknown;
}
