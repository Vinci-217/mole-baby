$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$null = New-Item -ItemType Directory -Path artifacts -Force

$oldVersion = '0.35.0'
$newVersion = '0.35.1'
$installed = Join-Path $env:RUNNER_TEMP '拉姆 更新中断检查'
$exe = Join-Path $installed '拉姆.exe'
$asar = Join-Path $installed 'resources/app.asar'
$profile = Join-Path ([Environment]::GetFolderPath('ApplicationData')) 'mole-baby'
$backup = Join-Path $profile 'save-backups/latest.json'
$startup = Join-Path $profile 'logs/startup.log'
$link = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) '拉姆.lnk'
$report = Join-Path (Resolve-Path artifacts).Path 'windows-interrupted-update.json'
$steps = [System.Collections.Generic.List[object]]::new()
$errorText = $null

function Get-Installer([string]$version, [string]$sha256) {
    $name = "mole-baby-$version-Setup.exe"
    $file = Join-Path $env:RUNNER_TEMP $name
    curl.exe --fail --location --silent --show-error --retry 2 --max-time 180 --output $file "https://github.com/Vinci-217/mole-baby/releases/download/v$version/$name"
    if ($LASTEXITCODE -ne 0) { throw "Could not download $name" }
    $hash = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($hash -ne $sha256) { throw "SHA256 mismatch for $name" }
    Write-Host "MAINTENANCE_PROBE_SHA256 $name $hash"
    return $file
}

function Snapshot([string]$name, [hashtable]$additional = @{}) {
    $entry = [ordered]@{
        phase = $name
        at = [DateTime]::UtcNow.ToString('o')
        executable = Test-Path -LiteralPath $exe
        appArchive = Test-Path -LiteralPath $asar
        desktopLink = Test-Path -LiteralPath $link
        save = Test-Path -LiteralPath $backup
    }
    if ($entry.desktopLink) { $entry.linkSHA256 = (Get-FileHash -LiteralPath $link).Hash }
    if ($entry.save) { $entry.saveSHA256 = (Get-FileHash -LiteralPath $backup).Hash }
    foreach ($k in $additional.Keys) { $entry[$k] = $additional[$k] }
    $steps.Add($entry)
    Write-Host ('MAINTENANCE_PROBE_STATE ' + ($entry | ConvertTo-Json -Compress))
    return $entry
}

function Stop-FixtureApp {
    Get-Process -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -and $_.Path.Equals($exe, [StringComparison]::OrdinalIgnoreCase) } |
        Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 400
}

function Install-Fixture([string]$installer) {
    $p = Start-Process -FilePath $installer -ArgumentList "/S /currentuser /D=$installed" -PassThru
    try {
        if (!$p.WaitForExit(180000)) { throw "Fixture installation timed out" }
        if ($p.ExitCode -ne 0) { throw "Fixture installation returned $($p.ExitCode)" }
    } finally {
        if (!$p.HasExited) { $p.Kill(); $p.WaitForExit() }
    }
}

function Read-Fixture([string]$phase, [string]$version) {
    $p = Start-Process -FilePath $exe -ArgumentList '--inspect=127.0.0.1:19294' -WorkingDirectory $installed -PassThru
    try {
        node scripts/windows-interrupted-update-pet.cjs $phase $version
        if ($LASTEXITCODE -ne 0) { throw "Installed application did not read saved pet ($phase $version)" }
        if (!$p.WaitForExit(15000)) { throw 'Seeded application did not exit normally' }
        if ($p.ExitCode -ne 0) { throw "Application exited with $($p.ExitCode)" }
    } finally {
        Stop-FixtureApp
    }
}

function Verify-DesktopLaunch {
    if (!(Test-Path -LiteralPath $link)) { throw 'Desktop shortcut is missing' }
    $target = [NativeShortcut]::Read($link)
    if ($target.TargetPath -ne $exe -or $target.WorkingDirectory -ne $installed) {
        throw "Incorrect desktop target: $($target.TargetPath)"
    }
    $readyLines = if (Test-Path -LiteralPath $startup) { @(Select-String -LiteralPath $startup -Pattern '"event":"ready"').Count } else { 0 }
    Start-Process -FilePath $link -WorkingDirectory $env:WINDIR
    try {
        $deadline = [DateTime]::UtcNow.AddSeconds(45)
        do {
            $open = @(Get-Process -ErrorAction SilentlyContinue |
                Where-Object { $_.Path -eq $exe })
            $ready = (Test-Path -LiteralPath $startup) -and (@(Select-String -LiteralPath $startup -Pattern '"event":"ready"').Count -gt $readyLines)
            if ($open.Count -and $ready) { return $open[0].Id }
            Start-Sleep -Milliseconds 150
        } while ([DateTime]::UtcNow -lt $deadline)
        throw 'Desktop .lnk did not launch the installed application'
    } finally {
        Stop-FixtureApp
    }
}

