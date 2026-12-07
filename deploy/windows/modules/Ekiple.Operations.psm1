Set-StrictMode -Version Latest
Import-Module (Join-Path $PSScriptRoot 'Ekiple.Install.psm1') -ErrorAction Stop
Import-Module (Join-Path $PSScriptRoot 'Ekiple.Secrets.psm1') -ErrorAction Stop
Import-Module (Join-Path $PSScriptRoot 'Ekiple.Migrations.psm1') -ErrorAction Stop
Import-Module (Join-Path $PSScriptRoot 'Ekiple.Health.psm1') -ErrorAction Stop

function Backup-Ekiple {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $InstallDirectory, [Parameter(Mandatory = $true)][string] $ReleasePath, [Parameter(Mandatory = $true)][string] $Destination)
    $install = [IO.Path]::GetFullPath($InstallDirectory)
    if (-not [IO.Directory]::Exists($install)) { throw 'Installation directory does not exist.' }
    New-EkipleInstallDirectory -Path $install
    $configPath = Join-Path $install 'installation.env'
    $secretPath = Join-Path $install 'secrets.env'
    $config = Read-EkipleLanConfig -Path $configPath
    $release = Get-EkipleReleaseInfo -Path $ReleasePath
    if ($config.APP_VERSION -cne $release.Version -or $config.EKIPLE_IMAGE -cne $release.Image) { throw 'Installation and release metadata differ.' }
    $data = [IO.Path]::GetFullPath($config.EKIPLE_DATA_DIR)
    $storage = Join-Path $data 'storage'
    $marker = Join-Path $install 'data-ownership.json'
    if (-not [IO.File]::Exists($marker) -or -not [IO.Directory]::Exists($storage)) { throw 'Installed data ownership or storage is missing.' }
    Assert-EkipleNewBackupDestination -Destination $Destination -InstallDirectory $install -DataDirectory $data
    $destinationPath = [IO.Path]::GetFullPath($Destination)
    $windowsRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
    $compose = @{ Project = $config.EKIPLE_PROJECT_ID; ComposePath = (Join-Path $windowsRoot 'compose.yaml'); TemplatePath = (Join-Path $windowsRoot 'env.template'); ConfigPath = $configPath; SecretPath = $secretPath }
    Invoke-EkipleInstallLock -Path (Join-Path $install 'install.lock') -Action {
        Test-EkipleExistingSecrets -Path $secretPath
        Confirm-EkipleDataOwnership -DataDirectory $data -MarkerPath $marker -InstallationId ([guid]$config.INSTALLATION_ID)
        Assert-EkipleComposeHealth -JsonLines (Invoke-EkipleCompose @compose -Operation status)
        $database = Invoke-EkipleCompose @compose -Operation database-id
        if ((Get-EkipleBootstrapDatabaseStatus -Container $database) -ne 'complete') { throw 'Complete initial setup before backup.' }
        Assert-EkipleNewBackupDestination -Destination $destinationPath -InstallDirectory $install -DataDirectory $data
        New-EkipleInstallDirectory -Path $destinationPath
        Invoke-EkipleQuiescedBackup -Stop { Invoke-EkipleCompose @compose -Operation stop-writers } -Backup {
            Export-EkipleDatabaseArchive -Container $database -Destination (Join-Path $destinationPath 'database.dump')
            Export-EkipleStorageArchive -Source $storage -Destination (Join-Path $destinationPath 'storage.tar')
            [IO.File]::Copy($configPath, (Join-Path $destinationPath 'installation.env'), $false)
            Copy-EkipleSecrets -Source $secretPath -Destination (Join-Path $destinationPath 'secrets.env')
            [IO.File]::Copy([IO.Path]::GetFullPath($ReleasePath), (Join-Path $destinationPath 'release.json'), $false)
            New-EkipleBackupManifest -Directory $destinationPath
            Test-EkipleBackupManifest -Directory $destinationPath
        } -Start {
            Invoke-EkipleCompose @compose -Operation start-app
            Assert-EkipleComposeHealth -JsonLines (Invoke-EkipleCompose @compose -Operation status)
        }
    }
}

