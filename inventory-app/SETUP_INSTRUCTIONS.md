# React App Setup Instructions

## Step 1: Install Node.js

Make sure you have Node.js installed (v18 or higher)
Download from: https://nodejs.org/

## Step 2: Install Dependencies

```bash
cd react-app
npm install
```

## Step 3: Configure Firebase

Edit `src/firebase/config.js`:

```javascript
export const firebaseConfig = {
  apiKey: "YOUR_SCNT_VAULT_API_KEY",
  authDomain: "scnt-vault.firebaseapp.com",
  databaseURL: "https://scnt-vault-default-rtdb.firebaseio.com/",
  projectId: "scnt-vault",
  storageBucket: "scnt-vault.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};
```

Get these from Firebase Console > SCNT-VAULT > Project Settings

## Step 4: Run Development Server

```bash
npm run dev
```

App will open at http://localhost:3000

## Step 5: Build for Production

```bash
npm run build
```

Output will be in `dist/` folder

## Deploy to Firebase Hosting (Optional)

```bash
npm install -g firebase-tools
firebase login
firebase init hosting
firebase deploy
```

## Troubleshooting

### Port already in use
Change port in `vite.config.js`

### Firebase errors
Check your config.js credentials

### Build errors
Run `npm install` again
