// The ops that turn one tree into another, walking only what the two don't share.
import { infoOf, isRecord } from "../record.js";
import { DeleteOp, InsertOp, isObject, RemoveOp, SetOp, TextOp, textSplice } from "./sync-ops.js";

// Past this many cells the middle of a list is replaced, not matched item by item.
const MAX_LCS_CELLS = 1_000_000;

// What says which component it is: its ref. Undefined for what isn't one.
const refOf = (value) => {
	if (!isRecord(value)) return Object.hasOwn(value, "$") ? value.$ : undefined;
	const { spec, scope } = infoOf(value);
	return scope?.refFor?.(spec) ?? null;
};
const keysOf = (value, plain) =>
	isRecord(value)
		? plain.fieldsOf(infoOf(value).spec)
		: Object.keys(value).filter((key) => key !== "$");

// Two trees of plain data share no objects: what says an item of a list is the same in both is
// all it holds, as text.
const said = (item) => JSON.stringify(item);

// How one list becomes another, as runs: ["keep"], or ["change", removed, inserted].
const editRuns = (prev, next) => {
	let head = 0;
	while (head < prev.length && head < next.length && prev[head] === next[head]) head++;
	let tail = 0;
	const sameFromEnd = (n) => prev[prev.length - 1 - n] === next[next.length - 1 - n];
	while (tail < prev.length - head && tail < next.length - head && sameFromEnd(tail)) tail++;
	const a = prev.slice(head, prev.length - tail);
	const b = next.slice(head, next.length - tail);
	const runs = [];
	const keep = (n) => {
		for (let i = 0; i < n; i++) runs.push(["keep"]);
	};
	const change = (removed, inserted) => {
		if (removed > 0 || inserted > 0) runs.push(["change", removed, inserted]);
	};
	keep(head);
	if (a.length * b.length > MAX_LCS_CELLS || a.length === 0 || b.length === 0) {
		change(a.length, b.length);
	} else {
		// lcs[i][j]: how long the longest common subsequence of a[i..] and b[j..] is.
		const lcs = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
		for (let i = a.length - 1; i >= 0; i--)
			for (let j = b.length - 1; j >= 0; j--)
				lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
		let i = 0;
		let j = 0;
		let removed = 0;
		let inserted = 0;
		while (i < a.length || j < b.length) {
			if (i < a.length && j < b.length && a[i] === b[j]) {
				change(removed, inserted);
				removed = inserted = 0;
				keep(1);
				i++;
				j++;
			} else if (j < b.length && (i === a.length || lcs[i][j + 1] >= lcs[i + 1][j])) {
				inserted++;
				j++;
			} else {
				removed++;
				i++;
			}
		}
		change(removed, inserted);
	}
	keep(tail);
	return runs;
};

export const diff = (prev, next, plain, toPlain = (value, path) => plain.project(value, path)) => {
	const ops = [];
	const isPlain = !isRecord(prev);
	const itemsOf = (list) => (isPlain ? list.map(said) : list);
	const set = (path, value) => ops.push(new SetOp(path, toPlain(value, path)));
	const walk = (a, b, path) => {
		if (a === b) return;
		if (typeof a === "string" && typeof b === "string") {
			const { index, remove, insert } = textSplice(a, b);
			// Nothing of the old text is left: a new value, not an edit of the old one.
			// One where there was no text yet is an edit: two made at once both land.
			if (a.length > 0 && remove === a.length) set(path, b);
			else ops.push(new TextOp(path, index, remove, insert));
			return;
		}
		if (Array.isArray(a) && Array.isArray(b)) {
			walkList(a, b, path);
			return;
		}
		const ref = isObject(a) && isObject(b) && refOf(a) === refOf(b) ? refOf(b) : null;
		if (!isObject(a) || !isObject(b) || ref === null) {
			set(path, b);
			return;
		}
		const keys = keysOf(b, plain);
		if (ref === undefined)
			for (const key of keysOf(a, plain))
				if (!Object.hasOwn(b, key)) ops.push(new DeleteOp([...path, key]));
		for (const key of keys) {
			if (Object.hasOwn(a, key)) walk(a[key], b[key], [...path, key]);
			else set([...path, key], b[key]);
		}
	};
	const walkList = (a, b, path) => {
		let i = 0; // The index in a, as the ops so far left it.
		let ai = 0;
		let bi = 0;
		for (const [kind, removed, inserted] of editRuns(itemsOf(a), itemsOf(b))) {
			if (kind === "keep") {
				i++;
				ai++;
				bi++;
				continue;
			}
			// Items that took each other's place change where they are: their own edits stay small.
			const paired = Math.min(removed, inserted);
			for (let k = 0; k < paired; k++) walk(a[ai++], b[bi++], [...path, i++]);
			if (removed > paired) {
				ops.push(new RemoveOp(path, i, removed - paired));
				ai += removed - paired;
			}
			if (inserted > paired) {
				const at = i;
				const added = b.slice(bi, bi + inserted - paired);
				const values = added.map((value, k) => toPlain(value, [...path, at + k]));
				ops.push(new InsertOp(path, at, values));
				i += inserted - paired;
				bi += inserted - paired;
			}
		}
	};
	walk(prev, next, []);
	return ops;
};
