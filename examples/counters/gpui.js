// The list of counters in a GPUI window: node examples/counters/gpui.js, once gpui/ has its
// dependencies (cd gpui && npm install; the shell is downloaded the first time). It bundles
// ./gpui-app.js and runs gpui-shell on it. With `check --print-spec` it is rendered once with
// no window; with `dev` it is loaded again as its sources change.
import { fileURLToPath } from "node:url";
import { runGpui } from "../../gpui/bin/app.js";

process.exitCode = await runGpui({
	entry: fileURLToPath(new URL("./gpui-app.js", import.meta.url)),
	name: "counters",
	window: { width: 420, height: 520 },
});
