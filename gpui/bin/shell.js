#!/usr/bin/env node
// Runs gpui-shell, the runtime a GPUI app runs in: node gpui/bin/shell.js <its arguments>.
// The one of $GPUI_SHELL when it names one; else the release of SHELL_VERSION, downloaded once
// into gpui/.shell/ (gitignored) and checked against the checksum published beside it.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

export const SHELL_VERSION = "1.0.0";
const RELEASES = "https://github.com/longbridge/gpui-kit/releases/download";
// The releases there are, by Node's platform and arch.
const TRIPLES = {
	"linux x64": "x86_64-unknown-linux-gnu",
	"darwin arm64": "aarch64-apple-darwin",
	"darwin x64": "x86_64-apple-darwin",
};
const home = join(dirname(fileURLToPath(import.meta.url)), "..", ".shell");

const download = async (url) => {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`${url}: ${response.status} ${response.statusText}`);
	return Buffer.from(await response.arrayBuffer());
};

// The path of the shell's executable, downloading it when it isn't here yet.
export const shellPath = async () => {
	if (process.env.GPUI_SHELL) return process.env.GPUI_SHELL;
	const dir = join(home, SHELL_VERSION);
	const binary = join(dir, "gpui-shell");
	if (existsSync(binary)) return binary;
	const triple = TRIPLES[`${process.platform} ${process.arch}`];
	if (triple === undefined)
		throw new Error(
			`gpui-shell has no release for ${process.platform} ${process.arch}: install it (cargo install gpui-shell --version ${SHELL_VERSION} --locked) and name it in GPUI_SHELL`,
		);
	const name = `gpui-shell-${triple}.tar.gz`;
	const url = `${RELEASES}/v${SHELL_VERSION}/${name}`;
	console.error(`Downloading gpui-shell ${SHELL_VERSION} (${triple})`);
	const [archive, checksum] = await Promise.all([download(url), download(`${url}.sha256`)]);
	const expected = checksum.toString().trim().split(/\s+/)[0];
	const actual = createHash("sha256").update(archive).digest("hex");
	if (actual !== expected)
		throw new Error(`${name} is not what was published: sha256 ${actual}, expected ${expected}`);
	mkdirSync(dir, { recursive: true });
	const file = join(dir, name);
	writeFileSync(file, archive);
	const untar = spawnSync("tar", ["-xzf", file, "--strip-components=1", "-C", dir]);
	rmSync(file);
	if (untar.status !== 0) throw new Error(`tar can't unpack ${name}: ${untar.stderr}`);
	return binary;
};

// What the shell is run with: its own home in gpui/.shell/, so it writes nothing in ~.
export const shellEnv = () => ({
	...process.env,
	GPUI_SHELL_HOME: process.env.GPUI_SHELL_HOME ?? join(home, "home"),
});

// Its declarations (gpui-kit.d.ts, written by `gpui-shell types`), when they are there.
export const readTypes = (appDir) => {
	const file = join(appDir, "gpui-kit.d.ts");
	return existsSync(file) ? readFileSync(file, "utf8") : null;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const run = spawnSync(await shellPath(), process.argv.slice(2), {
		stdio: "inherit",
		env: shellEnv(),
	});
	process.exitCode = run.status ?? 1;
}
