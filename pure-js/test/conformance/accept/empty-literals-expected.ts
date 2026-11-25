// @signature {"params": ["draft TodoList"], "result": "unknown"}
// @run {"args": ["@draft-todo"]}
// An empty [] takes its type from what is expected of it: a field's, an annotation's (the
// list of a union), a parameter's and a return's, unknown included.
function (next) {
	next.items = [];
	next.tags = {};
	const picked: Item[] | null = [];
	const text = JSON.stringify({ none: [], nested: [[], {}], picked }) ?? "";
	return { text, list: [] };
}
