Set-StrictMode -Version Latest
Import-Module (Join-Path $PSScriptRoot 'Ekiple.Migrations.psm1') -ErrorAction Stop
Import-Module (Join-Path $PSScriptRoot 'Ekiple.Secrets.psm1') -ErrorAction Stop
Import-Module (Join-Path $PSScriptRoot 'Ekiple.Health.psm1') -ErrorAction Stop

function Get-EkipleSafeErrorMessage {
    [CmdletBinding()]
    param([AllowEmptyString()][string] $Message)
    switch -CaseSensitive ($Message) {
        'Docker Desktop is unavailable or not running.' { return 'Docker Desktop bulunamadi veya calismiyor. Acip tekrar deneyin.' }
        'A running Linux Docker engine is required.' { return 'Docker Desktop icinde Linux container motorunu baslatin.' }
        'WSL is unavailable. Install and initialize WSL before continuing.' { return 'WSL hazir degil. WSL kurulumunu ve yeniden baslatma adimlarini tamamlayin.' }
        'Ekiple requires Windows 10 or 11 on x64.' { return 'Windows 10/11 x64 gerekir.' }
        'Ekiple requires at least 4 GiB of memory.' { return 'En az 4 GB bellek gerekir.' }
        'Ekiple requires at least 40 GiB of free disk space.' { return 'Veri diskinde en az 40 GB bos alan gerekir.' }
        'The data drive must be a verified SSD.' { return 'Veri klasoru dogrulanabilen bir SSD uzerinde olmali.' }
        'Unable to verify the data drive is an SSD.' { return 'Veri diskinin SSD oldugu dogrulanamadi.' }
        'Data directory is not empty; refusing a new installation.' { return 'Veri klasoru bos degil. Mevcut dosyalar korunuyor; bos bir klasor secin.' }
        'Existing data directory is missing; refusing to recreate it.' { return 'Mevcut veri klasoru bulunamadi. Yedegi veya disk baglantisini kontrol edin.' }
        'Existing installation uses a different release; update is not automatic.' { return 'Mevcut kurulum farkli surum kullaniyor; otomatik guncelleme henuz kullanilamiyor.' }
        'Docker Compose pull failed.' { return 'Uygulama imajlari indirilemedi. Internet ve Docker erisimini kontrol edin.' }
        'Docker Compose start-db failed.' { return 'Veritabani servisleri baslatilamadi. Docker durumunu kontrol edin.' }
        'Docker Compose start-app failed.' { return 'Uygulama servisleri baslatilamadi. Docker durumunu ve portlari kontrol edin.' }
        default { return 'Kurulum tamamlanamadi. Paket, disk, WSL, Docker Desktop ve ag ayarlarini kontrol edin.' }
    }
}

function Get-EkipleReleaseInfo {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Path)
    try { $release = [IO.File]::ReadAllText([IO.Path]::GetFullPath($Path), [Text.Encoding]::UTF8) | ConvertFrom-Json -ErrorAction Stop }
    catch { throw 'Release metadata is missing or invalid.' }
    if ($null -eq $release -or $release.PSObject.Properties.Name -notcontains 'version' -or $release.PSObject.Properties.Name -notcontains 'applicationImage' -or
        $release.version -isnot [string] -or $release.version -cnotmatch '^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$' -or
        $release.applicationImage -isnot [string] -or $release.applicationImage -cnotmatch '^ghcr\.io/[a-z0-9]+(?:[._-][a-z0-9]+)*(?:/[a-z0-9]+(?:[._-][a-z0-9]+)*)+@sha256:[a-f0-9]{64}$') {
        throw 'Release metadata must contain a version and an immutable GHCR image.'
    }
    return [pscustomobject]@{ Version = $release.version; Image = $release.applicationImage }
}

function Invoke-EkipleLocalInstaller {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][string] $InstallDirectory,
        [Parameter(Mandatory = $true)][string] $Image,
        [Parameter(Mandatory = $true)][string] $Version,
        [string] $HostAddress,
        [string] $InstallationName,
        [switch] $LaunchBrowser
    )
    $installRoot = [IO.Path]::GetFullPath($InstallDirectory)
    $configPath = Join-Path $installRoot 'installation.env'
    $statePath = Join-Path $installRoot 'install-state.json'
    if ([IO.File]::Exists($configPath)) {
        $existing = Read-EkipleLanConfig -Path $configPath
        if ($existing.EKIPLE_IMAGE -cne $Image -or $existing.APP_VERSION -cne $Version) { throw 'Existing installation uses a different release; update is not automatic.' }
        if (($HostAddress -and $HostAddress -cne $existing.EKIPLE_BIND_IP) -or ($InstallationName -and $InstallationName -cne $existing.INSTALLATION_NAME)) { throw 'Existing installation settings differ; refusing to overwrite them.' }
        $dataRoot = $existing.EKIPLE_DATA_DIR
        $parameters = @{
            InstallDirectory = $installRoot; DataDirectory = $dataRoot; HostAddress = $existing.EKIPLE_BIND_IP
            Image = $Image; InstallationId = [guid]$existing.INSTALLATION_ID; InstallationName = $existing.INSTALLATION_NAME
            Version = $Version; WebPort = [int]$existing.EKIPLE_WEB_PORT; ApiPort = [int]$existing.EKIPLE_API_PORT
        }
    }
    else {
        if ([IO.File]::Exists($statePath)) { throw 'Existing installation configuration is missing; refusing to regenerate it.' }
        if ([string]::IsNullOrWhiteSpace($HostAddress)) { $HostAddress = Read-Host 'Yerel ag IP adresi (ornegin 192.168.1.10)' }
        if ([string]::IsNullOrWhiteSpace($InstallationName)) { $InstallationName = Read-Host 'Isletme veya kurulum adi' }
        $dataRoot = Join-Path $installRoot 'data'
        $parameters = @{
            InstallDirectory = $installRoot; DataDirectory = $dataRoot; HostAddress = $HostAddress
            Image = $Image; InstallationId = [guid]::NewGuid(); InstallationName = $InstallationName; Version = $Version; WebPort = 3000; ApiPort = 8000
        }
        $null = New-EkipleLanConfig -DataDirectory $dataRoot -HostAddress $HostAddress -Image $Image -InstallationId $parameters.InstallationId -InstallationName $InstallationName -Version $Version
    }
    if (-not [IO.Directory]::Exists($dataRoot) -and ([IO.File]::Exists($configPath) -or [IO.File]::Exists($statePath))) { throw 'Existing data directory is missing; refusing to recreate it.' }
    Invoke-EkipleBasicPreflight -DataDirectory $dataRoot
    New-EkipleInstallDirectory -Path $installRoot
    if (-not [IO.Directory]::Exists($dataRoot)) { $null = [IO.Directory]::CreateDirectory($dataRoot) }
    $setupUrl = Start-EkipleLanBootstrap @parameters
    if ($LaunchBrowser) {
        if ($null -ne $setupUrl) { Start-Process -FilePath $setupUrl -ErrorAction Stop }
        else { Start-Process -FilePath "http://$($parameters.HostAddress):$($parameters.WebPort)/login" -ErrorAction Stop }
    }
}

