// The checks of the examples on real widgets, with no screen: each on a Broadway display of its
// own (gtk4-broadwayd, of libgtk-4-bin), started for it and stopped after. What a CI with GTK
// runs. node bin/native.js [check.js ...]
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..", "native");
const checks = process.argv.slice(2);
const names = checks.length > 0 ? checks : ["counters-check.js", "kanban-check.js"];
const display = `:${40 + (process.pid % 50)}`;
const socket = join(
	process.env.XDG_RUNTIME_DIR ?? "/tmp",
	`broadway${Number(display.slice(1)) + 1}.socket`,
);

const broadway = spawn("gtk4-broadwayd", [display], { stdio: "ignore" });
broadway.on("error", (error) => {
	console.error(`gtk4-broadwayd can't be started (${error.message}): it is in libgtk-4-bin`);
	process.exit(1);
});
for (let waited = 0; !existsSync(socket) && waited < 50; waited++)
	await new Promise((resolve) => setTimeout(resolve, 100));

const env = { ...process.env, GDK_BACKEND: "broadway", BROADWAY_DISPLAY: display };
delete env.WAYLAND_DISPLAY;
delete env.DISPLAY;
let failed = 0;
try {
	for (const name of names) {
		console.log(`# ${name}`);
		const run = spawnSync(process.execPath, [join(here, name)], {
			env,
			stdio: "inherit",
			timeout: 60_000,
		});
		if (run.status !== 0) failed++;
	}
} finally {
	broadway.kill();
}
console.log(
	failed === 0 ? `# all ${names.length} passed` : `# ${failed} of ${names.length} failed`,
);
process.exitCode = failed === 0 ? 0 : 1;
