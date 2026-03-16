@echo off
setlocal
cd /d "%~dp0"

echo Installing dependencies...
call npm install
if errorlevel 1 (
  echo npm install failed.
  exit /b 1
)

echo Building deploy.zip for AWS Lambda...
tar -a -c -f deploy.zip index.js getFileUrl.js node_modules

if exist deploy.zip (
  echo.
  echo deploy.zip created. Upload to Lambda (handler: index.handler).
) else (
  echo Failed to create deploy.zip
  exit /b 1
)
