[CmdletBinding()]
param(
    [string]$Destination = (Join-Path $HOME 'FoMartBackups'),
    [switch]$ScheduleDaily,
    [ValidatePattern('^([01][0-9]|2[0-3]):[0-5][0-9]$')]
    [string]$At = '21:00'
)

$ErrorActionPreference = 'Stop'
$directory = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination).TrimEnd('\')
$repo = Split-Path $PSScriptRoot -Parent
if ($directory -eq $repo -or $directory.StartsWith("$repo\", [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Choose a private directory outside the repository.'
}
if ($directory -match '["\r\n]' -or $directory -notmatch '^[a-zA-Z]:\\.+') {
    throw 'Choose a local Windows directory below the drive root.'
}
if ($ScheduleDaily) {
    $user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    $arguments = '-NoProfile -NonInteractive -File "{0}" -Destination "{1}"' -f $PSCommandPath, $directory
    $action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument $arguments
    $time = [datetime]::ParseExact($At, 'HH:mm', [Globalization.CultureInfo]::InvariantCulture)
    $trigger = New-ScheduledTaskTrigger -Daily -At $time
    $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
    $options = @{
        StartWhenAvailable = $true
        MultipleInstances = 'IgnoreNew'
        RestartCount = 3
        RestartInterval = New-TimeSpan -Minutes 15
        AllowStartIfOnBatteries = $true
        DontStopIfGoingOnBatteries = $true
    }
    $settings = New-ScheduledTaskSettingsSet @options
    Register-ScheduledTask -TaskName 'FoMart-DailyBackup' -Action $action -Trigger $trigger -Principal $principal -Settings $settings
    return
}
if ($PSBoundParameters.ContainsKey('At')) { throw 'Use -At with -ScheduleDaily.' }

function Invoke-BackupDocker {
    param([string[]]$Arguments)
    & docker.exe @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Docker backup step failed (exit $LASTEXITCODE)." }
}

$container = 'fomart-sqlserver'
$name = 'FoMart-{0}-{1}.bak' -f [datetime]::UtcNow.ToString('yyyyMMddTHHmmssZ'), [guid]::NewGuid().ToString('N')
$source = "/var/opt/mssql/data/$name"
$target = Join-Path $directory $name
$partial = "$target.partial"
[void][IO.Directory]::CreateDirectory($directory)
$query = "BACKUP DATABASE [FoMart] TO DISK = N'$source' WITH COPY_ONLY, CHECKSUM, COMPRESSION;
RESTORE VERIFYONLY FROM DISK = N'$source' WITH CHECKSUM;
GO"
try {
    # Resolve the password inside the container.
    $command = 'export SQLCMDPASSWORD=$MSSQL_SA_PASSWORD; exec /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -C -b'
    $query | & docker.exe exec -i $container sh -c $command
    if ($LASTEXITCODE -ne 0) { throw 'SQL Server backup or verification failed.' }
    $digest = Invoke-BackupDocker @('exec', $container, 'sha256sum', $source)
    Invoke-BackupDocker @('cp', ($container + ':' + $source), $partial)
    $hash = (Get-FileHash -LiteralPath $partial -Algorithm SHA256).Hash
    if ($hash -ne ($digest -split '\s+')[0]) { throw 'Backup checksum mismatch.' }
    [IO.File]::Move($partial, $target)
    Write-Output "Verified backup: $target"
}
finally {
    if ([IO.File]::Exists($partial)) { [IO.File]::Delete($partial) }
    Invoke-BackupDocker @('exec', $container, 'rm', '-f', '--', $source)
}
