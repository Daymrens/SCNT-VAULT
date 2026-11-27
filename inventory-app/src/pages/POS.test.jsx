import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, cleanup, act, within } from '@testing-library/react';
import POS from './POS';

const h = vi.hoisted(() => ({
  getOrder: vi.fn(),
  updateOrder: vi.fn(),
  showToast: vi.fn(),
  setSearchParams: vi.fn(),
  products: [{ id: 'p1', Name: 'Eros', Brand: 'SCNT', SellingPrice: 220, Price: 220, ResellerPrice: 160, Stock: 20 }],
  customers: [],
  resellers: [{ id: 'r1', Name: 'Juday', Email: 'juday@reseller.com', DiscountRate: 10, IsActive: true }],
  settings: { testerKit: { pcs: 100 }, paymentMethods: ['Cash'], loyaltyEarnRate: 1, loyaltyTiers: {} },
}));

vi.mock('react-router-dom', async (importOriginal) => ({
  ...await importOriginal(),
  useSearchParams: () => [new URLSearchParams({ reorderOrder: 'order-1' }), h.setSearchParams],
}));
vi.mock('../contexts/DataContext', () => ({
  useData: () => ({
    products: h.products, customers: h.customers, resellers: h.resellers,
    addSale: vi.fn(), adjustStock: vi.fn(), updateOrder: h.updateOrder, getOrder: h.getOrder, loading: false,
  }),
}));
vi.mock('../contexts/SettingsContext', () => ({ useSettings: () => ({ settings: h.settings }) }));
vi.mock('../components/shared/Toast', () => ({ useToast: () => ({ showToast: h.showToast }) }));
vi.mock('../components/shared/BarcodeScanner', () => ({ default: () => null }));
vi.mock('../firebase/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({ Timestamp: { fromDate: v => v }, doc: vi.fn(), updateDoc: vi.fn(), increment: vi.fn() }));
vi.mock('../utils/invoice', () => ({ generateInvoice: vi.fn() }));
vi.mock('../utils/numbers', () => ({ nextInvoiceNumber: vi.fn() }));

const select = idx => screen.getAllByRole('combobox')[idx];

beforeEach(() => {
  localStorage.clear();
  h.getOrder.mockReset();
  h.updateOrder.mockReset();
  h.showToast.mockReset();
  h.setSearchParams.mockReset();
});
afterEach(() => cleanup());

describe('POS reorder', () => {
  it('loads a website reseller order as a reseller and preselects the matching reseller', async () => {
    h.getOrder.mockResolvedValue({
      id: 'order-1', OrderNumber: 'SCNT-R-1', isReseller: true, resellerEmail: 'juday@reseller.com',
      customerName: 'Juday', items: [{ name: 'Eros', quantity: 2, price: 160 }],
    });
    await act(async () => { render(<POS />); });

    await waitFor(() => expect(screen.getByDisplayValue('2')).toBeInTheDocument());
    expect(select(0)).toHaveValue('reseller');
    expect(select(1)).toHaveValue('r1');
    expect(screen.getAllByText('Eros').length).toBeGreaterThan(0);
  });

  it('keeps the cart when customer type changes and reprices it for the new type', async () => {
    h.getOrder.mockResolvedValue({
      id: 'order-1', OrderNumber: 'SCNT-001', customerName: 'Reyah',
      items: [{ name: 'Eros', quantity: 2, price: 220 }],
    });
    await act(async () => { render(<POS />); });

    await waitFor(() => expect(screen.getByDisplayValue('2')).toBeInTheDocument());
    expect(select(0)).toHaveValue('retail');

    fireEvent.change(select(0), { target: { value: 'reseller' } });
    expect(screen.getByDisplayValue('2')).toBeInTheDocument();
    expect(screen.queryByText('Cart is empty')).not.toBeInTheDocument();
    expect(select(0)).toHaveValue('reseller');
    expect(screen.getAllByText('₱320')).toHaveLength(3); // item line + subtotal + total (160 × 2)

    fireEvent.change(select(1), { target: { value: 'r1' } });
    expect(screen.getByDisplayValue('2')).toBeInTheDocument();
    expect(screen.getAllByText('₱288')).toHaveLength(3); // 160 × 0.9 × 2 = 288
  });

  it('maximizes the cart with full item details and editable quantities', async () => {
    h.getOrder.mockResolvedValue({
      id: 'order-1', OrderNumber: 'SCNT-001', customerName: 'Reyah',
      items: [{ name: 'Eros', quantity: 2, price: 220 }],
    });
    await act(async () => { render(<POS />); });
    await waitFor(() => expect(screen.getByDisplayValue('2')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Maximize cart' }));
    const dialog = screen.getByText('Cart — 2 items').closest('.shared-modal-panel');
    expect(dialog).not.toBeNull();
    expect(within(dialog).getByText('Eros')).toBeInTheDocument();

    fireEvent.change(within(dialog).getByRole('spinbutton', { name: 'Quantity of Eros' }), { target: { value: '3' } });
    expect(within(dialog).getAllByText('₱660').length).toBeGreaterThan(0);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove Eros' }));
    expect(within(dialog).getByText('Cart is empty')).toBeInTheDocument();
  });
});
