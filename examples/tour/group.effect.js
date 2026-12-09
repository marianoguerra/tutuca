// The batch of group.js, written with Effect's schemas: only the imports differ, and a field
// holding components is a `Component` of tutuca.effect.js. Here the scope answers the ask with
// a plain function, as in group.js; search.effect.js answers one with an Effect service.
import { Schema } from "effect";
import { ask, Component, component, message, messages } from "../../dist/tutuca.effect.js";
import { abstractPath, ComponentScope, index } from "../../dist/tutuca.full.js";

export const work = ask("work", { args: { name: Schema.String } });
// How long a group may take before it is given up.
const PATIENCE = 4000;

const JobMsg = messages({ run: {}, giveUp: {} });

const fail = (draft) => {
	draft.state = "failed";
};

export const jobSpec = component({
	name: "Job",
	model: Schema.Struct({
		name: Schema.String,
		state: Schema.Literals(["waiting", "working", "done", "failed", "given up"]),
	}),
	messages: JobMsg,
}).make({
	on: {
		run: (draft, _args, context) => {
			draft.state = "working";
			context.ask(work, { name: draft.name });
		},
		giveUp: (draft) => {
			if (draft.state === "working") draft.state = "given up";
		},
	},
	answers: {
		work: {
			ok: (draft) => {
				draft.state = "done";
			},
			// Work that fails, or that nobody does, is over too: its job waits for nothing more.
			error: fail,
			unhandled: fail,
		},
	},
	view: (h, m) => h.li(h.span(m.name), h.span({ class: "state" }, m.state)),
});

// What the batch is told of its group with, each with a report of the group.
const Told = { report: Schema.Any };
const Msg = messages({ run: {}, start: {}, stop: {}, progressed: Told, settled: Told });

export const batchSpec = component({
	name: "Batch",
	model: Schema.Struct({
		jobs: Schema.Array(Component(jobSpec)),
		// The id of the group under way, and what is left of it.
		group: Schema.String,
		open: Schema.Int,
		outcome: Schema.String,
	}),
	messages: Msg,
	queries: { isRunning: Schema.Boolean, isIdle: Schema.Boolean, status: Schema.String },
}).make({
	queries: {
		get isRunning() {
			return this.group !== "";
		},
		get isIdle() {
			return this.group === "";
		},
		get status() {
			return this.isRunning ? `${this.open} open` : this.outcome;
		},
	},
	on: {
		run: (draft, _args, context) => {
			if (draft.isRunning) return;
			draft.outcome = "";
			// Watched, a send gives the id of its group. The report is added to each message.
			draft.group = context.sendAt(abstractPath(), Msg.start(), {
				progress: message("progressed"),
				settled: message("settled"),
				timeout: PATIENCE,
			});
		},
		// Handled in the group, so what it sends is in the group too.
		start: (draft, _args, context) => {
			for (const at of draft.jobs.keys())
				context.sendAt(abstractPath(index("jobs", at)), JobMsg.run());
		},
		stop: (draft, _args, context) => {
			context.cancelGroup(draft.group);
		},
		progressed: (draft, { report }) => {
			draft.open = report.open;
		},
		// The outcome is "ok", "cancelled" or "timeout".
		settled: (draft, { report }, context) => {
			draft.group = "";
			draft.outcome = `${report.outcome}, after ${report.tasks} tasks`;
			if (report.outcome === "ok") return;
			for (const at of draft.jobs.keys())
				context.sendAt(abstractPath(index("jobs", at)), JobMsg.giveUp());
		},
	},
	view: (h, m) =>
		h.section(
			h.button({ disabled: m.isRunning, "on:click": Msg.run() }, "Run all"),
			h.button({ disabled: m.isIdle, "on:click": Msg.stop() }, "Stop"),
			h.ul(m.jobs.renderEach()),
			h.p({ role: "status" }, m.status),
		),
});

// How long each job's work takes, in milliseconds.
const JOBS = { Fetch: 600, Parse: 1400, Store: 2400 };

// The scope the batch and its jobs are made in, and who answers their ask there.
export const makeScope = () => {
	const scope = new ComponentScope("batch");
	scope.registerComponent(jobSpec);
	scope.registerComponent(batchSpec);
	scope.registerAskHandler(
		work,
		({ name }, { signal }) =>
			new Promise((resolve) => {
				const timer = setTimeout(resolve, JOBS[name]);
				// No longer wanted (the group was given up): nothing is left waiting.
				signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
			}),
	);
	return scope;
};

const makeRoot = () => {
	const scope = makeScope();
	const jobs = Object.keys(JOBS).map((name) => scope.make(jobSpec, { name }));
	return scope.make(batchSpec, { jobs });
};

import {
	always,
	answers,
	asks,
	book,
	byRole,
	byText,
	clicks,
	elapses,
	holds,
	leadsTo,
	shows,
	story,
} from "../../dist/tutuca.test.js";

// How many jobs are working.
const working = (root) => root.jobs.filter((job) => job.state === "working").length;
const outcomeIs = (outcome) =>
	holds(`it came out ${outcome}`, (root) => root.outcome.startsWith(outcome));

// The stories hold the ask, and answer it themselves.
export const batchBook = book("Batch", {
	hold: [work],
	rules: [
		// With every answer, stopped or at its time limit.
		leadsTo(
			holds("a group is under way", (root) => root.isRunning),
			holds("it has settled", (root) => root.isIdle),
		),
		always(
			holds(
				"a job works only in a group, which waits for as many as work",
				(root) => working(root) === (root.isRunning ? root.open : 0),
			),
		),
	],
	cover: "messages",
	stories: [
		story("starts with every job waiting", {
			make: makeRoot,
			acts: [shows(byText("waiting"), { count: 3 })],
		}),
		story("the group settles when every job has its answer", {
			make: makeRoot,
			acts: [
				clicks(byRole("button", "Run all")),
				asks(work, { name: "Fetch" }),
				shows(byText("working"), { count: 3 }),
				answers(work).ok(),
				answers(work).ok(),
				shows(byRole("status"), { text: "1 open" }),
				answers(work).ok(),
				shows(byText("done"), { count: 3 }),
				outcomeIs("ok"),
			],
		}),
		story("stopped, what is still waited for is given up", {
			make: makeRoot,
			acts: [
				clicks(byRole("button", "Run all")),
				answers(work).ok(),
				clicks(byRole("button", "Stop")),
				shows(byText("done"), { count: 1 }),
				shows(byText("given up"), { count: 2 }),
				outcomeIs("cancelled"),
			],
		}),
		story("past its time limit a group is given up too", {
			make: makeRoot,
			acts: [
				clicks(byRole("button", "Run all")),
				elapses(PATIENCE),
				shows(byText("given up"), { count: 3 }),
				outcomeIs("timeout"),
			],
		}),
	],
});

export default {
	root: makeRoot(),
	specs: [jobSpec, batchSpec],
	book: batchBook,
	// How a group's time limit passes is the page's to give.
	wait: (milliseconds, callback) => {
		const timer = setTimeout(callback, milliseconds);
		return () => clearTimeout(timer);
	},
	styles: `
		ul { list-style: none; padding: 0; }
		li { display: flex; gap: 1rem; margin: 0.3rem 0; }
		li span:first-child { min-width: 4rem; }
		.state, [role=status] { opacity: 0.6; }
		button { margin-right: 0.4rem; }
	`,
};
