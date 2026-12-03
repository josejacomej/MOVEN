@echo off
setlocal
set "moven_root=%~dp0"
set "moven_node="
for %%N in (node.exe) do set "moven_node=%%~$PATH:N"
if not defined moven_node if exist "%ProgramFiles%\nodejs\node.exe" set "moven_node=%ProgramFiles%\nodejs\node.exe"
if not defined moven_node if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "moven_node=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined moven_node if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" set "moven_node=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not defined moven_node (
    echo MOVEN: No se encontro Node.js. Instala Node.js 24 o posterior y abre de nuevo VS Code.
    exit /b 1
)
"%moven_node%" -e "if(Number(process.versions.node.split('.')[0])<24){console.error('MOVEN necesita Node.js 24 o posterior.');process.exit(1)}"
if errorlevel 1 exit /b 1
pushd "%moven_root%"
if errorlevel 1 exit /b 1

if "%~1"=="" goto vista
if /i "%~1"=="Vista" goto vista
if /i "%~1"=="Demo" goto demo
if /i "%~1"=="Diagnostico" goto diagnostico
if /i "%~1"=="Android" goto android
if /i "%~1"=="Pruebas" goto pruebas
if /i "%~1"=="Compilar" goto compilar
if /i "%~1"=="Sincronizar" goto sincronizar
if /i "%~1"=="AbrirAndroid" goto abrirandroid
echo Uso: iniciar.cmd [Vista^|Demo^|Diagnostico^|Android^|Pruebas^|Compilar^|Sincronizar^|AbrirAndroid]
popd
exit /b 1

:vista
call :dependencias
if errorlevel 1 goto fin
"%moven_node%" "%moven_root%node_modules\vite\bin\vite.js" --host 127.0.0.1 --port 5173 --strictPort --open /
goto fin

:demo
call :dependencias
if errorlevel 1 goto fin
"%moven_node%" "%moven_root%node_modules\vite\bin\vite.js" --host 127.0.0.1 --port 5173 --strictPort --open /?demo=1
goto fin

:diagnostico
"%moven_node%" "%moven_root%scripts\doctor.mjs"
goto fin

:android
"%moven_node%" "%moven_root%scripts\android.mjs" apk
goto fin

:sincronizar
"%moven_node%" "%moven_root%scripts\android.mjs" sync
goto fin

:abrirandroid
"%moven_node%" "%moven_root%scripts\android.mjs" open
goto fin

:pruebas
"%moven_node%" --test
goto fin

:compilar
call :dependencias
if errorlevel 1 goto fin
"%moven_node%" "%moven_root%node_modules\vite\bin\vite.js" build
goto fin

:dependencias
if exist "%moven_root%node_modules\vite\bin\vite.js" exit /b 0
echo MOVEN: Faltan las dependencias. Instala Node.js con npm y ejecuta npm install desde esta carpeta.
exit /b 1

:fin
set "moven_result=%errorlevel%"
popd
exit /b %moven_result%
