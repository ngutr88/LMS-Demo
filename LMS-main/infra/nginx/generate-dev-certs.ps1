<#
.SYNOPSIS
    Generate Self-Signed TLS 1.2/1.3 certificates for Dev / Staging UAT
    of E-Learning VBS (TKV) DMZ Nginx Reverse Proxy.

.DESCRIPTION
    Creates RSA-2048 X.509v3 fullchain.pem and privkey.pem with Subject Alternative Name (SAN)
    for lms.vbs.edu.vn, uat-lms.vbs.edu.vn, scorm-content.vbs.edu.vn, uat-scorm.vbs.edu.vn,
    localhost, and 127.0.0.1. Fully compatible with Windows PowerShell 5.1.
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [string]$OutputDir = "",

    [Parameter(Mandatory = $false)]
    [int]$ValidDays = 825,

    [Parameter(Mandatory = $false)]
    [switch]$Force
)

$ErrorActionPreference = "Stop"

$scriptDir = $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($scriptDir)) {
    $scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
}
if ([string]::IsNullOrWhiteSpace($OutputDir)) {
    $OutputDir = Join-Path $scriptDir "certs"
}

if (-not (Test-Path -LiteralPath $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

$certPath = Join-Path $OutputDir "fullchain.pem"
$keyPath  = Join-Path $OutputDir "privkey.pem"
$cnfPath  = Join-Path $OutputDir "openssl-vbs-san.cnf"

if ((Test-Path -LiteralPath $certPath) -and (Test-Path -LiteralPath $keyPath) -and (-not $Force)) {
    Write-Host "[VBS-TLS] Existing TLS certificate found at: $OutputDir (use -Force to regenerate)." -ForegroundColor Green
    exit 0
}

function Find-OpenSslExecutable {
    $cmd = Get-Command openssl -ErrorAction SilentlyContinue
    if ($cmd -and (Test-Path -LiteralPath $cmd.Source)) {
        return $cmd.Source
    }

    $gitCmd = Get-Command git -ErrorAction SilentlyContinue
    if ($gitCmd -and (Test-Path -LiteralPath $gitCmd.Source)) {
        $gitBinDir = Split-Path -Parent $gitCmd.Source
        $gitRoot   = Split-Path -Parent $gitBinDir
        $candidates = @(
            (Join-Path $gitRoot "usr\bin\openssl.exe"),
            (Join-Path (Split-Path -Parent $gitRoot) "usr\bin\openssl.exe")
        )
        foreach ($candidate in $candidates) {
            if (Test-Path -LiteralPath $candidate) {
                return $candidate
            }
        }
    }

    $staticPaths = @(
        "C:\Program Files\Git\usr\bin\openssl.exe",
        "D:\Git\usr\bin\openssl.exe",
        "C:\Program Files\OpenSSL-Win64\bin\openssl.exe"
    )
    foreach ($p in $staticPaths) {
        if (Test-Path -LiteralPath $p) {
            return $p
        }
    }

    return $null
}

$openSslExe = Find-OpenSslExecutable
if (-not $openSslExe) {
    throw "OpenSSL executable not found (usually bundled with Git for Windows under usr\bin\openssl.exe)."
}

Write-Host "[VBS-TLS] Using OpenSSL: $openSslExe" -ForegroundColor Cyan

$openSslConfig = @"
[req]
default_bits       = 2048
prompt             = no
default_md         = sha256
x509_extensions    = v3_req
distinguished_name = dn

[dn]
C  = VN
ST = Quang Ninh
L  = Ha Long
O  = Truong Quan tri Kinh doanh Vinacomin (VBS - TKV)
OU = Trung tam CNTT va Hoc lieu so - ATTT Cap do 2
CN = lms.vbs.edu.vn

[v3_req]
basicConstraints = critical, CA:FALSE
keyUsage         = critical, digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName   = @alt_names

[alt_names]
DNS.1 = localhost
DNS.2 = lms.vbs.edu.vn
DNS.3 = uat-lms.vbs.edu.vn
DNS.4 = scorm-content.vbs.edu.vn
DNS.5 = uat-scorm.vbs.edu.vn
IP.1  = 127.0.0.1
"@

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($cnfPath, $openSslConfig, $utf8NoBom)

try {
    & $openSslExe req -x509 -nodes -newkey rsa:2048 `
        -days $ValidDays `
        -keyout $keyPath `
        -out $certPath `
        -config $cnfPath

    if ($LASTEXITCODE -ne 0) {
        throw "OpenSSL exited with error code: $LASTEXITCODE"
    }
}
finally {
    if (Test-Path -LiteralPath $cnfPath) {
        Remove-Item -LiteralPath $cnfPath -Force -ErrorAction SilentlyContinue
    }
}

if ((-not (Test-Path -LiteralPath $certPath)) -or (-not (Test-Path -LiteralPath $keyPath))) {
    throw "Failed to create fullchain.pem or privkey.pem."
}

Write-Host "[VBS-TLS] Generated DMZ TLS 1.2/1.3 certificates successfully:" -ForegroundColor Green
Write-Host "  - Certificate : $certPath"
Write-Host "  - Private Key : $keyPath"
