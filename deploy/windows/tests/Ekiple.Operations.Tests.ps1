Import-Module (Join-Path $PSScriptRoot '..\modules\Ekiple.Install.psm1') -Force
Import-Module (Join-Path $PSScriptRoot '..\modules\Ekiple.Secrets.psm1') -Force
Import-Module (Join-Path $PSScriptRoot '..\modules\Ekiple.Operations.psm1') -Force

function New-TestBackupFixture([string] $Path) {
    New-EkipleInstallDirectory -Path $Path
    $image = 'ghcr.io/example/ekiple@sha256:' + ('a' * 64)
    $config = New-EkipleLanConfig -DataDirectory (Join-Path $Path 'data') -HostAddress '192.168.1.9' -Image $image -InstallationId ([guid]'eb1e7878-9625-4c36-ae48-c1d33c899e00') -InstallationName 'Test Kafe' -Version '1.2.3'
    Write-EkipleLanConfig -Path (Join-Path $Path 'installation.env') -Config $config
    New-EkipleSecrets -Path (Join-Path $Path 'secrets.env')
    [IO.File]::WriteAllText((Join-Path $Path 'database.dump'), 'database fixture')
    [IO.File]::WriteAllText((Join-Path $Path 'storage.tar'), 'storage fixture')
    [IO.File]::WriteAllText((Join-Path $Path 'release.json'), (@{ version = '1.2.3'; applicationImage = $image } | ConvertTo-Json -Compress))
}

Describe 'Protected backup integrity manifest' {
    It 'creates and verifies a manifest without exposing secret values' {
        $path = Join-Path $TestDrive 'valid-backup'; New-TestBackupFixture $path
        New-EkipleBackupManifest -Directory $path
        { Test-EkipleBackupManifest -Directory $path } | Should Not Throw
        $text = [IO.File]::ReadAllText((Join-Path $path 'manifest.json'))
        $secret = [IO.File]::ReadAllText((Join-Path $path 'secrets.env'))
        $match = [regex]::Match($secret, '(?m)^JWT_SECRET=([^\r\n]+)$')
        $match.Success | Should Be $true
        $text.Contains($match.Groups[1].Value) | Should Be $false
    }

    It 'rejects altered or missing backup components' {
        $path = Join-Path $TestDrive 'altered-backup'; New-TestBackupFixture $path
        New-EkipleBackupManifest -Directory $path
        [IO.File]::WriteAllText((Join-Path $path 'database.dump'), 'tampered')
        { Test-EkipleBackupManifest -Directory $path } | Should Throw
        [IO.File]::Delete((Join-Path $path 'storage.tar'))
        { Test-EkipleBackupManifest -Directory $path } | Should Throw
    }

    It 'rejects unknown files and unprotected backup directories' {
        $path = Join-Path $TestDrive 'extra-backup'; New-TestBackupFixture $path
        [IO.File]::WriteAllText((Join-Path $path 'unexpected'), 'extra')
        { New-EkipleBackupManifest -Directory $path } | Should Throw
        [IO.File]::Exists((Join-Path $path 'manifest.json')) | Should Be $false
        $unprotected = Join-Path $TestDrive 'unprotected-backup'; [IO.Directory]::CreateDirectory($unprotected) | Out-Null
        { New-EkipleBackupManifest -Directory $unprotected } | Should Throw
    }

    It 'rejects a component accessible to everyone and mismatched release metadata' {
        $path = Join-Path $TestDrive 'exposed-backup'; New-TestBackupFixture $path
        $file = Join-Path $path 'database.dump'; $acl = Get-Acl -LiteralPath $file
        $everyone = New-Object Security.Principal.SecurityIdentifier('S-1-1-0')
        $acl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($everyone, 'Read', 'Allow')))
        [IO.File]::SetAccessControl($file, $acl)
        { New-EkipleBackupManifest -Directory $path } | Should Throw
        $other = Join-Path $TestDrive 'mismatch-backup'; New-TestBackupFixture $other
        $image = 'ghcr.io/example/ekiple@sha256:' + ('a' * 64)
        [IO.File]::WriteAllText((Join-Path $other 'release.json'), (@{ version = '9.9.9'; applicationImage = $image } | ConvertTo-Json -Compress))
        { New-EkipleBackupManifest -Directory $other } | Should Throw
    }
}

