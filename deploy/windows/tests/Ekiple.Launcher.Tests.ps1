Describe 'Windows release launcher' {
    It 'validates a package in a path containing spaces without creating installation data' {
        $root = Join-Path $TestDrive 'release with spaces'
        $windows = Join-Path $root 'deploy\windows'
        $modules = Join-Path $windows 'modules'
        [IO.Directory]::CreateDirectory($modules) | Out-Null
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot '..\Ekiple-Yonetim.ps1') -Destination $windows
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot '..\Kurulumu Baslat.bat') -Destination $windows
        Copy-Item -Path (Join-Path $PSScriptRoot '..\modules\*.psm1') -Destination $modules
        $image = 'ghcr.io/example/ekiple@sha256:' + ('a' * 64)
        @{ version = '1.2.3'; applicationImage = $image } | ConvertTo-Json -Compress | Set-Content -LiteralPath (Join-Path $root 'release.json') -Encoding UTF8
        $install = Join-Path $root 'not-created'
        $output = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $windows 'Ekiple-Yonetim.ps1') -Action ValidatePackage -InstallDirectory $install 2>&1
        $LASTEXITCODE | Should Be 0
        [IO.Directory]::Exists($install) | Should Be $false
        $batch = Join-Path $windows 'Kurulumu Baslat.bat'
        $start = New-Object Diagnostics.ProcessStartInfo
        $start.FileName = $env:ComSpec
        $start.Arguments = '/d /s /c ""' + $batch + '" -Action ValidatePackage"'
        $start.UseShellExecute = $false; $start.RedirectStandardOutput = $true; $start.RedirectStandardError = $true; $start.CreateNoWindow = $true
        $process = [Diagnostics.Process]::Start($start)
        $output = $process.StandardOutput.ReadToEnd(); $errors = $process.StandardError.ReadToEnd(); $process.WaitForExit()
        if ($process.ExitCode -ne 0) { throw "Batch validation failed: $output $errors" }
        $process.ExitCode | Should Be 0
        $process.Dispose()
    }

    It 'rejects an invalid release manifest before creating installation data' {
        $root = Join-Path $TestDrive 'bad-release'; $windows = Join-Path $root 'deploy\windows'; $modules = Join-Path $windows 'modules'
        [IO.Directory]::CreateDirectory($modules) | Out-Null
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot '..\Ekiple-Yonetim.ps1') -Destination $windows
        Copy-Item -Path (Join-Path $PSScriptRoot '..\modules\*.psm1') -Destination $modules
        [IO.File]::WriteAllText((Join-Path $root 'release.json'), '{"version":"1.2.3","applicationImage":"latest"}')
        $install = Join-Path $root 'not-created'
        $output = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $windows 'Ekiple-Yonetim.ps1') -Action ValidatePackage -InstallDirectory $install 2>&1
        ($LASTEXITCODE -ne 0) | Should Be $true
        [IO.Directory]::Exists($install) | Should Be $false
    }
}
