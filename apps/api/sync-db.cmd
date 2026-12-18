@echo off
setlocal

:: ============================================================================
::  sync-db.cmd -- sync the CLOUD MySQL database down to the LOCAL MySQL server
::
::  Thin wrapper around scripts\sync-db.ps1 (all the logic lives there; this
::  file only exists so the thing can be started by double-clicking and so the
::  console encoding / exit code are handled in one place).
::
::  NOTE ON ENCODING -- DO NOT PUT NON-ASCII TEXT IN THIS FILE!
::  cmd.exe parses a .cmd file with the *console* codepage (GBK/936 on a
::  Chinese Windows) while the file is saved as UTF-8, so Chinese text here
::  turns into mojibake and can even break the parser. Same rule as build.cmd.
::  Chinese documentation lives in scripts\README.md.
::
::  Usage:
::    sync-db.cmd                 sync, ask for confirmation first
::    sync-db.cmd -Yes            sync without asking
::    sync-db.cmd -DryRun         show the plan only, change nothing
::    sync-db.cmd -NoDrop         merge instead of re-creating tables
::    sync-db.cmd -SchemaOnly     structure only (no rows)
::    sync-db.cmd -DataOnly       rows only (local schema kept)
::    sync-db.cmd -KeepDump       keep the generated .sql dump
::    sync-db.cmd -DumpFile x.sql restore an existing dump (offline sync)
::    sync-db.cmd -Help           full help
::
::  Any other argument (-SourceHost, -TargetDb, -MysqlBinDir, ...) is passed
::  straight through to sync-db.ps1.
:: ============================================================================

set "SCRIPT=%~dp0scripts\sync-db.ps1"

if not exist "%SCRIPT%" (
    echo [X] not found: "%SCRIPT%"
    echo     run this file from the fish-dream-go checkout.
    pause
    exit /b 1
)

where pwsh >nul 2>&1
if errorlevel 1 (
    set "PS=powershell"
) else (
    set "PS=pwsh"
)

:: UTF-8 console so the script's own output is not mangled
chcp 65001 >nul 2>&1

%PS% -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT%" %*
set "EXITCODE=%ERRORLEVEL%"

if not "%EXITCODE%"=="0" (
    echo.
    echo [X] sync-db failed with exit code %EXITCODE%
)

:: keep the window open only when double-clicked (no arguments -> interactive)
if "%~1"=="" pause
exit /b %EXITCODE%
