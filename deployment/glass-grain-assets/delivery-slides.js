// Fallback delivery/transaction photos. The live list comes from the
// deliverySlides Firestore collection (Admin → Settings → Delivery Photos).
// Each slide: { id, url, caption, kind: 'delivery' | 'packing' | 'transaction', order }
window.deliverySlides = [];
