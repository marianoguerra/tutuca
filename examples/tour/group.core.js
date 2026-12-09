// The batch of group.js, written with the core alone. A watched send says the `Message`s its
// sender is told with, and gives the id of its group. An ask is an `Ask`, and an
// `AnswerHandler` says what a job does with its answer. The core has no literals among its
// types, so a job's state is any string here.
import {
	AbstractPath,
	AnswerHandler,
	ArrayType,
	Ask,
	ComponentScope,
	ComponentSpec,
	ComponentType,
	Element,
	Field,
	IndexStep,
	Message,
	MessageHandler,
	NumberType,
	RenderEach,
	Send,
	StringType,
} from "../../dist/tutuca.core.js";

// The work of the job of that name: asked with { name }.
export const work = new Ask("work");
// How long a group may take before it is given up.
const PATIENCE = 4000;

const fail = (draft) => {
	draft.state = "failed";
};

export const jobSpec = new ComponentSpec("Job", {
	fields: { name: new StringType(), state: new StringType() },
	on: {
		run: new MessageHandler((draft, _args, context) => {
			draft.state = "working";
			context.ask(work, { name: draft.name });
		}),
		giveUp: new MessageHandler((draft) => {
			if (draft.state === "working") draft.state = "given up";
		}),
	},
	answers: [
		new AnswerHandler(work, {
			ok: new MessageHandler((draft) => {
				draft.state = "done";
			}),
			// Work that fails, or that nobody does, is over too: its job waits for nothing more.
			error: new MessageHandler(fail),
			unhandled: new MessageHandler(fail),
		}),
	],
});

export const jobView = new Element("li", {}, {}, [
	new Element("span", {}, {}, [new Field("name")]),
	new Element("span", { class: "state" }, {}, [new Field("state")]),
]);

const toJob = (at) => new AbstractPath([new IndexStep("jobs", at)]);

export const batchSpec = new ComponentSpec("Batch", {
	fields: {
		jobs: new ArrayType(new ComponentType(jobSpec)),
		// The id of the group under way, and what is left of it.
		group: new StringType(),
		open: new NumberType(),
		outcome: new StringType(),
	},
	methods: {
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
		run: new MessageHandler((draft, _args, context) => {
			if (draft.isRunning) return;
			draft.outcome = "";
			// Watched, a send gives the id of its group. The report is added to each message.
			draft.group = context.sendAt(new AbstractPath(), new Message("start"), {
				progress: new Message("progressed"),
				settled: new Message("settled"),
				timeout: PATIENCE,
			});
		}),
		// Handled in the group, so what it sends is in the group too.
		start: new MessageHandler((draft, _args, context) => {
			for (const at of draft.jobs.keys()) context.sendAt(toJob(at), new Message("run"));
		}),
		stop: new MessageHandler((draft, _args, context) => {
			context.cancelGroup(draft.group);
		}),
		progressed: new MessageHandler((draft, { report }) => {
			draft.open = report.open;
		}),
		// The outcome is "ok", "cancelled" or "timeout".
		settled: new MessageHandler((draft, { report }, context) => {
			draft.group = "";
			draft.outcome = `${report.outcome}, after ${report.tasks} tasks`;
			if (report.outcome === "ok") return;
			for (const at of draft.jobs.keys()) context.sendAt(toJob(at), new Message("giveUp"));
		}),
	},
});

export const batchView = new Element("section", {}, {}, [
	new Element("button", { disabled: new Field("isRunning") }, { click: new Send("run") }, [
		"Run all",
	]),
	new Element("button", { disabled: new Field("isIdle") }, { click: new Send("stop") }, ["Stop"]),
	new Element("ul", {}, {}, [new RenderEach("jobs")]),
	new Element("p", { role: "status" }, {}, [new Field("status")]),
]);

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
	const jobs = Object.keys(JOBS).map((name) => scope.make(jobSpec, { name, state: "waiting" }));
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
	views: (target) => {
		target.define(jobSpec, { main: jobView });
		target.define(batchSpec, { main: batchView });
	},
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
