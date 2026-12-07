---
name: prooph-plugin
description: "Prooph Plugin Skill - Write interactive plugins (```plugin code blocks) for prooph board: sandboxed HTML/JS with persistent state, theme integration and an async model API. Use when asked to create or modify a plugin, a custom component, or a reusable HTML snippet with behavior (e.g. a QA list) in markdown on prooph board."
---

# prooph board Plugins

A plugin is a ` ```plugin ` code block containing HTML (fragment or full document) with JavaScript. It runs live inside any markdown field of prooph board: element descriptions, element / slice / lane details, comments and milestone descriptions. It is not available on the docs pages.

Use `plugin` when the user needs **interaction, saved data, theme integration or access to the event model** (checklists, QA lists, trackers, dashboards, pickers). A plain wireframe without behavior stays a ` ```html ` block (see the `html-wireframe` skill).

Files next to this SKILL.md:

- `pb.d.ts` - complete TypeScript typings of `window.pb`. Read it when you need exact signatures.
- `qa-list.html` - a complete reference plugin (QA list with statuses, notes and an element picker). Use it as a template.

## Structure

````
```plugin
<!-- @permissions storage model.read -->
<!-- @theme -->
...html and <script>...
```
````

Reusable code goes into an **HTML snippet** (workspace > HTML editor > Manage Snippets, e.g. slug `qa-list`) and is embedded with:

````
```plugin
<!-- @import qa-list -->
```
````

Code lives in the snippet, **data lives in the block**. Many blocks can import one snippet and each keeps its own data. Directives inside an imported snippet are honoured. Snippets cannot import snippets.

## Directives (HTML comments)

| Directive | Effect |
|---|---|
| `<!-- @permissions storage model.read model.write -->` | Declares the capabilities the plugin needs. Everything undeclared is denied with `PluginPermissionError`. |
| `<!-- @theme -->` | Injects `--pb-*` CSS variables and helper classes. Without it the plugin is not restyled. |

Ask only for the permissions you really use. `model.write` lets the plugin change the model.

## Runtime: `window.pb`

Always start with:

```js
const pb = await window.pb.ready;
```

| API | Notes |
|---|---|
| `pb.readOnly` | `true` in read-only workspaces or non-editable places. Disable inputs; writes reject with `PluginReadOnlyError`. |
| `pb.context` | `{ workspaceId, chapterId?, sliceId?, elementId?, milestoneId?, surface }` of the markdown the plugin sits in. A sidebar that stays open can switch to another element/slice without reloading the plugin: then `pb.context` and `pb.storage.get()` hold the new values and `pb.onContextChange(cb)` fires (returns unsubscribe, not called on subscribe). Re-read config and redraw there. `chapterId` is not set in every place (never in custom sidebars), handle `undefined`. |
| `await pb.selection.get()` | **Reactive** selection snapshot (see below). Needs `model.read`. |
| `pb.selection.subscribe(cb)` | `cb(snapshot)` on every real change, returns an unsubscribe function. Not called on subscribe. |
| `pb.storage.get()` | Copy of the plugin's state (`{}` if empty). Needs `storage`. |
| `await pb.storage.set(obj)` / `pb.storage.update(fn)` | Replaces the state. Persisted debounced (500 ms) into the markdown. Max **64 KB** serialized (`PluginStorageLimitError`). |
| `pb.theme.get()` / `onChange(cb)` / `apply()` | Raw theme tokens, change events, manual alternative to `@theme`. |
| `pb.ui.setHeight(px \| 'auto' \| 'fill')` | 40 to 1200 px. Default `'auto'` follows the content. `'fill'` = runtime form of `@height fill`. |
| `pb.ui.openFullscreen()` | Opens the same plugin fullscreen. |
| `pb.model.*` | Async, plain DTOs, works for chapters that are not open (loaded lazily). See below. |

### Model API

Needs `model.read`:
`getContext`, `listChapters`, `getChapter({chapterId})`, `getSlice({sliceId})`, `getElement({elementId})`, `listMilestones()`, `getMilestone({milestoneId})`, `search({query, type, chapterId, limit})`, `navigateTo({chapterId, elementId | sliceId})`, `subscribe(filter, cb)` (returns an unsubscribe function; changes are batched and contain ids, refetch what you need). The selection API `pb.selection.*` is available with the same permission.

Needs `model.write` (max 10 writes per second, same validation, changelog and revert as manual edits):
`addElement`, `updateElement`, `moveElement`, `setSliceStatus`, `addComment`.

Placement rules apply: commands and information go to information-flow lanes, events to system lanes, ui and automation to user lanes.

### Selection model and stability

A plugin is **never reloaded** because the chapter or the selection changes (an agent chat in a custom sidebar would lose its conversation). It only reloads when its own code changes. The plugin itself decides when to redraw, based on subscriptions. Do not assume `pb.context` follows what the user does.

```js
const pb = await window.pb.ready;
render(await pb.selection.get());                 // initial value
const stop = pb.selection.subscribe((sel) => render(sel));  // later changes
```

Snapshot shape:

