import { jsPDF } from 'jspdf';
import { readFileSync, writeFileSync } from 'fs';

const regular = readFileSync(new URL('./src/assets/DejaVuSans.ttf', import.meta.url));
const bold = readFileSync(new URL('./src/assets/DejaVuSans-Bold.ttf', import.meta.url));
const toB64 = buf => Buffer.from(buf).toString('base64');

const peso = n => `\u20b1${Number(n || 0).toLocaleString()}`;

function make() {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.addFileToVFS('DejaVuSans.ttf', toB64(regular));
  doc.addFont('DejaVuSans.ttf', 'DejaVu', 'normal');
  doc.addFileToVFS('DejaVuSans-Bold.ttf', toB64(bold));
  doc.addFont('DejaVuSans-Bold.ttf', 'DejaVu', 'bold');
  return doc;
}

const variants = {};

variants.headerOnly = () => {
  const doc = make();
  doc.setFont('DejaVu', 'bold');
  doc.text('SCNT VAULT', 14, 22);
  doc.setFont('DejaVu', 'normal');
  doc.text(peso(12345), 14, 40);
  return doc;
};

variants.withMeta = () => {
  const doc = make();
  doc.setFont('DejaVu', 'bold');
  doc.text('SCNT VAULT', 14, 22);
  doc.setFont('DejaVu', 'normal');
  doc.text(peso(12345), 14, 40);
  doc.setFontSize(7.5);
  doc.text('Invoice No.', 14, 50);
  doc.text('TEST123', 46, 50);
  doc.text('Order No.', 14, 61);
  doc.text('ORDER-9F21', 46, 61);
  doc.text('Date', 14, 72);
  doc.text('Aug 14, 2026, 12:56 AM', 46, 72);
  doc.text('Payment', 14, 83);
  doc.text('GCash', 46, 83);
  return doc;
};

variants.withCustomer = () => {
  const doc = make();
  doc.setFont('DejaVu', 'bold');
  doc.text('SCNT VAULT', 14, 22);
  doc.text('BILL TO (RESELLER)', 14, 92);
  doc.setFont('DejaVu', 'normal');
  doc.text('Maria Santos', 14, 98);
  doc.text('0917 123 4567', 14, 103.5);
  doc.text('123 Rizal St, Quezon City, Metro Manila 1100', 14, 108.5);
  doc.text('COD, deliver after 5pm', 14, 113.5);
  doc.text(peso(12345), 14, 130);
  return doc;
};

variants.withItems = () => {
  const doc = make();
  doc.setFont('DejaVu', 'bold');
  doc.text('SCNT VAULT', 14, 22);
  doc.text('ITEM', 14, 123.5);
  doc.text('QTY', 110, 123.5, { align: 'right' });
  doc.text('UNIT PRICE', 140, 123.5, { align: 'right' });
  doc.text('SUBTOTAL', 196, 123.5, { align: 'right' });
  doc.setFont('DejaVu', 'normal');
  doc.text('SCNT Perfume 50ml', 14, 133);
  doc.text('3', 110, 131.5, { align: 'right' });
  doc.text(peso(1500), 140, 131.5, { align: 'right' });
  doc.text(peso(4500), 196, 131.5, { align: 'right' });
  doc.text('SCNT Candle Vanilla', 14, 143.5);
  doc.text('5', 110, 142, { align: 'right' });
  doc.text(peso(456.78), 140, 142, { align: 'right' });
  doc.text(peso(2283.9), 196, 142, { align: 'right' });
  doc.text(peso(12345), 14, 160);
  return doc;
};

variants.withTotals = () => {
  const doc = make();
  doc.setFont('DejaVu', 'bold');
  doc.text('SCNT VAULT', 14, 22);
  doc.setFont('DejaVu', 'normal');
  doc.text('Subtotal', 124, 159.5);
  doc.text(peso(12345), 196, 159.5, { align: 'right' });
  doc.text('Discount', 124, 166);
  doc.text(`-${peso(1234.5)}`, 196, 166, { align: 'right' });
  doc.setFont('DejaVu', 'bold');
  doc.text('Grand Total', 124, 175.5);
  doc.text(peso(11110.5), 196, 175.5, { align: 'right' });
  doc.setFont('DejaVu', 'normal');
  doc.text(peso(12345), 14, 185);
  return doc;
};

variants.withFooter = () => {
  const doc = make();
  doc.setFont('DejaVu', 'bold');
  doc.text('SCNT VAULT', 14, 22);
  doc.setFont('DejaVu', 'normal');
  doc.text('Thank you for shopping with SCNT VAULT!', 105, 285, { align: 'center' });
  doc.text('SCNT VAULT \u2014 scnt-vault.web.app', 105, 290, { align: 'center' });
  doc.text(peso(12345), 14, 300);
  return doc;
};

for (const [name, fn] of Object.entries(variants)) {
  const doc = fn();
  writeFileSync(`C:/Users/actdr/AppData/Local/Temp/opencode/pdfcheck/var-${name}.pdf`, Buffer.from(doc.output('arraybuffer')));
  console.log('done', name);
}