function New-EkipleInstallDirectory {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Path)
    $target = [IO.Path]::GetFullPath($Path).TrimEnd([char]'\')
    $root = [IO.Path]::GetPathRoot($target).TrimEnd([char]'\')
    if ($target -eq $root -or -not [IO.Directory]::Exists([IO.Path]::GetDirectoryName($target))) { throw 'An existing parent and non-root installation path are required.' }
    $current = [Security.Principal.WindowsIdentity]::GetCurrent().User
    $allowed = @($current.Value, 'S-1-5-18', 'S-1-5-32-544')
    if (-not [IO.Directory]::Exists($target)) {
        $security = New-Object Security.AccessControl.DirectorySecurity
        $security.SetAccessRuleProtection($true, $false)
        $inherit = [Security.AccessControl.InheritanceFlags]::ContainerInherit -bor [Security.AccessControl.InheritanceFlags]::ObjectInherit
        foreach ($sid in @($current, (New-Object Security.Principal.SecurityIdentifier('S-1-5-18')), (New-Object Security.Principal.SecurityIdentifier('S-1-5-32-544')))) {
            $rule = New-Object Security.AccessControl.FileSystemAccessRule($sid, 'FullControl', $inherit, 'None', 'Allow')
            $security.AddAccessRule($rule)
        }
        $null = [IO.Directory]::CreateDirectory($target, $security)
    }
    if (([IO.File]::GetAttributes($target) -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Installation directory cannot be a symbolic link or junction.' }
    $acl = Get-Acl -LiteralPath $target -ErrorAction Stop
    if (-not $acl.AreAccessRulesProtected) { throw 'Existing installation directory has inherited permissions.' }
    $owner = $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value
    if ($owner -notin $allowed) { throw 'Existing installation directory has an unexpected owner.' }
    foreach ($rule in $acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) {
        if ($rule.AccessControlType -eq 'Allow' -and $rule.IdentityReference.Value -notin $allowed) { throw 'Existing installation directory grants access to an unexpected account.' }
    }
}

function Start-EkipleLanBootstrap {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][string] $InstallDirectory,
        [Parameter(Mandatory = $true)][string] $DataDirectory,
        [Parameter(Mandatory = $true)][string] $HostAddress,
        [Parameter(Mandatory = $true)][string] $Image,
        [Parameter(Mandatory = $true)][guid] $InstallationId,
        [Parameter(Mandatory = $true)][string] $InstallationName,
        [Parameter(Mandatory = $true)][string] $Version,
        [ValidateRange(1,65535)][int] $WebPort = 3000,
        [ValidateRange(1,65535)][int] $ApiPort = 8000
    )
    Start-EkipleLanDatabase @PSBoundParameters
    $installRoot = [IO.Path]::GetFullPath($InstallDirectory)
    $dataRoot = [IO.Path]::GetFullPath($DataDirectory)
    $config = New-EkipleLanConfig -DataDirectory $dataRoot -HostAddress $HostAddress -Image $Image -InstallationId $InstallationId -InstallationName $InstallationName -Version $Version -WebPort $WebPort -ApiPort $ApiPort
    $windowsRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
    $composeParameters = @{
        Project = $config.EKIPLE_PROJECT_ID
        ComposePath = Join-Path $windowsRoot 'compose.yaml'
        TemplatePath = Join-Path $windowsRoot 'env.template'
        ConfigPath = Join-Path $installRoot 'installation.env'
        SecretPath = Join-Path $installRoot 'secrets.env'
    }
    Invoke-EkipleInstallLock -Path (Join-Path $installRoot 'install.lock') -Action {
        Write-EkipleLanConfig -Path $composeParameters.ConfigPath -Config $config -ValidateExisting
        Test-EkipleExistingSecrets -Path $composeParameters.SecretPath
        Confirm-EkipleDataOwnership -DataDirectory $dataRoot -MarkerPath (Join-Path $installRoot 'data-ownership.json') -InstallationId $InstallationId
        $databaseId = Invoke-EkipleCompose @composeParameters -Operation database-id
        $status = Get-EkipleBootstrapDatabaseStatus -Container $databaseId
        $setupUrl = $null
        if ($status -ne 'complete') {
            $tokenPath = Join-Path $installRoot 'bootstrap.json'
            if ($status -eq 'pending' -and -not [IO.File]::Exists($tokenPath)) { throw 'Protected initial setup token is missing; refusing to replace it.' }
            $token = New-EkipleBootstrapTokenFile -Path $tokenPath
            Invoke-EkipleBootstrapIssue -Container $databaseId -Digest $token.Digest -ExpiresAt $token.ExpiresAt
            $setupUrl = "$($config.APP_URL)/setup/$($token.Token)"
        }
        Invoke-EkipleCompose @composeParameters -Operation start-app
        $serviceStatus = Invoke-EkipleCompose @composeParameters -Operation status
        Assert-EkipleComposeHealth -JsonLines $serviceStatus
        if ($null -ne $setupUrl) { return $setupUrl }
    }
}

function Start-EkipleLanDatabase {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][string] $InstallDirectory,
        [Parameter(Mandatory = $true)][string] $DataDirectory,
        [Parameter(Mandatory = $true)][string] $HostAddress,
        [Parameter(Mandatory = $true)][string] $Image,
        [Parameter(Mandatory = $true)][guid] $InstallationId,
        [Parameter(Mandatory = $true)][string] $InstallationName,
        [Parameter(Mandatory = $true)][string] $Version,
        [ValidateRange(1,65535)][int] $WebPort = 3000,
        [ValidateRange(1,65535)][int] $ApiPort = 8000
    )
    Initialize-EkipleLanFiles @PSBoundParameters
    $installRoot = [IO.Path]::GetFullPath($InstallDirectory)
    $dataRoot = [IO.Path]::GetFullPath($DataDirectory)
    $config = New-EkipleLanConfig -DataDirectory $dataRoot -HostAddress $HostAddress -Image $Image -InstallationId $InstallationId -InstallationName $InstallationName -Version $Version -WebPort $WebPort -ApiPort $ApiPort
    $windowsRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
    $releaseRoot = [IO.Path]::GetFullPath((Join-Path $windowsRoot '..\..'))
    $migrations = Join-Path $releaseRoot 'supabase\migrations'
    $null = @(Get-EkipleMigrationFiles -Directory $migrations | ForEach-Object { Get-EkipleMigrationScript -Path $_.FullName })
    $composeParameters = @{
        Project = $config.EKIPLE_PROJECT_ID
        ComposePath = Join-Path $windowsRoot 'compose.yaml'
        TemplatePath = Join-Path $windowsRoot 'env.template'
        ConfigPath = Join-Path $installRoot 'installation.env'
        SecretPath = Join-Path $installRoot 'secrets.env'
    }
    Invoke-EkipleInstallLock -Path (Join-Path $installRoot 'install.lock') -Action {
        Write-EkipleLanConfig -Path $composeParameters.ConfigPath -Config $config -ValidateExisting
        Test-EkipleExistingSecrets -Path $composeParameters.SecretPath
        Confirm-EkipleDataOwnership -DataDirectory $dataRoot -MarkerPath (Join-Path $installRoot 'data-ownership.json') -InstallationId $InstallationId
        Invoke-EkipleCompose @composeParameters -Operation validate
        Invoke-EkipleCompose @composeParameters -Operation pull
        Invoke-EkipleCompose @composeParameters -Operation start-db
        $databaseId = Invoke-EkipleCompose @composeParameters -Operation database-id
        Invoke-EkipleMigrations -Directory $migrations -Container $databaseId
    }
}