```
{
  chapterId,                  // chapter open on the canvas (string | null)
  milestoneId,                // milestone open in the milestone sidebar (string | null)
  primary:   { chapterId, elementIds[], sliceIds[], laneIds[], cells[{laneId, sliceId}] },
  secondary: { chapterId, elementIds[], sliceIds[], laneIds[], cells[] }   // SideBySide sidebar
}
```

- Multi-select: the lists hold several ids. Nothing selected: empty lists.
- `secondary` is the SideBySide sidebar. It may show an element of another chapter, so it has its own `chapterId`. Empty sets when SideBySide is unused.
- Updates are coalesced (about 50 ms) and only sent when the selection really differs.
- You do not have to subscribe: a plugin that needs the open chapter only on a click calls `pb.selection.get()` at that moment.
- Redraw only the parts that depend on the selection. Never rebuild the whole DOM on every change, inputs and running tools would lose their state.
- Combine with `pb.model.subscribe` (what changed) when content matters.

### Milestones

A plugin in a milestone description has `pb.context.milestoneId` (`surface: 'milestone-description'`). Any plugin can follow the open milestone via `pb.selection` (`milestoneId`). Needs `model.read`:

- `pb.model.listMilestones()` -> `[{ id, name, description, deadline, color, isCompleted, completedAt, sliceCount }]`
- `pb.model.getMilestone({ milestoneId })` -> the same plus `slices: [{ id, label, chapterId, chapterName, status, assigneeId, estimate, timeSpent, deleted }]` (completed milestone: slices at completion; `estimate` / `timeSpent` are free text such as `"3d"`)
- `pb.model.subscribe({ milestoneId }, cb)` reports renames, description edits and slice assignments (`entity: 'milestone'`). Slice status changes arrive as slice changes: for progress charts also subscribe to the slices' chapters or refetch on selection/changes.

```js
const pb = await window.pb.ready;
const ms = await pb.model.getMilestone({ milestoneId: pb.context.milestoneId });
const done = ms.slices.filter((s) => s.status === 'deployed').length;
```

## Theme

With `@theme` use the helper classes `pb-card`, `pb-btn`, `pb-btn-primary`, `pb-input` (add `aria-invalid="true"` for errors), `pb-table`, `pb-badge`, `pb-muted`, `pb-error`, and the variables `--pb-background`, `--pb-foreground`, `--pb-primary`, `--pb-muted`, `--pb-muted-foreground`, `--pb-border`, `--pb-destructive`, `--pb-radius`, plus element colors `--pb-command`, `--pb-event`, `--pb-information`, `--pb-automation`, `--pb-hotspot`, `--pb-ui`. All inputs are `box-sizing: border-box`. `@theme` sets no body margin or padding: the plugin sits flush with the surrounding markdown. Add your own padding (e.g. on a `.pb-card`) if you want inner spacing.

## The state script

The host stores the state as the last element of the block:

```html
<script type="application/json" data-pb-state>{"cases":[]}</script>
```

You may create or edit it when writing markdown (valid JSON object only). The host replaces it on every save. Escape `<`, `>` and `&` inside strings as `\u003c`, `\u003e`, `\u0026` and never write triple backticks into it. Never read it from your own script, use `pb.storage.get()`.

## Rules

1. The plugin runs in a sandboxed iframe without access to the app, cookies or browser storage. Use `pb.*` only.
2. Escape user-provided text before putting it into `innerHTML` (see `esc` in `qa-list.html`).
3. Render from state, call `pb.storage.set(state)` after each change, never in a tight loop.
4. Respect `pb.readOnly` and handle rejected promises (show a message, do not fail silently).
5. Validate input and give feedback: focus the field and show a hint instead of doing nothing.
6. Network requests and external scripts are allowed, but never send model data to servers the user did not ask for.
7. Keep state small: store ids and short values, not copies of model content.
8. Test the plugin in the HTML editor (Ctrl+E inside the block). Its preview is read-only, so saved data stays untouched.

## Minimal example

````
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
  b.onclick = () => { s.n++; draw(); pb.storage.set(s).catch((e) => alert(e.message)); };
  draw();
})();
</script>
```
````

## Final check

- [ ] Starts with `await window.pb.ready`
- [ ] `@permissions` lists exactly what is used (`storage`, `model.read`, `model.write`)
- [ ] `@theme` is set when the plugin should look native
- [ ] `pb.readOnly` is respected
- [ ] All user text is escaped before `innerHTML`
- [ ] Rejected promises are handled and visible to the user
- [ ] State stays well below 64 KB
- [ ] Reusable plugins live in a snippet, the block only imports it
in in the HTML editor (Ctrl+E inside the block). Its preview is read-only, so saved data stays untouched.

## Minimal example

````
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
  b.onclick = () => { s.n++; draw(); pb.storage.set(s).catch((e) => alert(e.message)); };
  draw();
})();
</script>
```
````

## Final check

- [ ] Starts with `await window.pb.ready`
- [ ] `@permissions` lists exactly what is used (`storage`, `model.read`, `model.write`)
- [ ] `@theme` is set when the plugin should look native
- [ ] `pb.readOnly` is respected
- [ ] All user text is escaped before `innerHTML`
- [ ] Rejected promises are handled and visible to the user
- [ ] State stays well below 64 KB
- [ ] Reusable plugins live in a snippet, the block only imports it
