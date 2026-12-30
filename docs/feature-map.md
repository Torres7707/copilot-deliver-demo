# Feature Map

Track user-facing features, their frozen specs, primary routes, and verification coverage.

| Feature | Spec | Entry Route / Surface | Contract Type | E2E Coverage | Status |
| --- | --- | --- | --- | --- | --- |
| Order Console | `docs/specs/orders-console.md` | `/?scenario=populated` | `generated-from-schema` | `tests/e2e/orders-console.spec.ts` | Delivered |
| Order Export | `docs/specs/order-export.md` | `/?scenario=populated` | `generated-from-schema` | _Not yet implemented_ | Ready for delivery |

## Notes

- The demo scenario switch (`?scenario=`) selects which Mock Service Worker fixture serves
  `GET /api/orders`: `populated`, `empty`, `loading`, `validation-error`, `forbidden-403`,
  `server-error-500`.
- Both viewports (`1440x900` desktop and `390x844` mobile) are exercised by the E2E suite.
