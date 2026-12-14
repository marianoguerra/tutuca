#!/usr/bin/env node
// The checks in the real shell: each of native/*-check.js is built and run in a window of its
// own, where it drives itself and says what it finds; this reads it, and closes the window
// when the check is done. It needs a display. node gpui/bin/native.js [check.js ...]
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { buildApp } from "./app.js";
import { shellEnv, shellPath } from "./shell.js";

const here = join(dirname(fileURLToPath(import.meta.url)), "..", "native");
const given = process.argv.slice(2);
const names = given.length > 0 ? given : ["counters-check.js", "form-check.js"];
const TIMEOUT = 30_000;

// Runs one check: how many of its checks failed (one, when it never said it was done).
const runCheck = async (name) => {
	const { outdir, builder } = await buildApp(join(here, name), { name: name.replace(/\.js$/, "") });
	await builder.dispose();
	const shell = spawn(await shellPath(), ["run", "-d", outdir], { env: shellEnv() });
	return new Promise((resolve) => {
		let text = "";
		let failed = null;
		const timer = setTimeout(() => shell.kill(), TIMEOUT);
		const read = (chunk) => {
			text += chunk;
			const lines = text.split("\n");
			text = lines.pop();
			for (const line of lines) {
				const said = /CHECK (.*)$/.exec(line)?.[1];
				if (said === undefined) {
					if (/\bERROR\b/.test(line)) console.log(line);
					continue;
				}
				const done = /^DONE (\d+)$/.exec(said);
				if (done === null) console.log(said);
				else {
					failed = Number(done[1]);
					shell.kill();
				}
			}
		};
		shell.stdout.on("data", read);
		shell.stderr.on("data", read);
		shell.on("exit", () => {
			clearTimeout(timer);
			if (failed === null) console.log("FAILED it never said it was done");
			resolve(failed ?? 1);
		});
	});
};

let failed = 0;
for (const name of names) {
	console.log(`# ${name}`);
	if ((await runCheck(name)) > 0) failed++;
}
console.log(
	failed === 0 ? `# all ${names.length} passed` : `# ${failed} of ${names.length} failed`,
);
process.exitCode = failed === 0 ? 0 : 1;
