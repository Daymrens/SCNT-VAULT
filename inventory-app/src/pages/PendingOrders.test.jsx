import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { onSnapshot } from 'firebase/firestore';
import PendingOrders from './PendingOrders';

vi.mock('../firebase/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(), query: vi.fn(), where: vi.fn(), onSnapshot: vi.fn(() => vi.fn()),
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const mount = () => render(<MemoryRouter><PendingOrders /></MemoryRouter>);
const deliver = orders => act(() => onSnapshot.mock.calls[0][1]({
  docs: orders.map(o => ({ id: o.id, data: () => o })),
}));

describe('Pending Orders', () => {
  it('lists website orders, filters them, and offers fulfillment or reorder links', () => {
    mount();
    deliver([
      { id: 'online-1', orderNumber: 'SCNT-001', customerName: 'Reyah', status: 'processing', posReady: true, items: [{ name: 'Eros', quantity: 2, price: 220 }] },
      { id: 'done', orderNumber: 'SCNT-002', posHandled: true },
      { id: 'fulfilled', orderNumber: 'SCNT-003', fulfilled: true },
    ]);
    expect(screen.getByText('SCNT-001')).toBeInTheDocument();
    expect(screen.getByText('SCNT-002')).toBeInTheDocument();
    expect(screen.getByText('SCNT-003')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Complete in POS' })).toHaveAttribute('href', '/pos?posOrder=online-1');
    expect(screen.getAllByRole('link', { name: 'Reorder in POS' })).toHaveLength(3);
    expect(screen.getByText('₱440.00')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search website orders'), { target: { value: 'missing' } });
    expect(screen.getByText('No matching orders.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search website orders'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Filter website orders by status'), { target: { value: 'processing' } });
    expect(screen.queryByText('SCNT-002')).not.toBeInTheDocument();
    deliver([]);
    expect(screen.getByText('No matching orders.')).toBeInTheDocument();
  });

  it('reports subscription failures instead of an empty successful result', () => {
    mount();
    act(() => onSnapshot.mock.calls[0][2](new Error('permission-denied')));
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to load pending orders');
  });
});
