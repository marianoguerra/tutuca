// @signature {"params": ["unknown", "string"], "result": "unknown"}
// @run {"args": [[1, [2, null], {"a": 1}], "a,b,,c"]}
// Math.sqrt (IEEE 754's correctly rounded square root), Number.NaN, Object.is (SameValue),
// String of any value, as JavaScript converts it, and padStart and padEnd.
(v, s) => ({
	roots: [Math.sqrt(2), Math.sqrt(16), Math.sqrt(1e-300), Number.isNaN(Math.sqrt(-1))],
	nan: [Number.isNaN(Number.NaN), Number.NaN === Number.NaN],
	same: [Object.is(Number.NaN, Number.NaN), Object.is(0, -0), Object.is(v, v), Object.is(s, "x")],
	text: [String(v), String(null), String(undefined), String({ a: 1 }), String([[], [1, [2]]]), String(-0)],
	parts: [s.split(","), s.split(""), s.split("b,")],
	padded: [s.padStart(10, "*"), s.padEnd(9), "7".padStart(3, "0"), s.padStart(2), "ab".padEnd(7, "xyz"), "x".padStart(4, "")],
})
