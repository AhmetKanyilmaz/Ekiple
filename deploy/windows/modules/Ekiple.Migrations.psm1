Set-StrictMode -Version Latest

function Invoke-EkipleDatabaseSql([string] $Container, [string] $Sql, [switch] $CaptureOutput) {
    if ($Container -cnotmatch '^[a-f0-9]{12,64}$') { throw 'Invalid database container ID.' }
    $docker = (Get-Command docker.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    $start = New-Object Diagnostics.ProcessStartInfo
    $start.FileName = $docker
    $start.Arguments = "exec -i $Container psql -X -t -A -U postgres -d postgres"
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardInput = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $process = New-Object Diagnostics.Process
    $process.StartInfo = $start
    try {
        if (-not $process.Start()) { throw 'Database operation failed.' }
        $stdout = $process.StandardOutput.ReadToEndAsync()
        $stderr = $process.StandardError.ReadToEndAsync()
        $bytes = [Text.UTF8Encoding]::new($false).GetBytes($Sql)
        $process.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
        $process.StandardInput.Close()
        if (-not $process.WaitForExit(30000)) { $process.Kill(); throw 'Database operation timed out.' }
        $output = $stdout.GetAwaiter().GetResult()
        $null = $stderr.GetAwaiter().GetResult()
        if ($process.ExitCode -ne 0) { throw 'Database operation failed.' }
        if ($CaptureOutput) { return $output.Trim() }
    }
    finally { $process.Dispose() }
}

function Get-EkipleBootstrapDatabaseStatus {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Container)
    if ($Container -cnotmatch '^[a-f0-9]{12,64}$') { throw 'Invalid database container ID.' }
    $sql = "\set ON_ERROR_STOP on`nSELECT CASE WHEN EXISTS (SELECT 1 FROM public.organizations) THEN 'complete' WHEN EXISTS (SELECT 1 FROM private.installation_tokens WHERE purpose = 'initial' AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at > now()) THEN 'pending' ELSE 'new' END;`n"
    $result = Invoke-EkipleDatabaseSql -Container $Container -Sql $sql -CaptureOutput
    if ($result -cnotin @('new', 'pending', 'complete')) { throw 'Invalid bootstrap database status.' }
    return $result
}

function Invoke-EkipleBootstrapIssue {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Container, [Parameter(Mandatory = $true)][string] $Digest, [Parameter(Mandatory = $true)][DateTimeOffset] $ExpiresAt)
    if ($Container -cnotmatch '^[a-f0-9]{12,64}$') { throw 'Invalid database container ID.' }
    $sql = Get-EkipleBootstrapIssueSql -Digest $Digest -ExpiresAt $ExpiresAt
    $null = Invoke-EkipleDatabaseSql -Container $Container -Sql $sql
}

function Get-EkipleBootstrapIssueSql {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Digest, [Parameter(Mandatory = $true)][DateTimeOffset] $ExpiresAt)
    if ($Digest -cnotmatch '^[a-f0-9]{64}$') { throw 'Invalid bootstrap token digest.' }
    $now = [DateTimeOffset]::UtcNow
    if ($ExpiresAt -le $now -or $ExpiresAt -gt $now.AddHours(24)) { throw 'Invalid bootstrap token expiry.' }
    $expiry = $ExpiresAt.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.fffffff'Z'", [Globalization.CultureInfo]::InvariantCulture)
    $template = @'
\set ON_ERROR_STOP on
BEGIN;
SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ekiple.installation.bootstrap', 0));
DO $bootstrap$
DECLARE token_hash bytea := pg_catalog.decode('__DIGEST__', 'hex'); token_expiry timestamptz := '__EXPIRY__'::timestamptz;
BEGIN
  IF EXISTS (SELECT 1 FROM public.organizations) THEN
    RAISE EXCEPTION 'Initial installation already completed';
  END IF;
  IF EXISTS (SELECT 1 FROM private.installation_tokens WHERE token_digest = token_hash) THEN
    IF NOT EXISTS (SELECT 1 FROM private.installation_tokens WHERE token_digest = token_hash AND purpose = 'initial' AND expires_at = token_expiry AND expires_at > now() AND consumed_at IS NULL AND revoked_at IS NULL) THEN
      RAISE EXCEPTION 'Existing initial installation token is not usable';
    END IF;
  ELSE
    PERFORM private.issue_installation_token(token_hash, 'initial', token_expiry);
  END IF;
END
$bootstrap$;
COMMIT;
'@
    return $template.Replace('__DIGEST__', $Digest).Replace('__EXPIRY__', $expiry)
}

function Get-EkipleMigrationFiles {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Directory)
    $files = @(Get-ChildItem -LiteralPath $Directory -File -Filter '*.sql' | Sort-Object Name)
    if ($files.Count -eq 0) { throw 'No migration files were found.' }
    $versions = @{}
    foreach ($file in $files) {
        if ($file.Name -cnotmatch '^([0-9]{14})_[a-z0-9_]+\.sql$') { throw "Invalid migration name: $($file.Name)" }
        $version = $Matches[1]
        if ($versions.ContainsKey($version)) { throw "Duplicate migration version: $version" }
        $versions[$version] = $true
    }
    return $files
}

