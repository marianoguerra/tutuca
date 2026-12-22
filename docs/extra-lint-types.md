# extra/lint-types

What the types of a component's fields say of where something leads. Imports `path` and
`component`.

- **`SpecTypes(scope)`**: what is asked of the types. `scope` is where the names of components are
  looked up. What the types don't say is `undefined`, and what they say isn't there is `null`.
  - `leadsTo(spec, abstractPath)`: the `type` an abstract path leads to, and the `problem` when a
    step leads nowhere.
  - `itemTypeOf(type)`, `specOfType(type)`, `fieldsOfType(type)`: what the items of a type are,
    which component it holds, and the fields of what it holds.
- **`isKind(type, kind)`**, **`isPlain(type)`**, **`typesIn(type)`**: a type told by its kind,
  whether it holds no component, and every type in it. `READ` are the kinds that are read.
- **`isOneOf(value, classes)`**, **`hasOwn(object, name)`**: small things both halves of lint ask.

## Its types

- `Led`: what `leadsTo` gives.
