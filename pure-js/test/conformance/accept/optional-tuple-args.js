// @handler TodoList [string, number?]
// @run {"this": "@todo", "args": ["@draft-todo", ["milk"], "@ctx"]}
// A message's arguments may leave off its optional trailing ones: times is undefined here.
function (next, [title, times]) {
	const n = times ?? 1;
	next.count = this.count + n;
	next.items.push({ title, done: false });
}