Describe 'Storage backup archive' {
    It 'archives nested files and preserves an existing archive on retry' {
        $source = Join-Path $TestDrive 'storage-source'
        $backup = Join-Path $TestDrive 'storage-backup'
        [IO.Directory]::CreateDirectory((Join-Path $source 'nested')) | Out-Null
        [IO.File]::WriteAllText((Join-Path $source 'nested\example.txt'), 'test-data')
        New-EkipleInstallDirectory -Path $backup
        $target = Join-Path $backup 'storage.tar'
        Export-EkipleStorageArchive -Source $source -Destination $target
        [IO.File]::Exists($target) | Should Be $true
        $before = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash
        { Export-EkipleStorageArchive -Source $source -Destination $target } | Should Throw
        (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash | Should Be $before
        $listed = & tar.exe -tf $target
        ($listed -join "`n") | Should Match 'nested/example.txt'
        $content = & tar.exe -xOf $target './nested/example.txt'
        $content | Should Be 'test-data'
    }
    It 'rejects destinations inside the source directory' {
        $source = Join-Path $TestDrive 'storage-overlap'
        New-EkipleInstallDirectory -Path $source
        { Export-EkipleStorageArchive -Source $source -Destination (Join-Path $source 'storage.tar') } | Should Throw
    }
}

Describe 'Database backup archive' {
    It 'preserves binary output and refuses to overwrite an existing backup' {
        $directory = Join-Path $TestDrive 'database-backup'
        New-EkipleInstallDirectory -Path $directory
        $target = Join-Path $directory 'database.dump'
        Mock Invoke-EkiplePgDumpProcess -ModuleName Ekiple.Operations -MockWith {
            param($Container, $OutputStream)
            $bytes = [byte[]](0, 10, 13, 255, 42)
            $OutputStream.Write($bytes, 0, $bytes.Length)
        }
        Export-EkipleDatabaseArchive -Container 'abcdef123456' -Destination $target
        ([Convert]::ToBase64String([IO.File]::ReadAllBytes($target))) | Should Be 'AAoN/yo='
        { Export-EkipleDatabaseArchive -Container 'abcdef123456' -Destination $target } | Should Throw
        ([Convert]::ToBase64String([IO.File]::ReadAllBytes($target))) | Should Be 'AAoN/yo='
    }
    It 'rejects an unsafe container identifier before creating a file' {
        $directory = Join-Path $TestDrive 'database-invalid'
        New-EkipleInstallDirectory -Path $directory
        $target = Join-Path $directory 'database.dump'
        { Export-EkipleDatabaseArchive -Container 'db;bad' -Destination $target } | Should Throw
        [IO.File]::Exists($target) | Should Be $false
    }
}

Describe 'Quiesced backup' {
    It 'restarts writers after successful backup' {
        $events = New-Object 'System.Collections.Generic.List[string]'
        Invoke-EkipleQuiescedBackup -Stop { $events.Add('stop') } -Backup { $events.Add('backup') } -Start { $events.Add('start') }
        ($events -join ',') | Should Be 'stop,backup,start'
    }
    It 'restarts writers after a partial stop or backup failure' {
        foreach ($failed in @('stop', 'backup')) {
            $events = New-Object 'System.Collections.Generic.List[string]'
            { Invoke-EkipleQuiescedBackup -Stop { $events.Add('stop'); if ($failed -eq 'stop') { throw 'stop failure' } } -Backup { $events.Add('backup'); if ($failed -eq 'backup') { throw 'backup failure' } } -Start { $events.Add('start') } } | Should Throw
            $events[$events.Count - 1] | Should Be 'start'
        }
    }
}
