# task-group

A task and everything it causes, as one thing that can be watched, waited for and given up.
Imports nothing.

A message is delivered by a task. Its handler asks for more: messages sent down, notifications
going up, asks and, some time later, their answers. Each of those is a task that causes more.
A **`TaskGroup`** is all of them: every task is in the group of the task that caused it, unless
it was put in one of its own. The group counts what is left of it, and is done when nothing
is.

This is structured concurrency, for a queue rather than for threads. From Trio: something is
over only when all it started is over, and giving it up is a mark that is read at known points
(when a task is pushed, and when it gets its turn), never an interruption. From Syndicate:
groups nest, giving one up gives up what is inside it and what it was waiting for, and a
watcher is told how things are, not that something happened.

- **`TaskGroup(outer = null, watcher = null)`**: `outer` is the group it is in.
  - `open`: what is left of it: its tasks waiting or running, the asks it waits for, and the
    groups inside it that aren't done, each counted as one.
  - `tasks`: the tasks there were in it and in the groups inside it.
  - `enter(task)`: the task is about to wait its turn: `open` and `tasks` go up. False when the
    group was given up: the task must not be queued. A task that enters a group that is done
    is in none (`task.group` becomes null). A group counts in its outer one from the first
    task that enters it.
  - `leave()`: a task that entered has had its turn, whether it ran or not. One less is left
    of the group, which is done when nothing is.
  - `hold(ask)`, `letGo(ask)`: something that isn't a task keeps it open: an ask whose answer is
    on its way. All a group needs of it is `ask.settle("cancelled")`, which must `letGo`.
  - `ran()`: a task of it ran. Its watcher and those of the groups around it are told of
    progress, unless a telling still waits to be read (`isProgressQueued`).
  - When `open` gets back to 0 the group `isDone`: its watcher is told it settled, and then its
    outer group has one thing fewer left. What the watcher does about it comes before, so an
    outer group waits for it.
  - `cancel(outcome = "cancelled")`: gives it up; returns whether there was something to give
    up. The groups inside it are cancelled, the asks it holds are settled as `cancelled`, and
    no task enters it any more. The tasks of it that wait are left where they are: the queue
    takes them and doesn't run them. So it is done once they had their turn, not before.
  - `cancelled` is why it was given up (`"cancelled"`, `"timeout"`, or null); `isCancelled` is
    whether it or a group around it was; `outcome` is `cancelled`, or `"ok"`.
  - `settledReport()`: `{ id, outcome, tasks }`. `progressReport()`: `{ id, tasks, open }`.
- **`Watcher`**: who is told of a group. A subclass says how in `settled(group)` and
  `progressed(group)`, which returns whether its telling waits to be read.
- **`TaskGroups(session, wait = null)`**: the groups that can be referred to, by id.
  - `open(outer, watcher, timeout = null)`: a group with an id, `"<session>:<serial>"`. It is
    known from the first task that enters it until it is done, and its time limit starts then:
    past `timeout` milliseconds it is cancelled as `"timeout"`. `wait(milliseconds, callback)`
    is how the time passes; a time limit without it is an error.
  - `cancel(id, outcome)`: cancels the open group of that id; false when there is none.

**The id is a string**, so it can be kept in a component's state and compared with `===`. It
holds the session, which is different each time a host is made. A state that is saved and
loaded again may hold the id of a group of the session before: it names nothing now, even if
a group of this session has the same serial.

```js
import { TaskGroup, TaskGroups, Watcher } from "./task-group.js";

class Print extends Watcher {
	settled(group) {
		console.log(group.settledReport());
	}
}

const groups = new TaskGroups("monday");
const save = groups.open(null, new Print()); // id "monday:1"
const upload = new TaskGroup(save); // inside it, with no id and no watcher

const first = { group: save };
const second = { group: upload };
save.enter(first); // open 1
upload.enter(second); // save.open 2: its task, and upload
save.leave(); // first had its turn: save.open 1
upload.leave(); // upload is done, so save is: { id: "monday:1", outcome: "ok", tasks: 2 }
```

## Where it is used later

- A `Task` has a `group`, null for none. The queue has it `enter` when pushed and `leave`
  once taken, and doesn't run the task of a cancelled one.
- `context.sendAt(abstractPath, message, { settled, progress, timeout })` opens one for that message
  and gives its id; `context.cancelGroup(id)` gives it up. `host.send` does the same from outside.
- The hops of a notification are in a group of their own: `context.stopNotification()` cancels it.

## Its types

- **`TaskGroupOutcome`**: how a group comes out: `"ok"`, `"cancelled"` or `"timeout"`.
- **`SettledReport`**, **`ProgressReport`**: what `settledReport()` and `progressReport()` give.
- **`InTaskGroup`**, **`HeldAsk`**: what a group needs of a task that enters it, and of an ask
  that keeps it open.
