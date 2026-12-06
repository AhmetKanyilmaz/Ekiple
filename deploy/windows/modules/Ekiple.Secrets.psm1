Set-StrictMode -Version Latest

function Copy-EkipleSecrets {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Source, [Parameter(Mandatory = $true)][string] $Destination)
    $sourcePath = [IO.Path]::GetFullPath($Source)
    $target = [IO.Path]::GetFullPath($Destination)
    if (-not [IO.File]::Exists($sourcePath) -or (Get-Item -LiteralPath $sourcePath).Length -gt 65536) { throw 'Secret source file is missing or too large.' }
    Test-EkipleExistingSecrets -Path $sourcePath
    if ([IO.File]::Exists($target) -or -not [IO.Directory]::Exists([IO.Path]::GetDirectoryName($target))) { throw 'Secret backup target already exists or its directory is missing.' }
    $bytes = [IO.File]::ReadAllBytes($sourcePath)
    $access = New-Object Security.AccessControl.FileSecurity
    $access.SetAccessRuleProtection($true, $false)
    foreach ($sid in @([Security.Principal.WindowsIdentity]::GetCurrent().User, (New-Object Security.Principal.SecurityIdentifier('S-1-5-18')), (New-Object Security.Principal.SecurityIdentifier('S-1-5-32-544')))) {
        $access.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($sid, 'FullControl', 'Allow')))
    }
    $temporary = "$target.$([guid]::NewGuid().ToString('N')).tmp"
    $stream = $null
    try {
        $stream = New-Object IO.FileStream($temporary, [IO.FileMode]::CreateNew, [Security.AccessControl.FileSystemRights]::FullControl, [IO.FileShare]::None, 4096, [IO.FileOptions]::WriteThrough, $access)
        $stream.Write($bytes, 0, $bytes.Length); $stream.Flush($true); $stream.Dispose(); $stream = $null
        [IO.File]::Move($temporary, $target)
        Test-EkipleExistingSecrets -Path $target
    }
    finally {
        if ($stream) { $stream.Dispose() }
        if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) }
        [Array]::Clear($bytes, 0, $bytes.Length)
    }
}

function ConvertTo-EkipleBase64Url([byte[]] $Bytes) {
    [Convert]::ToBase64String($Bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

function New-EkipleRandomValue([int] $ByteCount = 32) {
    $bytes = New-Object byte[] $ByteCount
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    ConvertTo-EkipleBase64Url $bytes
}

function New-EkipleBootstrapToken {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $digest = ([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose() }
    [pscustomobject]@{ Token = ConvertTo-EkipleBase64Url $bytes; Digest = $digest }
}

function New-EkipleBootstrapTokenFile {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Path, [ValidateRange(5,1440)][int] $LifetimeMinutes = 60)
    $target = [IO.Path]::GetFullPath($Path)
    if (-not [IO.Directory]::Exists([IO.Path]::GetDirectoryName($target))) { throw 'Protected token directory does not exist.' }
    if (-not [IO.File]::Exists($target)) {
        $token = New-EkipleBootstrapToken
        $expiry = [DateTimeOffset]::FromUnixTimeSeconds([DateTimeOffset]::UtcNow.ToUnixTimeSeconds() + ($LifetimeMinutes * 60))
        $content = @{ version = 1; token = $token.Token; expiresAt = $expiry.ToString('o') } | ConvertTo-Json -Compress
        $access = New-Object System.Security.AccessControl.FileSecurity
        $access.SetAccessRuleProtection($true, $false)
        foreach ($sid in @([Security.Principal.WindowsIdentity]::GetCurrent().User, (New-Object Security.Principal.SecurityIdentifier('S-1-5-18')), (New-Object Security.Principal.SecurityIdentifier('S-1-5-32-544')))) {
            $access.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($sid, 'FullControl', 'Allow')))
        }
        $temporary = "$target.$([guid]::NewGuid().ToString('N')).tmp"
        $stream = $null
        try {
            $stream = New-Object IO.FileStream($temporary, [IO.FileMode]::CreateNew, [Security.AccessControl.FileSystemRights]::FullControl, [IO.FileShare]::None, 4096, [IO.FileOptions]::WriteThrough, $access)
            $bytes = [Text.UTF8Encoding]::new($false).GetBytes($content)
            $stream.Write($bytes, 0, $bytes.Length)
            $stream.Flush($true)
            $stream.Dispose(); $stream = $null
            [IO.File]::Move($temporary, $target)
        }
        finally {
            if ($stream) { $stream.Dispose() }
            if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) }
        }
    }
    $acl = Get-Acl -LiteralPath $target
    if (-not $acl.AreAccessRulesProtected) { throw 'Existing bootstrap token file has inherited permissions.' }
    $allowedSids = @([Security.Principal.WindowsIdentity]::GetCurrent().User.Value, 'S-1-5-18', 'S-1-5-32-544')
    foreach ($rule in $acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) {
        if ($rule.AccessControlType -eq 'Allow' -and $rule.IdentityReference.Value -notin $allowedSids) { throw 'Existing bootstrap token file grants access to an unexpected account.' }
    }
    try { $saved = [IO.File]::ReadAllText($target) | ConvertFrom-Json -ErrorAction Stop }
    catch { throw 'Existing bootstrap token file cannot be read.' }
    if ($null -eq $saved -or $saved.version -ne 1 -or $saved.token -isnot [string] -or $saved.token -cnotmatch '^[A-Za-z0-9_-]{43}$' -or
        @($saved.PSObject.Properties.Name | Where-Object { $_ -notin @('version', 'token', 'expiresAt') }).Count -gt 0) { throw 'Invalid bootstrap token file.' }
    try { $expires = [DateTimeOffset]::Parse([string]$saved.expiresAt, [Globalization.CultureInfo]::InvariantCulture) }
    catch { throw 'Invalid bootstrap token expiration.' }
    if ($expires -le [DateTimeOffset]::UtcNow -or $expires -gt [DateTimeOffset]::UtcNow.AddHours(24)) { throw 'Bootstrap token expired or has an invalid expiration.' }
    $encoded = $saved.token.Replace('-', '+').Replace('_', '/') + '='
    try { $raw = [Convert]::FromBase64String($encoded) } catch { throw 'Invalid bootstrap token.' }
    if ($raw.Length -ne 32 -or (ConvertTo-EkipleBase64Url $raw) -cne $saved.token) { throw 'Invalid bootstrap token.' }
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $digest = ([BitConverter]::ToString($sha.ComputeHash($raw))).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose() }
    return [pscustomobject]@{ Token = $saved.token; Digest = $digest; ExpiresAt = $expires }
}

