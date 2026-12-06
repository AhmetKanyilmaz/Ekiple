$modulePath = Join-Path $PSScriptRoot '..\modules\Ekiple.Secrets.psm1'
Import-Module $modulePath -Force

function Test-TokenSignature([string] $Token, [string] $Secret, [string] $Role) {
    $parts = $Token.Split('.')
    $hmac = [Security.Cryptography.HMACSHA256]::new([Text.Encoding]::UTF8.GetBytes($Secret))
    try { $signature = [Convert]::ToBase64String($hmac.ComputeHash([Text.Encoding]::UTF8.GetBytes("$($parts[0]).$($parts[1])"))).TrimEnd('=').Replace('+', '-').Replace('/', '_') }
    finally { $hmac.Dispose() }
    $payload = $parts[1].Replace('-', '+').Replace('_', '/')
    while ($payload.Length % 4) { $payload += '=' }
    $claims = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($payload)) | ConvertFrom-Json
    return ($parts[2] -ceq $signature -and $claims.role -ceq $Role -and $claims.exp -gt [DateTimeOffset]::UtcNow.ToUnixTimeSeconds())
}

Describe 'Installation secret generation' {
    It 'copies existing secrets to a protected new backup file without overwriting' {
        $source = Join-Path $TestDrive 'source-secrets.env'
        $destination = Join-Path $TestDrive 'backup-secrets.env'
        New-EkipleSecrets -Path $source
        Copy-EkipleSecrets -Source $source -Destination $destination
        (Get-Acl -LiteralPath $destination).AreAccessRulesProtected | Should Be $true
        [Convert]::ToBase64String([IO.File]::ReadAllBytes($destination)) | Should Be ([Convert]::ToBase64String([IO.File]::ReadAllBytes($source)))
        { Copy-EkipleSecrets -Source $source -Destination $destination } | Should Throw
    }

    It 'preserves a protected bootstrap token on resume and refuses corrupted state' {
        $path = Join-Path $TestDrive 'bootstrap.json'
        $first = New-EkipleBootstrapTokenFile -Path $path
        $second = New-EkipleBootstrapTokenFile -Path $path
        $first.Token | Should Be $second.Token
        $first.Digest | Should Be $second.Digest
        (Get-Acl -LiteralPath $path).AreAccessRulesProtected | Should Be $true
        [IO.File]::WriteAllText($path, '{}')
        { New-EkipleBootstrapTokenFile -Path $path } | Should Throw
    }

    It 'refuses an expired saved bootstrap token without silently replacing it' {
        $path = Join-Path $TestDrive 'expired-bootstrap.json'
        $first = New-EkipleBootstrapTokenFile -Path $path
        $contents = [IO.File]::ReadAllText($path) | ConvertFrom-Json
        $contents.expiresAt = '2000-01-01T00:00:00.0000000+00:00'
        [IO.File]::WriteAllText($path, ($contents | ConvertTo-Json -Compress))
        { New-EkipleBootstrapTokenFile -Path $path } | Should Throw
        ([IO.File]::ReadAllText($path) | ConvertFrom-Json).token | Should Be $first.Token
    }

    It 'refuses a bootstrap token file readable by everyone' {
        $path = Join-Path $TestDrive 'exposed-bootstrap.json'
        $null = New-EkipleBootstrapTokenFile -Path $path
        $acl = Get-Acl -LiteralPath $path
        $everyone = New-Object Security.Principal.SecurityIdentifier('S-1-1-0')
        $acl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($everyone, 'Read', 'Allow')))
        [IO.File]::SetAccessControl($path, $acl)
        { New-EkipleBootstrapTokenFile -Path $path } | Should Throw
    }

    It 'never creates a missing secret file when validating an existing installation' {
        $secretPath = Join-Path $TestDrive 'missing-existing.env'
        Get-Command Test-EkipleExistingSecrets -ErrorAction Stop | Should Not BeNullOrEmpty
        { Test-EkipleExistingSecrets -Path $secretPath } | Should Throw
        [IO.File]::Exists($secretPath) | Should Be $false
    }

    It 'creates an independent bootstrap token with a matching SHA-256 digest' {
        $first = New-EkipleBootstrapToken
        $second = New-EkipleBootstrapToken
        ($first.Token -cmatch '^[A-Za-z0-9_-]{43}$') | Should Be $true
        ($first.Token -ne $second.Token) | Should Be $true
        $encoded = $first.Token.Replace('-', '+').Replace('_', '/') + '='
        $bytes = [Convert]::FromBase64String($encoded)
        $bytes.Length | Should Be 32
        $sha = [Security.Cryptography.SHA256]::Create()
        try { $digest = ([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-', '').ToLowerInvariant() }
        finally { $sha.Dispose() }
        $first.Digest | Should Be $digest
    }

    It 'creates independent secrets and valid role-specific signed tokens' {
        $secrets = New-EkipleSecretSet
        $secrets.PostgresPassword.Length | Should BeGreaterThan 30
        $secrets.JwtSecret.Length | Should BeGreaterThan 30
        ($secrets.QrSecret -ne $secrets.JobSecret) | Should Be $true
        ($secrets.AnonKey -ne $secrets.ServiceRoleKey) | Should Be $true
        $secrets.AnonKey.Split('.').Count | Should Be 3
        $secrets.ServiceRoleKey.Split('.').Count | Should Be 3
        (Test-TokenSignature $secrets.AnonKey $secrets.JwtSecret 'anon') | Should Be $true
        (Test-TokenSignature $secrets.ServiceRoleKey $secrets.JwtSecret 'service_role') | Should Be $true
    }

    It 'creates a protected secret file only once and reuses it on resume' {
        $secretPath = Join-Path $TestDrive 'secrets.env'
        New-EkipleSecrets -Path $secretPath
        $first = [IO.File]::ReadAllBytes($secretPath)
        New-EkipleSecrets -Path $secretPath
        $second = [IO.File]::ReadAllBytes($secretPath)
        ([Convert]::ToBase64String($first) -eq [Convert]::ToBase64String($second)) | Should Be $true
        (Get-Acl -LiteralPath $secretPath).AreAccessRulesProtected | Should Be $true
    }

    It 'refuses a damaged secret file rather than silently generating new keys' {
        $secretPath = Join-Path $TestDrive 'damaged.env'
        New-EkipleSecrets -Path $secretPath
        [IO.File]::WriteAllText($secretPath, '')
        { New-EkipleSecrets -Path $secretPath } | Should Throw
    }

    It 'rejects a protected file granting access to everyone' {
        $secretPath = Join-Path $TestDrive 'exposed.env'
        New-EkipleSecrets -Path $secretPath
        $acl = Get-Acl -LiteralPath $secretPath
        $everyone = New-Object Security.Principal.SecurityIdentifier('S-1-1-0')
        $acl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($everyone, 'Read', 'Allow')))
        [IO.File]::SetAccessControl($secretPath, $acl)
        { New-EkipleSecrets -Path $secretPath } | Should Throw
    }

    It 'accepts base64url values containing capital I under Turkish locale' {
        $secretPath = Join-Path $TestDrive 'turkish.env'
        New-EkipleSecrets -Path $secretPath
        $text = [IO.File]::ReadAllText($secretPath) -creplace '(?m)^DASHBOARD_PASSWORD=[^\r\n]+', ('DASHBOARD_PASSWORD=' + ('I' * 43))
        [IO.File]::WriteAllText($secretPath, $text)
        { New-EkipleSecrets -Path $secretPath } | Should Not Throw
    }

    It 'rejects changed signing keys instead of resuming with unusable tokens' {
        $secretPath = Join-Path $TestDrive 'wrong-signature.env'
        New-EkipleSecrets -Path $secretPath
        $text = [IO.File]::ReadAllText($secretPath) -creplace '(?m)^JWT_SECRET=[^\r\n]+', ('JWT_SECRET=' + ('A' * 43))
        [IO.File]::WriteAllText($secretPath, $text)
        { New-EkipleSecrets -Path $secretPath } | Should Throw
    }

    It 'rejects mismatched aliases and duplicate secret entries' {
        $secretPath = Join-Path $TestDrive 'duplicate.env'
        New-EkipleSecrets -Path $secretPath
        [IO.File]::AppendAllText($secretPath, "SUPABASE_SECRET_KEY=wrong`n")
        { New-EkipleSecrets -Path $secretPath } | Should Throw
    }

    It 'rejects weak existing secrets' {
        $secretPath = Join-Path $TestDrive 'weak.env'
        New-EkipleSecrets -Path $secretPath
        $text = [IO.File]::ReadAllText($secretPath) -creplace '(?m)^POSTGRES_PASSWORD=[^\r\n]+', 'POSTGRES_PASSWORD=short'
        [IO.File]::WriteAllText($secretPath, $text)
        { New-EkipleSecrets -Path $secretPath } | Should Throw
    }
}
