#!/usr/bin/env node
// Builds a GPUI app for the shell, and runs it there:
//   node gpui/bin/app.js <build|run|dev|check> <entry.js> [arguments of the shell]
// build: the entry bundled as one module into gpui/dist/<name>/ (the name of the entry's
// folder), with the manifest the shell asks for. run: built, then shown in a window. dev: the
// same, built again and loaded again as its sources change. check: built, then loaded and
// rendered once with no window (`--print-spec` prints what it describes).
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { context } from "esbuild";
import { SHELL_VERSION, shellEnv, shellPath } from "./shell.js";

const COMMANDS = ["build", "run", "dev", "check"];
// What the shell gives a script: left as imports, as they are in no bundle.
const SHELL_MODULES = [
	"gpui",
	"gpui-kit",
	"gpui-base",
	"gpui-component",
	"gpui-fps",
	"gpui-shell",
	"net",
	"websocket",
	"process",
	"os",
	"fs/promises",
];
const dist = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");

// The bundle of an entry, and its manifest, in a folder the shell runs: the folder, and what
// builds it again (an esbuild context: `rebuild`, `watch`, `dispose`).
//   name: what the folder and the app are called, the name of the entry's folder unless given
//   define: names the bundle is built with the values of (esbuild's `define`)
//   capabilities: what the app asks the shell to let it do, as its manifest says them
//   window: the size its window opens at, { width, height }
export const buildApp = async (
	entry,
	{
		name = basename(dirname(resolve(entry))),
		define = {},
		capabilities = null,
		window = null,
	} = {},
) => {
	const outdir = join(dist, name);
	mkdirSync(outdir, { recursive: true });
	const manifest = {
		id: `dev.tutuca.${name.replace(/[^a-zA-Z0-9]+/g, "-")}`,
		name,
		version: "0.0.1",
		"shell-version": SHELL_VERSION,
		entry: "main.js",
		...(window === null ? {} : { window }),
		...(capabilities === null ? {} : { capabilities }),
	};
	writeFileSync(join(outdir, "gpui-shell.json"), `${JSON.stringify(manifest, null, "\t")}\n`);
	const builder = await context({
		entryPoints: [entry],
		bundle: true,
		format: "esm",
		platform: "neutral",
		mainFields: ["module", "main"],
		external: SHELL_MODULES,
		define,
		outfile: join(outdir, "main.js"),
		logLevel: "warning",
	});
	await builder.rebuild();
	return { outdir, builder };
};

// An app in the shell, from Node: its entry built, and the shell run on it until it leaves.
// What the shell left with.
//   argv: a command first when there is one (run, when none: COMMANDS), then the shell's own
//   onShell: called with the shell's process once it runs
export const runGpui = async ({
	entry,
	argv = process.argv.slice(2),
	onShell = null,
	...options
}) => {
	const [command, shellArgs] = COMMANDS.includes(argv[0])
		? [argv[0], argv.slice(1)]
		: ["run", argv];
	const { outdir, builder } = await buildApp(entry, options);
	if (command === "build") {
		await builder.dispose();
		console.log(outdir);
		return 0;
	}
	if (command === "dev") await builder.watch();
	else await builder.dispose();
	const args = command === "dev" ? ["run", "-d", outdir, "--watch"] : [command, "-d", outdir];
	const shell = spawn(await shellPath(), [...args, ...shellArgs], {
		stdio: "inherit",
		env: shellEnv(),
	});
	const stop = () => shell.kill();
	for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, stop);
	onShell?.(shell);
	const status = await new Promise((done) => shell.on("exit", (code) => done(code ?? 1)));
	for (const signal of ["SIGINT", "SIGTERM"]) process.off(signal, stop);
	if (command === "dev") await builder.dispose();
	return status;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [command, entry, ...shellArgs] = process.argv.slice(2);
	if (!COMMANDS.includes(command) || entry === undefined) {
		console.error("node gpui/bin/app.js <build|run|dev|check> <entry.js> [arguments of the shell]");
		process.exit(2);
	}
	process.exitCode = await runGpui({ entry, argv: [command, ...shellArgs] });
}
