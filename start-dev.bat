@echo off
setlocal
set "PATH=%~dp0.tools\node-v26.15.1-win-x64;%PATH%"
cd /d "%~dp0"
echo Starting Primeline Trays development server on http://localhost:5173 ...
node node_modules\vite\bin\vite.js --open
