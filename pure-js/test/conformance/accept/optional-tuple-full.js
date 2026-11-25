// @handler TodoList [string, number?]
// @run {"this": "@todo", "args": ["@draft-todo", ["milk", 3], "@ctx"]}
function (next, [title, times]) {
	next.count = this.count + (times ?? 1);
	next.items.push({ title, done: times === undefined });
}
