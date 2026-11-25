// @run {"entry": "Trees.summary", "args": [{"label": "a", "children": [{"label": "b", "children": []}, {"label": "c", "children": [{"label": "d", "children": []}]}]}]}
export type Tree = { label: string; children: Tree[] };
export type List = { value: number; next: List | null };

// On a callback's element of a list in the parameter.
function depth(t: Readonly<Tree>): number {
	return 1 + Math.max(0, ...t.children.map((c) => depth(c)));
}
// On a loop's element of a const that is part of it, the other parameters as they like.
function labels(t: Readonly<Tree>, prefix: string): string[] {
	const kids = t.children;
	const out = [prefix + t.label];
	for (const k of kids) out.push(...labels(k, `${prefix}-`));
	return out;
}
// On a field, narrowed.
function sum(l: Readonly<List | null>): number {
	if (l === null) return 0;
	return l.value + sum(l.next);
}
// Making a value of a recursive type: a list from the tree's labels.
function chain(t: Readonly<Tree>, rest: Readonly<List | null>): List {
	const first = t.children[0];
	const next = first === undefined ? rest : chain(first, rest);
	return { value: t.label.length, next };
}

export const Trees = {
	summary(t: Readonly<Tree>): { depth: number; labels: string[]; sum: number } {
		return { depth: depth(t), labels: labels(t, ""), sum: sum(chain(t, null)) };
	},
};
