@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

:: 颜色定义
for /f %%a in ('echo prompt $E ^| cmd') do set "ESC=%%a"
set "GREEN=%ESC%[92m"
set "YELLOW=%ESC%[93m"
set "RED=%ESC%[91m"
set "CYAN=%ESC%[96m"
set "RESET=%ESC%[0m"

echo %CYAN%=================================%RESET%
echo %CYAN%    Windows Build Process%RESET%
echo %CYAN%=================================%RESET%
echo.

:: 设置环境变量
echo %YELLOW%[1/4] Setting environment variables...%RESET%
set GOARCH=amd64
set GOOS=windows
set CGO_ENABLED=0
echo %GREEN%   ✓ Environment configured%RESET%

:: 生成 API 文档
echo %YELLOW%[2/4] Generating Swagger documentation...%RESET%
swag init -g ./cmd/server/main.go
if %errorlevel% equ 0 (
    echo %GREEN%   ✓ Documentation generated%RESET%
) else (
    echo %RED%   ⚠ Documentation generation skipped or failed%RESET%
)

:: 构建应用程序
echo %YELLOW%[3/4] Building application...%RESET%
:: -s -w 去符号表；-trimpath 不写本机绝对路径；nomsgpack 不编译 gin 的 msgpack 绑定（项目只用 JSON）
go build -trimpath -tags nomsgpack -ldflags "-s -w" -o mainGo.exe ./cmd/server
if errorlevel 1 (
    echo %RED%   ✗ Build failed!%RESET%
    pause
    exit /b 1
)
echo %GREEN%   ✓ Application built%RESET%

:: 验证构建是否成功
echo %YELLOW%[4/4] Verifying build...%RESET%
if exist mainGo.exe (
    echo %GREEN%   ✓ Build successful!%RESET%
    echo %CYAN%   📁 Output: mainGo.exe%RESET%
    for %%F in (mainGo.exe) do (
        echo %CYAN%   📏 File size: %%~zF bytes%RESET%
    )
) else (
    echo %RED%   ✗ Build verification failed!%RESET%
    exit /b 1
)

echo.
echo %CYAN%=================================%RESET%
echo %GREEN%    ✅ Build process completed!%RESET%
echo %CYAN%=================================%RESET%
pause
