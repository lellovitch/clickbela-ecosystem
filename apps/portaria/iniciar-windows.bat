@echo off
chcp 65001 >nul
title Portaria Segura
cd /d "%~dp0"

echo ============================================
echo   Portaria Segura - iniciando o sistema
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERRO] Node.js nao encontrado.
  echo Instale a versao LTS em https://nodejs.org e rode este arquivo de novo.
  pause
  exit /b 1
)

node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=5)?0:1)"
if errorlevel 1 (
  echo [ERRO] Este sistema precisa do Node.js 22.5 ou mais novo.
  echo Instale a versao LTS em https://nodejs.org e rode este arquivo de novo.
  pause
  exit /b 1
)

echo Instalando/atualizando componentes (a primeira vez demora alguns minutos)...
call npx -y pnpm@9.1.0 install
if errorlevel 1 (
  echo [ERRO] Falha ao instalar os componentes. Verifique a internet e tente de novo.
  pause
  exit /b 1
)

echo Preparando o sistema...
call npx -y pnpm@9.1.0 build
if errorlevel 1 (
  echo [ERRO] Falha ao preparar o sistema.
  pause
  exit /b 1
)

echo.
echo Sistema no ar: http://localhost:3100
echo Para desligar, feche esta janela.
echo IMPORTANTE: faca copia de seguranca da pasta "data" (banco e chave de criptografia).
echo.
start "" cmd /c "timeout /t 5 >nul & start http://localhost:3100"
call npx -y pnpm@9.1.0 start
pause
