param([string]$StatePath, [string]$OutputPath)
$ErrorActionPreference = 'Stop'
$previousCpu = @{}
$totalCpu = 0.0
while (Test-Path -LiteralPath $StatePath) {
  try { $state = Get-Content -LiteralPath $StatePath -Raw | ConvertFrom-Json } catch { Start-Sleep -Milliseconds 100; continue }
  if ($state.stop) { break }
  $rows = @(Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId)
  $ids = [System.Collections.Generic.HashSet[int]]::new()
  foreach ($rootPid in $state.pids) { [void]$ids.Add([int]$rootPid) }
  do {
    $changed = $false
    foreach ($row in $rows) {
      if ($ids.Contains([int]$row.ParentProcessId) -and $ids.Add([int]$row.ProcessId)) { $changed = $true }
    }
  } while ($changed)
  $processes = @(foreach ($capacityPid in $ids) { Get-Process -Id $capacityPid -ErrorAction SilentlyContinue })
  $working = ($processes | Measure-Object WorkingSet64 -Sum).Sum
  $private = ($processes | Measure-Object PrivateMemorySize64 -Sum).Sum
  foreach ($process in $processes) {
    $key = [string]$process.Id
    $current = [double]$process.CPU
    if ($previousCpu.ContainsKey($key)) { $totalCpu += [math]::Max(0, $current - $previousCpu[$key]) }
    $previousCpu[$key] = $current
  }
  @{ time = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(); phase = $state.phase; workingMiB = [math]::Round($working / 1MB, 1); privateMiB = [math]::Round($private / 1MB, 1); processCount = $processes.Count; sampledCpuSeconds = $totalCpu } | ConvertTo-Json -Compress | Add-Content -LiteralPath $OutputPath -Encoding UTF8
  Start-Sleep -Milliseconds 750
}
