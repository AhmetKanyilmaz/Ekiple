Set-StrictMode -Version Latest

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

Export-ModuleMember -Function Invoke-EkipleCheckpoint
