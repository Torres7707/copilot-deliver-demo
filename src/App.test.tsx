import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import App from './App';
import { resetMockState } from './mocks/handlers';
import { server } from './mocks/server';

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});

afterEach(() => {
  server.resetHandlers();
  window.history.replaceState({}, '', '/');
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  resetMockState();
});

function renderAt(url: string) {
  window.history.replaceState({}, '', url);
  return render(<App />);
}

/**
 * The table and the card list are both in the DOM (the breakpoint is pure CSS),
 * so every order assertion is scoped to one presentation.
 */
async function findOrdersTable(): Promise<HTMLElement> {
  return screen.findByRole('table', { name: 'Orders' }, { timeout: 5000 });
}

function orderRows(table: HTMLElement): HTMLElement[] {
  return within(table).getAllByRole('row');
}

/**
 * Row count of the table as it is rendered right now. The list is replaced
 * while a refetch is in flight, so the count is always read from a fresh query.
 */
function visibleRowCount(): number {
  return orderRows(screen.getByRole('table', { name: 'Orders' })).length;
}

/** The page has a permanent live region plus a loading region; pick the busy one. */
async function findLoadingStatus(): Promise<HTMLElement> {
  const statuses = await screen.findAllByRole('status');
  const loading = statuses.find((element) => /loading/i.test(element.textContent ?? ''));
  expect(loading).toBeDefined();
  return loading as HTMLElement;
}

