/**
 * Per-bottle / per-scent sales helpers.
 *
 * Sale records use a mix of legacy (`PerfumeId` / `PerfumeName`) and current
 * (`ProductId` / `ProductName`) field names, and some legacy IDs no longer map
 * to a product document. When a product resolves we group by its ID; otherwise
 * we group by the recorded (case-insensitive) name so one scent never appears
 * twice just because its records use different shapes.
 */

export function createProductMap(products = []) {
  return new Map(
    (Array.isArray(products) ? products : [])
      .filter(p => p && p.id != null)
      .map(p => [String(p.id), p])
  );
}

export function resolveScent(item, productMap) {
  const rawId = String(item?.PerfumeId ?? item?.ProductId ?? '');
  const prod = productMap.get(rawId);
  const name = prod?.Name
    || item?.PerfumeName
    || item?.ProductName
    || (rawId ? `Product #${rawId}` : 'Unknown scent');

  return {
    key: prod ? `id:${prod.id}` : `name:${String(name).trim().toLowerCase()}`,
    name,
    brand: prod?.Brand || '',
    category: prod?.Category || '',
    imagePath: prod?.ImagePath || '',
  };
}

export function itemRevenue(item, qty) {
  const subtotal = Number(item?.Subtotal);
  return Number.isFinite(subtotal)
    ? subtotal
    : (Number(item?.UnitPrice) || 0) * qty;
}

/** Totals for each scent in the given sales, sorted by bottles sold. */
export function aggregateSalesByScent(sales = [], products = []) {
  const productMap = createProductMap(products);
  const byScent = new Map();

  for (const sale of Array.isArray(sales) ? sales : []) {
    for (const item of sale?.Items || []) {
      const qty = Number(item?.Quantity) || 0;
      if (qty <= 0) continue;

      const scent = resolveScent(item, productMap);
      const revenue = itemRevenue(item, qty);

      let row = byScent.get(scent.key);
      if (!row) {
        row = {
          id: scent.key,
          name: scent.name,
          brand: scent.brand,
          category: scent.category,
          imagePath: scent.imagePath,
          qty: 0,
          revenue: 0,
        };
        byScent.set(scent.key, row);
      }
      row.qty += qty;
      row.revenue += revenue;
    }
  }

  return Array.from(byScent.values())
    .map(row => ({
      ...row,
      avgPerBottle: row.qty > 0 ? row.revenue / row.qty : 0,
    }))
    .sort((a, b) =>
      b.qty - a.qty
      || b.revenue - a.revenue
      || String(a.name).localeCompare(String(b.name))
    );
}

/**
 * Every sale line for one scent (a row from `aggregateSalesByScent`).
 * Returns `{ sale, item, qty, unitPrice, revenue }` entries.
 */
export function getScentSales(sales = [], products = [], scent = null) {
  if (!scent?.id) return [];
  const productMap = createProductMap(products);
  const entries = [];

  for (const sale of Array.isArray(sales) ? sales : []) {
    for (const item of sale?.Items || []) {
      const qty = Number(item?.Quantity) || 0;
      if (qty <= 0) continue;
      if (resolveScent(item, productMap).key !== scent.id) continue;

      const revenue = itemRevenue(item, qty);
      const price = Number(item?.UnitPrice);
      entries.push({
        sale,
        item,
        qty,
        revenue,
        unitPrice: Number.isFinite(price) ? price : (qty ? revenue / qty : 0),
      });
    }
  }
  return entries;
}

export default aggregateSalesByScent;
