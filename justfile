# Tasks for Tutuca. `just` lists them.

port := "8000"

default:
    @just --list

# Install the dev dependencies.
install:
    npm install

# Run every test: the modules' (tests/) and the examples' (examples/*/).
test:
    npm test

# Run the tests whose names match pattern, e.g. `just test-only "Swap"`.
test-only pattern:
    npm test -- --test-name-pattern="{{pattern}}"

# Run the tests of one module, e.g. `just test-file record`, `just test-file target-tui` or `just test-file usage` (a .test.ts).
test-file name: dist
    node --test "tests/{{name}}.test.*"

# Run the tests again on every change. dist/ is built once, as it starts: what reads it (the
# examples' tests, tests/entries.test.js) sees a change of src/ only after `just dist`.
watch:
    npm test -- --watch

# Lint and check formatting with biome (deps/ is left out).
lint:
    npm run lint

# Format and apply safe lint fixes.
fmt:
    npm run fmt

# Check the types: each module's .d.ts (src/), and the tests written in TypeScript.
ts:
    npm run check:ts

# Lint, check the types, then test: what to run before a commit.
check: lint ts test

# Serve the repo uncached for the example pages, printing the URL of path.
serve path="":
    @echo "http://127.0.0.1:{{port}}/{{path}}"
    npm run --silent serve -- -p {{port}}

# Serve and print the URL of one example: playground, storybook, compare, counters, margaui, app, drawing or kanban.
example name="app": dist (serve "examples/" + name + "/")

# Run an example in the terminal: `just tui counters`, `just tui app`, `just tui kanban` or `just tui app --sync local`.
tui name="app" *args: dist
    node examples/{{name}}/tui.js {{args}}

# Run an example in a GTK window: `just gtk kanban` or `just gtk kanban --sync relay --doc automerge:…`. Needs Node 26.7 or later, and gtk/'s bindings (`cd gtk && npm install && npm run codegen`).
gtk name="kanban" *args: dist
    node examples/{{name}}/gtk.js {{args}}

# Run an example in a GPUI window, in gpui-shell (downloaded the first time): `just gpui counters`, `just gpui kanban --sync relay --doc automerge:…`, or `just gpui counters check --print-spec` to render it once with no window. Needs gpui/'s dependencies (`cd gpui && npm install`).
gpui name="kanban" *args: dist
    node examples/{{name}}/gpui.js {{args}}

# Bundle what each file of entries/ exports into dist/ (gitignored), each with a .min.js and the chunks they share in dist/chunks/: the README's Bundles table says what each is for.
dist:
    npm run dist

# Build dist/ and the site GitHub Pages serves (the landing page, the examples, the docs) into _site/ (gitignored), and serve it.
site:
    npm run site
    @echo "http://127.0.0.1:{{port}}/"
    npx http-server -c-1 -s -a 127.0.0.1 -p {{port}} _site

# Rebuild deps/immer.js after bumping immer in package.json (installs first).
vendor: install
    npm run vendor
    npm test

# Print the lines of each kind of module: its code, its types, its docs and its tests.
loc:
    npm run --silent loc

# Time an update keeping nothing, trees, and trees and vnodes, on jsdom: `just bench 2000 10` is 2000 items, 10 updates. In a browser: `just serve scripts/bench/cache.html`.
bench items="500" updates="20":
    npm run --silent bench -- {{items}} {{updates}}

# Write the modules and what each imports as a graph: graph.dot, and graph.svg when dot (graphviz) is installed. `just graph extra/lint` is one module and what it stands on.
graph module="":
    npm run --silent graph -- {{module}} > graph.dot
    @command -v dot > /dev/null && dot -Tsvg graph.dot -o graph.svg && echo "graph.dot, graph.svg" || echo "graph.dot (install graphviz for graph.svg)"

# Show what would be published, without publishing.
publish-dry:
    npm publish --dry-run --tag latest

# Publish to npm as latest (npm needs the tag spelled out for a prerelease); prepublishOnly lints, checks the types and tests first.
publish:
    npm publish --access public --tag latest

# Bump the version (e.g. `just release prerelease`), commit, tag and push: the tag makes a GitHub release (.github/workflows/release.yml).
release version:
    npm version {{version}}
    git push --follow-tags
