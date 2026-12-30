import { useCallback, useEffect, useRef, useState } from 'react';
import type { components } from './api/generated/api';
import { CreateOrderForm } from './components/CreateOrderForm';
import { FilterBar } from './components/FilterBar';
import { OrderList } from './components/OrderList';
import { ScenarioSwitcher } from './components/ScenarioSwitcher';
import { EmptyPanel, ErrorPanel, LoadingPanel } from './components/StatePanels';
import { fetchOrders } from './lib/orders-client';
import type { Order } from './lib/orders-client';
import {
  DEFAULT_SCENARIO,
  DEFAULT_STATUS_FILTER,
  parseUrlState,
  serializeUrlState,
} from './lib/scenario';
import type { OrdersUrlState } from './lib/scenario';

type DemoScenario = components['schemas']['DemoScenario'];
type OrderStatusFilter = components['schemas']['OrderStatusFilter'];

type ListState =
  | { kind: 'loading' }
  | { kind: 'ready'; orders: Order[]; total: number }
  | { kind: 'error'; status: number; message: string };

function readUrlState(): OrdersUrlState {
  return parseUrlState(window.location.search);
}

function sameState(a: OrdersUrlState, b: OrdersUrlState): boolean {
  return a.scenario === b.scenario && a.status === b.status && a.q === b.q;
}

/**
 * The Order Console.
 *
 * Everything the page shows is derived from the URL (`scenario`, `status` and
 * `q`), so a screenshot URL fully determines the rendered state.
 */
export default function App() {
  const [urlState, setUrlState] = useState<OrdersUrlState>(readUrlState);
  const [listState, setListState] = useState<ListState>({ kind: 'loading' });
  const [createdOrders, setCreatedOrders] = useState<Order[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const controllerRef = useRef<AbortController | null>(null);

  const updateUrlState = useCallback((next: OrdersUrlState) => {
    setUrlState((current) => (sameState(current, next) ? current : next));
  }, []);

  // Keep the URL in step with the console state so a screenshot URL is enough
  // to reproduce what is on screen.
  useEffect(() => {
    const search = serializeUrlState(urlState);
    const nextUrl = `${window.location.pathname}${search}`;
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [urlState]);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current?.abort();
    controllerRef.current = controller;

    setListState({ kind: 'loading' });

    void (async () => {
      try {
        const result = await fetchOrders(urlState, controller.signal);
        if (controller.signal.aborted) {
          return;
        }
        if (result.kind === 'success') {
          setListState({
            kind: 'ready',
            orders: result.data.items,
            total: result.data.total,
          });
        } else {
          setListState({
            kind: 'error',
            status: result.status,
            message: result.error.message,
          });
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        const aborted = error instanceof DOMException && error.name === 'AbortError';
        if (aborted) {
          return;
        }
        setListState({
          kind: 'error',
          status: 500,
          message: 'Something went wrong on our side.',
        });
      }
    })();

    return () => {
      controller.abort();
    };
  }, [urlState, reloadToken]);

  const handleScenarioChange = useCallback(
    (scenario: DemoScenario) => {
      setCreatedOrders([]);
      setAnnouncement('');
      updateUrlState({ scenario, status: urlState.status, q: urlState.q });
    },
    [updateUrlState, urlState.q, urlState.status],
  );

  const handleStatusChange = useCallback(
    (status: OrderStatusFilter) => {
      updateUrlState({ scenario: urlState.scenario, status, q: urlState.q });
    },
    [updateUrlState, urlState.q, urlState.scenario],
  );

  const handleQueryChange = useCallback(
    (q: string) => {
      updateUrlState({ scenario: urlState.scenario, status: urlState.status, q });
    },
    [updateUrlState, urlState.scenario, urlState.status],
  );

  const handleClearFilters = useCallback(() => {
    updateUrlState({
      scenario: urlState.scenario,
      status: DEFAULT_STATUS_FILTER,
      q: '',
    });
  }, [updateUrlState, urlState.scenario]);

  const handleRetry = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  const handleCreated = useCallback((order: Order) => {
    setCreatedOrders((current) => [order, ...current]);
  }, []);

  const hasFilters = urlState.status !== DEFAULT_STATUS_FILTER || urlState.q.trim() !== '';

  const orders = listState.kind === 'ready' ? [...createdOrders, ...listState.orders] : [];
  const shownCount = orders.length;
  const totalCount =
    listState.kind === 'ready' ? listState.total + createdOrders.length : 0;

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>

      <header className="site-header">
        <div className="site-header__inner">
          <div className="site-header__identity">
            <h1 className="site-header__title">Order Console</h1>
            <p className="site-header__subtitle">
              Review, filter and create orders. A demo backed by a mocked API.
            </p>
          </div>
          <ScenarioSwitcher
            scenario={urlState.scenario}
            onChange={handleScenarioChange}
          />
        </div>
      </header>

      <main className="app" id="main">
        <section className="panel" aria-labelledby="orders-heading">
          <div className="panel__head">
            <div>
              <h2 className="panel__title" id="orders-heading">
                Orders
              </h2>
              <p className="panel__summary">
                {listState.kind === 'ready'
                  ? `Showing ${shownCount} of ${totalCount} orders`
                  : 'Loading orders…'}
              </p>
            </div>
            <button
              type="button"
              className="button button--primary"
              aria-expanded={formOpen}
              aria-controls="create-order-panel"
              onClick={() => setFormOpen((open) => !open)}
            >
              {formOpen ? 'Close new order form' : 'New order'}
            </button>
          </div>

          <div className="panel__body">
            {formOpen ? (
              <section
                className="create-order"
                id="create-order-panel"
                aria-labelledby="create-order-heading"
              >
                <h3 className="create-order__title" id="create-order-heading">
                  New order
                </h3>
                <CreateOrderForm
                  scenario={urlState.scenario}
                  onCreated={handleCreated}
                  onAnnounce={setAnnouncement}
                />
              </section>
            ) : null}

            <FilterBar
              query={urlState.q}
              status={urlState.status}
              onQueryChange={handleQueryChange}
              onStatusChange={handleStatusChange}
              onClear={handleClearFilters}
            />

            {listState.kind === 'loading' ? <LoadingPanel /> : null}

            {listState.kind === 'error' ? (
              <ErrorPanel
                status={listState.status}
                message={listState.message}
                onRetry={handleRetry}
              />
            ) : null}

            {listState.kind === 'ready' && orders.length === 0 ? (
              <EmptyPanel onClearFilters={handleClearFilters} hasFilters={hasFilters} />
            ) : null}

            {listState.kind === 'ready' && orders.length > 0 ? (
              <OrderList orders={orders} />
            ) : null}
          </div>
        </section>

        <p className="visually-hidden" role="status" aria-live="polite">
          {announcement}
        </p>
      </main>

      <footer className="site-footer">
        <p className="site-footer__text">
          Order Console demo — all customers and orders are fictional.
        </p>
      </footer>
    </>
  );
}

export { DEFAULT_SCENARIO };
