Set-StrictMode -Version Latest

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
        [Parameter(Mandatory = $true)][System.Collections.Specialized.OrderedDictionary] $Actions
    )
    $order = @('prerequisites', 'configuration', 'secrets', 'images', 'database', 'migrations', 'bootstrap', 'services', 'health', 'startup')
    if ($Actions.Count -eq 0 -or $Actions.Count -gt $order.Count) { throw 'Invalid installation plan.' }
    $index = 0
    foreach ($key in $Actions.Keys) {
        if ($key -cne $order[$index] -or $Actions[$key] -isnot [scriptblock]) { throw 'Installation plan has missing, unordered or invalid steps.' }
        $index++
    }
    Invoke-EkipleInstallLock -Path $LockPath -Action {
        $stateFile = [IO.Path]::GetFullPath($StatePath)
        if ([IO.File]::Exists($stateFile)) {
            try { $state = [IO.File]::ReadAllText($stateFile) | ConvertFrom-Json -ErrorAction Stop }
            catch { throw 'Installation state cannot be read.' }
            if ($null -eq $state -or $state.version -ne 1 -or $state.completed -isnot [array] -or
                @($state.PSObject.Properties.Name | Where-Object { $_ -notin @('version', 'completed') }).Count -gt 0 -or
                $state.completed.Count -gt $Actions.Count) { throw 'Invalid installation state.' }
            for ($i = 0; $i -lt $state.completed.Count; $i++) {
                if ($state.completed[$i] -cne $order[$i]) { throw 'Installation state has skipped or unordered checkpoints.' }
            }
        }
        foreach ($key in $Actions.Keys) { Invoke-EkipleCheckpoint -StatePath $StatePath -Step $key -Action $Actions[$key] }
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

Export-ModuleMember -Function Invoke-EkipleCheckpoint, Invoke-EkipleInstallLock, Invoke-EkipleInstallPlan, Assert-EkipleHostRequirements, Get-EkipleHostFacts
