// @expect recursive-argument
function first(s: string): string {
	const c = s[0];
	if (c === undefined) return s;
	return first(c);
}
export const N = { start: 1 };
