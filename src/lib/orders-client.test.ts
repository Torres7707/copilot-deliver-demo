import { http, HttpResponse } from 'msw';
import type { DefaultBodyType, HttpCustomPredicate, PathParams } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetMockState } from '../mocks/handlers';
import { server } from '../mocks/server';
import { buildOrdersUrl, createOrder, fetchOrders } from './orders-client';
import type { OrdersUrlState } from './scenario';

const isOrdersEndpoint: HttpCustomPredicate<PathParams> = ({ request }) =>
  new URL(request.url).pathname === '/api/orders';

const POPULATED: OrdersUrlState = { scenario: 'populated', status: 'all', q: '' };

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});

afterEach(() => {
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  resetMockState();
});

describe('buildOrdersUrl', () => {
  it('always sends the scenario and the status filter', () => {
    expect(buildOrdersUrl(POPULATED)).toBe('/api/orders?scenario=populated&status=all');
  });

  it('omits an empty search term and trims a real one', () => {
    expect(buildOrdersUrl({ scenario: 'populated', status: 'paid', q: '  Noor  ' })).toBe(
      '/api/orders?scenario=populated&status=paid&q=Noor',
    );
  });
});

describe('fetchOrders', () => {
  it('parses a successful list response', async () => {
    const result = await fetchOrders(POPULATED);

    expect(result.kind).toBe('success');
    if (result.kind !== 'success') {
      throw new Error('expected a successful list result');
    }
    expect(result.data.total).toBe(8);
    expect(result.data.items).toHaveLength(8);
    expect(result.data.items[0]).toEqual({
      id: 'ORD-1001',
      customer: 'Juniper Vale',
      email: 'juniper.vale@example.com',
      status: 'pending',
      itemsCount: 3,
      total: 148.5,
      createdAt: '2024-04-02T10:14:00.000Z',
    });
  });

  it('sends the active filters as query parameters', async () => {
    const requested: string[] = [];
    server.use(
      http.get<PathParams, DefaultBodyType, undefined>(isOrdersEndpoint, ({ request }) => {
        requested.push(request.url);
        return HttpResponse.json({ items: [], total: 0 });
      }),
    );

    const result = await fetchOrders({ scenario: 'populated', status: 'paid', q: 'Noor' });

    expect(result.kind).toBe('success');
    expect(requested).toHaveLength(1);
    const url = new URL(requested[0] ?? '', 'http://localhost');
    expect(url.pathname).toBe('/api/orders');
    expect(url.searchParams.get('scenario')).toBe('populated');
    expect(url.searchParams.get('status')).toBe('paid');
    expect(url.searchParams.get('q')).toBe('Noor');
  });

  it('maps a 403 response to a typed forbidden error', async () => {
    const result = await fetchOrders({ ...POPULATED, scenario: 'forbidden-403' });

    expect(result).toEqual({
      kind: 'error',
      status: 403,
      error: {
        code: 'FORBIDDEN',
        message: 'You do not have permission to view orders.',
      },
    });
  });

  it('maps a 500 response to a typed internal error', async () => {
    const result = await fetchOrders({ ...POPULATED, scenario: 'server-error-500' });

    expect(result).toEqual({
      kind: 'error',
      status: 500,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Something went wrong on our side.',
      },
    });
  });

  it('falls back to a typed error when the error body is not usable', async () => {
    server.use(
      http.get<PathParams, DefaultBodyType, undefined>(isOrdersEndpoint, () =>
        HttpResponse.text('nope', { status: 500 }),
      ),
    );

    const result = await fetchOrders(POPULATED);

    expect(result).toEqual({
      kind: 'error',
      status: 500,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Something went wrong on our side.',
      },
    });
  });

  it('treats a malformed 200 body as an error instead of a list', async () => {
    server.use(
      http.get<PathParams, DefaultBodyType, undefined>(isOrdersEndpoint, () =>
        HttpResponse.json({ items: 'not-an-array' }, { status: 200 }),
      ),
    );

    const result = await fetchOrders(POPULATED);

    expect(result.kind).toBe('error');
  });
});

describe('createOrder', () => {
  it('returns the created order for a valid payload', async () => {
    const result = await createOrder('populated', {
      customer: 'Ada Lovelace',
      email: 'ada.lovelace@example.com',
      itemsCount: 2,
      total: 128.4,
    });

    expect(result.kind).toBe('created');
    if (result.kind !== 'created') {
      throw new Error('expected a created order');
    }
    expect(result.order.id).toBe('ORD-1009');
    expect(result.order.customer).toBe('Ada Lovelace');
    expect(result.order.status).toBe('pending');
  });

  it('returns the field errors reported by the API', async () => {
    const result = await createOrder('populated', {
      customer: '',
      email: 'not-an-email',
      itemsCount: 0,
      total: -1,
    });

    expect(result.kind).toBe('validation');
    if (result.kind !== 'validation') {
      throw new Error('expected a validation result');
    }
    expect(result.error.code).toBe('VALIDATION_ERROR');
    expect(result.error.fieldErrors['customer']).toEqual(['Customer name is required.']);
    expect(result.error.fieldErrors['email']).toEqual(['Enter a valid email address.']);
    expect(result.error.fieldErrors['itemsCount']).toEqual([
      'Order must contain at least one item.',
    ]);
    expect(result.error.fieldErrors['total']).toEqual(['Total cannot be negative.']);
  });

  it('maps a 403 response to a typed forbidden error', async () => {
    const result = await createOrder('forbidden-403', {
      customer: 'Ada Lovelace',
      email: 'ada.lovelace@example.com',
      itemsCount: 2,
      total: 128.4,
    });

    expect(result).toEqual({
      kind: 'error',
      status: 403,
      error: {
        code: 'FORBIDDEN',
        message: 'You do not have permission to view orders.',
      },
    });
  });
});
