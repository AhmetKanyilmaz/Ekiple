[CmdletBinding()]
param(
    [ValidateSet('Install', 'ValidatePackage')][string] $Action = 'Install',
    [string] $InstallDirectory
)

$ErrorActionPreference = 'Stop'
try {
    Import-Module (Join-Path $PSScriptRoot 'modules\Ekiple.Install.psm1') -ErrorAction Stop
    $releaseRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
    $release = Get-EkipleReleaseInfo -Path (Join-Path $releaseRoot 'release.json')
    if ($Action -eq 'ValidatePackage') {
        Write-Output 'Release metadata is valid.'
        exit 0
    }
    if ([string]::IsNullOrWhiteSpace($InstallDirectory)) {
        if ([string]::IsNullOrWhiteSpace($env:ProgramData)) { throw 'ProgramData is unavailable.' }
        $InstallDirectory = Join-Path $env:ProgramData 'Ekiple'
    }
    Write-Host 'Ekiple yerel ag kurulumu baslatiliyor.'
    Write-Host 'Docker Desktop ve WSL hazir olmali; kurulum sirasinda mevcut veriler silinmez.'
    Invoke-EkipleLocalInstaller -InstallDirectory $InstallDirectory -Image $release.Image -Version $release.Version -LaunchBrowser
    Write-Host 'Yerel servisler baslatildi. Tarayicidaki adimlari takip edin.'
    exit 0
}
catch {
    # Do not print exception text: external tools or browser errors can contain secrets or a setup URL.
    if (Get-Command Get-EkipleSafeErrorMessage -ErrorAction SilentlyContinue) { Write-Host (Get-EkipleSafeErrorMessage -Message $_.Exception.Message) }
    else { Write-Host 'Kurulum tamamlanamadi. Paket ve sistem gereksinimlerini kontrol edin.' }
    Write-Host 'Mevcut kurulum verileri otomatik olarak silinmez veya sifirlanmaz.'
    exit 1
}
