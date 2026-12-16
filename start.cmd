@echo off
setlocal
rem So camera cua tracker. Xem danh sach trong README.
set CAMERA=0

cd /d "%~dp0"
set "UV_PYTHON_INSTALL_DIR=%~dp0vendor\uv-python"
set "PATH=%PATH%;%ProgramFiles%\nodejs;%LOCALAPPDATA%\Microsoft\WinGet\Links"

where node >nul 2>nul || (echo Khong tim thay Node. Xem README. & pause & exit /b 1)
where uv >nul 2>nul || (echo Khong tim thay uv. Xem README. & pause & exit /b 1)
if not exist "vendor\OpenSeeFace\facetracker.py" (echo Chua cai tracker. Xem README. & pause & exit /b 1)
if not exist "node_modules" call npm ci || (pause & exit /b 1)
call npm run build || (pause & exit /b 1)

start "VTuber server (dong cua so de dung)" cmd /k node node_modules\tsx\dist\cli.mjs src\server\index.ts
rem Co model bam tay thi dung capture.py (mat + tay), khong thi chi bam mat.
if exist "vendor\pose_landmarker_full.task" (
  start "VTuber tracker (dong cua so de dung)" /D "%~dp0trackers\pose" cmd /k uv run --locked capture.py -c %CAMERA%
) else (
  start "VTuber tracker (dong cua so de dung)" /D "%~dp0vendor\OpenSeeFace" cmd /k uv run --locked facetracker.py -c %CAMERA% -W 640 -H 360 -F 30 -m 1 --model 3 -s 1
)
