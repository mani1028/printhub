# Agent instructions (PrintHub)

Automatic SaaS Engineering stop-hook and per-turn `project_guard` runs are **off** for this repository. See `.engineering/saas-gate.disabled`.

Run full gates only when asked, or before release:

```bash
python3 ~/.saas-engineering/project_guard.py run --project . --stage change
```

For routine edits, building the touched app is enough unless the user requests more.