function Get-EkipleComposeArguments {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][string] $Project,
        [Parameter(Mandatory = $true)][string] $ComposePath,
        [Parameter(Mandatory = $true)][string] $TemplatePath,
        [Parameter(Mandatory = $true)][string] $ConfigPath,
        [Parameter(Mandatory = $true)][string] $SecretPath,
        [Parameter(Mandatory = $true)][ValidateSet('validate', 'pull', 'start-db', 'start-app', 'stop-writers', 'database-id', 'status')][string] $Operation
    )
    if ($Project -cnotmatch '^[a-z0-9][a-z0-9_-]{0,62}$') { throw 'Invalid Compose project name.' }
    $arguments = @('compose', '--project-name', $Project, '--env-file', [IO.Path]::GetFullPath($TemplatePath), '--env-file', [IO.Path]::GetFullPath($ConfigPath), '--env-file', [IO.Path]::GetFullPath($SecretPath), '-f', [IO.Path]::GetFullPath($ComposePath))
    switch ($Operation) {
        'validate' { $arguments += @('config', '--quiet') }
        'pull' { $arguments += 'pull' }
        'start-db' { $arguments += @('up', '--detach', '--wait', '--wait-timeout', '480', 'db', 'auth', 'storage') }
        'start-app' { $arguments += @('up', '--detach', '--wait', '--wait-timeout', '480', 'web', 'worker', 'rest', 'realtime', 'storage', 'auth', 'api-gw') }
        'stop-writers' { $arguments += @('stop', '--timeout', '60', 'web', 'worker', 'api-gw', 'auth', 'rest', 'storage', 'realtime') }
        'database-id' { $arguments += @('ps', '--quiet', 'db') }
        'status' { $arguments += @('ps', '--all', '--format', 'json') }
    }
    return $arguments
}