function Interrupt-Fixture([string]$installer, [string]$arguments, [string]$phase, [bool]$waitForLinkRemoval) {
    $p = Start-Process -FilePath $installer -ArgumentList $arguments -PassThru
    try {
        $clock = [Diagnostics.Stopwatch]::StartNew()
        do {
            if ($p.HasExited) { throw "Installer finished before interruption (exit $($p.ExitCode))" }
            $exeGone = ![IO.File]::Exists($exe)
            $asarGone = ![IO.File]::Exists($asar)
            $linkGone = ![IO.File]::Exists($link)
            if ($exeGone -and $asarGone -and (!$waitForLinkRemoval -or $linkGone)) {
                # Old files have disappeared and the new payload has not been installed.
                # Terminate only the child installer we created for this fixture.
                $p.Kill()
                if (!$p.WaitForExit(10000)) { throw 'Fixture updater failed to stop' }
                $after = Snapshot $phase @{
                    installerPid = $p.Id
                    elapsedMs = $clock.ElapsedMilliseconds
                    exitCode = $p.ExitCode
                    arguments = $arguments
                }
                if ($after.executable -or $after.appArchive -or !$after.save -or ($waitForLinkRemoval -and $after.desktopLink)) {
                    throw 'Interruption did not reproduce the requested fixture state'
                }
                return $after
            }
            Start-Sleep -Milliseconds 12
        } while ($clock.Elapsed.TotalSeconds -lt 120)
        throw 'The interruption window was not observed'
    } finally {
        if (!$p.HasExited) { $p.Kill(); $p.WaitForExit() }
    }
}

try {
    Add-Type -Path scripts/windows-shell-link-reader.cs
    if ((Test-Path -LiteralPath $installed) -or (Test-Path -LiteralPath $profile) -or (Test-Path -LiteralPath $link)) {
        throw 'Expected a new disposable Windows runner'
    }
    $old = Get-Installer $oldVersion 'e7aa580501c581cd068e02691f853e42e5fec719dba509af00de535835d43add'
    $new = Get-Installer $newVersion 'e5221df476c022bd062d6db7dae336934b49495aa8c17c629841e56fc03470ab'

    Install-Fixture $old
    Read-Fixture seed $oldVersion
    $null = Snapshot 'normal-quit-old-installation' @{ shellLaunchPid = (Verify-DesktopLaunch) }
    Read-Fixture normal-reopen $oldVersion
    $before = Snapshot 'before-confirmed-update'

    $broken = Interrupt-Fixture $new '--updated /S --force-run' 'confirmed-update-interrupted' $false
    if ($broken.saveSHA256 -ne $before.saveSHA256) { throw 'Updater touched the fixture save' }
    if ($broken.desktopLink) {
        $target = [NativeShortcut]::Read($link)
        if ($target.TargetPath -ne $exe) { throw 'Shortcut target changed unexpectedly' }
        $null = Snapshot 'shortcut-still-points-to-missing-exe' @{ recordedTarget = $target.TargetPath }
    }
    Start-Sleep -Seconds 2
    $waited = Snapshot 'after-installer-exit'
    if ($waited.executable -or $waited.appArchive) { throw 'Expected installed program files to remain absent' }

    Install-Fixture $new
    $repair = Snapshot 'repaired-update-installation'
    if ($repair.saveSHA256 -ne $before.saveSHA256) { throw 'Repair touched the fixture save before relaunch' }
    $null = Snapshot 'repaired-update-launch' @{ shellLaunchPid = (Verify-DesktopLaunch) }
    Read-Fixture recovered-after-update $newVersion

    $before = Snapshot 'before-manual-overwrite'
    $broken = Interrupt-Fixture $new "/S /currentuser /D=$installed" 'manual-overwrite-interrupted' $true
    if ($broken.saveSHA256 -ne $before.saveSHA256) { throw 'Interrupted overwrite touched the fixture save' }

    Install-Fixture $new
    $repair = Snapshot 'repaired-manual-overwrite'
    if ($repair.saveSHA256 -ne $before.saveSHA256) { throw 'Repair touched the fixture save before relaunch' }
    $null = Snapshot 'repaired-overwrite-launch' @{ shellLaunchPid = (Verify-DesktopLaunch) }
    Read-Fixture recovered-after-overwrite $newVersion
} catch {
    $errorText = $_.Exception.Message
    throw
} finally {
    Stop-FixtureApp
    [ordered]@{
        report = 'Native Windows run, simulated update interruption; OS did not reboot'
        error = $errorText
        steps = $steps.ToArray()
    } | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $report
}
