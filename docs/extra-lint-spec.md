# extra/lint-spec

What is wrong in what a component says of itself, whatever views it has. Imports `path`, `loop`,
`extra/schema`, `extra/uses`, `extra/component`, `extra/lint-source` and `extra/lint-types`.

- **`SpecLint({ types, metas, report })`**: `lint(spec)` tells `report(level, code, message)` of
  each thing wrong in a spec: its fields' types, its handlers, its queries, what it provides and
  what it uses. `types` is a `SpecTypes` ([`extra/lint-types`](extra-lint-types.md)).

[`extra/lint`](extra-lint.md) makes one, asks it of every component a target has views for, and
says what each code means.

## Its types

- `Problematic` is what `metas` holds: anything with `problems(spec)`. `ReportSpec`: `report`.
