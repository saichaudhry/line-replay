# Prompt log: Line Replay (Project 3)

## Tools and models: which tool did which job
| Tool | Model | Used for |
| --- | --- | --- |
| Claude Code (CLI, terminal) | Claude Opus 5.5 | Probing the Kalshi API, scaffolding, backend `api/`, React components, CI |
| `kalshi-lookup` MCP server (my HW8 toolkit) | n/a | Live Kalshi tickers and raw field names before writing API code |
| `submission-check` skill (my HW8 toolkit) | n/a | Checking the repo against the brief before submitting |
| Me, by hand | n/a | `src/lib/movement.js` (the analysis), its extra tests, README prose, REFLECTION.md |

<!-- Sai: add any other tools you use (Codex as a reviewer, ChatGPT in the browser, etc.) and what each was for. -->

## Process timeline

### 2026-11-07/08: groundwork (HW8, before the project window)
Python CLI in `groundwork/` (`snapshot.py`, `report.py`). It records Kalshi NFL prices when I run it
and reports the change. Its SPEC is `groundwork/SPEC-groundwork.md`. Built with Claude Code during HW8.

### 2026-11-29: choosing the project, spec, scaffold

**Prompt 1** (Claude Code, verbatim): my whole message was the Project 3 brief pasted from the
course page, with no other words.

Claude found `~/p3-line-tracker` (my HW8 groundwork) and `~/directional-terminal` and checked my past
submissions (Gridiron Board, The Sharp) for overlap. It also confirmed that Kalshi's public candlestick
endpoint has hourly history going back at least a week (and 1-minute candles for the last day) without
a key, which means a line-movement app has data on day one. It asked me four questions instead of
starting to build. My answers, verbatim from the picker:

> Project: "Line tracker → web app (Recommended)"
> Which core piece will you write by hand: "Movement analysis (Recommended)"
> Stack: "Vite+React on Vercel (Recommended)"
> Publishing: "Yes, create it"

<!-- Sai: one or two sentences on WHY you picked these, in your own words. -->

Claude then drafted `SPEC.md` from those answers (labeled as a draft at the top), moved the HW8 code
into `groundwork/`, and scaffolded the app.

<!--
Template for later entries. Paste your prompts VERBATIM: don't let Claude summarize them.

### 2026-11-DD: <what you worked on>
**Prompt N** (tool, model):
> exact text

What happened / what I kept / what I changed and why:
-->

## What I wrote or substantially modified myself
<!-- Sai fills this in as you go: file, function, and what you did. -->
- `src/lib/movement.js`: 
