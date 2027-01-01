# Puts the Planner icon on the desktop. Run again if the project folder moves.
$root = Split-Path -Parent $PSScriptRoot
$link = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Planner.lnk'
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
$shortcut.TargetPath = (Get-Command node).Source
$shortcut.Arguments = '"' + (Join-Path $root 'scripts\open-planner.mjs') + '"'
$shortcut.WorkingDirectory = $root
$shortcut.IconLocation = (Join-Path $root 'scripts\planner.ico') + ',0'
$shortcut.Description = 'Opens your 2027 planner'
$shortcut.Save()
Write-Output "Created $link"
