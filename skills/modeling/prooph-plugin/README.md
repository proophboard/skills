# Plugins

> Teach your AI agent to build interactive plugins for prooph board: checklists, QA lists, trackers and more, living right inside your markdown.

## Overview

A **plugin** is a small piece of HTML and JavaScript in a ` ```plugin ` code block. Unlike a ` ```html ` block, which is a static preview you click to open fullscreen, a plugin is **live where it sits**. It works in every markdown field of prooph board: element descriptions, element, slice and lane details, comments and milestone descriptions (also shown in Presentation and Exploration Mode).

Plugins can:

- **Remember data.** State is saved inside the code block, so it survives reloads, shows up in the changelog and can be edited by you or an agent.
- **Match your theme.** Opt in and a plugin follows your light, dark or custom theme with ready-made classes.
- **Work with your Event Model.** Read elements and slices (even in chapters that are not open), jump to them on the canvas and, if you allow it, change them.

This skill teaches your agent the plugin format, the `window.pb` runtime, permissions, theming, storage rules and the model API, and ships the typings plus a complete reference plugin.

> **Beta:** Plugins are a beta feature of prooph board. The API (`pb.apiVersion 1`) may still change.

## Why Plugins

- **Fits your process.** Build exactly the QA list, review checklist or status board your team needs, without waiting for a product feature.
- **Reusable.** Put the code into an HTML snippet and import it anywhere with `<!-- @import qa-list -->`. Code lives in the snippet, data lives in each block.
- **Safe by design.** Plugins run in a sandbox without access to the app and only get the permissions they declare.
- **Agent friendly.** Everything is plain text in markdown, so agents can create, read and fix plugins and their data.

## When to Use

| ✅ Use When | ❌ Skip When |
|---|---|
| You need inputs, checkboxes or buttons that keep their data | A static wireframe is enough (use the `html-wireframe` skill) |
| A list, tracker or form belongs to a slice or element | A normal markdown task list does the job |
| You want to read or link model elements from a component | You only need a diagram (use Mermaid) |
| The same component is needed in many places | The data is larger than 64 KB per block |

## Usage

Once installed, your AI agent will know how to:

1. Write a ` ```plugin ` block or a reusable HTML snippet with the `window.pb` runtime.
2. Declare the right permissions: `storage`, `model.read`, `model.write`.
3. Persist data with `pb.storage` and respect the 64 KB limit and read-only mode.
4. Style the plugin with `@theme`, the `pb-*` helper classes and CSS variables.
5. Query and change the model, and link or navigate to elements.
6. Handle errors visibly and escape all user text.

### A Plugin in a Slice

````markdown
```plugin
<!-- @permissions storage -->
<!-- @theme -->
<button id="b" class="pb-btn pb-btn-primary"></button>
<script>
(async () => {
  const pb = await window.pb.ready;
  const s = Object.assign({ n: 0 }, pb.storage.get());
  const b = document.getElementById('b');
  const draw = () => b.textContent = 'Clicked ' + s.n + ' times';
  b.disabled = pb.readOnly;
  b.onclick = () => { s.n++; draw(); pb.storage.set(s); };
  draw();
})();
</script>
```
````

### Reusing a Plugin

Save the code as an HTML snippet with the name `qa-list` (HTML editor, *Manage Snippets*). Then embed it anywhere:

````markdown
```plugin
<!-- @import qa-list -->
```
````

The host adds the saved data as the last element of the block:

```html
<script type="application/json" data-pb-state>{"cases":[{"id":"1","title":"Login works","status":"pass"}]}</script>
```

### Permissions

| Permission | Allows |
|---|---|
| `storage` | Save and load the plugin's own data |
| `model.read` | Read chapters, slices and elements, search, navigate, subscribe to changes |
| `model.write` | Add, update and move elements, set slice statuses, add comments (reverts work like manual edits, max 10 writes per second) |

### What is Included

- `SKILL.md` - agent instructions
- `pb.d.ts` - typings of `window.pb`
- `qa-list.html` - the reference plugin: test cases with status, notes, tester and an element picker that lists all elements of the current chapter

## Examples

### QA List

The included `qa-list.html` is a QA checklist for slices. Each case has a status (open, pass, fail, blocked), notes and a tester, a summary shows the counts, and a link button lets you pick an element of the current chapter. Clicking the link jumps to the element on the canvas.

<!-- Add screenshots here -->
<!-- ![QA list plugin in slice details](_assets/qa-list.png) -->

## Security

- Plugins run in an isolated sandbox. They cannot reach the rest of prooph board, your login or your browser storage.
- All access goes through the declared permissions.
- Plugins **can use the internet**, so a plugin with `model.read` could send what it reads to other servers. Only use plugins you wrote or trust, especially in imported workspaces.

## Best Practices

- Ask for the smallest set of permissions.
- Keep state small. Store ids and short values, not copies of model content.
- Always respect `pb.readOnly` and show errors instead of failing silently.
- Escape user text before putting it into `innerHTML`.
- Put reusable plugins into snippets and keep the block as a one-line import.
- Test in the HTML editor (**Ctrl+E** inside the block). Its preview is read-only, so saved data stays untouched.

## Documentation

See the [Plugins documentation](https://flow.prooph-board.com/docs/plugins) for the full guide.

## Final Check

Before considering a plugin complete:

- [ ] Starts with `await window.pb.ready`
- [ ] `@permissions` lists exactly what is used
- [ ] `@theme` is set when the plugin should look native
- [ ] `pb.readOnly` is respected
- [ ] All user text is escaped before `innerHTML`
- [ ] Rejected promises are handled and visible
- [ ] State stays well below 64 KB
- [ ] Reusable plugins live in a snippet