function New-EkipleJwt([string] $Role, [string] $Secret) {
    $encoding = [Text.Encoding]::UTF8
    $header = ConvertTo-EkipleBase64Url ($encoding.GetBytes('{"alg":"HS256","typ":"JWT"}'))
    $now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    $payload = ConvertTo-EkipleBase64Url ($encoding.GetBytes((@{ iss = 'supabase'; role = $Role; iat = $now; exp = $now + 315360000 } | ConvertTo-Json -Compress)))
    $message = "$header.$payload"
    $hmac = [Security.Cryptography.HMACSHA256]::new($encoding.GetBytes($Secret))
    try { $signature = ConvertTo-EkipleBase64Url ($hmac.ComputeHash($encoding.GetBytes($message))) }
    finally { $hmac.Dispose() }
    "$message.$signature"
}

function New-EkipleSecretSet {
    $jwt = New-EkipleRandomValue
    [pscustomobject]@{
        PostgresPassword = New-EkipleRandomValue
        JwtSecret = $jwt
        AnonKey = New-EkipleJwt 'anon' $jwt
        ServiceRoleKey = New-EkipleJwt 'service_role' $jwt
        QrSecret = New-EkipleRandomValue
        JobSecret = New-EkipleRandomValue
        SecretKeyBase = New-EkipleRandomValue 64
        RealtimeDbEncKey = (New-EkipleRandomValue 12)
        DashboardUsername = 'ekiple'
        DashboardPassword = New-EkipleRandomValue
    }
}

function Test-EkipleJwt([string] $Token, [string] $Secret, [string] $Role) {
    try {
        $parts = $Token.Split('.')
        if ($parts.Count -ne 3) { return $false }
        $encoding = [Text.Encoding]::UTF8
        $hmac = [Security.Cryptography.HMACSHA256]::new($encoding.GetBytes($Secret))
        try { $expected = ConvertTo-EkipleBase64Url ($hmac.ComputeHash($encoding.GetBytes("$($parts[0]).$($parts[1])"))) }
        finally { $hmac.Dispose() }
        if ($parts[2] -cne $expected) { return $false }
        $payload = $parts[1].Replace('-', '+').Replace('_', '/')
        while ($payload.Length % 4) { $payload += '=' }
        $claims = $encoding.GetString([Convert]::FromBase64String($payload)) | ConvertFrom-Json
        return ($claims.role -ceq $Role -and $claims.iss -ceq 'supabase' -and $claims.exp -gt [DateTimeOffset]::UtcNow.ToUnixTimeSeconds())
    }
    catch { return $false }
}

