<#
===============================================================================
 sync-db.ps1 -- sync the CLOUD MySQL database down to the LOCAL MySQL server
===============================================================================

 What it does
   1. reads connection settings (cloud from the Go backend .env, local from
      sync-db.local.env next to this script)
   2. checks both connections and compares the table lists
   3. mysqldump the cloud database (single transaction, no table locks)
   4. restores the dump into the local database (schema + data, exact mirror)
   5. verifies per-table row counts and prints a summary

 Notes
   * ASCII only. cmd.exe parses .cmd/.ps1 with the console codepage (GBK on a
     Chinese Windows), so non-ASCII text here turns into mojibake at best and
     breaks the parser at worst. Chinese docs live in scripts/README.md.
   * The local database is HARD RESET: tables that exist only locally are left
     alone, every table that exists in the cloud is dropped and recreated.
     Use -NoDrop to keep local rows and merge instead (see -Help).
   * The dump is written to a temp file and deleted afterwards unless -KeepDump.
     It contains production data (including bcrypt hashes) - handle with care.

 Usage:  see .\sync-db.cmd -Help   (or:  .\sync-db.ps1 -Help)
===============================================================================
#>
[CmdletBinding()]
param(
    # cloud side (defaults come from -EnvFile / sync-db.local.env)
    [string]$SourceHost,
    [int]$SourcePort    = 0,
    [string]$SourceUser,
    [string]$SourcePass,
    [string]$SourceDb,

    # local side
    [string]$TargetHost,
    [int]$TargetPort    = 0,
    [string]$TargetUser,
    [string]$TargetPass,
    [string]$TargetDb,

    # files / tools
    [string]$EnvFile,                       # Go backend .env (cloud creds live here)
    [string]$LocalEnvFile,                  # per-machine local settings
    [string]$MysqlBinDir,                   # folder holding mysql.exe/mysqldump.exe
    [string]$DumpFile,                      # reuse an existing dump (skips step 3)

    # behaviour
    [switch]$NoDrop,                        # merge into existing tables instead of re-creating them
    [switch]$SchemaOnly,                    # structure only, no rows
    [switch]$DataOnly,                      # rows only, keep the local schema as-is
    [switch]$KeepDump,                      # keep the .sql dump after a successful sync
    [switch]$DryRun,                        # print the plan and exit, touch nothing
    [switch]$Yes,                           # skip the confirmation prompt
    [switch]$Help
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot  = Split-Path -Parent $ScriptDir        # ...\fish-dream-go

# ----------------------------------------------------------------------------
# output helpers
# ----------------------------------------------------------------------------
function Write-Step  { param([string]$Text) Write-Host "`n=== $Text ===" -ForegroundColor Cyan }
function Write-Ok    { param([string]$Text) Write-Host "  [OK]   $Text" -ForegroundColor Green }
function Write-Warn2 { param([string]$Text) Write-Host "  [WARN] $Text" -ForegroundColor Yellow }
function Write-Err2  { param([string]$Text) Write-Host "  [FAIL] $Text" -ForegroundColor Red }
function Write-Info  { param([string]$Text) Write-Host "  $Text" }

# "0.4 MB" / "812 KB" / "97 B" - a plain MB format hides small dumps behind "0.0"
function Format-Size {
    param([long]$Bytes)
    if ($Bytes -ge 1MB) { return ("{0:N1} MB" -f ($Bytes / 1MB)) }
    if ($Bytes -ge 1KB) { return ("{0:N1} KB" -f ($Bytes / 1KB)) }
    return "$Bytes B"
}

function Show-Usage {
    Write-Host @'

sync-db.ps1 - sync the cloud MySQL database down to the local MySQL server

  sync-db.cmd                     sync (asks for confirmation first)
  sync-db.cmd -Yes                sync without the confirmation prompt
  sync-db.cmd -DryRun             show the plan, change nothing
  sync-db.cmd -NoDrop             keep local rows, merge the cloud rows in
  sync-db.cmd -SchemaOnly         structure only (no data)
  sync-db.cmd -DataOnly           data only (keep the local schema untouched)
  sync-db.cmd -KeepDump           keep the dump file next to this script
  sync-db.cmd -DumpFile x.sql     restore an existing dump (offline sync)
  sync-db.cmd -MysqlBinDir "C:\path\to\mysql\bin"

  Any of these also work as -SourceHost / -TargetDb / ... to override a single
  setting, e.g.  sync-db.cmd -TargetDb fd_website_dev

Files read (first hit wins):
  cloud  : -EnvFile  ->  ..\.env  ->  ..\conf\.env       (DB_HOST/DB_PORT/...)
  local  : -LocalEnvFile -> ..\sync-db.local.env -> .\sync-db.local.env
           -> sync-db.local.cmd (Windows service my.ini is NOT parsed)

'@
}

# ----------------------------------------------------------------------------
# .env / .local.env parsing
#
# The Go .env is valid UTF-8 but may carry a BOM; it uses plain KEY=VALUE lines,
# '#' comments and nothing else exotic, so a small parser is enough. CRLF is
# stripped, and surrounding single/double quotes are removed.
# ----------------------------------------------------------------------------
function Import-EnvFile {
    param([string]$Path)

    $values = @{}
    if (-not (Test-Path -LiteralPath $Path)) { return $values }

    foreach ($raw in (Get-Content -LiteralPath $Path -Encoding UTF8)) {
        $line = $raw.Trim()
        if ($line.Length -eq 0) { continue }
        if ($line.StartsWith('#')) { continue }
        if ($line.StartsWith(';')) { continue }

        $idx = $line.IndexOf('=')
        if ($idx -lt 1) { continue }

        $key = $line.Substring(0, $idx).Trim()
        $val = $line.Substring($idx + 1).Trim()

        # trailing inline comment is only stripped when not inside quotes
        if (-not ($val.StartsWith('"') -or $val.StartsWith("'"))) {
            $hash = $val.IndexOf(' #')
            if ($hash -ge 0) { $val = $val.Substring(0, $hash).Trim() }
        }
        if ($val.Length -ge 2) {
            $first = $val.Substring(0, 1)
            $last  = $val.Substring($val.Length - 1, 1)
            if (($first -eq '"' -and $last -eq '"') -or ($first -eq "'" -and $last -eq "'")) {
                $val = $val.Substring(1, $val.Length - 2)
            }
        }
        if ($key.Length -gt 0) { $values[$key] = $val }
    }
    return $values
}

# All KEY=VALUE pairs from every candidate file, merged (later files win).
function Read-Settings {
    $paths = New-Object System.Collections.Generic.List[string]
    if ($LocalEnvFile) { $paths.Add($LocalEnvFile) }
    else {
        $paths.Add((Join-Path $RepoRoot 'sync-db.local.env'))
        $paths.Add((Join-Path $ScriptDir 'sync-db.local.env'))
        $paths.Add((Join-Path $ScriptDir 'sync-db.local.cmd'))
    }

    if ($EnvFile) { $paths.Add($EnvFile) }
    else {
        $paths.Add((Join-Path $RepoRoot '.env'))
        $paths.Add((Join-Path $RepoRoot 'conf\.env'))
    }

    $merged = @{}
    $dbSeen = New-Object System.Collections.Generic.List[string]
    foreach ($p in $paths) {
        $kv = Import-EnvFile -Path $p
        if ($kv.Count -eq 0) { continue }
        Write-Info "settings <- $p"
        foreach ($k in $kv.Keys) {
            # remember every DB_HOST we saw: a localhost one must not shadow the cloud one
            if ($k -eq 'DB_HOST') { $dbSeen.Add(("$($kv[$k])").Trim()) }
            $merged[$k] = $kv[$k]
        }
    }
    return [pscustomobject]@{ Values = $merged; DbHosts = $dbSeen.ToArray() }
}

# true for hosts that mean "this machine" - they can never be the cloud source
function Test-IsLoopbackHost {
    param([string]$Host1)
    if ([string]::IsNullOrWhiteSpace($Host1)) { return $true }
    $h = $Host1.Trim().ToLowerInvariant()
    return $h -in @('.', 'localhost', '127.0.0.1', '::1', '0.0.0.0') -or $h.StartsWith('127.')
}

# Picks the first non-empty value among the given setting keys.
function Get-Setting {
    param([hashtable]$Settings, [string[]]$Keys, $Default)

    foreach ($k in $Keys) {
        if ($Settings.ContainsKey($k)) {
            $v = "$($Settings[$k])".Trim()
            if ($v.Length -gt 0) { return $v }
        }
    }
    return $Default
}

# ----------------------------------------------------------------------------
# locate mysql.exe / mysqldump.exe
# ----------------------------------------------------------------------------
function Resolve-MysqlClient {
    param([string]$Explicit, [hashtable]$Settings)

    $fileNames = @('mysql.exe', 'mysqldump.exe')
    $checked   = New-Object System.Collections.Generic.List[string]

    $candidates = New-Object System.Collections.Generic.List[string]
    if ($Explicit)                        { $candidates.Add($Explicit) }
    if ($Settings.ContainsKey('SYNC_MYSQL_BIN')) { $candidates.Add($Settings['SYNC_MYSQL_BIN']) }
    if ($env:MYSQL_BIN)                   { $candidates.Add($env:MYSQL_BIN) }

    # PATH
    foreach ($exe in $fileNames) {
        $cmd = Get-Command $exe -ErrorAction SilentlyContinue
        if ($cmd) { $candidates.Add((Split-Path -Parent $cmd.Source)) }
    }

    # the layout this machine actually uses, plus the usual suspects
    $home1 = $env:USERPROFILE
    $globs = @(
        'C:\mysql*\bin',
        'C:\Program Files\MySQL\*\bin',
        'C:\Program Files (x86)\MySQL\*\bin',
        'C:\xampp\mysql\bin',
        'C:\phpstudy_pro\Extensions\MySQL*\bin',
        'C:\wamp64\bin\mysql\*\bin',
        'D:\phpstudy_pro\Extensions\MySQL*\bin',
        'D:\wamp64\bin\mysql\*\bin'
    )
    if ($home1) {
        $globs += @(
            (Join-Path $home1 'mysql\*\bin'),
            (Join-Path $home1 'scoop\apps\mysql\current\bin'),
            (Join-Path $home1 'AppData\Local\Programs\MySQL\*\bin')
        )
    }
    foreach ($g in $globs) {
        foreach ($hit in (Get-Item $g -ErrorAction SilentlyContinue)) { $candidates.Add($hit.FullName) }
    }

    foreach ($dir in $candidates) {
        if ([string]::IsNullOrWhiteSpace($dir)) { continue }
        $full = $dir
        if (-not (Test-Path -LiteralPath $full)) { continue }
        if ((Get-Item -LiteralPath $full).PSIsContainer) {
            $ok = $true
            foreach ($exe in $fileNames) {
                if (-not (Test-Path -LiteralPath (Join-Path $full $exe))) { $ok = $false }
            }
            if ($ok) { return (Get-Item -LiteralPath $full).FullName }
            $checked.Add($full)
        }
    }

    $msg = "mysql.exe / mysqldump.exe not found.`n         Put them on PATH, or pass -MysqlBinDir `"<mysql>\bin`"`n         (or set SYNC_MYSQL_BIN in sync-db.local.env)."
    if ($checked.Count -gt 0) { $msg += "`n         Checked: " + ($checked -join ', ') }
    throw $msg
}

# ----------------------------------------------------------------------------
# mysql / mysqldump wrappers
#
# The password goes through the MYSQL_PWD environment variable instead of -p:
#   * nothing sensitive appears in the process list
#   * no "Using a password on the command line interface can be insecure" noise
# ----------------------------------------------------------------------------
function New-MysqlArgs {
    param([hashtable]$Conn, [switch]$UseDatabase)
    $a = @('-h', $Conn['host'], '-P', "$($Conn['port'])", '-u', $Conn['user'], '--protocol=TCP')
    $a += '--default-character-set=utf8mb4'
    if ($UseDatabase) { $a += $Conn['db'] }
    return $a
}

function Invoke-MySqlQuery {
    param([string]$Bin, [hashtable]$Conn, [string]$Sql, [switch]$NoDatabase)

    $a = New-MysqlArgs -Conn $Conn -UseDatabase:(-not $NoDatabase)
    $a += @('-N', '-B', '--connect-timeout=10', '-e', $Sql)
    $r = Invoke-Client -Bin $Bin -Arguments $a -Password $Conn['pass']
    if ($r.Code -ne 0) {
        throw "mysql failed (exit $($r.Code)):`n         " + (($r.StdErr + $r.StdOut) -join "`n         ")
    }
    return $r.StdOut
}

# Same as Invoke-MySqlQuery but always an array: a one-row result comes back as a
# bare string from a PowerShell pipeline, and "".Count does not exist on strings.
# The leading comma is essential - it stops the pipeline from unwrapping a
# single-element array into a scalar on the way out.
function Get-SqlRows {
    param([string]$Bin, [hashtable]$Conn, [string]$Sql, [switch]$NoDatabase)

    $rows = @(Invoke-MySqlQuery -Bin $Bin -Conn $Conn -Sql $Sql -NoDatabase:$NoDatabase)
    $rows = @($rows | Where-Object { "$_".Trim().Length -gt 0 })
    return ,$rows
}

function Invoke-MySqlScript {
    param([string]$Bin, [hashtable]$Conn, [string]$ScriptPath)

    # Fails fast: mysql stops at the first error unless --force is given.
    $a = New-MysqlArgs -Conn $Conn -UseDatabase
    $a += @('--connect-timeout=10', '-e', "source $ScriptPath")
    return Invoke-Client -Bin $Bin -Arguments $a -Password $Conn['pass']
}

# Runs mysql.exe / mysqldump.exe and returns stdout lines. stderr is captured so a
# failure can be reported with the server message instead of a bare exit code;
# the password travels via MYSQL_PWD, never on the command line.
function Invoke-Client {
    param([string]$Bin, [string[]]$Arguments, [string]$Password)

    $prev = $env:MYSQL_PWD
    $env:MYSQL_PWD = $Password
    try {
        $all = & $Bin @Arguments 2>&1
        $code = $LASTEXITCODE
    } finally {
        if ($null -eq $prev) { Remove-Item Env:\MYSQL_PWD -ErrorAction SilentlyContinue }
        else { $env:MYSQL_PWD = $prev }
    }

    $stdout = New-Object System.Collections.Generic.List[string]
    $stderr = New-Object System.Collections.Generic.List[string]
    foreach ($item in @($all)) {
        $text = "$item"
        if ($text -match 'Using a password on the command line') { continue }
        if ($item -is [System.Management.Automation.ErrorRecord]) { $stderr.Add($text) }
        elseif ($text.Trim().Length -gt 0)                        { $stdout.Add($text) }
    }
    return [pscustomobject]@{ Code = $code; StdOut = $stdout.ToArray(); StdErr = $stderr.ToArray() }
}

function Invoke-MySqlDump {
    param([string]$Bin, [hashtable]$Conn, [string]$OutFile)

    if (Test-Path -LiteralPath $OutFile) { Remove-Item -LiteralPath $OutFile -Force }

    $a = @(
        '-h', $Conn['host'], '-P', "$($Conn['port'])", '-u', $Conn['user'], '--protocol=TCP',
        '--default-character-set=utf8mb4',
        '--single-transaction',      # consistent snapshot, no table locks (InnoDB)
        '--no-tablespaces',          # PROCESS privilege not required
        '--skip-add-locks',
        '--skip-comments',
        '--set-gtid-purged=OFF',
        '--hex-blob',
        # mysqldump expands \n / \t ... inside option values, so a Windows path
        # like C:\Users\... must be handed over with forward slashes.
        # The parentheses matter: inside an array literal, "x" + $y would be read
        # as two separate elements (a comma operator, not string concatenation).
        ('--result-file=' + ($OutFile -replace '\\', '/'))
    )
    if ($DataOnly) {
        # rows only, and INSERT -> REPLACE so re-running is idempotent
        $a += @('--no-create-info', '--replace')
    } elseif ($NoDrop) {
        # merge: keep the local schema, but still emit CREATE TABLE IF NOT EXISTS
        # so a fresh local database can be seeded, and upsert the rows
        $a += @('--skip-add-drop-table', '--replace')
    } elseif ($SchemaOnly) {
        $a += @('--add-drop-table', '--no-data')
    } else {
        $a += '--add-drop-table'
    }
    $a += $Conn['db']

    $r = Invoke-Client -Bin $Bin -Arguments $a -Password $Conn['pass']
    if ($r.Code -ne 0) {
        throw "mysqldump failed (exit $($r.Code)):`n         " + (($r.StdErr + $r.StdOut) -join "`n         ")
    }
    if ($r.StdErr.Count -gt 0) { Write-Warn2 ("mysqldump: " + ($r.StdErr -join ' | ')) }
    return (Get-Item -LiteralPath $OutFile).Length
}

# ----------------------------------------------------------------------------
# main
# ----------------------------------------------------------------------------
function Invoke-Sync {
    param([hashtable]$Source, [hashtable]$Target, [string]$Mysql, [string]$Mysqldump, [string]$DumpPath, [bool]$Compare)

    $pass = if ($Compare) { 'cloud -> local' } else { 'dump file -> local' }
    Write-Step "PLAN  ($pass)"

    Write-Info ("cloud : {0}:{1}  db={2}  user={3}" -f $Source['host'], $Source['port'], $Source['db'], $Source['user'])
    Write-Info ("local : {0}:{1}  db={2}  user={3}" -f $Target['host'], $Target['port'], $Target['db'], $Target['user'])

    if ($Compare) {
        if ($Source['host'] -eq $Target['host'] -and $Source['port'] -eq $Target['port']) {
            throw "source and target point at the SAME server ($($Source['host']):$($Source['port'])) - refusing to sync a database onto itself."
        }
        if ($Source['host'] -eq $Target['host'] -and $Source['db'] -eq $Target['db']) {
            throw "source and target are the same database ($($Source['host'])/$($Source['db'])) - nothing to sync."
        }
    }

    $mode = if ($SchemaOnly) { 'structure only (no rows)' }
            elseif ($DataOnly) { 'data only (local schema kept)' }
            elseif ($NoDrop)   { 'merge (local-only rows survive)' }
            else               { 'FULL RESET of every table that exists in the cloud' }
    $mergeMode = ($NoDrop -or $DataOnly)
    Write-Info ("mode  : {0}" -f $mode)

    if ($DryRun) {
        Write-Warn2 'DryRun: nothing was changed.'
        return
    }

    if (-not $Yes) {
        Write-Host ''
        Write-Warn2 "The local database '$($Target.db)' on $($Target.host):$($Target.port) will be modified."
        if (-not $NoDrop -and -not $DataOnly) {
            Write-Warn2 'Tables that exist in the cloud are DROPPED and recreated. Local-only tables are untouched.'
        }
        $answer = Read-Host '  Type "yes" to continue'
        if ($answer -notmatch '^(y|yes)$') { Write-Warn2 'Aborted by user.'; return }
    }

    # ---- step 1: connections -------------------------------------------------
    Write-Step '1/5  checking connections'

    $targetMeta = @{ host = $Target.host; port = $Target.port; user = $Target.user; pass = $Target.pass; db = 'mysql' }

    if ($Compare) {
        $r = Get-SqlRows -Bin $Mysql -Conn $Source -Sql 'SELECT VERSION();'
        $cloudVersion = $r -join ' '
        if ($cloudVersion -notmatch '^\d') {
            throw "cloud connection returned an unexpected answer: $cloudVersion"
        }
        Write-Ok ("cloud : MySQL {0} @ {1}:{2} db={3}" -f $cloudVersion, $Source['host'], $Source['port'], $Source['db'])
    } else {
        Write-Info 'cloud : skipped (restoring from an existing dump)'
    }

    $r = Get-SqlRows -Bin $Mysql -Conn $targetMeta -Sql 'SELECT VERSION();' -NoDatabase
    $localVersion = $r -join ' '
    if ($localVersion -notmatch '^\d') {
        throw "local connection returned an unexpected answer: $localVersion"
    }
    Write-Ok ("local : MySQL {0} @ {1}:{2} db={3}" -f $localVersion, $Target['host'], $Target['port'], $Target['db'])

    $exists = Get-SqlRows -Bin $Mysql -Conn $targetMeta -NoDatabase `
        -Sql ("SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='{0}';" -f $Target['db'])

    if ($exists.Count -eq 0) {
        # mirror the source database's character set / collation when we can
        $charset = 'utf8mb4'
        $collate = 'utf8mb4_unicode_ci'
        if ($Compare) {
            $row = Get-SqlRows -Bin $Mysql -Conn $Source -Sql `
                'SELECT DEFAULT_CHARACTER_SET_NAME, DEFAULT_COLLATION_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=DATABASE();'
            if ($row.Count -gt 0) {
                $parts = $row[0] -split "`t"
                if ($parts.Count -ge 2) { $charset = $parts[0]; $collate = $parts[1] }
            }
        }
        Get-SqlRows -Bin $Mysql -Conn $targetMeta -NoDatabase `
            -Sql ("CREATE DATABASE ``{0}`` CHARACTER SET {1} COLLATE {2};" -f $Target['db'], $charset, $collate) | Out-Null
        Write-Ok ("created local database '{0}' ({1} / {2})" -f $Target['db'], $charset, $collate)
    } else {
        Write-Ok ("local database '{0}' exists" -f $Target['db'])
    }

    # ---- tables --------------------------------------------------------------
    if ($Compare) {
        Write-Step '2/5  listing cloud tables'
        $srcTables = Get-SqlRows -Bin $Mysql -Conn $Source `
            -Sql "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME;"
        Write-Ok ("{0} tables in the cloud database" -f $srcTables.Count)
    } else {
        Write-Step '2/5  reading the table list from the dump'
        $srcTables = @(Select-String -LiteralPath $DumpPath -Pattern '^CREATE TABLE ' -Encoding UTF8 |
            ForEach-Object { if ($_.Line -match '`([^`]+)`') { $matches[1] } })
        Write-Ok ("{0} tables in the dump" -f $srcTables.Count)
        if ($srcTables.Count -eq 0) {
            throw ('no CREATE TABLE statements found in the dump.' + "`n" +
                   '         A dump produced with --no-create-info (data only) carries no table list,' + "`n" +
                   '         so the row-count check cannot run. Restore it without -DumpFile instead.')
        }
    }
    if ($srcTables.Count -eq 0) { throw 'no tables found - nothing to sync.' }

    $dstTables = Get-SqlRows -Bin $Mysql -Conn $targetMeta -NoDatabase `
        -Sql ("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA='{0}' AND TABLE_TYPE='BASE TABLE';" -f $Target['db'])

    $localOnly = @($dstTables | Where-Object { $srcTables -notcontains $_ })
    if ($localOnly.Count -gt 0) {
        Write-Warn2 ("{0} local-only table(s) will NOT be touched: {1}" -f $localOnly.Count, ($localOnly -join ', '))
    }

    # ---- dump ----------------------------------------------------------------
    if ($Compare) {
        Write-Step '3/5  dumping the cloud database'
        $tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("fd_sync_" + (Get-Date -Format 'yyyyMMdd_HHmmss') + ".sql")
        $sw = [System.Diagnostics.Stopwatch]::StartNew()
        $bytes = Invoke-MySqlDump -Bin $Mysqldump -Conn $Source -OutFile $tmp
        $sw.Stop()
        Write-Ok ("dump written: {0} in {1:N1}s" -f (Format-Size $bytes), $sw.Elapsed.TotalSeconds)
        Write-Info ("     {0}" -f $tmp)

        if ($NoDrop -and -not $DataOnly) {
            # merge mode suppresses DROP TABLE, so make the remaining CREATE TABLE
            # statements idempotent as well - otherwise the restore stops at
            # "Table 'x' already exists". MySQL has no dump option for this, so the
            # (small) dump is rewritten once, as text.
            $text = [System.IO.File]::ReadAllText($tmp)
            $text = $text -replace '(?m)^CREATE TABLE (?!IF NOT EXISTS )', 'CREATE TABLE IF NOT EXISTS '
            [System.IO.File]::WriteAllText($tmp, $text)
            Write-Info 'merge mode: CREATE TABLE rewritten to CREATE TABLE IF NOT EXISTS'
        }
    } else {
        $tmp = (Resolve-Path -LiteralPath $DumpPath).Path
        Write-Step '3/5  using the existing dump'
        Write-Ok ("{0}  {1}" -f (Format-Size (Get-Item -LiteralPath $tmp).Length), $tmp)
    }

    # ---- restore -------------------------------------------------------------
    Write-Step '4/5  restoring into the local database'
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    try {
        $r = Invoke-MySqlScript -Bin $Mysql -Conn $Target -ScriptPath $tmp
        if ($r.Code -ne 0) {
            throw "restore failed (exit $($r.Code)):`n         " + (($r.StdErr + $r.StdOut) -join "`n         ")
        }
    } finally {
        $sw.Stop()
    }
    Write-Ok ("restored in {0:N1}s" -f $sw.Elapsed.TotalSeconds)
    if ($r.StdErr.Count -gt 0) {
        Write-Warn2 ("mysql reported {0} message(s), first ones:" -f $r.StdErr.Count)
        $r.StdErr | Select-Object -First 10 | ForEach-Object { Write-Info "     $_" }
    }

    # ---- verify --------------------------------------------------------------
    # Real COUNT(*), not information_schema.TABLE_ROWS: for InnoDB that column is
    # an estimate that lags behind until stats are refreshed, so it reports false
    # differences right after a restore.
    Write-Step '5/5  row counts (real COUNT(*))'
    $unionSql = ($srcTables | ForEach-Object { "SELECT '$_' AS t, COUNT(*) AS c FROM ``$_``" }) -join ' UNION ALL '

    $srcCounts = @{}
    if ($Compare) {
        $rows = Get-SqlRows -Bin $Mysql -Conn $Source -Sql "$unionSql;"
        foreach ($line in $rows) {
            $p = $line -split "`t"
            if ($p.Count -ge 2) { $srcCounts[$p[0]] = [int64]$p[1] }
        }
    }
    $dstCounts = @{}
    $rows = Get-SqlRows -Bin $Mysql -Conn $Target -Sql "$unionSql;"
    foreach ($line in $rows) {
        $p = $line -split "`t"
        if ($p.Count -ge 2) { $dstCounts[$p[0]] = [int64]$p[1] }
    }

    Write-Host ("  {0,-34} {1,10} {2,10}   {3}" -f 'table', 'cloud', 'local', 'result')
    Write-Host ("  {0,-34} {1,10} {2,10}" -f ('-' * 34), ('-' * 10), ('-' * 10))
    $bad = 0
    foreach ($t in $srcTables) {
        $s = if ($srcCounts.ContainsKey($t)) { $srcCounts[$t] } else { -1 }
        $d = if ($dstCounts.ContainsKey($t)) { $dstCounts[$t] } else { -1 }
        $mark = 'ok'
        if ($d -lt 0) { $mark = 'MISSING'; $bad++ }
        elseif ($s -ge 0 -and $s -ne $d) {
            if ($mergeMode -and $d -gt $s) {
                # expected: merge keeps rows that only exist locally
                $mark = 'local+'
            } else {
                $mark = 'DIFF'
                $bad++
            }
        }
        $st = if ($s -ge 0) { "$s" } else { '-' }
        $color = if ($mark -eq 'ok') { 'Gray' } elseif ($mark -eq 'local+') { 'DarkGray' } else { 'Yellow' }
        Write-Host ("  {0,-34} {1,10} {2,10}   {3}" -f $t, $st, $d, $mark) -ForegroundColor $color
    }
    Write-Host ''
    if ($bad -eq 0) {
        if ($mergeMode) { Write-Ok 'merged - local now contains at least everything the cloud has.' }
        else            { Write-Ok 'sync finished - local matches the cloud.' }
    } else {
        Write-Warn2 "$bad table(s) differ - the restore may have been interrupted."
    }

    # ---- cleanup -------------------------------------------------------------
    if ($Compare -and -not $KeepDump) {
        Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
        Write-Info 'dump removed (use -KeepDump to keep it)'
    } elseif ($KeepDump) {
        if ($Compare) {
            $keep = Join-Path $ScriptDir ('dump_' + $Source.db + '_' + (Get-Date -Format 'yyyyMMdd_HHmmss') + '.sql')
            Move-Item -LiteralPath $tmp -Destination $keep -Force
            Write-Info "dump kept: $keep"
        } else {
            Write-Info "dump kept: $tmp"
        }
    }
}

