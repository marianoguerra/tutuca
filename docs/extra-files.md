# extra/files

Files as handles, and the message arguments that give them. Imports nothing.

A message is data, and a file isn't: it is large, and reading it takes time. So what a message
carries is a handle, and what is in the file is read where things that take time are done, by
whoever answers an ask.

- **`FileRef`**: a file's `name`, `size` and `type`, frozen, and nothing of what is in it.
- **`fileOf(fileRef)`**: the `File` it stands for, or undefined for anything else.
- **`TargetFiles()`**: a message argument, like `EventArg`: the files of the reacting element,
  an `<input type="file">`, as `FileRef`s. `[]` when it has none.
- **`DroppedFiles()`**: the files dropped, or pasted, with the event. `[]` when none were.

They read `domElement` and `domEvent`, which the DOM target has in the context an argument is
resolved in.

```js
import { DroppedFiles, fileOf, TargetFiles } from "./extra/files.js";

const readText = new Ask("readText");
scope.registerAskHandler(readText, ({ file }) => fileOf(file).text());

const notesSpec = component({
	name: "Notes",
	model: Schema.Struct({ text: new StringType() }),
}).make({
	on: { open: (_draft, { files }, context) => context.ask(readText, { file: files[0] }) },
	answers: [
		new AnswerHandler(readText, {
			ok: (draft, text) => {
				draft.text = text;
			},
		}),
	],
});

input({ type: "file", on: { change: new Send("open", { files: new TargetFiles() }) } });
div({ on: { drop: new Send("open", { files: new DroppedFiles() }) } }, "or drop one here");
```

A `FileRef` doesn't belong in a field: it can't be written down, and what it stands for is gone
with the page. Nothing here checks that.

## Its types

- **`FilesContext`**: what these read of the context: an element's `files`, an event's
  `dataTransfer` and `clipboardData`.
