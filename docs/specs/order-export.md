# Order Export

> Status: Ready for delivery (not yet implemented)
> Owner: @maintainers

## Summary

Operators can see an aggregate summary of the currently visible orders and export exactly those
orders to a CSV file. The summary and the export both reflect the active status filter and search
term, so what the operator sees is what they download.

## Acceptance Criteria

- **AC-1**: A summary bar above the order list shows the visible order count, the summed order total, and the summed item count, and all three values update whenever the status filter or search term changes.
- **AC-2**: An "Export CSV" control downloads a file named `orders.csv` whose header row is `id,customer,email,status,itemsCount,total,createdAt` and whose data rows contain exactly the currently visible orders in the order they are displayed.
- **AC-3**: CSV values are escaped so a customer name containing a comma, a double quote, or a newline still produces one correctly quoted field per column.
- **AC-4**: The export control is disabled with an accessible explanation when there are no visible orders, and it is unavailable in the loading, forbidden, and server-error states.

## UI States

- **Loading**: the summary bar and export control render as disabled placeholders until the list resolves.
- **Empty**: the summary bar shows zero counts and the export control is disabled with an accessible explanation.
- **Error**: in the 403 and 500 states the summary bar and export control are not rendered.
- **Success**: the summary bar shows live aggregates and the export control downloads the visible rows.

## Responsive Viewports

- `1440x900` (desktop)
- `390x844` (mobile)

## Frozen Contract

- Reuses the existing `GET /api/orders` contract and the `Order` schema from `schemas/openapi.yaml`.
- No new endpoints, fields, or schema changes are required or permitted.
- CSV generation is entirely client-side.

## Out of Scope

- Server-side export endpoints, streaming, or scheduled exports.
- Additional export formats such as XLSX or PDF.
- Persisting export history or audit logs.
