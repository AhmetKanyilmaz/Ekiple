Import-Module (Join-Path $PSScriptRoot '..\modules\Ekiple.Migrations.psm1') -Force

Describe 'Migration scripts' {
    It 'wraps each migration and its fingerprint in one locked transaction' {
        $file = Join-Path $TestDrive '20260921173044_tenant_core.sql'
        [IO.File]::WriteAllText($file, 'create table public.example(id integer);')
        $script = Get-EkipleMigrationScript -Path $file
        $script | Should Match 'pg_advisory_xact_lock'
        $script | Should Match 'BEGIN;'
        $script | Should Match 'COMMIT;'
        $script | Should Match 'create table public.example'
        $script | Should Match 'ekiple_migrations'
        $script | Should Match (Get-FileHash -Algorithm SHA256 $file).Hash.ToLowerInvariant()
        $script | Should Match '\\if :already_applied'
    }

    It 'rejects unsafe names, psql commands and transaction control' {
        $file = Join-Path $TestDrive 'invalid.sql'
        [IO.File]::WriteAllText($file, 'select 1;')
        { Get-EkipleMigrationScript -Path $file } | Should Throw
        $file = Join-Path $TestDrive '20260921173045_bad.sql'
        [IO.File]::WriteAllText($file, "\connect another`n")
        { Get-EkipleMigrationScript -Path $file } | Should Throw
        [IO.File]::WriteAllText($file, "COMMIT;`n")
        { Get-EkipleMigrationScript -Path $file } | Should Throw
    }

    It 'orders migration files and rejects duplicate versions' {
        $dir = Join-Path $TestDrive 'migrations'
        [IO.Directory]::CreateDirectory($dir) | Out-Null
        [IO.File]::WriteAllText((Join-Path $dir '20260921173046_second.sql'), 'select 2;')
        [IO.File]::WriteAllText((Join-Path $dir '20260921173044_first.sql'), 'select 1;')
        $files = @(Get-EkipleMigrationFiles -Directory $dir)
        $files[0].Name | Should Be '20260921173044_first.sql'
        [IO.File]::WriteAllText((Join-Path $dir '20260921173044_duplicate.sql'), 'select 3;')
        { Get-EkipleMigrationFiles -Directory $dir } | Should Throw
    }

    It 'rejects unsafe container names before invoking Docker' {
        Get-Command Invoke-EkipleMigrations -ErrorAction Stop | Should Not BeNullOrEmpty
        { Invoke-EkipleMigrations -Directory $TestDrive -Container 'db;malicious' } | Should Throw
    }
}

Describe 'First-owner token issuance SQL' {
    It 'rejects malformed digests and tokens that are expired or too long-lived' {
        { Get-EkipleBootstrapIssueSql -Digest 'not-a-digest' -ExpiresAt ([DateTimeOffset]::UtcNow.AddMinutes(30)) } | Should Throw
        { Get-EkipleBootstrapIssueSql -Digest ('a' * 64) -ExpiresAt ([DateTimeOffset]::UtcNow.AddMinutes(-1)) } | Should Throw
        { Get-EkipleBootstrapIssueSql -Digest ('a' * 64) -ExpiresAt ([DateTimeOffset]::UtcNow.AddHours(25)) } | Should Throw
    }

    It 'builds a locked idempotent issue operation containing only the token digest' {
        $digest = 'a' * 64
        $sql = Get-EkipleBootstrapIssueSql -Digest $digest -ExpiresAt ([DateTimeOffset]::UtcNow.AddMinutes(30))
        $sql | Should Match 'pg_advisory_xact_lock'
        $sql | Should Match $digest
        $sql | Should Match 'private.issue_installation_token'
        $sql | Should Match 'COMMIT;'
    }

    It 'suppresses database command output during token issuance' {
        Mock Invoke-EkipleDatabaseSql -ModuleName Ekiple.Migrations -MockWith { 'sensitive output should not escape' }
        $result = @(Invoke-EkipleBootstrapIssue -Container ('a' * 64) -Digest ('b' * 64) -ExpiresAt ([DateTimeOffset]::UtcNow.AddMinutes(30)))
        $result.Count | Should Be 0
    }

    It 'refuses container names that could alter the command line' {
        { Invoke-EkipleBootstrapIssue -Container 'db;bad' -Digest ('a' * 64) -ExpiresAt ([DateTimeOffset]::UtcNow.AddMinutes(30)) } | Should Throw
    }

    It 'only accepts known database bootstrap states' {
        Mock Invoke-EkipleDatabaseSql -ModuleName Ekiple.Migrations -MockWith { 'pending' }
        Get-EkipleBootstrapDatabaseStatus -Container ('a' * 64) | Should Be 'pending'
        Mock Invoke-EkipleDatabaseSql -ModuleName Ekiple.Migrations -MockWith { 'unexpected' }
        { Get-EkipleBootstrapDatabaseStatus -Container ('a' * 64) } | Should Throw
    }
}
