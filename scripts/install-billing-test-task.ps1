param([string]$PrivateEnvFile = (Join-Path $env:USERPROFILE '.artboard-secrets/allsecure.env'))
$ErrorActionPreference = 'Stop'
$billingRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$billingNode = (Get-Command node.exe -ErrorAction Stop).Source
$billingRunner = Join-Path $billingRoot 'scripts/run-billing-test-job.cjs'
if (-not (Test-Path -LiteralPath $PrivateEnvFile -PathType Leaf)) { throw 'Private env file is missing.' }
if ((Get-TimeZone).Id -ne 'Central Europe Standard Time') { throw 'Verify that Windows local 18:30 matches Europe/Podgorica before installing this task.' }
$billingTaskName = 'ArtBoard-Premium-Billing-Test-1830'
$billingExisting = Get-ScheduledTask -TaskName $billingTaskName -ErrorAction SilentlyContinue
if ($billingExisting -and ($billingExisting.Actions.Arguments -notlike ('*' + $billingRunner + '*'))) { throw 'A different task already uses this name.' }
$billingAction = New-ScheduledTaskAction -Execute $billingNode -Argument ('"' + $billingRunner + '" --env-file "' + $PrivateEnvFile + '"') -WorkingDirectory $billingRoot
$billingTrigger = New-ScheduledTaskTrigger -Daily -At ([DateTime]::Today.AddHours(18).AddMinutes(30))
$billingUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$billingPrincipal = New-ScheduledTaskPrincipal -UserId $billingUser -LogonType Interactive -RunLevel Limited
$billingSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 20) -Hidden
Register-ScheduledTask -TaskName $billingTaskName -Action $billingAction -Trigger $billingTrigger -Principal $billingPrincipal -Settings $billingSettings -Description 'Approved ArtBoard shared TEST database / AllSecure SANDBOX billing. Requires this Windows session/computer to remain available. Secrets stay in the private env file.' -Force | Out-Null
$billingTask = Get-ScheduledTaskInfo -TaskName $billingTaskName
[pscustomobject]@{ TaskName = $billingTaskName; NextRunTime = $billingTask.NextRunTime; LocalTimeZone = (Get-TimeZone).Id; SecretValuesPrinted = $false }
