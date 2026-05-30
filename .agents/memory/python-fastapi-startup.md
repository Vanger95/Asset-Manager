---
name: Python FastAPI startup gotchas
description: Four crashes encountered migrating api-server from Node/Express to Python/FastAPI — annotation runtime eval, f-string backslash, stripe API rename, and workflow absolute path.
---

# Python FastAPI startup gotchas

## Rule 1: `from __future__ import annotations` in all Python files with `X | None` annotations

**Why:** Module-level variable annotations like `_client: chromadb.PersistentClient | None = None` are evaluated at import time. If the left side is a factory function (not a class), `function | None` raises `TypeError: unsupported operand type(s) for |`. Same applies to `AsyncOpenAI | None`.

**How to apply:** Add `from __future__ import annotations` as the first line of every `.py` file that uses `X | None` or complex type unions. This defers all annotation evaluation to string mode.

## Rule 2: No backslash escapes inside f-string `{}` expressions

**Why:** Python disallows backslashes inside f-string expressions (the `{...}` part). Code like `f"...{d[\"key\"]}..."` is a SyntaxError even on Python 3.12.

**How to apply:** Extract the value to a local variable before the f-string: `val = d["key"]; f"...{val}..."`.

## Rule 3: Workflow `run` commands must use absolute paths

**Why:** The Replit workflow runner's working directory is NOT the workspace root. A command like `cd artifacts/api-server && python main.py` fails with `bash: cd: artifacts/api-server: No such file or directory`.

**How to apply:** Use `/home/runner/workspace/artifacts/api-server` as the absolute path in `artifact.toml` dev run commands. Edit via `verifyAndReplaceArtifactToml`.

## Rule 4: Disable uvicorn `reload=True` in workflow context

**Why:** Hot-reload mode starts WatchFiles, which detects files changed during startup (e.g. `.pyc` files generated on first import) and triggers an immediate restart loop. The workflow health check sees a restart and marks the task failed.

**How to apply:** Set `reload=False` in `uvicorn.run()`. The Replit workflow already handles process restarts.
