// Shop scents — vault product tags.
// Keys are the lowercase catalog image filename (e.g. SAUVAGE DIOR.png -> "sauvage dior").
//
// mostPurchased (1-3): seeded from saleitems.json all-time units sold.
// popular (1-3), hot, new: editorial defaults — edit freely, no code changes needed.
// Max two tags per bottle: a rank first, then hot/new.

window.vaultTags = {
  // Most Purchased 1-3
  'sauvage dior':     { mostPurchased: 1, hot: true },   // Dyore Sauvage — 58 units
  'velvet petals':    { mostPurchased: 2 },              // 25 units
  'bare vanilla':     { mostPurchased: 3 },              // 19 units

  // Popular 1-3
  'creed':            { popular: 1 },                    // Aventus
  'lacoste black':    { popular: 2 },                    // Lcost BLACK
  'selena gomez':     { popular: 3 },                    // 17 units

  // Hot
  'happy':            { hot: true },                     // Happy Clinique

  // New scents — CreatedDate is a single migration timestamp, so these are manual
  'cloud v2':         { new: true },
  'seductive man guess': { new: true },
  'vanilla lumiere':  { new: true },
};
