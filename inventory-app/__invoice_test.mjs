import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('./__loader_hook.mjs', import.meta.url);
const { generateInvoice } = await import('./src/utils/invoice.js');

const originalFetch = globalThis.fetch;
globalThis.fetch = (url) => {
  const p = url.href || String(url);
  if (p.endsWith('.ttf')) {
    return Promise.resolve({ arrayBuffer: () => Promise.resolve(readFileSync(p)) });
  }
  return originalFetch(url);
};

const sale = {
  id: 'TEST123',
  SaleDate: new Date(),
  CustomerType: 'reseller',
  CustomerName: 'Maria Santos',
  CustomerPhone: '0917 123 4567',
  CustomerAddress: '123 Rizal St, Quezon City, Metro Manila 1100',
  CustomerNotes: 'COD, deliver after 5pm',
  Subtotal: 12345,
  Discount: 1234.5,
  Total: 11110.5,
  PaymentMethod: 'GCash',
  Items: [
    { ProductName: 'SCNT Perfume 50ml', Quantity: 3, UnitPrice: 1500, Subtotal: 4500 },
    { ProductName: 'SCNT Candle Vanilla', Quantity: 5, UnitPrice: 456.78, Subtotal: 2283.9 }
  ]
};

generateInvoice(sale, { orderId: 'ORDER-9F21' })
  .then(() => console.log('PDF OK'))
  .catch(e => { console.error('FAIL', e); process.exit(1); });