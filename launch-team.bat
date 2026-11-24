@echo off
title Launch WebEtiket 5 Worker Agents in Herdr
echo ========================================================
echo   Launching 5 Antigravity Worker Agents for WEB ETIKET
echo ========================================================
echo.

set HC_BIN=
where hc >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    set HC_BIN=hc
) else if exist "%LOCALAPPDATA%\Programs\herdr-core\hc.exe" (
    set HC_BIN="%LOCALAPPDATA%\Programs\herdr-core\hc.exe"
)

if not defined HC_BIN (
    echo [ERROR] Herdr Core (hc.exe) tidak ditemukan!
    pause
    exit /b 1
)

set TARGET_SPACE=sp13ed0499ad520e72c144577524e8f6f2
set PARENT_TERM=t7
set WORKDIR=D:\WebKiara

echo [+] Meluncurkan 1/5: webetiket-ux-architect...
%HC_BIN% run --bg --keep --parent %PARENT_TERM% --name "webetiket-ux-architect" --cwd "%WORKDIR%" --label "where=WEB ETIKET / UX Architect" --label "herdr.space=%TARGET_SPACE%" agy --prompt-interactive "ROLE: UX Architect. Baca SOP di .agents/rules/02-ux-architect.md."

echo [+] Meluncurkan 2/5: webetiket-backend...
%HC_BIN% run --bg --keep --parent %PARENT_TERM% --name "webetiket-backend" --cwd "%WORKDIR%" --label "where=WEB ETIKET / Backend" --label "herdr.space=%TARGET_SPACE%" agy --prompt-interactive "ROLE: Backend. Baca SOP di .agents/rules/03-backend.md."

echo [+] Meluncurkan 3/5: webetiket-frontend...
%HC_BIN% run --bg --keep --parent %PARENT_TERM% --name "webetiket-frontend" --cwd "%WORKDIR%" --label "where=WEB ETIKET / Frontend" --label "herdr.space=%TARGET_SPACE%" agy --prompt-interactive "ROLE: Frontend. Baca SOP di .agents/rules/04-frontend.md."

echo [+] Meluncurkan 4/5: webetiket-appsec...
%HC_BIN% run --bg --keep --parent %PARENT_TERM% --name "webetiket-appsec" --cwd "%WORKDIR%" --label "where=WEB ETIKET / AppSec" --label "herdr.space=%TARGET_SPACE%" agy --prompt-interactive "ROLE: AppSec. Baca SOP di .agents/rules/05-appsec.md."

echo [+] Meluncurkan 5/5: webetiket-reality-checker...
%HC_BIN% run --bg --keep --parent %PARENT_TERM% --name "webetiket-reality-checker" --cwd "%WORKDIR%" --label "where=WEB ETIKET / Reality Checker" --label "herdr.space=%TARGET_SPACE%" agy --prompt-interactive "ROLE: Reality Checker. Baca SOP di .agents/rules/06-reality-checker.md."

echo.
echo ========================================================
echo [OK] 5 Worker Antigravity berhasil didaftarkan di bawah WEB ETIKET!
echo ========================================================
pause