function Invoke-EkipleDockerCommand([string[]] $Arguments) {
    $docker = (Get-Command docker.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    # Windows PowerShell treats native stderr as an error record even when Docker exits successfully.
    $ErrorActionPreference = 'Continue'
    try { $output = @(& $docker @Arguments 2>$null); $code = $LASTEXITCODE }
    catch { return [pscustomobject]@{ ExitCode = 1; Output = '' } }
    return [pscustomobject]@{ ExitCode = $code; Output = ($output -join "`n").Trim() }
}

function Invoke-EkipleCompose {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][string] $Project,
        [Parameter(Mandatory = $true)][string] $ComposePath,
        [Parameter(Mandatory = $true)][string] $TemplatePath,
        [Parameter(Mandatory = $true)][string] $ConfigPath,
        [Parameter(Mandatory = $true)][string] $SecretPath,
        [Parameter(Mandatory = $true)][ValidateSet('validate', 'pull', 'start-db', 'start-app', 'stop-writers', 'database-id', 'status')][string] $Operation
    )
    $arguments = @(Get-EkipleComposeArguments @PSBoundParameters)
    try { $result = Invoke-EkipleDockerCommand -Arguments $arguments }
    catch { throw "Docker Compose $Operation failed." }
    if ($result.ExitCode -ne 0) { throw "Docker Compose $Operation failed." }
    if ($Operation -eq 'database-id') {
        if ($result.Output -cnotmatch '^[a-f0-9]{12,64}$') { throw 'Docker Compose returned an invalid database container ID.' }
        return $result.Output
    }
    if ($Operation -eq 'status') { return $result.Output }
}