function Get-EkipleMigrationScript {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string] $Path)
    $file = Get-Item -LiteralPath $Path
    if ($file.PSIsContainer -or $file.Name -cnotmatch '^([0-9]{14})_[a-z0-9_]+\.sql$') { throw 'Invalid migration file name.' }
    $version = $Matches[1]
    $sql = [IO.File]::ReadAllText($file.FullName, [Text.Encoding]::UTF8)
    if ($sql -match '(?im)^\s*\\' -or $sql -match '(?im)^\s*(BEGIN|COMMIT|ROLLBACK)\s*;') {
        throw "Migration $($file.Name) contains unsupported session or transaction commands."
    }
    $hash = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $template = @'
\set ON_ERROR_STOP on
BEGIN;
SELECT pg_advisory_xact_lock(574112093);
DO $guard$
BEGIN
  IF to_regclass('public.organizations') IS NOT NULL AND to_regclass('ekiple_internal.ekiple_migrations') IS NULL THEN
    RAISE EXCEPTION 'Existing Ekiple database has no installer migration ledger; refusing to modify it';
  END IF;
END
$guard$;
CREATE SCHEMA IF NOT EXISTS ekiple_internal;
REVOKE ALL ON SCHEMA ekiple_internal FROM PUBLIC;
CREATE TABLE IF NOT EXISTS ekiple_internal.ekiple_migrations (
  version text PRIMARY KEY, sha256 text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
);
DO $guard$
BEGIN
  IF EXISTS (SELECT 1 FROM ekiple_internal.ekiple_migrations WHERE version = '__VERSION__' AND sha256 <> '__HASH__') THEN
    RAISE EXCEPTION 'Migration checksum differs from the previously applied version';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM ekiple_internal.ekiple_migrations WHERE version = '__VERSION__')
     AND EXISTS (SELECT 1 FROM ekiple_internal.ekiple_migrations WHERE version > '__VERSION__') THEN
    RAISE EXCEPTION 'Cannot apply an older migration after a newer version';
  END IF;
END
$guard$;
SELECT EXISTS (SELECT 1 FROM ekiple_internal.ekiple_migrations WHERE version = '__VERSION__') AS already_applied \gset
\if :already_applied
\echo Migration __VERSION__ already applied
\else
__SQL__
INSERT INTO ekiple_internal.ekiple_migrations(version, sha256) VALUES ('__VERSION__', '__HASH__');
\endif
COMMIT;
'@
    return $template.Replace('__VERSION__', $version).Replace('__HASH__', $hash).Replace('__SQL__', $sql)
}

function Invoke-EkipleMigrations {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][string] $Directory,
        [Parameter(Mandatory = $true)][string] $Container,
        [string] $Database = 'postgres'
    )
    if ($Container -cnotmatch '^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$') { throw 'Invalid Docker container name.' }
    if ($Database -cnotmatch '^[A-Za-z_][A-Za-z0-9_]{0,62}$') { throw 'Invalid database name.' }
    $files = @(Get-EkipleMigrationFiles -Directory $Directory)
    # Validate every input before making the first database change.
    $scripts = @($files | ForEach-Object { Get-EkipleMigrationScript -Path $_.FullName })
    $docker = (Get-Command docker.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    for ($index = 0; $index -lt $files.Count; $index++) {
        $start = New-Object Diagnostics.ProcessStartInfo
        $start.FileName = $docker
        $start.Arguments = "exec -i $Container psql -X -U postgres -d $Database"
        $start.UseShellExecute = $false
        $start.CreateNoWindow = $true
        $start.RedirectStandardInput = $true
        $start.RedirectStandardOutput = $true
        $start.RedirectStandardError = $true
        $process = New-Object Diagnostics.Process
        $process.StartInfo = $start
        try {
            if (-not $process.Start()) { throw 'Could not start Docker.' }
            $stdout = $process.StandardOutput.ReadToEndAsync()
            $stderr = $process.StandardError.ReadToEndAsync()
            $bytes = [Text.UTF8Encoding]::new($false).GetBytes($scripts[$index])
            $process.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
            $process.StandardInput.Close()
            if (-not $process.WaitForExit(600000)) {
                $process.Kill()
                throw "Timed out applying migration $($files[$index].Name)."
            }
            if ($process.ExitCode -ne 0) {
                $detail = $stderr.GetAwaiter().GetResult()
                throw "Migration $($files[$index].Name) failed: $detail"
            }
            $null = $stdout.GetAwaiter().GetResult()
            $null = $stderr.GetAwaiter().GetResult()
        }
        finally { $process.Dispose() }
    }
}

Export-ModuleMember -Function Get-EkipleMigrationFiles, Get-EkipleMigrationScript, Invoke-EkipleMigrations, Get-EkipleBootstrapIssueSql, Invoke-EkipleBootstrapIssue, Get-EkipleBootstrapDatabaseStatus
