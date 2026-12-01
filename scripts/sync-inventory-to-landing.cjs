// One-time / repair sync: copy curated inventory bottles into the public
// landing-page catalog. Normal edits are mirrored automatically by the
// inventory app; run this after importing data directly or to repair drift.
//
// Usage: node scripts/sync-inventory-to-landing.cjs

const admin = require('firebase-admin');
const path = require('path');

const serviceAccount = require(path.join(__dirname, '..', 'serviceAccountKey.json'));
const bottleImagePaths = require('../inventory-app/src/data/bottleImagePaths.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  projectId: serviceAccount.project_id || 'scnt-vault',
});

const db = admin.firestore();

function catalogPayload(product = {}) {
  return {
    Name: product.Name || '',
    Brand: product.Brand || '',
    Category: product.Category || '',
    Size: product.Size || '',
    Gender: product.Gender || 'Unisex',
    SellingPrice: Number(product.SellingPrice ?? product.Price ?? 0),
    ImagePath: product.ImagePath || bottleImagePaths[String(product.Name || '').toLowerCase()] || '',
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
}

async function commitInChunks(operations) {
  const CHUNK = 450; // Firestore batch limit is 500
  for (let i = 0; i < operations.length; i += CHUNK) {
    const batch = db.batch();
    operations.slice(i, i + CHUNK).forEach(({ ref, data, remove }) => {
      if (remove) batch.delete(ref);
      else batch.set(ref, data);
    });
    await batch.commit();
  }
}

async function main() {
  const [productsSnap, catalogSnap] = await Promise.all([
    db.collection('products').get(),
    db.collection('landingCatalog').get(),
  ]);

  const operations = productsSnap.docs.map((doc) => ({
    ref: db.collection('landingCatalog').doc(doc.id),
    data: catalogPayload(doc.data()),
    remove: false,
  }));

  const productIds = new Set(productsSnap.docs.map((doc) => doc.id));
  const stale = catalogSnap.docs.filter((doc) => !productIds.has(doc.id));
  stale.forEach((doc) => operations.push({ ref: doc.ref, remove: true }));

  await commitInChunks(operations);
  console.log(`✅ Landing catalog synced: ${productsSnap.size} bottles mirrored, ` +
    `${stale.length} stale entries removed.`);
}

main().catch((error) => {
  console.error('❌ Landing catalog sync failed:', error);
  process.exitCode = 1;
});
