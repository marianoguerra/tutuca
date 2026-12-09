# queue

Tasks, and the queue they wait in. Things to do are done one at a time, each with all it
caused before the next, and otherwise in the order they were asked for, except what must be
done at once. Imports nothing.

- **`Task`**: something to do. A subclass says what in `run()`. Its getter `shouldRun` is true; a
  subclass overrides it when something that happens while the task waits can make it pointless.
  `task.group` is the group of tasks it is in (the `task-group` module's `TaskGroup`), null when
  it is in none.
- **`TaskQueue`**:
  - `push(task)`: the task waits. Returns whether it does: a task of a group that was cancelled
    isn't queued. Pushed while a task runs, it was **caused** by it, and waits in `caused`;
    pushed from outside any task, it waits in `tasks`.
  - `step()`: takes the next task, runs it if it `shouldRun`, and returns whether there was
    one. **One task per step.** The next is the one that has waited longest in `caused`, and
    only when nothing is there, the one that has waited longest in `tasks`.
  - `runNow(task)`: runs a task at once (if it `shouldRun`), ahead of everything waiting, which
    keeps waiting. What it causes waits in `caused`.
  - `runCaused()`: steps until nothing caused is left; returns how many ran.
  - `clear()`: gives up everything that waits, and returns the tasks there were.
  - `isEmpty`, `size`, and `hasCaused`: whether something caused is still to run.

**A task and all it causes run before the next task from outside.** What a task causes, and
what that causes, run first in, first out among themselves, and nothing that came from outside
comes between them: whatever runs next from outside sees them all done. A message that changes
one component, and the messages it causes to keep another in step with it, are one change to
whoever comes after.

A task in a group enters it when pushed (`group.enter(task)`) and leaves it once taken
(`group.leave()`), run or not, and even when it throws. Between the two, if it ran, the
group is told (`group.ran()`). The task of a group that was cancelled while it waited is
taken and not run, as one that says it shouldn't run. The queue calls these three and reads
`isCancelled`; it doesn't import `task-group`.

Nothing here says when a step happens: no timers, no frames. Whoever owns the queue calls
`step()`. Running several steps in one 16 ms window and showing the result once comes later, and
changes neither the order of the tasks nor what they do.

```js
import { State } from "./state.js";
import { Task, TaskQueue } from "./queue.js";

// (This example uses state/ to have something to change; queue/ itself doesn't import it.)
const total = new State(0);
const queue = new TaskQueue();

class Add extends Task {
	constructor(amount) {
		super();
		this.amount = amount;
	}
	run() {
		total.update((n) => n + this.amount);
	}
}

class AddUnlessOver extends Add {
	constructor(amount, limit) {
		super(amount);
		this.limit = limit;
	}
	get shouldRun() {
		return total.get() <= this.limit;
	}
}

queue.push(new Add(1));
queue.push(new AddUnlessOver(10, 50));
queue.runNow(new Add(100)); // total: 100, at once; the two above still wait
queue.step(); // Add(1): total 101
queue.step(); // AddUnlessOver: taken, not run, since 101 > 50
queue.step(); // false: nothing left
```

## Where it is used later

- Delivering a message is a task. What its handler asks for (`sendAt`, `notify`, `ask`, `reply`)
  is pushed as more tasks it caused, which run before what was already waiting. An answer given
  at once is caused by its ask too; one that comes later comes from outside.
- A message that comes from an event is `runNow`, then what it caused, `runCaused`: an input's
  value has to be settled before the browser goes on, so it can't wait its turn, and the next
  event has to find all it caused done.
- `notify` pushes one task per ancestor at once, in a group of their own. When a handler stops
  the bubbling, that group is cancelled, and the tasks still waiting aren't run.
