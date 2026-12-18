@echo off
setlocal
rem ===========================================================================
rem  run.bat -- launcher for deploy_tool.py
rem
rem  NOTE ON ENCODING -- keep this file 100% ASCII.
rem  cmd.exe parses .bat/.cmd files using the console codepage (GBK/936 on a
rem  Chinese Windows), so UTF-8 Chinese text here would be mis-parsed and break
rem  the script. Chinese docs live in scripts/README.md instead.
rem ===========================================================================

set "SCRIPT_DIR=%~dp0"

where python >nul 2>&1
if errorlevel 1 (
    echo [X] python not found in PATH.
    echo     Install Python 3.8+ from https://www.python.org/downloads/
    echo     Remember to tick "Add python.exe to PATH" during install.
    pause
    exit /b 1
)

rem Make sure the console can show UTF-8 output from the tool
chcp 65001 >nul 2>&1
set PYTHONIOENCODING=utf-8
set PYTHONUTF8=1

rem Warn (once) if optional deps are missing -- the tool still runs without them,
rem but some features get disabled.
python -c "import paramiko" >nul 2>&1
if errorlevel 1 (
    echo.
    echo [i] paramiko is not installed.
    echo     SSH terminal + remote file browser will be disabled,
    echo     and index.html upload will fall back to system scp.
    echo     To enable them:  python -m pip install paramiko
)

python -c "import cryptography" >nul 2>&1
if errorlevel 1 (
    echo.
    echo [i] cryptography is not installed.
    echo     "Generate certificate locally" will be disabled.
    echo     To enable it:    python -m pip install cryptography
)
echo.

rem Launch without a console window hanging around
start "" /b pythonw "%SCRIPT_DIR%deploy_tool.py"
if errorlevel 1 (
    rem pythonw may not exist; fall back to python
    python "%SCRIPT_DIR%deploy_tool.py"
)
exit /b 0
