# Build PrintHub for Windows (MSI + NSIS installers).
# Prerequisites: Node.js 20+, Rust (rustup, MSVC toolchain), Visual Studio
# Build Tools with "Desktop development with C++", WebView2 (preinstalled on
# Windows 10/11). Run from PowerShell:  .\scripts\build-windows.ps1
$ErrorActionPreference = "Stop"
Set-Location "$PSScriptRoot\..\apps\desktop"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 20+ required: https://nodejs.org" }
if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) { throw "Rust required: https://rustup.rs (choose MSVC toolchain)" }

npm ci
npm run tauri build

Write-Host "Installers:"
Write-Host "  src-tauri\target\release\bundle\msi\"
Write-Host "  src-tauri\target\release\bundle\nsis\"
Write-Host "Unsigned build: Windows SmartScreen will warn (More info > Run anyway)."
Write-Host "For distribution, code-sign with an Authenticode certificate (see BUILD.md)."
