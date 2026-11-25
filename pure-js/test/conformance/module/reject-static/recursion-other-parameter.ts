// @expect recursive-argument
export type Tree = { label: string; children: Tree[] };
function zip(a: Readonly<Tree>, b: Readonly<Tree>): number {
	return b.children.length === 0 ? 0 : zip(b.children[0] ?? b, a);
}
export const N = { start: 1 };
