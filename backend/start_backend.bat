@echo off
setlocal

cd /d "%~dp0"

where python >nul 2>&1
if errorlevel 1 (
    echo Python was not found on PATH.
    echo Install Python and try again.
    exit /b 1
)

if not exist "venv\Scripts\python.exe" (
    echo Creating virtual environment...
    python -m venv venv
    if errorlevel 1 exit /b 1
)

call "venv\Scripts\activate.bat"
if errorlevel 1 exit /b 1

echo Installing backend dependencies...
python -m pip install -r requirements.txt
if errorlevel 1 exit /b 1

if not exist ".env" (
    if exist "env.example" (
        echo Creating .env from env.example...
        copy /Y "env.example" ".env" >nul
    )
)

if not exist "finance_ai.db" (
    echo.
    echo First-time setup reminder:
    echo Run "python setup_admin.py" in this folder to create your admin account.
    echo.
)

echo Starting backend at http://localhost:8000 ...
python -m uvicorn main:app --reload
