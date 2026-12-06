Set-StrictMode -Version Latest

function Assert-EkipleComposeHealth {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $JsonLines)
    $required = @('db', 'auth', 'rest', 'storage', 'realtime', 'api-gw', 'web', 'worker', 'imgproxy')
    $services = @()
    try {
        $text = $JsonLines.Trim()
        if ($text.StartsWith('[')) { $parsed = ConvertFrom-Json -InputObject $text -ErrorAction Stop; $services = @($parsed) }
        else {
            foreach ($line in ($text -split "`r?`n")) {
                if (-not [string]::IsNullOrWhiteSpace($line)) { $services += $line | ConvertFrom-Json -ErrorAction Stop }
            }
        }
    }
    catch { throw 'Docker Compose service status is unreadable.' }
    foreach ($name in $required) {
        $matches = @($services | Where-Object { $_.PSObject.Properties.Name -contains 'Service' -and $_.Service -ceq $name })
        if ($matches.Count -ne 1) { throw "Required service $name is missing or duplicated." }
        $service = $matches[0]
        if ($service.PSObject.Properties.Name -notcontains 'State' -or $service.PSObject.Properties.Name -notcontains 'Health' -or
            $service.State -cne 'running' -or $service.Health -cne 'healthy') { throw "Required service $name is not healthy." }
    }
}

Export-ModuleMember -Function Assert-EkipleComposeHealth