function Test-EkiplePathInside([string] $Path, [string] $Parent) {
    $child = [IO.Path]::GetFullPath($Path).TrimEnd([char]'\')
    $root = [IO.Path]::GetFullPath($Parent).TrimEnd([char]'\')
    return $child.Equals($root, [StringComparison]::OrdinalIgnoreCase) -or $child.StartsWith($root + '\', [StringComparison]::OrdinalIgnoreCase)
}

function Assert-EkipleNewBackupDestination {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Destination, [Parameter(Mandatory = $true)][string] $InstallDirectory, [Parameter(Mandatory = $true)][string] $DataDirectory)
    $target = [IO.Path]::GetFullPath($Destination)
    if ([IO.Directory]::Exists($target) -or [IO.File]::Exists($target)) { throw 'Backup destination already exists.' }
    if ((Test-EkiplePathInside $target $DataDirectory) -or (Test-EkiplePathInside $DataDirectory $target) -or (Test-EkiplePathInside $InstallDirectory $target)) { throw 'Backup destination overlaps installation data.' }
    $parent = [IO.DirectoryInfo]::new([IO.Path]::GetDirectoryName($target))
    if (-not $parent.Exists) { throw 'Backup parent directory does not exist.' }
    while ($null -ne $parent) {
        if (($parent.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Backup path cannot contain links.' }
        $parent = $parent.Parent
    }
}

function Invoke-EkipleQuiescedBackup {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][scriptblock] $Stop, [Parameter(Mandatory = $true)][scriptblock] $Backup, [Parameter(Mandatory = $true)][scriptblock] $Start)
    try { & $Stop; & $Backup }
    finally { & $Start }
}

function Invoke-EkiplePgDumpProcess {
    param([string] $Container, [IO.Stream] $OutputStream)
    $start = New-Object Diagnostics.ProcessStartInfo
    $start.FileName = 'docker.exe'
    $start.Arguments = "exec -i $Container pg_dump -U postgres -d postgres -Fc"
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $process = New-Object Diagnostics.Process
    $process.StartInfo = $start
    try {
        if (-not $process.Start()) { throw 'Database backup could not start.' }
        $stderr = $process.StandardError.ReadToEndAsync()
        $copy = $process.StandardOutput.BaseStream.CopyToAsync($OutputStream)
        if (-not $process.WaitForExit(300000)) { $process.Kill(); throw 'Database backup timed out.' }
        $null = $copy.GetAwaiter().GetResult()
        $null = $stderr.GetAwaiter().GetResult()
        if ($process.ExitCode -ne 0) { throw 'Database backup failed.' }
    } finally { $process.Dispose() }
}

function Export-EkipleDatabaseArchive {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Container, [Parameter(Mandatory = $true)][string] $Destination)
    if ($Container -cnotmatch '^[0-9a-f]{12,64}$') { throw 'Invalid database container identifier.' }
    $target = [IO.Path]::GetFullPath($Destination)
    $null = Assert-EkipleBackupDirectory ([IO.Path]::GetDirectoryName($target))
    $output = [IO.File]::Open($target, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
    try {
        Invoke-EkiplePgDumpProcess -Container $Container -OutputStream $output
        $output.Flush($true)
    } finally { $output.Dispose() }
}

function Export-EkipleStorageArchive {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Source, [Parameter(Mandatory = $true)][string] $Destination)
    $root = [IO.Path]::GetFullPath($Source).TrimEnd([IO.Path]::DirectorySeparatorChar)
    $target = [IO.Path]::GetFullPath($Destination)
    if (-not [IO.Directory]::Exists($root)) { throw 'Storage directory does not exist.' }
    if ($target.StartsWith($root + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'Backup destination overlaps storage.' }
    $parent = Assert-EkipleBackupDirectory ([IO.Path]::GetDirectoryName($target))
    if ([IO.File]::Exists($target) -or [IO.Directory]::Exists($target)) { throw 'Backup file already exists.' }
    $pending = New-Object 'System.Collections.Generic.Stack[string]'
    $pending.Push($root)
    while ($pending.Count -gt 0) {
        $current = $pending.Pop()
        if (([IO.File]::GetAttributes($current) -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Storage links are not supported.' }
        foreach ($item in [IO.Directory]::EnumerateFileSystemEntries($current)) {
            $attributes = [IO.File]::GetAttributes($item)
            if (($attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Storage links are not supported.' }
            if (($attributes -band [IO.FileAttributes]::Directory) -ne 0) { $pending.Push($item) }
        }
    }
    $temporary = Join-Path $parent ('.storage-' + [guid]::NewGuid().ToString('N') + '.tmp')
    $file = [IO.File]::Open($temporary, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
    $file.Dispose()
    $previousPreference = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        $null = & tar.exe -cf $temporary -C $root . 2>&1
        if ($LASTEXITCODE -ne 0) { throw 'Storage archive creation failed.' }
        [IO.File]::Move($temporary, $target)
    } finally { $ErrorActionPreference = $previousPreference }
}

function Assert-EkipleBackupDirectory([string] $Directory) {
    $root = [IO.Path]::GetFullPath($Directory)
    if (-not [IO.Directory]::Exists($root)) { throw 'Backup directory does not exist.' }
    New-EkipleInstallDirectory -Path $root
    return $root
}

function Assert-EkipleBackupFile([string] $Path) {
    if (-not [IO.File]::Exists($Path)) { throw 'Required backup file is missing.' }
    if (([IO.File]::GetAttributes($Path) -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Backup files cannot be links.' }
    $acl = Get-Acl -LiteralPath $Path -ErrorAction Stop
    $allowed = @([Security.Principal.WindowsIdentity]::GetCurrent().User.Value, 'S-1-5-18', 'S-1-5-32-544')
    if ($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -notin $allowed) { throw 'Backup file has an unexpected owner.' }
    foreach ($rule in $acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) {
        if ($rule.AccessControlType -eq 'Allow' -and $rule.IdentityReference.Value -notin $allowed) { throw 'Backup file grants access to an unexpected account.' }
    }
}

function Get-EkipleBackupEntries([string] $Directory, [bool] $HasManifest) {
    $root = Assert-EkipleBackupDirectory $Directory
    $expected = @('database.dump', 'storage.tar', 'installation.env', 'secrets.env', 'release.json')
    $expectedNames = if ($HasManifest) { @($expected) + @('manifest.json') } else { @($expected) }
    $actual = @(Get-ChildItem -LiteralPath $root -Force -ErrorAction Stop)
    if ($actual.Count -ne $expectedNames.Count) { throw 'Backup has missing or unexpected files.' }
    foreach ($item in $actual) {
        if ($item.PSIsContainer -or $item.Name -cnotin $expectedNames) { throw 'Backup has missing or unexpected files.' }
        Assert-EkipleBackupFile -Path $item.FullName
    }
    $config = Read-EkipleLanConfig -Path (Join-Path $root 'installation.env')
    Test-EkipleExistingSecrets -Path (Join-Path $root 'secrets.env')
    $release = Get-EkipleReleaseInfo -Path (Join-Path $root 'release.json')
    if ($config.APP_VERSION -cne $release.Version -or $config.EKIPLE_IMAGE -cne $release.Image) { throw 'Backup configuration and release metadata do not match.' }
    $entries = foreach ($name in $expected) {
        $path = Join-Path $root $name
        $item = Get-Item -LiteralPath $path -ErrorAction Stop
        if ($item.Length -le 0) { throw 'Backup contains an empty required file.' }
        [pscustomobject]@{ path = $name; size = [long]$item.Length; sha256 = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant() }
    }
    return [pscustomobject]@{ Root = $root; Version = $release.Version; Image = $release.Image; Files = @($entries) }
}

function New-EkipleBackupManifest {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Directory)
    $inventory = Get-EkipleBackupEntries -Directory $Directory -HasManifest $false
    $target = Join-Path $inventory.Root 'manifest.json'
    $temporary = "$target.$([guid]::NewGuid().ToString('N')).tmp"
    $content = @{ version = 1; applicationVersion = $inventory.Version; image = $inventory.Image; files = $inventory.Files } | ConvertTo-Json -Depth 5 -Compress
    try {
        $stream = [IO.File]::Open($temporary, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
        try { $bytes = [Text.UTF8Encoding]::new($false).GetBytes($content); $stream.Write($bytes, 0, $bytes.Length); $stream.Flush($true) }
        finally { $stream.Dispose() }
        [IO.File]::Move($temporary, $target)
    }
    finally { if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) } }
}

function Test-EkipleBackupManifest {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Directory)
    $inventory = Get-EkipleBackupEntries -Directory $Directory -HasManifest $true
    try { $manifest = [IO.File]::ReadAllText((Join-Path $inventory.Root 'manifest.json')) | ConvertFrom-Json -ErrorAction Stop }
    catch { throw 'Backup manifest is invalid.' }
    if ($null -eq $manifest -or $manifest.version -ne 1 -or $manifest.applicationVersion -cne $inventory.Version -or $manifest.image -cne $inventory.Image -or
        $manifest.files -isnot [array] -or $manifest.files.Count -ne $inventory.Files.Count -or
        @($manifest.PSObject.Properties.Name | Where-Object { $_ -notin @('version', 'applicationVersion', 'image', 'files') }).Count -gt 0) { throw 'Backup manifest does not match the installation.' }
    foreach ($file in $inventory.Files) {
        $matches = @($manifest.files | Where-Object { $_.path -ceq $file.path })
        if ($matches.Count -ne 1 -or $matches[0].size -ne $file.size -or $matches[0].sha256 -cne $file.sha256 -or
            @($matches[0].PSObject.Properties.Name | Where-Object { $_ -notin @('path', 'size', 'sha256') }).Count -gt 0) { throw 'Backup file integrity validation failed.' }
    }
}

Export-ModuleMember -Function New-EkipleBackupManifest, Test-EkipleBackupManifest, Export-EkipleStorageArchive, Export-EkipleDatabaseArchive, Invoke-EkipleQuiescedBackup, Assert-EkipleNewBackupDestination, Backup-Ekiple
