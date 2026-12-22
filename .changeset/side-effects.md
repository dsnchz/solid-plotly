---
"@dschz/solid-plotly": patch
---

Packaging and documentation; the component is unchanged.

- `package.json` declares `"sideEffects": false`, so a bundler can leave the package out where nothing of it is used.
- README: a note on tests that use fake timers (a change after the first draw waits for the next animation frame, which fake timers hold back), and the tip on `layout.transition` is plain Markdown, which npm and JSR render too.
