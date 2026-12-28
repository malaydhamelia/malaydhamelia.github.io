# Rebuilds content/chitur-pitur.json (where each word sits) from the files in content/chitur-pitur/.
# A GitHub Action does this on every push, so run it only to preview on your own computer.
# Needs Node.js and Google Chrome:   powershell -File update-chitur.ps1
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root
if (-not (Test-Path 'node_modules\playwright-core')) { npm install --no-save --no-package-lock playwright-core@1 }
node scripts/build-chitur.mjs
