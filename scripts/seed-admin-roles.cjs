const admin = require('firebase-admin');
const serviceAccount = require('../serviceAccountKey.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

const ROLES = {
  '6aOu6pgtNuOWfxbKGMP4UMUCcb': 'owner',
  'qS5tyNyVFehRVleY7Y4HHScqKPu1': 'manager',
};

async function seed() {
  for (const [uid, role] of Object.entries(ROLES)) {
    await db.collection('users').doc(uid).set({ role }, { merge: true });
    console.log(`Set ${uid} -> ${role}`);
  }
  console.log('Done.');
  process.exit(0);
}

seed().catch(err => { console.error(err); process.exit(1); });