describe('App', () => {
  it('renders the populated dataset with all six columns and a summary line', async () => {
    renderAt('/?scenario=populated');

    const table = await findOrdersTable();
    expect(await within(table).findByText('ORD-1001')).toBeInTheDocument();
    expect(within(table).getByText('ORD-1008')).toBeInTheDocument();

    for (const header of ['Order', 'Customer', 'Status', 'Items', 'Total', 'Created']) {
      expect(within(table).getByRole('columnheader', { name: header })).toBeInTheDocument();
    }

    // One header row plus one row per order.
    expect(orderRows(table)).toHaveLength(9);
    expect(screen.getByText('Showing 8 of 8 orders')).toBeInTheDocument();
  });

  it('renders the same orders as a card list for the mobile presentation', async () => {
    renderAt('/?scenario=populated');

    expect(await within(await findOrdersTable()).findByText('ORD-1001')).toBeInTheDocument();

    const cards = screen.getAllByRole('listitem');
    expect(cards).toHaveLength(8);
    const firstCard = cards[0] as HTMLElement;
    expect(within(firstCard).getByText('ORD-1001')).toBeInTheDocument();
    for (const label of ['Customer', 'Items', 'Total', 'Created']) {
      expect(within(firstCard).getByText(label)).toBeInTheDocument();
    }
  });

  it('announces the loading state before the list arrives', async () => {
    renderAt('/?scenario=loading');

    const loading = await findLoadingStatus();
    expect(loading).toHaveTextContent('Loading orders…');

    const table = await findOrdersTable();
    expect(within(table).getByText('ORD-1001')).toBeInTheDocument();
    expect(visibleRowCount()).toBe(9);
  });

  it('shows the empty state with a way to clear filters', async () => {
    renderAt('/?scenario=empty');

    expect(
      await screen.findByRole('heading', { name: 'No orders found' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Showing 0 of 8 orders')).toBeInTheDocument();

    const clearButtons = screen.getAllByRole('button', { name: 'Clear filters' });
    expect(clearButtons).toHaveLength(2);
  });

  it('shows an access-restricted alert with a retry action for a 403', async () => {
    const user = userEvent.setup();
    renderAt('/?scenario=forbidden-403');

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByRole('heading', { name: 'Access restricted' })).toBeInTheDocument();
    expect(within(alert).getByText('You do not have permission to view orders.')).toBeInTheDocument();

    await user.click(within(alert).getByRole('button', { name: 'Retry' }));

    const retried = await screen.findByRole('alert');
    expect(within(retried).getByRole('heading', { name: 'Access restricted' })).toBeInTheDocument();
  });

  it('shows a server-error alert with a retry action for a 500', async () => {
    const user = userEvent.setup();
    renderAt('/?scenario=server-error-500');

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
    expect(within(alert).getByText('Something went wrong on our side.')).toBeInTheDocument();

    await user.click(within(alert).getByRole('button', { name: 'Retry' }));

    const retried = await screen.findByRole('alert');
    expect(within(retried).getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
  });

  it('narrows the list by status filter and reflects it in the URL', async () => {
    const user = userEvent.setup();
    renderAt('/?scenario=populated');
    const table = await findOrdersTable();
    await within(table).findByText('ORD-1001');

    await user.selectOptions(screen.getByLabelText('Filter by status'), 'paid');

    await waitFor(() => {
      expect(visibleRowCount()).toBe(3);
    });
    const filtered = screen.getByRole('table', { name: 'Orders' });
    expect(within(filtered).getByText('ORD-1002')).toBeInTheDocument();
    expect(within(filtered).getByText('ORD-1006')).toBeInTheDocument();
    expect(within(filtered).queryByText('ORD-1001')).not.toBeInTheDocument();
    expect(screen.getByText('Showing 2 of 8 orders')).toBeInTheDocument();
    expect(window.location.search).toContain('status=paid');
  });

  it('narrows the list by free-text search and reflects it in the URL', async () => {
    const user = userEvent.setup();
    renderAt('/?scenario=populated');
    const table = await findOrdersTable();
    await within(table).findByText('ORD-1001');

    await user.type(screen.getByLabelText('Search orders'), 'Noor');

    await waitFor(() => {
      expect(visibleRowCount()).toBe(2);
    });
    const filtered = screen.getByRole('table', { name: 'Orders' });
    expect(within(filtered).getByText('ORD-1006')).toBeInTheDocument();
    expect(screen.getByText('Showing 1 of 8 orders')).toBeInTheDocument();
    expect(window.location.search).toContain('q=Noor');
  });

  it('shows inline field errors for an invalid create and adds no row', async () => {
    const user = userEvent.setup();
    renderAt('/?scenario=validation-error');
    const table = await findOrdersTable();
    await within(table).findByText('ORD-1001');

    await user.click(screen.getByRole('button', { name: 'New order' }));
    await user.type(screen.getByLabelText('Email address'), 'not-an-email');
    await user.click(screen.getByRole('button', { name: 'Create order' }));

    expect(await screen.findByText('Customer name is required.')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Order must contain at least one item.')).toBeInTheDocument();
    expect(screen.getByText('Total cannot be negative.')).toBeInTheDocument();
    expect(screen.getByLabelText('Customer name')).toHaveAttribute('aria-invalid', 'true');
    expect(orderRows(table)).toHaveLength(9);
    expect(screen.getByText('Showing 8 of 8 orders')).toBeInTheDocument();
  });

  it('adds a valid created order to the list and announces it', async () => {
    const user = userEvent.setup();
    renderAt('/?scenario=populated');
    const table = await findOrdersTable();
    await within(table).findByText('ORD-1001');

    await user.click(screen.getByRole('button', { name: 'New order' }));
    await user.type(screen.getByLabelText('Customer name'), 'Ada Lovelace');
    await user.type(screen.getByLabelText('Email address'), 'ada.lovelace@example.com');
    await user.type(screen.getByLabelText('Number of items'), '2');
    await user.type(screen.getByLabelText('Total (USD)'), '128.4');
    await user.click(screen.getByRole('button', { name: 'Create order' }));

    expect(await within(table).findByText('ORD-1009')).toBeInTheDocument();
    expect(within(table).getByText('Ada Lovelace')).toBeInTheDocument();
    expect(visibleRowCount()).toBe(10);
    expect(screen.getByText('Showing 9 of 9 orders')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        'Order ORD-1009 created for Ada Lovelace.',
      );
    });
  });
});
