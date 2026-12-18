@echo off
setlocal enabledelayedexpansion

:: ============================================================================
::  build.cmd -- static/dynamic separation deploy (thin wrapper over deploy.js)
::
::  NOTE ON ENCODING -- DO NOT PUT NON-ASCII (e.g. Chinese) TEXT IN THIS FILE!
::
::  cmd.exe parses a .cmd file using the *current console codepage*, which is
::  GBK/936 on a Chinese Windows. This file is saved as UTF-8, so any Chinese
::  text becomes multi-byte sequences that the GBK parser mis-reads. The parser
::  then loses its position and dies with an error like:
::      "xxx was unexpected at this time."
::  Running `chcp 65001` inside the file does NOT help -- cmd.exe already
::  pre-parsed the whole file before the first line executed.
::
::  => Keep this file 100% ASCII. Chinese documentation lives in DEPLOY.md.
::
::  What it does (replaces the old "tar the whole dist/ and upload" flow):
::     static assets (JS/CSS/img/fonts) -> Huawei OBS  (served through CDN)
::     index.html (~5KB, the only file)  -> the 1Mbps server's nginx dir
::
::  Usage:
::    build.cmd                 build + sync OBS + upload index.html
::    build.cmd --no-deploy     build only, keep .\dist
::    build.cmd --no-build      skip build, deploy existing dist
::    build.cmd --dry-run       print commands without executing
::    build.cmd --prune         delete stale files on OBS (use with care)
::    build.cmd --yes           skip the confirmation prompt
::    build.cmd --check-cdn     probe the CDN domain before deploying
::
::  Any other argument is passed straight through to scripts/deploy.js
::  (see that file's header for the full list).
:: ============================================================================

echo.
echo ==========================================
echo    Deploy: OBS + CDN + origin server
echo ==========================================
echo.

:: ---- environment check ----
where node >nul 2>&1
if errorlevel 1 (
    echo [X] node not found. Please install Node.js first.
    pause
    exit /b 1
)

:: ---- args: "--no-deploy" simply means build-only ----
set "PASSTHRU="
set "BUILD_ONLY=0"
:parse_args
if "%~1"=="" goto args_done
if /i "%~1"=="--no-deploy" (
    set "BUILD_ONLY=1"
) else if /i "%~1"=="-n" (
    set "BUILD_ONLY=1"
) else (
    set "PASSTHRU=!PASSTHRU! %~1"
)
shift
goto parse_args
:args_done

:: NOTE: use "goto" + labels instead of an "if (...)" block here.
:: cmd.exe has a nasty rule: a line starting with "::" inside a parenthesized
:: block is NOT treated as a comment -- it gets parsed as a command, and text
:: like "yarn.cmd / npm.cmd" makes the parser die with
::     "avoids was unexpected at this time."
:: "rem" would be safe inside a block, but labels are clearer and immune to this.
if not "%BUILD_ONLY%"=="1" goto do_deploy

echo [mode] build only, no deploy
echo.
rem Delegate to the exact same build routine deploy.js uses, instead of calling
rem yarn here: (1) no duplicate build logic that can drift out of sync;
rem (2) avoids the whole yarn.cmd / npm.cmd spawning mess on Windows.
node "%~dp0scripts\deploy.js" --build-only
set "BUILDEXIT=%ERRORLEVEL%"
echo.
if not "%BUILDEXIT%"=="0" (
    echo [X] Build failed.
    pause
    exit /b %BUILDEXIT%
)
echo [OK] Build finished. Output is in .\dist
echo      Reminder: upload dist\index.html to the server separately;
echo                everything else in dist goes to OBS.
echo.
pause
exit /b 0

:do_deploy
rem ---- hand over to deploy.js ----
node "%~dp0scripts\deploy.js"!PASSTHRU!
set "EXITCODE=%ERRORLEVEL%"

echo.
if not "%EXITCODE%"=="0" (
    echo [X] Deploy failed with exit code %EXITCODE%
    echo     Artifacts kept in .\dist. Retry with: build.cmd --no-build
) else (
    echo [OK] Deploy finished.
)
echo.
pause
exit /b %EXITCODE%
