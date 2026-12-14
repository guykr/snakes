# Snake Rush

Read the relevant gameplay section in [README.md](README.md) before changing a rule.
Check `git status -sb` and `git worktree list` first. Use a separate branch for
each task. Continue on the assigned branch or create `codex/<task>` from the
intended base before editing. Keep commits off `main`. Use separate worktrees
for concurrent tasks so switching branches cannot disrupt another session.

Stage explicit paths and make small local commits as you go. Preserve unrelated
work, `.codex-attachments/` and existing `previews/`. Build and test output stays
out of Git.

<!-- codebase-memory-mcp:start -->
# Codebase Knowledge Graph (codebase-memory-mcp)

This project uses codebase-memory-mcp to maintain a knowledge graph of the codebase.
ALWAYS prefer MCP graph tools over grep/glob/file-search for code discovery.

## Priority Order
1. `search_graph` — find functions, classes, routes, variables by pattern
2. `trace_path` — trace who calls a function or what it calls
3. `get_code_snippet` — read specific function/class source code
4. `query_graph` — run Cypher queries for complex patterns
5. `get_architecture` — high-level project summary

## When to fall back to grep/glob
- Searching for string literals, error messages, config values
- Searching non-code files (Dockerfiles, shell scripts, configs)
- When MCP tools return insufficient results

## Examples
- Find a handler: `search_graph(name_pattern=".*OrderHandler.*")`
- Who calls it: `trace_path(function_name="OrderHandler", direction="inbound")`
- Read source: `get_code_snippet(qualified_name="pkg/orders.OrderHandler")`
<!-- codebase-memory-mcp:end -->

## Where to change the game

Use `list_projects` to find this checkout by path. If missing, run `index_repository`
on its root. Try `search_graph` with `name_pattern="^(frame|step|game)$"`.
Check source for dynamic calls such as animation callbacks.

| Area | Start here | Closest tests under `test/` |
| --- | --- | --- |
| Input, menus, HUD, storage and sound | `index.html`, `src/style.css`, `src/main.js`, `src/audio.js` | `controls.spec.js` |
| Movement, AI, collisions, powers, scoring and layers | `Snake` and `World` in `src/world.js` | `world.test.js` |
| Food indexing and obstacle contact | `src/food.js`, `src/obstacles.js` | `world.test.js`, `obstacles.test.js` |
| Camera, resolution, canvas art and transitions | `src/render.js`, `src/art.js`, `src/sky.js`, `src/dive.js` | `dive.test.js`, `controls.spec.js` |
| Offline packaging | `vite.config.js`, `public/` | `standalone.spec.js` |

In `main.js`, `frame` reads controls, advances `World.step()` in fixed 1/120 s
ticks, consumes events in `feedback()`, then draws with `Renderer.game()`.
Keep rules independent of frame rate and the DOM. Respect layer boundaries
and reduced motion. Keep `dist/index.html` playable alone over `file://`.

## Verification

See [Development](README.md#development) for setup. Run `npm run dev` for live edits.
Pick a focused check while iterating, then run `npm run check` for game changes.

- `node --test test/obstacles.test.js` runs one simulation file.
- `node --test --test-name-pattern="Ghost Drain" test/world.test.js` selects a rule.
- `npx playwright test controls.spec.js -g "phone rendering"` starts its own dev server.
- `npm run test:browser -- standalone.spec.js` rebuilds before testing the isolated HTML.
- For visual changes, compare `npm run capture` before and after at both sizes.
  Exercise changed states beyond the opening scene separately.

Use `new World(0, false)` for isolated simulation fixtures and advance with
`step()`. Control random spawns that could affect assertions. Browser tests
expose `window.round` in `controls.spec.js` only. Keep test hooks out of the build.
