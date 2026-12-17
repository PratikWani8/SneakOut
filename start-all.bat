#!/bin/bash
echo "=========================================================="
echo "                      SneakOut"
echo "=========================================================="

echo "[1/2] Starting Express Backend (Port 5000)..."
(cd server && npm start) &

echo "[2/2] Starting React Frontend (Port 5173)..."
(cd client && npm run dev) &

echo "All services running in background. Press Ctrl+C to stop."
wait