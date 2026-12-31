---
name: grill-spec
description: Use before /deliver to turn a PM or user natural-language request into a confirmed, docs/specs-ready spec through a design-tree grilling interview.
---

# Grill Spec

Use this skill **before `/deliver`** to turn a PM or user natural-language request into a
confirmed spec that is ready for `docs/specs/`. The interview produces shared understanding first;
the written spec is the contract that `/deliver` starts from.

## Division of responsibility

- **`grill-spec` (before `/deliver`, request -> contract):** elicits decisions from the PM or user,
  investigates repository facts, and drafts a complete spec against `docs/specs/_template.md`.
- **`deliver-spec-seams` (Stage 0 of `/deliver`, contract completeness review):** reads the
  already-written spec, reviews AC/UI/contract/out-of-scope completeness, maps seams, and reports
  `clear` / `needs_clarification` / `contract_conflict`. This interview does not replace Stage 0,
  and Stage 0 does not replace this interview.
- Once an approved spec is in `docs/specs/`, it is protected and frozen by sha during `/deliver`.
  Do not modify it during delivery without explicit human approval.

## Method: design tree and frontier rounds

Model the spec as a **design tree**: every decision branches into the decisions that depend on
it. Work the tree in **rounds**.

- The **frontier** is every open decision whose prerequisites are already settled - the questions
  you can ask now without guessing at answers you have not heard yet.
- Ask the **whole frontier in one round**. Number each question (`Q1`, `Q2`, ...), give a
  recommended answer, and word each question so that answering **"yes" accepts your
  recommendation**.
- **Wait for the user's answers before recomputing the frontier.** Answers settle decisions,
  push the frontier outward, and unblock dependent questions. Any question whose answer depends
  on another question still open in this round belongs to a later round.
- Repeat until the **frontier is empty**: every branch has been visited and nothing is silently
  assumed.
- When the frontier is empty, obtain **explicit confirmation of shared understanding** before
  moving on to the draft.

Format a round like this:

```text
**Q1 - <question title>**: <question body, including concrete choices and trade-offs>

Recommended answer: <your recommended answer>

---

**Q2 - <question title>**: <question body>

Recommended answer: <your recommended answer>
```

### Facts are your job; decisions are the user's

Investigate environmental and code facts yourself rather than asking the user: repository files,
`docs/specs/` (including `_template.md`), `docs/feature-map.md`, `schemas/openapi.yaml`, existing
source code, tests, mock scenarios, routes, and tool output. Do not block the rest of a round on a
fact lookup; questions downstream of an unresolved fact wait for the next round while every other
answerable question is asked now. Never invent a fact or a business rule; if a fact cannot be
established from the repository, say what you checked and make it a question.

## What to grill (anchored to `docs/specs/_template.md`)

Walk every branch of the design tree against the template sections and cover at least:

1. **Summary** - target user, the scenario or problem, and the expected outcome in 2-3 sentences.
   Ask who the user is, what they do today, and what changes for them.
2. **Acceptance Criteria** - for **each request**, a testable, observable `AC-N` statement with a
   concrete expected result. Confirm how each criterion will be observed (UI, URL,
   request/response, downloaded file, etc.) and reject vague or unverifiable wording.
3. **UI States** - loading, empty, error (including the `403` and `500` boundary states), and
   success. Confirm exact copy or controls, retry behavior, accessibility/live-region behavior,
   and whether the feature renders, disables, or hides itself in each state.
4. **Responsive Viewports** - confirm behavior at `1440x900` (desktop) and `390x844` (mobile).
5. **Frozen Contract** - which existing endpoints, schemas, and shared types from
   `schemas/openapi.yaml` are reused or extended, and whether new endpoints, fields, or error
   codes are required. Contract edits are frozen during automated delivery and require human
   approval; surface any contract change as an explicit user decision rather than assuming it.
6. **Out of Scope** - explicit non-goals and deferred decisions, so delivery does not expand
   beyond the agreed contract.

Also grill for:

- **Conflicts with existing functionality** - check existing specs, the feature map, the contract,
  routes, components, and tests; surface conflicts and their resolution as questions instead of
  silently overriding current behavior.
- **Frozen contract decisions** - reuse versus change, and any human approval needed.
- **Out-of-scope decisions** - confirm every excluded capability with the user.

Do not invent business rules, field names, error codes, priority logic, or copy. When the request
is underspecified, ask.

## Final draft and write gate

When the frontier is empty and the user confirms shared understanding:

1. Present a **complete, template-shaped draft** in chat using every section of
   `docs/specs/_template.md`: `# Feature Title`, status/owner, `## Summary`,
   `## Acceptance Criteria` (`AC-1`, `AC-2`, ...), `## UI States`, `## Responsive Viewports`,
   `## Frozen Contract`, and `## Out of Scope`. Propose the target path under `docs/specs/`.
2. **Do not write the spec automatically.** Present it for user review and wait.
3. Only after **explicit user approval** write the approved draft to `docs/specs/<slug>.md`
   (and nothing else).

## Guardrails

- Do not invent business rules or repository facts.
- Do not modify application code, tests, schemas, generated files, configs, or existing specs.
- Do not write to `docs/specs/` without explicit user approval.
- Once an approved spec is in `docs/specs/`, it is protected/frozen by sha during `/deliver`;
  do not modify it during delivery without human approval.
- Keep the interview in rounds; do not pull later-round questions into the current frontier.
