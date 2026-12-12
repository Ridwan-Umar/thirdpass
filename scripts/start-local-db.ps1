# Start a private ThirdPass PostgreSQL cluster using an existing Windows installation.
[CmdletBinding()]
param([int]$Port = 55437)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$local = Join-Path $root '.local'
$data = Join-Path $local 'pgdata'
$config = Join-Path $root '.env'
$versionFile = Join-Path $data 'PG_VERSION'
if (Test-Path -LiteralPath $versionFile) {
    $major = (Get-Content -LiteralPath $versionFile -Raw).Trim()
    $bin = Join-Path $env:ProgramFiles "PostgreSQL/$major/bin"
} else {
    $installed = Get-ChildItem (Join-Path $env:ProgramFiles 'PostgreSQL') -Directory |
        Where-Object { $_.Name -match '^\d+$' -and (Test-Path (Join-Path $_.FullName 'bin/initdb.exe')) } |
        Sort-Object { [int]$_.Name } -Descending | Select-Object -First 1
    if (-not $installed) { throw 'Install PostgreSQL for Windows or supply DATABASE_URL for a separate database.' }
    $bin = Join-Path $installed.FullName 'bin'
    if (Test-Path -LiteralPath $config) { throw 'An .env already exists. Use the database configured there or move it before initializing a local cluster.' }
    New-Item -ItemType Directory -Force -Path $local | Out-Null
    $secret = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
    $passwordFile = Join-Path $local 'init-password'
    try {
        [IO.File]::WriteAllText($passwordFile, $secret)
        & (Join-Path $bin 'initdb.exe') -D $data -U thirdpass --auth=scram-sha-256 --encoding=UTF8 --locale=C "--pwfile=$passwordFile"
        if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL initialization failed.' }
        [IO.File]::WriteAllText($config, "DATABASE_URL=postgresql://thirdpass:${secret}@127.0.0.1:${Port}/postgres")
    } finally {
        if (Test-Path -LiteralPath $passwordFile) { Remove-Item -LiteralPath $passwordFile }
    }
}
$control = Join-Path $bin 'pg_ctl.exe'
& $control -D $data status | Out-Null
if ($LASTEXITCODE -ne 0) {
    & $control -D $data -l (Join-Path $local 'postgres.log') -o "-h 127.0.0.1 -p $Port" -w start
    if ($LASTEXITCODE -ne 0) { throw 'Could not start the local database. See .local/postgres.log.' }
}
Write-Output 'ThirdPass local PostgreSQL is ready.'
