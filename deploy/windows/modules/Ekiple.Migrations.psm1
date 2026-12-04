Set-StrictMode -Version Latest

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

Export-ModuleMember -Function Get-EkipleMigrationFiles, Get-EkipleMigrationScript