function Confirm-EkipleDataOwnership {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][string] $DataDirectory,
        [Parameter(Mandatory = $true)][string] $MarkerPath,
        [Parameter(Mandatory = $true)][guid] $InstallationId
    )
    $dataRoot = [IO.Path]::GetFullPath($DataDirectory).TrimEnd([char]'\')
    $marker = [IO.Path]::GetFullPath($MarkerPath)
    if ($InstallationId -eq [guid]::Empty -or -not [IO.Directory]::Exists($dataRoot) -or
        $dataRoot -eq [IO.Path]::GetPathRoot($dataRoot).TrimEnd([char]'\') -or
        -not [IO.Directory]::Exists([IO.Path]::GetDirectoryName($marker))) { throw 'Invalid installation ownership target.' }
    if (([IO.File]::GetAttributes($dataRoot) -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Data directory must not be a symbolic link or junction.' }
    if ($marker.StartsWith($dataRoot + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Ownership marker must be outside the data directory.' }
    if ([IO.File]::Exists($marker)) {
        try { $existing = [IO.File]::ReadAllText($marker) | ConvertFrom-Json -ErrorAction Stop }
        catch { throw 'Installation data marker cannot be read.' }
        if ($null -eq $existing -or $existing.version -ne 1 -or $existing.installationId -cne $InstallationId.ToString() -or
            -not ([string]$existing.dataDirectory).Equals($dataRoot, [StringComparison]::OrdinalIgnoreCase) -or
            @($existing.PSObject.Properties.Name | Where-Object { $_ -notin @('version', 'installationId', 'dataDirectory') }).Count -gt 0) {
            throw 'Installation data marker does not match this installation.'
        }
        return
    }
    $entries = [IO.Directory]::EnumerateFileSystemEntries($dataRoot).GetEnumerator()
    try { if ($entries.MoveNext()) { throw 'Data directory is not empty and has no ownership marker.' } }
    finally { $entries.Dispose() }
    $content = @{ version = 1; installationId = $InstallationId.ToString(); dataDirectory = $dataRoot } | ConvertTo-Json -Compress
    $temporary = "$marker.$([guid]::NewGuid().ToString('N')).tmp"
    try {
        $stream = [IO.File]::Open($temporary, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
        try { $bytes = [Text.UTF8Encoding]::new($false).GetBytes($content); $stream.Write($bytes, 0, $bytes.Length); $stream.Flush($true) }
        finally { $stream.Dispose() }
        [IO.File]::Move($temporary, $marker)
    }
    finally { if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) } }
}

function Initialize-EkipleLanFiles {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][string] $InstallDirectory,
        [Parameter(Mandatory = $true)][string] $DataDirectory,
        [Parameter(Mandatory = $true)][string] $HostAddress,
        [Parameter(Mandatory = $true)][string] $Image,
        [Parameter(Mandatory = $true)][guid] $InstallationId,
        [Parameter(Mandatory = $true)][string] $InstallationName,
        [Parameter(Mandatory = $true)][string] $Version,
        [ValidateRange(1,65535)][int] $WebPort = 3000,
        [ValidateRange(1,65535)][int] $ApiPort = 8000
    )
    $installRoot = [IO.Path]::GetFullPath($InstallDirectory)
    $dataRoot = [IO.Path]::GetFullPath($DataDirectory)
    if (-not [IO.Directory]::Exists($installRoot) -or -not [IO.Directory]::Exists($dataRoot) -or
        $installRoot -eq [IO.Path]::GetPathRoot($installRoot)) { throw 'Existing non-root installation and data directories are required.' }
    $dataPrefix = $dataRoot.TrimEnd([char]'\') + '\'
    if ($installRoot.TrimEnd([char]'\').Equals($dataRoot.TrimEnd([char]'\'), [StringComparison]::OrdinalIgnoreCase) -or
        $installRoot.StartsWith($dataPrefix, [StringComparison]::OrdinalIgnoreCase)) { throw 'Installation and data directory paths must not overlap in this direction.' }
    if (([IO.File]::GetAttributes($dataRoot) -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Data directory must not be a symbolic link or junction.' }
    $statePath = Join-Path $installRoot 'install-state.json'
    if (-not [IO.File]::Exists($statePath)) {
        $entries = [IO.Directory]::EnumerateFileSystemEntries($dataRoot).GetEnumerator()
        try { if ($entries.MoveNext()) { throw 'Data directory is not empty; refusing a new installation.' } }
        finally { $entries.Dispose() }
    }
    $config = New-EkipleLanConfig -DataDirectory $dataRoot -HostAddress $HostAddress -Image $Image -InstallationId $InstallationId -InstallationName $InstallationName -Version $Version -WebPort $WebPort -ApiPort $ApiPort
    Invoke-EkipleBasicPreflight -DataDirectory $dataRoot
    Import-Module (Join-Path $PSScriptRoot 'Ekiple.Secrets.psm1') -ErrorAction Stop
    $configPath = Join-Path $installRoot 'installation.env'
    $secretPath = Join-Path $installRoot 'secrets.env'
    $actions = [ordered]@{
        prerequisites = { }
        configuration = { Write-EkipleLanConfig -Path $configPath -Config $config }
        secrets = { New-EkipleSecrets -Path $secretPath }
    }
    $required = @{ configuration = $configPath; secrets = $secretPath }
    $validators = @{
        configuration = { Write-EkipleLanConfig -Path $configPath -Config $config -ValidateExisting }
        secrets = { Test-EkipleExistingSecrets -Path $secretPath }
    }
    Invoke-EkipleInstallPlan -StatePath $statePath -LockPath (Join-Path $installRoot 'install.lock') -Actions $actions -RequiredFiles $required -FileValidators $validators
}

function Invoke-EkipleBasicPreflight {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $DataDirectory)
    $facts = Get-EkipleHostFacts -DataDirectory $DataDirectory
    Assert-EkipleHostRequirements @facts
    Assert-EkipleSsd -DataDirectory $DataDirectory
    Assert-EkipleContainerRuntime
}

function Get-EkiplePhysicalMediaType([char] $DriveLetter) {
    @(Get-Partition -DriveLetter $DriveLetter -ErrorAction Stop | Get-Disk -ErrorAction Stop | Get-PhysicalDisk -ErrorAction Stop | ForEach-Object { [string]$_.MediaType })
}

function Assert-EkipleSsd {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $DataDirectory)
    $root = [IO.Path]::GetPathRoot([IO.Path]::GetFullPath($DataDirectory))
    if ($root -notmatch '^[A-Za-z]:\\$') { throw 'Data directory must be on a local SSD.' }
    try { $mediaTypes = @(Get-EkiplePhysicalMediaType -DriveLetter $root[0]) }
    catch { throw 'Unable to verify the data drive is an SSD.' }
    if ($mediaTypes.Count -eq 0 -or @($mediaTypes | Where-Object { $_ -ne 'SSD' }).Count -gt 0) { throw 'The data drive must be a verified SSD.' }
}

function New-EkipleLanConfig {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][string] $DataDirectory,
        [Parameter(Mandatory = $true)][string] $HostAddress,
        [Parameter(Mandatory = $true)][string] $Image,
        [Parameter(Mandatory = $true)][guid] $InstallationId,
        [Parameter(Mandatory = $true)][string] $InstallationName,
        [Parameter(Mandatory = $true)][string] $Version,
        [ValidateRange(1,65535)][int] $WebPort = 3000,
        [ValidateRange(1,65535)][int] $ApiPort = 8000
    )
    $ip = $null
    if (-not [Net.IPAddress]::TryParse($HostAddress, [ref]$ip) -or
        $ip.AddressFamily -ne [Net.Sockets.AddressFamily]::InterNetwork -or $ip.ToString() -cne $HostAddress) {
        throw 'A canonical private IPv4 address is required.'
    }
    $octets = $ip.GetAddressBytes()
    if (-not ($octets[0] -eq 10 -or ($octets[0] -eq 172 -and $octets[1] -ge 16 -and $octets[1] -le 31) -or ($octets[0] -eq 192 -and $octets[1] -eq 168))) {
        throw 'A private LAN IPv4 address is required.'
    }
    if ($WebPort -eq $ApiPort) { throw 'Web and API ports must differ.' }
    if ($Image -cnotmatch '^ghcr\.io/[a-z0-9]+(?:[._-][a-z0-9]+)*(?:/[a-z0-9]+(?:[._-][a-z0-9]+)*)+@sha256:[a-f0-9]{64}$') { throw 'A digest-pinned GHCR image is required.' }
    if ($InstallationId -eq [guid]::Empty) { throw 'Installation ID cannot be empty.' }
    if ($InstallationName.Trim().Length -lt 2 -or $InstallationName.Length -gt 80 -or $InstallationName -match '[\x00-\x1f\x7f]') { throw 'Invalid installation name.' }
    if ($Version -cnotmatch '^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$') { throw 'Invalid application version.' }
    $directory = [IO.Path]::GetFullPath($DataDirectory)
    if ($directory -eq [IO.Path]::GetPathRoot($directory)) { throw 'Data directory cannot be a drive root.' }
    $appUrl = "http://${HostAddress}:$WebPort"
    $apiUrl = "http://${HostAddress}:$ApiPort"
    return [ordered]@{
        EKIPLE_DATA_DIR = $directory
        EKIPLE_IMAGE = $Image
        EKIPLE_BIND_IP = $HostAddress
        EKIPLE_WEB_PORT = [string]$WebPort
        EKIPLE_API_PORT = [string]$ApiPort
        EKIPLE_PROJECT_ID = 'ekiple' + $InstallationId.ToString('N')
        APP_URL = $appUrl
        SUPABASE_PUBLIC_URL = $apiUrl
        SITE_URL = $appUrl
        API_EXTERNAL_URL = "$apiUrl/auth/v1"
        ADDITIONAL_REDIRECT_URLS = "$appUrl/**"
        INSTALLATION_ID = $InstallationId.ToString()
        INSTALLATION_NAME = $InstallationName.Trim()
        APP_VERSION = $Version
    }
}

function Write-EkipleLanConfig {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][string] $Path,
        [Parameter(Mandatory = $true)][System.Collections.IDictionary] $Config,
        [switch] $ValidateExisting
    )
    $keys = @('EKIPLE_DATA_DIR', 'EKIPLE_IMAGE', 'EKIPLE_BIND_IP', 'EKIPLE_WEB_PORT', 'EKIPLE_API_PORT', 'EKIPLE_PROJECT_ID', 'APP_URL', 'SUPABASE_PUBLIC_URL', 'SITE_URL', 'API_EXTERNAL_URL', 'ADDITIONAL_REDIRECT_URLS', 'INSTALLATION_ID', 'INSTALLATION_NAME', 'APP_VERSION')
    if ($Config.Count -ne $keys.Count) { throw 'Invalid configuration keys.' }
    foreach ($key in $keys) { if (-not $Config.Contains($key) -or $Config[$key] -isnot [string]) { throw 'Invalid configuration value.' } }
    $canonical = New-EkipleLanConfig -DataDirectory $Config.EKIPLE_DATA_DIR -HostAddress $Config.EKIPLE_BIND_IP -Image $Config.EKIPLE_IMAGE -InstallationId $Config.INSTALLATION_ID -InstallationName $Config.INSTALLATION_NAME -Version $Config.APP_VERSION -WebPort $Config.EKIPLE_WEB_PORT -ApiPort $Config.EKIPLE_API_PORT
    foreach ($key in $keys) { if ($Config[$key] -cne $canonical[$key]) { throw 'Inconsistent installation configuration.' } }
    $lines = foreach ($key in $keys) {
        $value = $Config[$key]
        if ($value -match '[\x00-\x1f\x7f]' -or $value.EndsWith('\') -or $value.Contains("\'")) { throw 'Unsafe configuration value.' }
        "$key='" + $value.Replace("'", "\'") + "'"
    }
    $content = ($lines -join "`n") + "`n"
    $target = [IO.Path]::GetFullPath($Path)
    if (-not [IO.Directory]::Exists([IO.Path]::GetDirectoryName($target))) { throw 'Configuration directory does not exist.' }
    if ([IO.File]::Exists($target)) {
        if ([IO.File]::ReadAllText($target, [Text.Encoding]::UTF8) -cne $content) { throw 'Existing configuration differs; refusing to overwrite it.' }
        return
    }
    if ($ValidateExisting) { throw 'Existing installation configuration is missing.' }
    $temporary = "$target.$([guid]::NewGuid().ToString('N')).tmp"
    try {
        $stream = [IO.File]::Open($temporary, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
        try {
            $bytes = [Text.UTF8Encoding]::new($false).GetBytes($content)
            $stream.Write($bytes, 0, $bytes.Length)
            $stream.Flush($true)
        }
        finally { $stream.Dispose() }
        [IO.File]::Move($temporary, $target)
    }
    finally { if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) } }
}

function Read-EkipleLanConfig {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Path)
    $target = [IO.Path]::GetFullPath($Path)
    if (-not [IO.File]::Exists($target)) { throw 'Existing installation configuration is missing.' }
    $contents = [IO.File]::ReadAllText($target, [Text.Encoding]::UTF8)
    $config = [ordered]@{}
    foreach ($line in ($contents -split "`n")) {
        if ($line -ceq '') { continue }
        $match = [regex]::Match($line, '^(?<key>[A-Z_]+)=''(?<value>.*)''$')
        if (-not $match.Success) { throw 'Invalid installation configuration format.' }
        $key = $match.Groups['key'].Value
        if ($config.Contains($key)) { throw 'Duplicate installation configuration key.' }
        $config[$key] = $match.Groups['value'].Value.Replace("\'", "'")
    }
    Write-EkipleLanConfig -Path $target -Config $config -ValidateExisting
    return $config
}

