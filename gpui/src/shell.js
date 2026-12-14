// An app in gpui-shell: a host and a GPUI target joined as on a page, as the view the shell
// shows. The entry module of an app default-exports what this gives:
//   export default gpuiApp({ root: makeRoot(), views: defineGpuiViews });
// It loads only in the shell: bin/app.js bundles an entry for it.
import { View } from "gpui-kit";
import { Host } from "tutuca";
import { guarded, ShellBackend } from "./backend-shell.js";
import { GpuiTarget } from "./target.js";

// root: the root, or a host of it; or a promise of either, or a function that is given the
// context of a task of the shell's and gives one (a root that is kept elsewhere is waited
// for: nothing is shown until it comes). onStart({ target, host, cx }) is called once they
// are joined.
export const gpuiApp = ({ root, views, modules = undefined, onStart = null }) =>
	class TutucaApp extends View {
		// State is set here and not in fields: the shell's View calls init from its constructor.
		init(_props, cx) {
			this.backend = new ShellBackend(modules);
			this.target = null;
			if (typeof root !== "function" && typeof root?.then !== "function") {
				this.start(root, cx);
				return;
			}
			// What comes later is waited for in a task of the shell's: the context a task is given
			// is the one that still asks for a render after it waited.
			cx.spawn(async (task) => {
				try {
					this.start(await (typeof root === "function" ? root(task) : root), task);
					task.notify();
				} catch (error) {
					// What fails as it starts is said: a root that didn't come, or one that can't be shown.
					console.error(`The app didn't start: ${error?.stack ?? error}`);
				}
			});
		}
		start(given, cx) {
			let isShown = false;
			// A display from a turn asks for a render; the first is rendered without being asked.
			const target = new GpuiTarget(this.backend, () => {
				if (isShown) cx.notify();
			});
			views(target);
			const host =
				given instanceof Host
					? given
					: new Host(given, { requestTurn: (run) => queueMicrotask(() => guarded(run)) });
			target.onMessage = (path, message) => host.arrive(path, message);
			host.afterTurn((shown) => target.render(shown));
			target.render(host.root);
			isShown = true;
			this.target = target;
			this.host = host;
			onStart?.({ target, host, cx });
		}
		render(cx) {
			this.backend.theme = cx.theme();
			return this.target === null ? this.backend.element("div", "t", null) : this.target.describe();
		}
	};
