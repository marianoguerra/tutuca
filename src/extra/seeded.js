// What a host is given to read the world with, the same every time it is made: a clock that
// moves only when it is told to, ids that count up, and numbers that follow from a seed. A
// test gives it to a host, so that what its handlers read with `context.now()`,
// `context.uuid()` and `context.random()` is what it was the last time it ran.
export class Seeded {
	constructor({ seed = 1, start = 0 } = {}) {
		this.time = start;
		this.ids = 0;
		this.state = seed >>> 0;
	}
	// What a `Host` takes of it: `new Host(root, { ...seeded.given })`.
	get given() {
		return { now: () => this.now(), uuid: () => this.uuid(), random: () => this.random() };
	}
	now() {
		return this.time;
	}
	advance(milliseconds) {
		this.time += milliseconds;
		return this.time;
	}
	// Shaped as a uuid is, and told from the next by its last digits.
	uuid() {
		this.ids += 1;
		return `00000000-0000-4000-8000-${String(this.ids).padStart(12, "0")}`;
	}
	// From 0 up to 1, never 1 (mulberry32).
	random() {
		this.state = (this.state + 0x6d2b79f5) >>> 0;
		let mixed = this.state;
		mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
		mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
		return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
	}
}