function Invoke-EkipleRuntimeProbe {
    param([string] $Executable, [string] $Arguments)
    $command = Get-Command $Executable -CommandType Application -ErrorAction Stop | Select-Object -First 1
    $start = New-Object Diagnostics.ProcessStartInfo
    $start.FileName = $command.Source
    $start.Arguments = $Arguments
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $process = New-Object Diagnostics.Process
    $process.StartInfo = $start
    try {
        if (-not $process.Start()) { throw 'Runtime check could not start.' }
        $stdout = $process.StandardOutput.ReadToEndAsync()
        $stderr = $process.StandardError.ReadToEndAsync()
        if (-not $process.WaitForExit(30000)) { $process.Kill(); throw 'Runtime check timed out.' }
        $output = $stdout.GetAwaiter().GetResult()
        $null = $stderr.GetAwaiter().GetResult()
        return [pscustomobject]@{ ExitCode = $process.ExitCode; Output = $output.Trim() }
    }
    finally { $process.Dispose() }
}

function Assert-EkipleContainerRuntime {
    [CmdletBinding()]
    param()
    try { $wsl = Invoke-EkipleRuntimeProbe -Executable 'wsl.exe' -Arguments '--status' }
    catch { throw 'WSL is unavailable. Install and initialize WSL before continuing.' }
    if ($wsl.ExitCode -ne 0) { throw 'WSL is unavailable. Install and initialize WSL before continuing.' }
    try { $engine = Invoke-EkipleRuntimeProbe -Executable 'docker.exe' -Arguments 'info --format "{{.OSType}}"' }
    catch { throw 'Docker Desktop is unavailable or not running.' }
    if ($engine.ExitCode -ne 0 -or $engine.Output.Trim() -cne 'linux') { throw 'A running Linux Docker engine is required.' }
    try { $compose = Invoke-EkipleRuntimeProbe -Executable 'docker.exe' -Arguments 'compose version --short' }
    catch { throw 'Docker Compose is unavailable.' }
    if ($compose.ExitCode -ne 0 -or $compose.Output.Trim() -notmatch '^v?(\d+)\.(\d+)\.(\d+)(?:[-+][A-Za-z0-9.-]+)?$') { throw 'A compatible Docker Compose version is required.' }
    $version = [version]::new([int]$Matches[1], [int]$Matches[2], [int]$Matches[3])
    if ($version -lt [version]'2.24.4') { throw 'Docker Compose 2.24.4 or later is required.' }
}

