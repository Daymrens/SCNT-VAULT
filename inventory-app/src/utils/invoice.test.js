import { describe, it, expect, vi, beforeEach } from 'vitest';
import { generateInvoice } from './invoice';

const h = vi.hoisted(() => ({ texts: [] }));

vi.mock('jspdf', () => ({
  jsPDF: class {
    addFileToVFS() {}
    addFont() {}
    setFont() {}
    setFontSize() {}
    setTextColor() {}
    setFillColor() {}
    setDrawColor() {}
    text(value) { h.texts.push(String(value)); }
    line() {}
    rect() {}
    roundedRect() {}
    addPage() {}
    setPage() {}
    splitTextToSize(value) { return [String(value)]; }
    save() {}
    internal = { getNumberOfPages: () => 1 };
  },
}));

const sale = {
  InvoiceNumber: 'SCNT-INV-TEST',
  CustomerName: 'Marjorie',
  SaleDate: '2026-11-27T08:00:00',
  PaymentMethod: 'Bank Transfer',
  Subtotal: 3315,
  ShippingFee: 150,
  Total: 3465,
  Items: [
    { ProductName: 'B@re-Vanilla', Quantity: 2, UnitPrice: 195, Subtotal: 390 },
    { ProductName: 'Vanilla Goddess', Quantity: 3, UnitPrice: 195, Subtotal: 585 },
  ],
};

describe('invoice receipt', () => {
  beforeEach(() => {
    h.texts.length = 0;
    vi.stubGlobal('fetch', vi.fn(async () => ({
      arrayBuffer: async () => new ArrayBuffer(8),
    })));
  });

  it('prints the total quantity in the summary', async () => {
    await generateInvoice(sale);

    expect(h.texts).toContain('Total Quantity');
    expect(h.texts).toContain('5 bottles');
    expect(h.texts).toContain('Grand Total');
    expect(h.texts).toContain('₱3,465');
  });

  it('uses singular wording for one bottle', async () => {
    await generateInvoice({ ...sale, Items: [{ ProductName: 'Scandal', Quantity: 1, UnitPrice: 195, Subtotal: 195 }] });

    expect(h.texts).toContain('1 bottle');
  });
});
