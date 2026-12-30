import { delay, http, HttpResponse } from 'msw';
import type { DefaultBodyType, HttpCustomPredicate, PathParams } from 'msw';
import { filterOrders } from '../lib/filter';
import { parseScenario, parseStatusFilter } from '../lib/scenario';
import {
  hasFieldErrors,
  toCreateOrderRequest,
  validateCreateOrder,
} from '../lib/validation';
import { ORDERS } from './data';
import type {
  CreateOrderRequest,
  ErrorResponse,
  Order,
  OrderList,
  ValidationError,
} from './data';

const FORBIDDEN: ErrorResponse = {
  code: 'FORBIDDEN',
  message: 'You do not have permission to view orders.',
};

const INTERNAL_ERROR: ErrorResponse = {
  code: 'INTERNAL_ERROR',
  message: 'Something went wrong on our side.',
};

const VALIDATION_MESSAGE = 'Please fix the highlighted fields.';

/** Long enough for the loading skeleton to be observable in tests. */
const LOADING_DELAY_MS = 1200;

const FIRST_CREATED_ORDER_ID = 1009;
const CREATED_AT_EPOCH_MS = Date.UTC(2024, 4, 22, 9, 0, 0);
const CREATED_AT_STEP_MS = 60_000;

let createdOrderCount = 0;

/** Resets the deterministic id counter used by `POST /api/orders`. */
export function resetMockState(): void {
  createdOrderCount = 0;
}

function nextCreatedOrder(payload: CreateOrderRequest): Order {
  const index = createdOrderCount;
  createdOrderCount += 1;
  return {
    id: `ORD-${FIRST_CREATED_ORDER_ID + index}`,
    customer: payload.customer,
    email: payload.email,
    status: 'pending',
    itemsCount: payload.itemsCount,
    total: payload.total,
    createdAt: new Date(CREATED_AT_EPOCH_MS + index * CREATED_AT_STEP_MS).toISOString(),
  };
}

/**
 * Matches `/api/orders` on any origin, so the same handlers serve the service
 * worker in the browser and `setupServer` in Node tests.
 */
const isOrdersEndpoint: HttpCustomPredicate<PathParams> = ({ request }) =>
  new URL(request.url).pathname === '/api/orders';

function listOrders(url: URL): OrderList {
  const status = parseStatusFilter(url.searchParams.get('status'));
  const q = url.searchParams.get('q') ?? '';
  return {
    items: filterOrders(ORDERS, { status, q }),
    total: ORDERS.length,
  };
}

async function readRequestBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

type OrdersResponseBody = OrderList | Order | ErrorResponse | ValidationError;

function jsonResponse(body: OrdersResponseBody, status: number): Response {
  return HttpResponse.json(body, { status });
}

function validationResponse(fieldErrors: Record<string, string[]>): Response {
  const body: ValidationError = {
    code: 'VALIDATION_ERROR',
    message: VALIDATION_MESSAGE,
    fieldErrors,
  };
  return jsonResponse(body, 400);
}

async function handleListOrders({ request }: { request: Request }): Promise<Response> {
  const url = new URL(request.url);
  const scenario = parseScenario(url.searchParams.get('scenario'));

  if (scenario === 'forbidden-403') {
    return jsonResponse(FORBIDDEN, 403);
  }

  if (scenario === 'server-error-500') {
    return jsonResponse(INTERNAL_ERROR, 500);
  }

  if (scenario === 'loading') {
    await delay(LOADING_DELAY_MS);
  }

  if (scenario === 'empty') {
    // The dataset exists, nothing matches: this is the "no results" state.
    return jsonResponse({ items: [], total: ORDERS.length }, 200);
  }

  // `validation-error` only applies to POST; GET serves the populated list.
  return jsonResponse(listOrders(url), 200);
}

async function handleCreateOrder({ request }: { request: Request }): Promise<Response> {
  const url = new URL(request.url);
  const scenario = parseScenario(url.searchParams.get('scenario'));

  if (scenario === 'forbidden-403') {
    return jsonResponse(FORBIDDEN, 403);
  }

  if (scenario === 'server-error-500') {
    return jsonResponse(INTERNAL_ERROR, 500);
  }

  const body = await readRequestBody(request);
  const fieldErrors = validateCreateOrder(body);
  const payload = toCreateOrderRequest(body);

  // The scenario forces the error path even when the body happens to be valid.
  if (scenario === 'validation-error' || hasFieldErrors(fieldErrors) || payload === null) {
    return validationResponse(fieldErrors);
  }

  return jsonResponse(nextCreatedOrder(payload), 201);
}

export const handlers = [
  http.get<PathParams, DefaultBodyType, undefined>(isOrdersEndpoint, handleListOrders),
  http.post<PathParams, DefaultBodyType, undefined>(isOrdersEndpoint, handleCreateOrder),
];
