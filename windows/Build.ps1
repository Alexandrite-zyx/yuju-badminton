#requires -Version 5.1
[CmdletBinding()]
param([switch]$Test)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ($env:OS -ne 'Windows_NT') {
    throw 'The phone launcher requires Windows and .NET Framework 4.x.'
}

$compiler = @('Framework64', 'Framework') |
    ForEach-Object { Join-Path $env:WINDIR "Microsoft.NET\$_\v4.0.30319\csc.exe" } |
    Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } |
    Select-Object -First 1
if (-not $compiler) {
    throw 'Cannot find csc.exe. Install .NET Framework 4.x.'
}

# Keep paths relative to this file, even if the checkout contains spaces or commas.
Push-Location -LiteralPath $PSScriptRoot
try {
    if (-not (Test-Path -LiteralPath '..\dist\offline.html' -PathType Leaf)) {
        throw 'Missing dist/offline.html. Run npm run build:client in the repository root first.'
    }
    $arguments = @(
        '/nologo', '/optimize+', '/codepage:65001', '/utf8output',
        '/r:System.Drawing.dll', '/r:System.Windows.Forms.dll', '/r:System.Web.Extensions.dll',
        '/resource:..\dist\offline.html,yuju.html', '/resource:Transfer.js,transfer.js',
        'Launcher.cs', 'Share.cs', 'Qr.cs'
    )
    if ($Test) {
        & $compiler /target:exe /main:PhoneTest /out:..\dist\PhoneTest.exe @arguments PhoneTest.cs
        if ($LASTEXITCODE -ne 0) { throw 'Could not compile launcher tests.' }
        & '..\dist\PhoneTest.exe'
        if ($LASTEXITCODE -ne 0) { throw 'Launcher tests failed.' }
    }
    & $compiler /target:winexe /out:..\dist\YujuPhone.exe @arguments
    if ($LASTEXITCODE -ne 0) { throw 'Could not compile the launcher.' }
    Write-Output 'Built dist/YujuPhone.exe'
} finally {
    Pop-Location
}
