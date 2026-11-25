// @signature {"params": ["string"], "result": "unknown"}
// @run {"args": ["\ude00"]}
// Strings are UTF-16: a string constant may hold a surrogate on its own, as JavaScript's do.
(low) => {
	const high = "\ud83d";
	const alone = ["\ud800", "\udfff", `a\udfff${1}`];
	return {
		alone,
		lengths: alone.map((s) => s.length),
		pair: high + low === "\ud83d\ude00",
		json: JSON.stringify(["\udfff", high + low]) ?? "",
		order: "\udfff" < "a",
	};
}