# ============================================================================
# entry point
# ============================================================================
try {
    if ($Help) { Show-Usage; exit 0 }

    if ($SourceDb)  { $SourceDb  = $SourceDb.Trim() }
    if ($TargetDb)  { $TargetDb  = $TargetDb.Trim() }
    if ($SourceHost){ $SourceHost = $SourceHost.Trim() }
    if ($TargetHost){ $TargetHost = $TargetHost.Trim() }

    Write-Step 'reading settings'
    $cfg      = Read-Settings
    $settings = $cfg.Values

    $binDir = Resolve-MysqlClient -Explicit $MysqlBinDir -Settings $settings
    $bin    = Join-Path $binDir 'mysql.exe'
    $dump   = Join-Path $binDir 'mysqldump.exe'
    Write-Ok  "mysql tools: $binDir"

    # Credentials are shared by both ends in this project (same root account), so a
    # SYNC_LOCAL_USER in sync-db.local.env also seeds the cloud side when the .env
    # files do not carry a DB_USER of their own.
    $sharedUser = Get-Setting $settings @('SYNC_LOCAL_USER', 'DB_LOCAL_USER', 'DB_USER') 'root'
    $sharedPass = Get-Setting $settings @('SYNC_LOCAL_PASSWORD', 'DB_LOCAL_PASSWORD', 'DB_PASSWORD') ''

    # cloud (source) -- command line > SYNC_SOURCE_* > a NON-loopback DB_HOST > DB_*
    $sHost = if ($SourceHost) { $SourceHost }
             else { Get-Setting $settings @('SYNC_SOURCE_HOST') $null }
    if (-not $sHost) {
        $sHost = @($cfg.DbHosts | Where-Object { -not (Test-IsLoopbackHost $_) }) | Select-Object -First 1
    }
    if (-not $sHost) { $sHost = Get-Setting $settings @('DB_HOST') '1.94.246.32' }

    $sPortRaw = Get-Setting $settings @('SYNC_SOURCE_PORT', 'DB_PORT') 3306
    $sPort = if ($SourcePort -gt 0) { $SourcePort } else { [int]$sPortRaw }
    $sUser = if ($SourceUser) { $SourceUser } else { Get-Setting $settings @('SYNC_SOURCE_USER') $sharedUser }
    $sPass = if ($PSBoundParameters.ContainsKey('SourcePass')) { $SourcePass }
             else { Get-Setting $settings @('SYNC_SOURCE_PASSWORD') $sharedPass }
    $sDb   = if ($SourceDb) { $SourceDb } else { Get-Setting $settings @('SYNC_SOURCE_DB', 'DB_NAME') 'fd_website' }

    # local (target) -- command line > SYNC_LOCAL_* > DB_LOCAL_* > same-box defaults.
    # The DB name falls back to the source name, so an empty SYNC_LOCAL_DB is fine.
    $tHost = if ($TargetHost) { $TargetHost } else { Get-Setting $settings @('SYNC_LOCAL_HOST', 'DB_LOCAL_HOST') '127.0.0.1' }
    $tPortRaw = Get-Setting $settings @('SYNC_LOCAL_PORT', 'DB_LOCAL_PORT') 3306
    $tPort = if ($TargetPort -gt 0) { $TargetPort } else { [int]$tPortRaw }
    $tUser = if ($TargetUser) { $TargetUser } else { $sharedUser }
    $tPass = if ($PSBoundParameters.ContainsKey('TargetPass')) { $TargetPass } else { $sharedPass }
    $tDb   = if ($TargetDb) { $TargetDb } else { Get-Setting $settings @('SYNC_LOCAL_DB', 'DB_LOCAL_NAME') $sDb }

    # Both ends on this machine means the cloud host is missing/overridden - say so
    # loudly instead of letting the sync guard fail with a confusing message.
    if ((Test-IsLoopbackHost $sHost) -and -not $SourceHost) {
        Write-Warn2 "no cloud host found in the settings: DB_HOST resolves to '$sHost' (this machine)."
        Write-Warn2 '         set SYNC_SOURCE_HOST in sync-db.local.env, or pass -SourceHost <cloud-ip>.'
    }

    $conn = @{
        source = @{ host = $sHost; port = $sPort; user = $sUser; pass = $sPass; db = $sDb }
        target = @{ host = $tHost; port = $tPort; user = $tUser; pass = $tPass; db = $tDb }
    }

    Invoke-Sync -Source $conn.source -Target $conn.target -Mysql $bin -Mysqldump $dump `
                -DumpPath $DumpFile -Compare:(-not $DumpFile)
    exit 0
}
catch {
    Write-Host ''
    Write-Err2 $_.Exception.Message
    Write-Host ''
    exit 1
}
