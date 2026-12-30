import type { components } from '../api/generated/api';
import { formatCurrency, formatDate } from '../lib/format';
import { StatusBadge } from './StatusBadge';

export type Order = components['schemas']['Order'];

interface OrderListProps {
  orders: readonly Order[];
}

/**
 * One data set, two presentations.
 *
 * The table is the desktop view; below 900px the very same orders are shown as
 * a card list. The switch is pure CSS (see `styles/app.css`), so there is no
 * JavaScript breakpoint and no layout shift on resize.
 */
export function OrderList({ orders }: OrderListProps) {
  return (
    <>
      <div className="table-scroll" role="region" aria-label="Orders table" tabIndex={0}>
        <table className="orders-table">
          <caption className="visually-hidden">Orders</caption>
          <thead>
            <tr>
              <th scope="col">Order</th>
              <th scope="col">Customer</th>
              <th scope="col">Status</th>
              <th scope="col" className="numeric">
                Items
              </th>
              <th scope="col" className="numeric">
                Total
              </th>
              <th scope="col">Created</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id}>
                <th scope="row" className="orders-table__id">
                  {order.id}
                </th>
                <td>
                  <span className="customer__name">{order.customer}</span>
                  <span className="customer__email">{order.email}</span>
                </td>
                <td>
                  <StatusBadge status={order.status} />
                </td>
                <td className="numeric">{order.itemsCount}</td>
                <td className="numeric">{formatCurrency(order.total)}</td>
                <td>{formatDate(order.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="order-cards">
        {orders.map((order) => (
          <li key={order.id} className="order-card">
            <div className="order-card__head">
              <span className="order-card__id">{order.id}</span>
              <StatusBadge status={order.status} />
            </div>
            <dl className="order-card__details">
              <div className="order-card__row">
                <dt>Customer</dt>
                <dd>
                  <span className="customer__name">{order.customer}</span>
                  <span className="customer__email">{order.email}</span>
                </dd>
              </div>
              <div className="order-card__row">
                <dt>Items</dt>
                <dd className="numeric">{order.itemsCount}</dd>
              </div>
              <div className="order-card__row">
                <dt>Total</dt>
                <dd className="numeric">{formatCurrency(order.total)}</dd>
              </div>
              <div className="order-card__row">
                <dt>Created</dt>
                <dd>{formatDate(order.createdAt)}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
