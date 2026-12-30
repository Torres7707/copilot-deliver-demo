# Feature Title

> Status: Draft
> Owner: @your-org/maintainers

## Summary

Describe the user problem and expected outcome in 2–3 sentences.

## Acceptance Criteria

- **AC-1**: Describe the primary user flow and verifiable expected result.
- **AC-2**: Describe the key error or boundary behavior and verifiable expected result.

## UI States

- **Loading**: Define skeleton, spinner, or pending control behavior.
- **Empty**: Define copy and primary call-to-action when no records exist.
- **Error**: Define inline/banner messaging and retry behavior for failures (`401`, `403`, `5xx`).
- **Success**: Define confirmation feedback and final rendered state.

## Responsive Viewports

- `1440x900` (desktop)
- `390x844` (mobile)

## Frozen Contract

- Endpoints / schemas / shared types required before implementation starts:
  - Example: `GET /api/example` returning `{ items: ExampleItem[] }`
- Contract edits are frozen during automated delivery; changes require human approval.

## Out of Scope

- Live SSO / MFA provider integration tests (mocked auth boundaries only).
- Unrelated refactoring or visual redesign outside the criteria above.
