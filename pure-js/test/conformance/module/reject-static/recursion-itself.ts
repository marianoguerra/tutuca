// @expect recursive-argument
export type Tree = { label: string; children: Tree[] };
function size(t: Readonly<Tree>): number {
	const same = t;
	return size(same);
}
export const N = { start: 1 };
