@echo off
cd /d "%~dp0"
echo Starting Spider-Man: Metropolis Local Server...
start "" "http://localhost:3000"
node server.js