function Get-EkipleHostFacts {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $DataDirectory)
    $target = [IO.Path]::GetFullPath($DataDirectory)
    $root = [IO.Path]::GetPathRoot($target)
    if ($root -notmatch '^[A-Za-z]:\\$') { throw 'Data directory must be on a local drive.' }
    $disk = [IO.DriveInfo]::new($root)
    if (-not $disk.IsReady -or $disk.DriveType -ne [IO.DriveType]::Fixed) { throw 'Data drive must be a ready fixed drive.' }
    $os = Get-CimInstance -ClassName Win32_OperatingSystem -ErrorAction Stop
    $computer = Get-CimInstance -ClassName Win32_ComputerSystem -ErrorAction Stop
    $processors = @(Get-CimInstance -ClassName Win32_Processor -ErrorAction Stop)
    if ($processors.Count -eq 0) { throw 'Unable to determine processor architecture.' }
    $architecture = if (@($processors | Where-Object { $_.Architecture -ne 9 }).Count -eq 0) { 'AMD64' } else { 'UNSUPPORTED' }
    return @{
        ProductType = [int]$os.ProductType
        Version = [string]$os.Version
        Architecture = $architecture
        MemoryBytes = [long]$computer.TotalPhysicalMemory
        FreeBytes = [long]$disk.AvailableFreeSpace
    }
}

function Invoke-EkipleInstallLock {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][string] $Path,
        [Parameter(Mandatory = $true)][scriptblock] $Action
    )
    $target = [IO.Path]::GetFullPath($Path)
    if (-not [IO.Directory]::Exists([IO.Path]::GetDirectoryName($target))) { throw 'Lock directory does not exist.' }
    try { $lock = [IO.File]::Open($target, [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None) }
    catch [IO.IOException] { throw 'Another installer is already running or the lock cannot be opened.' }
    try { & $Action }
    finally { $lock.Dispose() }
}

function Invoke-EkipleInstallPlan {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][string] $StatePath,
        [Parameter(Mandatory = $true)][string] $LockPath,
        [Parameter(Mandatory = $true)][System.Collections.Specialized.OrderedDictionary] $Actions,
        [System.Collections.IDictionary] $RequiredFiles = @{},
        [System.Collections.IDictionary] $FileValidators = @{}
    )
    $order = @('prerequisites', 'configuration', 'secrets', 'images', 'database', 'migrations', 'bootstrap', 'services', 'health', 'startup')
    if ($Actions.Count -eq 0 -or $Actions.Count -gt $order.Count) { throw 'Invalid installation plan.' }
    $index = 0
    foreach ($key in $Actions.Keys) {
        if ($key -cne $order[$index] -or $Actions[$key] -isnot [scriptblock]) { throw 'Installation plan has missing, unordered or invalid steps.' }
        $index++
    }
    foreach ($key in $RequiredFiles.Keys) {
        if (-not $Actions.Contains($key) -or $RequiredFiles[$key] -isnot [string] -or [string]::IsNullOrWhiteSpace($RequiredFiles[$key])) { throw 'Invalid required installation file.' }
    }
    foreach ($key in $FileValidators.Keys) {
        if (-not $RequiredFiles.Contains($key) -or $FileValidators[$key] -isnot [scriptblock]) { throw 'Invalid installation file validator.' }
    }
    Invoke-EkipleInstallLock -Path $LockPath -Action {
        $stateFile = [IO.Path]::GetFullPath($StatePath)
        if ([IO.File]::Exists($stateFile)) {
            try { $state = [IO.File]::ReadAllText($stateFile) | ConvertFrom-Json -ErrorAction Stop }
            catch { throw 'Installation state cannot be read.' }
            if ($null -eq $state -or $state.version -ne 1 -or $state.completed -isnot [array] -or
                @($state.PSObject.Properties.Name | Where-Object { $_ -notin @('version', 'completed') }).Count -gt 0 -or
                $state.completed.Count -gt $order.Count) { throw 'Invalid installation state.' }
            for ($i = 0; $i -lt $state.completed.Count; $i++) {
                if ($state.completed[$i] -cne $order[$i]) { throw 'Installation state has skipped or unordered checkpoints.' }
                $completedStep = $state.completed[$i]
                if ($RequiredFiles.Contains($completedStep) -and -not [IO.File]::Exists([IO.Path]::GetFullPath($RequiredFiles[$completedStep]))) {
                    throw "Required file for checkpoint $completedStep is missing; refusing to resume."
                }
                if ($FileValidators.Contains($completedStep)) { $null = & $FileValidators[$completedStep] }
            }
        }
        foreach ($key in $Actions.Keys) {
            $stepAction = $Actions[$key]
            Invoke-EkipleCheckpoint -StatePath $StatePath -Step $key -Action {
                $null = & $stepAction
                if ($RequiredFiles.Contains($key) -and -not [IO.File]::Exists([IO.Path]::GetFullPath($RequiredFiles[$key]))) {
                    throw "Required file for checkpoint $key was not created."
                }
                if ($FileValidators.Contains($key)) { $null = & $FileValidators[$key] }
            }
        }
    }
}

