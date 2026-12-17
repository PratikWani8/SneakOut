# Windows Service Launcher
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "                        SneakOut" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Start Main Backend (Port 5000)
Write-Host "[1/2] Starting Node.js Express Backend on http://localhost:5000..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd 'server'; npm run dev"

# 2. Start Frontend (Port 5173)
Write-Host "[2/2] Starting Vite React Frontend on http://localhost:5173..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd 'client'; npm run dev"

Write-Host ""
Write-Host "All 2 services have been launched in dedicated terminal windows!" -ForegroundColor Green
Write-Host "Open http://localhost:5173 in your browser to begin signing." -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan