# Rewrites content/chitur-pitur.json from the Markdown files in content/chitur-pitur/.
# Run it after adding or removing a file there:   powershell -File update-chitur.ps1
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$names = Get-ChildItem (Join-Path $root 'content\chitur-pitur') -Filter *.md | Sort-Object Name | ForEach-Object { $_.Name }
$json = "[`n" + (($names | ForEach-Object { '  "' + $_ + '"' }) -join ",`n") + "`n]`n"
[IO.File]::WriteAllText((Join-Path $root 'content\chitur-pitur.json'), $json, (New-Object Text.UTF8Encoding($false)))
"Listed $($names.Count) files."