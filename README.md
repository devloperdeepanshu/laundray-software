# FreshPress — Premium Laundry Management & Customer Tracking System

A full-stack MERN + Capacitor application featuring a modern SaaS **Admin Panel** for laundry shop owners/staff and a real-time **Customer Tracking Portal** built with Create React App (JavaScript, Tailwind CSS v3, Framer Motion, Lucide React) and Node.js + Express + MongoDB + Socket.IO.

---

## Architecture Overview

- **Backend (`server/`)**
  - Node.js + Express.js REST API
  - MongoDB with Mongoose (`Admin`, `Customer`, `Order`, `ActivityLog`, `Counter`)
  - JWT Authentication + `bcryptjs` password hashing
  - Socket.IO real-time updates for both Admin Dashboard and Customer Tracking Portal
  - Automatic in-memory MongoDB fallback (`USE_MEMORY_DB_FALLBACK=true`) when local `mongod` is unavailable during development
- **Frontend (`client/`)**
  - Create React App (`react-scripts` 5, JavaScript)
  - Tailwind CSS v3 + traditional CSS custom properties + dark mode
  - React Router v6, Axios, Lucide React, Framer Motion, Socket.IO Client
  - Capacitor-ready (`capacitor.config.json`, safe-area insets, Android hardware back button handling, runtime configurable API base URL)

---

## Quick Start

### 1. Install Dependencies
```bash
npm run install:all
```
*(If `react-scripts` reports a peer dependency conflict in `client/`, run `npm --prefix client install --legacy-peer-deps`.)*

### 2. Configure Environment Variables
- `server/.env`:
  ```env
  PORT=5000
  MONGODB_URI=mongodb://127.0.0.1:27017/freshpress_laundry
  JWT_SECRET=your_strong_secret
  CLIENT_URL=http://localhost:3000
  USE_MEMORY_DB_FALLBACK=true
  ```
- `client/.env`:
  ```env
  REACT_APP_API_URL=http://localhost:5000
  ```

### 3. Run the Backend & Frontend
```bash
# Terminal 1: Start Express + Socket.IO API (auto-seeds sample data if DB is empty)
npm run dev:server

# Terminal 2: Start Create React App frontend
npm run dev:client
```

### 4. Demo Credentials & Sample Tracking Data
- **Admin Portal**: `http://localhost:3000/admin`
  - **Owner Email**: `admin@freshpress.com`
  - **Password**: `Admin@123`
- **Customer Portal**: `http://localhost:3000`
  - Try Order IDs: `FP-10001`, `FP-10002`, `FP-10003`
  - Try Mobile Number: `9876543210`

---

## Running Automated Verification

- **Backend API & Workflow Tests**:
  ```bash
  npm run test:server
  ```
- **Frontend Production Build**:
  ```bash
  npm run build:client
  ```

---

## Packaging as an Android APK with Capacitor

1. Set your production or LAN API URL in `client/.env` (or configure it in-app via the **API Endpoint** button).
2. Build the React app and add/sync the Android platform:
   ```bash
   cd client
   npm run build
   npx cap add android
   npx cap sync android
   npx cap open android
   ```
3. Build the signed APK or Debug APK inside Android Studio (`Build > Build Bundle(s) / APK(s) > Build APK(s)`).
