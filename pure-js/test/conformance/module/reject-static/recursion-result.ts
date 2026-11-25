// @expect recursive-result
export type Tree = { label: string; children: Tree[] };
function size(t: Readonly<Tree>) {
	return t.children.length + t.children.map((c) => size(c)).length;
}
export const N = { start: 1 };
