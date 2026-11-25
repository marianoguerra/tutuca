// @signature {"params": ["[string, number?]"], "result": "number"}
// @expect param-type
function (t: [string, number]): number {
	return t[1];
}