function Assert-EkipleHostRequirements {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][int] $ProductType,
        [Parameter(Mandatory = $true)][version] $Version,
        [Parameter(Mandatory = $true)][string] $Architecture,
        [Parameter(Mandatory = $true)][long] $MemoryBytes,
        [Parameter(Mandatory = $true)][long] $FreeBytes
    )
    if ($ProductType -ne 1 -or $Version.Major -ne 10 -or $Version.Minor -ne 0 -or $Architecture -ine 'AMD64') {
        throw 'Ekiple requires Windows 10 or 11 on x64.'
    }
    if ($MemoryBytes -lt 4GB) { throw 'Ekiple requires at least 4 GiB of memory.' }
    if ($FreeBytes -lt 40GB) { throw 'Ekiple requires at least 40 GiB of free disk space.' }
}

function Invoke-EkipleCheckpoint {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][string] $StatePath,
        [Parameter(Mandatory = $true)][ValidateSet('prerequisites', 'configuration', 'secrets', 'images', 'database', 'migrations', 'bootstrap', 'services', 'health', 'startup')][string] $Step,
        [Parameter(Mandatory = $true)][scriptblock] $Action
    )
    $allowed = @('prerequisites', 'configuration', 'secrets', 'images', 'database', 'migrations', 'bootstrap', 'services', 'health', 'startup')
    $target = [IO.Path]::GetFullPath($StatePath)
    if (-not [IO.Directory]::Exists([IO.Path]::GetDirectoryName($target))) { throw 'State directory does not exist.' }
    $completed = @()
    if ([IO.File]::Exists($target)) {
        try { $state = [IO.File]::ReadAllText($target) | ConvertFrom-Json -ErrorAction Stop }
        catch { throw 'Installation state cannot be read.' }
        if ($null -eq $state -or @($state.PSObject.Properties.Name | Where-Object { $_ -notin @('version', 'completed') }).Count -gt 0 -or
            $state.version -ne 1 -or $null -eq $state.completed -or $state.completed -isnot [array]) {
            throw 'Invalid installation state.'
        }
        $completed = @($state.completed)
        foreach ($item in $completed) { if ($item -isnot [string] -or $item -cnotin $allowed) { throw 'Unknown installation checkpoint.' } }
        if (@($completed | Select-Object -Unique).Count -ne $completed.Count) { throw 'Duplicate installation checkpoint.' }
    }
    if ($Step -cin $completed) { return }
    # Actions must be idempotent: interruption can happen after the action but before its checkpoint is persisted.
    $null = & $Action
    $completed += $Step
    $json = @{ version = 1; completed = @($completed) } | ConvertTo-Json -Compress
    $temporary = "$target.$([guid]::NewGuid().ToString('N')).tmp"
    $backup = "$temporary.bak"
    $replacementComplete = $false
    try {
        [IO.File]::WriteAllText($temporary, $json, [Text.UTF8Encoding]::new($false))
        if ([IO.File]::Exists($target)) { [IO.File]::Replace($temporary, $target, $backup); $replacementComplete = $true }
        else { [IO.File]::Move($temporary, $target) }
    }
    finally {
        if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) }
        if ($replacementComplete -and [IO.File]::Exists($backup)) { [IO.File]::Delete($backup) }
    }
}

Export-ModuleMember -Function Invoke-EkipleCheckpoint, Invoke-EkipleInstallLock, Invoke-EkipleInstallPlan, Assert-EkipleHostRequirements, Get-EkipleHostFacts, Assert-EkipleContainerRuntime, Assert-EkipleSsd, New-EkipleInstallDirectory, New-EkipleLanConfig, Write-EkipleLanConfig, Read-EkipleLanConfig, Invoke-EkipleBasicPreflight, Initialize-EkipleLanFiles, Confirm-EkipleDataOwnership, Get-EkipleComposeArguments, Invoke-EkipleCompose, Start-EkipleLanDatabase, Start-EkipleLanBootstrap, Invoke-EkipleLocalInstaller, Get-EkipleReleaseInfo, Get-EkipleSafeErrorMessage
