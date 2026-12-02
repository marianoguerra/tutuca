// What a host is given to read the world with, the same every time it is made.
export declare class Seeded {
	time: number;
	ids: number;
	state: number;
	constructor({ seed, start }?: { seed?: number; start?: number });
	get given(): { now: () => number; uuid: () => string; random: () => number };
	now(): number;
	advance(milliseconds: number): number;
	uuid(): string;
	random(): number;
}
