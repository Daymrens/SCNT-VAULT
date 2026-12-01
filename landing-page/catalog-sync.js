// Live catalog sync.
// Subscribes to the curated `landingCatalog` Firestore collection and replaces
// the bundled `perfumesData` array whenever inventory bottles change. The
// bundled perfumes-data.js remains the fallback if Firestore is unavailable.

import { db, collection, onSnapshot } from './firebase-config.js';

function toPerfume(docSnap, index) {
    const data = docSnap.data() || {};
    return {
        Id: index + 1,
        Name: data.Name || '',
        Brand: data.Brand || '',
        Category: data.Category || '',
        Size: data.Size || '',
        Gender: data.Gender || 'Unisex',
        SellingPrice: Number(data.SellingPrice || 0),
        ImagePath: data.ImagePath || 'images/scnt_default.png',
    };
}

export function initCatalogSync() {
    const catalogRef = collection(db, 'landingCatalog');

    return onSnapshot(catalogRef, (snapshot) => {
        const perfumes = snapshot.docs
            .map(toPerfume)
            .sort((a, b) => a.Name.localeCompare(b.Name));

        // Keep the static catalog until the synced one actually has bottles.
        if (perfumes.length === 0) return;

        window.perfumesData = perfumes;
        window.dispatchEvent(new CustomEvent('catalogUpdated', { detail: perfumes }));
        console.log(`✅ Live catalog loaded ${perfumes.length} bottles from inventory`);
    }, (error) => {
        console.warn('⚠️ Live catalog unavailable; using bundled perfumes-data.js', error);
    });
}
