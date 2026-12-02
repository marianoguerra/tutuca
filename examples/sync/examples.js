// The examples the sync tests run, each made anew: a scope, its root, and something done to it.
// What the app example asks the world is answered here at once, the same each time.
import { message, path } from "../../dist/tutuca.full.js";
import { makeRoot as makeApp, makeScopes, todoAppPath } from "../app/app.js";
import { fixedAnswers } from "../app/fixed.js";
import { makeScope as countersScope, makeRoot as makeCounters } from "../counters/counters.js";
import { makeScope as drawingScope, makeHouse } from "../drawing/drawing.js";
import { makeScope as kanbanScope, makeBoard } from "../kanban/kanban.js";

export const EXAMPLES = {
	counters: () => {
		const scope = countersScope();
		return {
			scope,
			make: () => makeCounters(scope),
			act: (host) => host.send(path(), message("add")),
		};
	},
	kanban: () => {
		const scope = kanbanScope();
		return {
			scope,
			make: () => makeBoard({}, scope),
			act: (host) => host.send(path(), message("addList", { text: "Later" })),
		};
	},
	drawing: () => {
		const scope = drawingScope();
		return {
			scope,
			make: () => makeHouse(scope),
			act: (host) => host.send(path(), message("clear")),
		};
	},
	app: () => {
		const scopes = makeScopes(fixedAnswers());
		return {
			scope: scopes.app,
			make: () => makeApp(scopes),
			act: (host) => host.send(todoAppPath, message("addTodo", { text: "milk" })),
		};
	},
};
