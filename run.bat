@echo off
cd /d "%~dp0"
pip install -r requirements.txt
echo.
echo  Dashboard:  http://localhost:8000
echo  Mobile app: http://localhost:8000/mobile
echo  API docs:   http://localhost:8000/docs
echo.
python -m uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000