function Test-EkipleExistingSecrets {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Path)

    $target = [IO.Path]::GetFullPath($Path)
    if (-not [IO.File]::Exists($target)) { throw 'Existing secret file is missing.' }
        $existing = Get-Acl -LiteralPath $target
        if (-not $existing.AreAccessRulesProtected) { throw 'Existing secret file has inherited permissions.' }
        $allowedSids = @([Security.Principal.WindowsIdentity]::GetCurrent().User.Value, 'S-1-5-18', 'S-1-5-32-544')
        foreach ($rule in $existing.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) {
            if ($rule.AccessControlType -eq 'Allow' -and $rule.IdentityReference.Value -notin $allowedSids) {
                throw 'Existing secret file grants access to an unexpected account.'
            }
        }
        $contents = [IO.File]::ReadAllText($target)
        $values = @{}
        foreach ($key in @('POSTGRES_PASSWORD', 'JWT_SECRET', 'ANON_KEY', 'SERVICE_ROLE_KEY', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY', 'QR_SIGNING_SECRET', 'INTERNAL_JOB_SECRET', 'SECRET_KEY_BASE', 'REALTIME_DB_ENC_KEY', 'DASHBOARD_USERNAME', 'DASHBOARD_PASSWORD')) {
            $matches = [regex]::Matches($contents, "(?m)^$key=([A-Za-z0-9_.-]+)\r?$")
            if ($matches.Count -ne 1) { throw "Existing secret file is missing, duplicated, or has an invalid value for $key." }
            $values[$key] = $matches[0].Groups[1].Value
        }
        foreach ($key in @('POSTGRES_PASSWORD', 'JWT_SECRET', 'QR_SIGNING_SECRET', 'INTERNAL_JOB_SECRET', 'SECRET_KEY_BASE', 'DASHBOARD_PASSWORD')) {
            if ($values[$key].Length -lt 32) { throw "Existing secret $key is too short." }
        }
        if ($values.REALTIME_DB_ENC_KEY.Length -ne 16 -or
            $values.ANON_KEY -cne $values.SUPABASE_PUBLISHABLE_KEY -or
            $values.SERVICE_ROLE_KEY -cne $values.SUPABASE_SECRET_KEY -or
            -not (Test-EkipleJwt $values.ANON_KEY $values.JWT_SECRET 'anon') -or
            -not (Test-EkipleJwt $values.SERVICE_ROLE_KEY $values.JWT_SECRET 'service_role')) {
            throw 'Existing secret file has inconsistent keys or invalid tokens.'
        }
}

function New-EkipleSecrets {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Path)
    $target = [IO.Path]::GetFullPath($Path)
    if ([IO.File]::Exists($target)) { Test-EkipleExistingSecrets -Path $target; return }
    $parent = [IO.Path]::GetDirectoryName($target)
    if (-not [IO.Directory]::Exists($parent)) { throw 'The protected secret directory does not exist.' }

    $access = New-Object System.Security.AccessControl.FileSecurity
    $access.SetAccessRuleProtection($true, $false)
    $sids = @(
        [Security.Principal.WindowsIdentity]::GetCurrent().User,
        (New-Object Security.Principal.SecurityIdentifier('S-1-5-18')),
        (New-Object Security.Principal.SecurityIdentifier('S-1-5-32-544'))
    )
    foreach ($sid in $sids) {
        $rule = New-Object Security.AccessControl.FileSystemAccessRule($sid, 'FullControl', 'Allow')
        $access.AddAccessRule($rule)
    }

    $values = New-EkipleSecretSet
    $text = @(
        "POSTGRES_PASSWORD=$($values.PostgresPassword)"
        "JWT_SECRET=$($values.JwtSecret)"
        "ANON_KEY=$($values.AnonKey)"
        "SERVICE_ROLE_KEY=$($values.ServiceRoleKey)"
        "SUPABASE_PUBLISHABLE_KEY=$($values.AnonKey)"
        "SUPABASE_SECRET_KEY=$($values.ServiceRoleKey)"
        "QR_SIGNING_SECRET=$($values.QrSecret)"
        "INTERNAL_JOB_SECRET=$($values.JobSecret)"
        "SECRET_KEY_BASE=$($values.SecretKeyBase)"
        "REALTIME_DB_ENC_KEY=$($values.RealtimeDbEncKey)"
        "DASHBOARD_USERNAME=$($values.DashboardUsername)"
        "DASHBOARD_PASSWORD=$($values.DashboardPassword)"
    ) -join "`n"
    $temporary = "$target.$([guid]::NewGuid().ToString('N')).tmp"
    $stream = $null
    try {
        $stream = New-Object IO.FileStream($temporary, [IO.FileMode]::CreateNew, [Security.AccessControl.FileSystemRights]::FullControl, [IO.FileShare]::None, 4096, [IO.FileOptions]::WriteThrough, $access)
        $bytes = [Text.UTF8Encoding]::new($false).GetBytes("$text`n")
        $stream.Write($bytes, 0, $bytes.Length)
        $stream.Flush($true)
        $stream.Dispose()
        $stream = $null
        [IO.File]::Move($temporary, $target)
    }
    finally {
        if ($stream) { $stream.Dispose() }
        if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) }
    }
}

Export-ModuleMember -Function New-EkipleSecretSet, New-EkipleSecrets, New-EkipleBootstrapToken, New-EkipleBootstrapTokenFile, Test-EkipleExistingSecrets, Copy-EkipleSecrets
