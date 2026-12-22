// What the text of a function says of what it does: what can be told of a handler or a query
// without running it. A function that hides what it does isn't found.

// Calls whose results differ between runs, and what a handler's context has for each.
const WORLD_READS = [
	[/\bDate\.now\s*\(/, "Date.now()", "context.now()"],
	[/\bnew Date\s*\(\s*\)/, "new Date()", "new Date(context.now())"],
	[/\bperformance\.now\s*\(/, "performance.now()", "context.now()"],
	[/\bMath\.random\s*\(/, "Math.random()", "context.random()"],
	[/\bcrypto\.randomUUID\s*\(/, "crypto.randomUUID()", "context.uuid()"],
];
const ASSIGNS_TO_THIS = /\bthis\.[\w$]+(\[[^\]]*\])*\s*([-+*/%]|\?\?|\|\||&&)?=(?!=)/;

// A function's parameters and its body, from its text: null when its parameters have no
// parens (`x => ...`). The parameters are split where no bracket or string holds the comma,
// so one taken apart (`{ a, b }`) or with a default (`n = f(1, 2)`) is one.
const parametersOf = (run) => {
	const text = String(run);
	const open = text.indexOf("(");
	// `x => f(a, b, c)`: the parens are the body's.
	if (open === -1 || text.slice(0, open).includes("=>")) return null;
	const params = [""];
	let depth = 0;
	let quote = null;
	for (let i = open + 1; i < text.length; i += 1) {
		const char = text[i];
		if (quote !== null) {
			if (char === "\\") {
				params[params.length - 1] += char + (text[i + 1] ?? "");
				i += 1;
				continue;
			}
			if (char === quote) quote = null;
		} else if (char === '"' || char === "'" || char === "`") quote = char;
		else if ("([{".includes(char)) depth += 1;
		else if (")]}".includes(char)) {
			if (depth === 0) return { params, body: text.slice(i + 1) };
			depth -= 1;
		} else if (char === "," && depth === 0) {
			params.push("");
			continue;
		}
		params[params.length - 1] += char;
	}
	return null;
};

// What a function's third parameter is called: null when it has none, or when it isn't a
// name (it is taken apart where it is received).
const thirdParameterOf = (run) => {
	const third = parametersOf(run)?.params[2]?.split("=")[0].trim() ?? "";
	return /^[\w$]+$/.test(third) ? third : null;
};

// The calls in a function whose results differ between runs, each with what to call instead.
export const worldReadsIn = (run) => {
	const text = String(run);
	return WORLD_READS.filter(([pattern]) => pattern.test(text)).map(([, call, instead]) => ({
		call,
		instead,
	}));
};

// Whether a function assigns to a field of `this`.
export const assignsToThis = (run) => ASSIGNS_TO_THIS.test(String(run));

// What a function calls its context, when it does more with it than make components
// (`context.make`): null when it doesn't, or when its name can't be told.
export const contextUsedBy = (run) => {
	const context = thirdParameterOf(run);
	if (context === null) return null;
	const { body } = parametersOf(run);
	const other = new RegExp(`\\b${context.replaceAll("$", "\\$")}\\b(?!\\s*\\.\\s*make\\s*\\()`);
	return other.test(body) ? context : null;
};
