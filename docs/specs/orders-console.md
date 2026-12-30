# Order Console

> Status: Delivered
> Owner: @maintainers

## Summary

A responsive order management console that lists orders from a frozen REST contract, supports
status filtering and free-text search, and lets an operator create a new order. All network
traffic is served by Mock Service Worker scenarios so every UI state (populated, empty, loading,
validation error, forbidden, server error) is reachable deterministically from a URL.

## Acceptance Criteria

- **AC-1**: The order list renders the populated dataset with all six columns (order, customer, status, items, total, created), and the summary line reports how many orders are shown out of the total.
- **AC-2**: Filtering by status and searching by free text narrow the visible orders, and the URL reflects the active filters.
- **AC-3**: The loading state announces itself to assistive technology and the empty state offers a way to clear filters.
- **AC-4**: A 403 response shows an access-restricted alert with a retry action; a 500 response shows a server-error alert with a retry action.
- **AC-5**: Creating an order with invalid input shows inline field errors and does not add a row; creating a valid order adds it to the list and announces success.

## UI States

- **Loading**: a `role="status"` live region announcing "Loading orders…" plus decorative skeleton rows.
- **Empty**: a "No orders found" panel with supporting copy and a "Clear filters" action.
- **Error**: a `role="alert"` panel — "Access restricted" for 403 and "Something went wrong" for 500 — each with a "Retry" action.
- **Success**: the populated table (desktop) or card list (mobile), plus an `aria-live="polite"` confirmation after a successful create.

## Responsive Viewports

- `1440x900` (desktop)
- `390x844` (mobile)

## Frozen Contract

- `GET /api/orders` — query `status`, `q`, `scenario`; responses `200 OrderList`, `403 ErrorResponse`, `500 ErrorResponse`.
- `POST /api/orders` — body `CreateOrderRequest`; responses `201 Order`, `400 ValidationError`, `403 ErrorResponse`, `500 ErrorResponse`.
- Source of truth: `schemas/openapi.yaml`; generated types: `src/api/generated/api.ts` (never hand-edited).
- Contract edits are frozen during automated delivery; changes require human approval.

## Out of Scope

- Real authentication, SSO, or MFA integration (authorization is simulated by the `forbidden-403` scenario).
- Server-side pagination, sorting, or persistence beyond the in-memory mock dataset.
- Cross-machine pixel-diff visual regression (screenshots are sha256-stamped evidence, not diffs).
