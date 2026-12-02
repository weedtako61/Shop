import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminOrder } from '../api/adminTypes';
import type { OrderStatus } from '../../../api/types';
import { adminApi } from '../api/adminEndpoints';
import OrderDetailsPanel from './OrderDetailsPanel';

vi.mock('../api/adminEndpoints', () => ({
  adminApi: {
    order: vi.fn(),
    changeOrderStatus: vi.fn(),
  },
}));

function makeOrder(status: OrderStatus, allowedTransitions: OrderStatus[]): AdminOrder {
  return {
    id: 1,
    order_number: 'AF-1001',
    customer_name: 'Покупатель',
    customer_phone: '+79990000000',
    delivery_address: 'Москва, тестовый адрес',
    comment: null,
    total_amount: 1500,
    status,
    status_label: status,
    created_at: '2026-12-02T00:00:00Z',
    updated_at: '2026-12-02T00:00:00Z',
    items: [],
    status_history: [],
    allowed_transitions: allowedTransitions,
  };
}

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <OrderDetailsPanel orderId={1} onClose={vi.fn()} onNotice={vi.fn()} />
    </QueryClientProvider>,
  );
}

describe('OrderDetailsPanel transitions', () => {
  beforeEach(() => {
    vi.mocked(adminApi.order).mockReset();
    vi.mocked(adminApi.changeOrderStatus).mockReset();
  });

  it('shows only status actions returned by the server', async () => {
    vi.mocked(adminApi.order).mockResolvedValue(makeOrder('shipped', ['delivered']));
    renderPanel();

    expect(await screen.findByRole('button', { name: 'Отметить доставленным' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Подтвердить заказ' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Отменить заказ' })).not.toBeInTheDocument();
  });

  it('does not render status actions when the server returns no allowed transitions', async () => {
    vi.mocked(adminApi.order).mockResolvedValue(makeOrder('delivered', []));
    renderPanel();

    await screen.findByRole('heading', { name: 'AF-1001' });
    expect(screen.queryByRole('button', { name: 'Подтвердить заказ' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Передать в доставку' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Отметить доставленным' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Отменить заказ' })).not.toBeInTheDocument();
  });
});
