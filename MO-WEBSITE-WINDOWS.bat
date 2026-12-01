@echo off
chcp 65001 >nul
cd /d "%~dp0"
where py >nul 2>nul && (py -3 serve.py & goto :eof)
where python >nul 2>nul && (python serve.py & goto :eof)
echo Chua co Python 3. Cai tu https://www.python.org/downloads/ roi mo lai file nay.
pause
