# playground/ui

What a playground shows around its editor, as components. Imports `porcelain/component`,
`porcelain/message`, `porcelain/tags` and `porcelain/schema`.

The playground is an app like any other: its tabs, its list of files, the stories as they ran
and what lint found are components with views, and no DOM is touched here. So it is tested as
an example is, with stories on a target that shows no page, and lint reads its views.

- **`playgroundSpec`**: the root. It holds the names of the files and which is in the editor,
  the tab looked at (`"app"`, `"stories"`, `"lint"`), how many times the source ran, what can
  be shown of the example and which is (`titles`, `shown`), the stories and the issues of the
  last run, what carrying the state did, and why the source failed when it did.
- **`storyRunSpec`**: a story as it ran: its title, whether it passed, and each act with what
  became of it.
- **`playgroundSpecs`**: both, to give an app the views of.
- **`storySaid(run)`** and **`issueSaid(issue)`**: a `StoryRun` and a `LintIssue` as the plain
  values the components hold.
- **`playgroundStyles`**: how it looks, as the text of a stylesheet.

## What it is told, and what it tells

What it can't do itself is the page's to do: fetch, edit, import. Whoever has the page sends
it what happened, and hears what is wanted as notifications that reach the host.

| It takes | Then |
|---|---|
| `sourced { files }` | the files are its tabs, the first open |
| `ran { stories, issues, titles }` | one more run: the app shown is asked for again, and the tabs say how the stories went and what lint found. `titles` is what can be shown; the one shown stays when it is still among them, and is the first when not |
| `carried { changes }` | what making the state again did is listed above the app, until the next run or another story |
| `failed { why }` | why is shown; what ran before stays |

| It notifies | When |
|---|---|
| `runWanted` | Run is pressed |
| `resetWanted` | Reset is pressed |
| `fileOpened { name }` | a file's tab is pressed |

```js
import { app } from "./porcelain/app.js";
import { playgroundSpec, playgroundSpecs } from "./playground/ui.js";

const { host } = app({
	root: playgroundSpec.make(),
	container,
	specs: playgroundSpecs,
	on: { runWanted: () => run(), fileOpened: ({ name }) => editor.show(name) },
});
host.send(path(), message("sourced", { files: ["counter.js"] }));
```

## Two things in its view that aren't its own

- **The app.** Its view has one `<tutuca-app>`
  ([`playground/app-element`](playground-app-element.md)), whose name is the run's and the story's:
  `run 1: starts at zero`. A new name asks again, so each run and each story picked is shown
  anew, and the app shown before is stopped. With more than one title a `<select>` above it
  picks which (`showStory { title }`). Until the source ran once there is none. While another tab is looked at it is
  hidden, not gone: going back to it finds it as it was left.
- **The editor.** Its view has a `<slot name="editor">`. What edits is not a component and not
  Tutuca's: the page puts it there.

## How it looks

`playgroundStyles` takes the colours of the page it is in, the text's and the page's own
scheme, light or dark. It says none of its own but for what failed and what passed.
`--playground-height` on the element is how tall it is, `24rem` unless said. In a narrow
place the code is above what is shown, not beside it.

## Its types

`StorySaid` and `IssueSaid`: what `storySaid` and `issueSaid` give.
