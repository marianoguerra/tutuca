// @run {"entry": "Loop.run", "args": []}
// A value can be made to hold itself: walking it calls itself until the recursion limit ends
// the run, as terminated.
export type Node = { next: Node | null };
function length(n: Readonly<Node>): number {
	return n.next === null ? 1 : 1 + length(n.next);
}
export const Loop = {
	run(): number {
		const n: Node = { next: null };
		n.next = n;
		return length(n);
	},
};
