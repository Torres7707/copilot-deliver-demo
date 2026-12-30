---
name: deliver-spec-seams
description: Clarify ambiguous specs, map architectural seams, run a blindspot pass, and emit a structured Stage 0 readiness verdict.
---

# Spec Seams & Stage 0 Disambiguation

Use this skill before writing implementation code or acceptance tests.

## Workflow
1. **Parse requirements**: List every `AC-N` item, UI state (loading, empty, error, success), responsive viewport (`1440x900`, `390x844`), frozen contract, and out-of-scope boundary.
2. **Architectural seam mapping**: Identify the minimal public interfaces, data boundaries, and state transitions affected. Confirm no unapproved contract edits are required.
3. **Multi-round decision tree**: When behavior is underspecified, group questions into crisp, mutually exclusive choices and mark one option as `recommended: true`. Prefer a single focused round over open-ended prose.
4. **Blindspot pass**: Check authorization (`401`/`403`), validation errors, empty collections, slow/failed network responses, concurrency/double-submit, keyboard accessibility, and rollback safety.
5. **Record Stage 0 checkpoint**: Run `copilot-deliver checkpoint --run <runId> --stage 0 --status clear --summary "<summary>"` (or `--status needs_clarification --questions-json "<json>"`, or `--status contract_conflict --reason "<reason>"`), and include the JSON verdict in your response:

```json
{
  "status": "clear",
  "summary": "Spec and contract define all required states and boundaries.",
  "blindspots": [],
  "risks": []
}
```

When clarification is required, set `"status": "needs_clarification"` and provide at least one structured question:

```json
{
  "status": "needs_clarification",
  "summary": "Missing decision on error rendering for forbidden responses.",
  "questions": [
    {
      "id": "q1",
      "question": "How should HTTP 403 responses be presented?",
      "options": [
        { "label": "Inline permission banner", "value": "inline-banner", "recommended": true },
        { "label": "Redirect to forbidden page", "value": "redirect" }
      ],
      "reason": "The spec defines 401 redirect behavior but omits 403."
    }
  ],
  "blindspots": ["403 response UX"],
  "risks": []
}
```

## Guardrails
- Do not fabricate backend fields, error codes, or default business rules.
- Do not edit application code during Stage 0 review.
