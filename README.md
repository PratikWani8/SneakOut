<div align="center">
  <img src="client/public/sneakout_logo.png" alt="SneakOut Logo" width="160" />

  # SneakOut

  **A mobile-first, location-aware Hide & Seek game with real-time multiplayer, AI bot simulation, shrinking safe zones, and gamified progression.**

  <p>
    <img src="https://img.shields.io/badge/React-19-1cb0f6?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.7-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-6-646cff?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Node.js-Express_4-58a700?style=for-the-badge&logo=express&logoColor=white" alt="Express" />
    <img src="https://img.shields.io/badge/Socket.IO-4.8-4b4b4b?style=for-the-badge&logo=socketdotio&logoColor=white" alt="Socket.IO" />
    <img src="https://img.shields.io/badge/MongoDB-Mongoose_8-47a248?style=for-the-badge&logo=mongodb&logoColor=white" alt="MongoDB" />
  </p>
</div>

<img src="assets/sneakout_ui_design.png" alt="seakout ui" width="100%">

---

## Overview

**SneakOut** brings classic Hide & Seek to interactive street maps. Play solo against smart AI bots in **Simulation Mode** (with an on-screen virtual joystick) or step outside in **Real GPS Mode** using live geolocation. Outsmart the seeker with timed **Cloak** activations, track hiders with **Radar Scans**, survive the shrinking safe zone, and climb weekly leagues.

---

## Features

- **Dual Play Modes**
  - **Simulation Mode:** Play anywhere with AI bots and a responsive virtual joystick across Pune arena presets (`300m`, `500m`, `800m`).
  - **Real GPS Mode:** Uses `navigator.geolocation.watchPosition` with an outdoor safety check gate and live accuracy indicator.
- **Dynamic Shrinking Zone & Danger Zone**
  - Multi-phase match timeline (`HIDER_SCATTER` → `SEEKER_RELEASE` → `ACTIVE_SEARCH` → `ZONE_SHRINKING` → `FINAL_CIRCLE`).
  - Visual safe-zone boundary and light-red danger-zone overlay; both hiders and seekers lose Zone HP when outside the safe circle.
- **Role Abilities & Upgrades**
  - **Hider:** Activate **Cloak** to stay invisible to radar scans and tags.
  - **Seeker:** Trigger **Radar Scan** pulses to reveal nearby hiders and **Tag** within `15m`.
  - **In-Game Shop:** Spend Gems on *Cloak Plus*, *Long Range Scanner*, *Quick Recharge*, and *Zone Shield*.
- **Gamified Progression & Post-Match Celebration**
  - Animated XP bar with multi-level threshold celebrations, gem rewards, role-based match stats, deterministic performance ratings, daily challenges, streaks, leagues (`Bronze` → `Diamond`), and achievements.
  - Supports both authenticated accounts (MongoDB + JWT) and offline/guest `localStorage` persistence.
- **Multiplayer Squad Rooms**
  - Create or join rooms by code with real-time readiness, role selection, and match events powered by **Socket.IO**.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS 4, Framer Motion, React Router 7, Lucide React |
| **Maps & Geo** | Leaflet, React-Leaflet, OpenStreetMap tiles, Haversine & bearing utilities |
| **Backend** | Node.js, Express 4, Socket.IO 4.8, JWT (`jsonwebtoken`), `bcryptjs`, Helmet, `express-rate-limit` |
| **Database** | MongoDB with Mongoose 8 (with automatic in-memory fallback store) |

---

## Project Structure

```text
SneakOut/
├── client/                  # React + TypeScript + Vite frontend
│   ├── public/
│   │   └── sneakout_logo.png
│   └── src/
│       ├── components/      # Peeko mascot, map, UI, icons, post-match cards
│       ├── context/         # GameContext (progression, auth, persistence)
│       ├── data/            # Game config & Pune arena presets
│       ├── engine/          # Simulation & zone engine
│       ├── screens/         # Home, Match, Results, Rooms, Shop, Ranks, Profile
│       ├── services/        # REST API & Socket.IO clients
│       ├── types/           # TypeScript interfaces
│       └── utils/           # Geo math & Web Audio / haptics manager
├── server/                  # Express + Socket.IO + Mongoose backend
│   ├── middleware/          # JWT auth middleware
│   ├── models/              # User, Room, Match, PlayerStats, ShopItem
│   ├── socket/              # Real-time room & match socket handlers
│   ├── db.js                # MongoDB connection + in-memory fallback
│   ├── env.js               # Environment validation
│   └── index.js             # REST API & HTTP/Socket.IO server
└── package.json             # npm workspaces root scripts
```

---

## Getting Started

### Prerequisites

- **Node.js** `18+` and **npm**
- **MongoDB** (optional — the server automatically falls back to an in-memory store if MongoDB is not running)

### 1. Install Dependencies

From the repository root:

```bash
npm install
```

### 2. Configure Environment Variables

Copy the example environment files for both `server` and `client`:

```bash
# Server
cp server/.env.example server/.env

# Client
cp client/.env.example client/.env
```

Default ports:
- **Client:** `http://localhost:5173`
- **Server:** `http://localhost:5000`

### 3. Run the Application

Run both client and server concurrently from the root:

```bash
npm run dev:all
```

Or run them individually:

```bash
# Frontend only
npm run client

# Backend only
npm run server
```

### 4. Production Build

```bash
npm run build
```

---

## API & Real-Time Events

- **REST Endpoints:** `/api/health`, `/api/auth/*`, `/api/player/*`, `/api/rooms/*`, `/api/matches/*`, `/api/shop/*`, `/api/leaderboard`, `/api/achievements/*`
- **Socket.IO Events:** `room:join`, `room:leave`, `room:player-ready`, `room:role`, `room:settings`, `match:start`, `match:phase`, `zone:update`, `player:move`, `player:cloak`, `player:scan`, `player:tag`, `match:pause`, `match:resume`, `match:end`
