import { describe, it, expect } from 'vitest';
import { aggregateSalesByScent, getScentSales } from './salesByScent';

const products = [
  { id: 'p1', Name: 'Scandal', Brand: 'Jean Paul Gaultier', Category: 'Honey/Floral', ImagePath: 'scandal.png' },
  { id: 'p2', Name: 'Cloud', Brand: 'Ariana Grande', Category: 'Musk' },
];

const sale = (items) => ({ id: 's1', Items: items });

describe('aggregateSalesByScent', () => {
  it('merges multiple sales of the same scent and sums bottles and revenue', () => {
    const rows = aggregateSalesByScent([
      sale([{ ProductId: 'p1', ProductName: 'Scandal', Quantity: 2, Subtotal: 440 }]),
      sale([{ PerfumeId: 'p1', PerfumeName: 'Scandal', Quantity: 1, Subtotal: 220 }]),
    ], products);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      name: 'Scandal', brand: 'Jean Paul Gaultier', category: 'Honey/Floral',
      imagePath: 'scandal.png', qty: 3, revenue: 660,
    });
    expect(rows[0].avgPerBottle).toBe(220);
  });

  it('groups legacy items with no matching product by name, case-insensitively', () => {
    const rows = aggregateSalesByScent([
      sale([{ PerfumeId: '99', PerfumeName: 'WoodSage&SeaSalt', Quantity: 1, Subtotal: 220 }]),
      sale([{ PerfumeId: '100', PerfumeName: 'woodsage&seasalt', Quantity: 2, Subtotal: 440 }]),
    ], products);

    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('WoodSage&SeaSalt');
    expect(rows[0].qty).toBe(3);
    expect(rows[0].revenue).toBe(660);
  });

  it('keeps products with the same name but different IDs in separate rows', () => {
    const rows = aggregateSalesByScent([
      sale([
        { ProductId: 'p1', ProductName: 'Cloud', Quantity: 1, Subtotal: 220 },
        { ProductId: 'p2', ProductName: 'Cloud', Quantity: 2, Subtotal: 350 },
      ]),
    ], products);

    expect(rows).toHaveLength(2);
    expect(rows.map(r => r.qty)).toEqual([2, 1]);
  });

  it('falls back to UnitPrice when Subtotal is missing', () => {
    const rows = aggregateSalesByScent([
      sale([{ ProductId: 'p2', Quantity: 3, UnitPrice: 175 }]),
    ], products);

    expect(rows[0]).toMatchObject({ qty: 3, revenue: 525 });
  });

  it('skips items with zero or negative quantity and empty sales', () => {
    const rows = aggregateSalesByScent([
      sale([{ ProductId: 'p1', Quantity: 0, Subtotal: 0 }]),
      sale([{ ProductId: 'p2', Quantity: -1, Subtotal: -175 }]),
      {},
    ], products);

    expect(rows).toEqual([]);
  });

  it('sorts by bottles sold, then revenue', () => {
    const rows = aggregateSalesByScent([
      sale([
        { ProductId: 'p1', Quantity: 1, Subtotal: 500 },
        { ProductId: 'p2', Quantity: 2, Subtotal: 300 },
        { PerfumeName: 'Mystery', Quantity: 2, Subtotal: 700 },
      ]),
    ], products);

    expect(rows.map(r => r.name)).toEqual(['Mystery', 'Cloud', 'Scandal']);
  });

  it('handles missing sales and products arrays', () => {
    expect(aggregateSalesByScent()).toEqual([]);
    expect(aggregateSalesByScent([sale([{ Quantity: 1, Subtotal: 10 }])])[0].name)
      .toBe('Unknown scent');
  });
});

describe('getScentSales', () => {
  const sales = [
    { id: 's1', SaleDate: '2026-01-01', Items: [
      { ProductId: 'p1', Quantity: 2, UnitPrice: 220, Subtotal: 440 },
      { ProductId: 'p2', Quantity: 1, UnitPrice: 175, Subtotal: 175 },
    ] },
    { id: 's2', SaleDate: '2026-01-02', Items: [
      { PerfumeId: 'p1', Quantity: 1, UnitPrice: 220, Subtotal: 220 },
    ] },
    { id: 's3', SaleDate: '2026-01-03', Items: [
      { PerfumeId: '77', PerfumeName: 'Mystery', Quantity: 3, Subtotal: 660 },
    ] },
  ];

  it('returns only lines matching the selected scent row', () => {
    const scandal = aggregateSalesByScent(sales, products).find(r => r.name === 'Scandal');
    const entries = getScentSales(sales, products, scandal);

    expect(entries).toHaveLength(2);
    expect(entries.map(e => e.sale.id)).toEqual(['s1', 's2']);
    expect(entries.reduce((sum, e) => sum + e.qty, 0)).toBe(3);
    expect(entries.reduce((sum, e) => sum + e.revenue, 0)).toBe(660);
    expect(entries[0].unitPrice).toBe(220);
  });

  it('matches legacy name-only rows without a product id', () => {
    const mystery = aggregateSalesByScent(sales, products).find(r => r.name === 'Mystery');
    const entries = getScentSales(sales, products, mystery);

    expect(entries).toHaveLength(1);
    expect(entries[0].sale.id).toBe('s3');
    expect(entries[0].unitPrice).toBe(220);
  });

  it('returns nothing for a missing or unknown scent', () => {
    expect(getScentSales(sales, products, null)).toEqual([]);
    expect(getScentSales(sales, products, { id: 'id:nope' })).toEqual([]);
  });
});
