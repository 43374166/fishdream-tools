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

:: ======== 部署配置（按你的实际环境修改）========
set SERVER_IP=192.168.1.36
set SERVER_USER=root
set SERVER_PATH=/opt/fishdream
set BIN_PATH=%SERVER_PATH%/bin
set APP_NAME=fishdream-api
set SERVICE_NAME=fishdream-api.service
:: 可选：指定私钥文件；留空则使用 ssh 默认密钥（%USERPROFILE%\.ssh\id_ed25519 等）
set SSH_KEY=
:: ==============================================

:: ======== 构建参数（压缩产物）========
:: -s -w            去掉符号表与 DWARF 调试信息（体积约 -30%，代价是 panic 栈没有文件名行号）
:: -trimpath        不写入本机绝对路径（避免泄漏 C:\Users\... ，产物可复现）
:: -tags nomsgpack  不编译 gin 的 msgpack 绑定（体积再 -6MB；项目只用 JSON，不涉及 msgpack）
:: 实测：32.39MB -> 22.56MB（-s -w）-> 16.45MB（再加 nomsgpack），共 -49%
:: 注意：不要加 -buildvcs=false，它与 -trimpath 互相抵消（它写入的版本信息里含仓库绝对路径）
set BUILD_FLAGS=-trimpath -tags nomsgpack
set BUILD_LDFLAGS=-s -w
:: ==============================================

:: 用法：
::   build_linux2.0.cmd              只打包，然后尝试上传并重启服务
::   build_linux2.0.cmd --no-deploy  只打包，不上传（本机 / CI 用）
set SKIP_DEPLOY=0
if /i "%~1"=="--no-deploy" set SKIP_DEPLOY=1
if /i "%~1"=="-n"         set SKIP_DEPLOY=1

echo %CYAN%=================================%RESET%
echo %CYAN%    Linux Build Process%RESET%
echo %CYAN%=================================%RESET%
echo.

:: [1/5] 交叉编译环境
echo %YELLOW%[1/5] Setting environment variables...%RESET%
set GOOS=linux
set GOARCH=amd64
set CGO_ENABLED=0
echo %GREEN%   [OK] Environment configured (GOOS=%GOOS% GOARCH=%GOARCH%, 仅本次构建生效)%RESET%

:: [2/5] 生成 API 文档
echo %YELLOW%[2/5] Generating Swagger documentation...%RESET%
where swag >nul 2>&1
if errorlevel 1 (
    echo %YELLOW%   [WARN] 未安装 swag，已跳过。需要时执行：go install github.com/swaggo/swag/cmd/swag@latest%RESET%
) else (
    call swag init -g ./cmd/server/main.go
    if errorlevel 1 (
        echo %YELLOW%   [WARN] Swagger 生成失败，已跳过%RESET%
    ) else (
        echo %GREEN%   [OK] Documentation generated%RESET%
    )
)

:: [3/5] 构建应用程序
echo %YELLOW%[3/5] Building application...%RESET%
echo %CYAN%   flags: %BUILD_FLAGS% -ldflags "%BUILD_LDFLAGS%"%RESET%
:: 先写到 %APP_NAME%.new 再改名：直接 -o %APP_NAME% 会因「程序正在运行」而报
:: "Access is denied"（Windows 不允许覆盖已加载的可执行文件），本机调试时经常踩
go build %BUILD_FLAGS% -ldflags "%BUILD_LDFLAGS%" -o %APP_NAME%.new ./cmd/server
if errorlevel 1 (
    echo %RED%   [X] Build failed%RESET%
    pause
    exit /b 1
)
move /y %APP_NAME%.new %APP_NAME% >nul
if errorlevel 1 (
    echo %RED%   [X] 无法替换 %APP_NAME%（文件可能仍被占用）%RESET%
    pause
    exit /b 1
)
echo %GREEN%   [OK] Application built%RESET%

:: [4/5] 验证构建是否成功
echo %YELLOW%[4/5] Verifying build...%RESET%
if exist %APP_NAME% (
    echo %GREEN%   [OK] Build successful%RESET%
    echo %CYAN%   Output: %APP_NAME%%RESET%
    for %%F in (%APP_NAME%) do (
        echo %CYAN%   File size: %%~zF bytes%RESET%
    )
) else (
    echo %RED%   [X] Build verification failed%RESET%
    exit /b 1
)

echo.
echo %CYAN%=================================%RESET%
echo %GREEN%    Build process completed%RESET%
echo %CYAN%=================================%RESET%

if "%SKIP_DEPLOY%"=="1" (
    echo %CYAN%   已按 --no-deploy 跳过上传，可执行文件在 .\%APP_NAME%%RESET%
    goto :finished
)

:: [5/5] 部署
echo %GREEN%   正在部署到 Linux 服务器...%RESET%

