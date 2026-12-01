# SCNT Vault - React Inventory Web App

## 🚀 Quick Start

### Development
```bash
npm install
npm run dev
```

### Build for Production
```bash
npm run build
```

### Deploy to Firebase
```bash
# Build first
npm run build

# Then deploy (from root directory)
firebase deploy --only hosting
```

## 📦 Features

- Dashboard with analytics
- Inventory management
- Suppliers management
- Customers & Resellers
- Sales tracking
- Purchase orders
- POS system
- Reports & analytics

## 🔥 Firebase Integration

Uses Firestore for real-time data sync with:
- Landing page (https://scnt-vault.web.app)
- Admin panel (https://scnt-vault.web.app/admin)
- WinForms desktop app

## 🛠️ Tech Stack

- React 18
- React Router v6
- Firebase (Firestore, Auth)
- Recharts (for graphs)
- Vite (build tool)

## 📁 Project Structure

```
src/
├── components/     # Reusable components
├── contexts/       # React contexts (Auth, Data)
├── firebase/       # Firebase configuration
├── pages/          # Page components
├── App.jsx         # Main app component
└── main.jsx        # Entry point
```

## 🔐 Authentication

Uses Firebase Authentication (Email/Password)

Default credentials (create in Firebase Console):
- Email: admin@scntvault.com
- Password: (set in Firebase Console)

## 🌐 Deployment

This app will be deployed to:
```
https://scnt-vault.web.app/inventory
```

Access alongside:
- Landing: https://scnt-vault.web.app
- Admin: https://scnt-vault.web.app/admin
