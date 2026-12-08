@echo off
setlocal
pushd "%~dp0"
set "mixlab_python="
set "mixlab_option="
call :candidate "%USERPROFILE%\.astramix_venv\Scripts\python.exe"
call :candidate py -3
call :candidate python
for /d %%D in ("%APPDATA%\uv\python\cpython-3.*-windows-*") do call :candidate "%%~D\python.exe"
if defined mixlab_python goto launch
echo Mix Lab needs Python 3.10 or later with Tcl/Tk. See CALCULATOR.md.
pause
popd
exit /b 1

:candidate
if defined mixlab_python exit /b
"%~1" %~2 -c "import sys, tkinter; sys.exit(sys.version_info < (3, 10))" >nul 2>nul
if errorlevel 1 exit /b
set "mixlab_python=%~1"
set "mixlab_option=%~2"
exit /b

:launch
"%mixlab_python%" %mixlab_option% rated_calculator.py
set "mixlab_result=%errorlevel%"
if not "%mixlab_result%"=="0" pause
popd
exit /b %mixlab_result%