where ssh >nul 2>&1
if errorlevel 1 (
    echo %RED%   [X] 本机找不到 ssh/scp（需要 Windows 可选功能 OpenSSH 客户端）%RESET%
    goto :deploy_failed
)

set "SSH_KEY_OPT="
if not "%SSH_KEY%"=="" set "SSH_KEY_OPT=-i "%SSH_KEY%"

ssh !SSH_KEY_OPT! -o BatchMode=yes -o ConnectTimeout=8 -o StrictHostKeyChecking=accept-new %SERVER_USER%@%SERVER_IP% "echo ok" >nul 2>&1
if errorlevel 1 (
    echo %YELLOW%   [警告] 免密登录不可用（服务器上多半没有你的公钥）%RESET%
    echo %YELLOW%       一次性配置免密登录：%RESET%
    echo %YELLOW%         1^) ssh-keygen -t ed25519%RESET%
    echo %YELLOW%         2^) 把 %USERPROFILE%\.ssh\id_ed25519.pub 的内容追加到服务器 ~/.ssh/authorized_keys%RESET%
    echo %YELLOW%         3^) 重新运行本脚本；手动上传要传成 .new 再 mv（不能直接覆盖正在运行的二进制）%RESET%
    echo.
    set /p CONTINUE_DEPLOY=   仍要继续上传（稍后手动输入密码）吗？[y/N] 
    echo.
    if /i not "!CONTINUE_DEPLOY!"=="y" (
        echo %CYAN%   已跳过上传；打包本身是成功的，可执行文件：.\%APP_NAME%%RESET%
        goto :finished
    )
)

:: 压缩上传：先传成 .new 再 mv（Linux 不允许覆盖正在运行的可执行文件 ETXTBSY）。
:: 不用 scp：scp 传的是原始二进制，16.45MB 在 1Mbps 上行要约 2.5 分钟。
:: 这里在本机 gzip 后走 ssh 的 stdin，服务端 tar 解包 —— 同一条链路，实测省 61% 流量。
set REMOTE_TMP=/tmp/%APP_NAME%.tar.gz
set LOCAL_TGZ=%APP_NAME%.tar.gz
if exist %LOCAL_TGZ% del /q %LOCAL_TGZ%
tar -czf %LOCAL_TGZ% %APP_NAME%
if not exist %LOCAL_TGZ% (
    echo %RED%   [X] 本机压缩失败（需要 Windows 10 1803+ 自带的 tar.exe）%RESET%
    goto :deploy_failed
)
for %%F in (%LOCAL_TGZ%) do echo %CYAN%   压缩后: %%~zF bytes（原始 %APP_NAME% 见上）%RESET%
type %LOCAL_TGZ% | ssh !SSH_KEY_OPT! -o StrictHostKeyChecking=accept-new %SERVER_USER%@%SERVER_IP% "cat > %REMOTE_TMP% && test -d %BIN_PATH% && tar -xzf %REMOTE_TMP% -C %BIN_PATH% && mv -f %BIN_PATH%/%APP_NAME% %BIN_PATH%/%APP_NAME%.new && rm -f %REMOTE_TMP%"
if errorlevel 1 (
    echo %RED%   [X] 上传或解包失败（检查 %BIN_PATH% 是否存在、磁盘是否写满）%RESET%
    del /q %LOCAL_TGZ% >nul 2>&1
    goto :deploy_failed
)
del /q %LOCAL_TGZ% >nul 2>&1
echo %GREEN%   [OK] Uploaded to %SERVER_IP%:%BIN_PATH%/%APP_NAME%.new%RESET%

ssh !SSH_KEY_OPT! -o StrictHostKeyChecking=accept-new %SERVER_USER%@%SERVER_IP% "mv -f %BIN_PATH%/%APP_NAME%.new %BIN_PATH%/%APP_NAME% && chmod +x %BIN_PATH%/%APP_NAME% && systemctl restart %SERVICE_NAME% && systemctl status %SERVICE_NAME% --no-pager"
if errorlevel 1 (
    echo %RED%   [X] 重启服务失败%RESET%
    goto :deploy_failed
)
echo %GREEN%   [OK] Service restarted%RESET%

echo %GREEN%   [OK] 服务已更新，可通过 Nginx 反代访问%RESET%
goto :finished

:deploy_failed
echo.
echo %RED%   打包成功，但部署失败：可执行文件 .\%APP_NAME% 已生成，可直接手动上传。%RESET%
echo %RED%   也可只打包：build_linux2.0.cmd --no-deploy%RESET%
pause
exit /b 2

:finished
echo %CYAN%   提醒：服务端签发私钥放在 %SERVER_PATH%/conf/license_private_key.pem（首次部署手动传一次）%RESET%
echo.
echo %CYAN%=================================%RESET%
echo %GREEN%    Build process completed%RESET%
echo %CYAN%=================================%RESET%