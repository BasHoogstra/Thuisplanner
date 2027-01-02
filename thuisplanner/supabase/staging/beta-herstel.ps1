# Thuisplanner: het inrichten van de beta afmaken als het stopte bij de scheidingsproef. Ruimt de verzonnen testgegevens op en
# draait de scheiding, de tegenproef en de leegcontrole. Verandert iets ONLINE: alleen na het akkoord van de producteigenaar.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\thuisplanner\supabase\staging\beta-herstel.ps1 -Ref <beta-kenmerk>
#
# - Vraagt twee geheimen: het tijdelijke Supabase-token en het databasewachtwoord. Ze staan alleen in het geheugen van dit
#   proces (nooit op het scherm, in argumenten of in een bestand) en worden aan het eind gewist.
# - Eerst controleren; pas na de getypte bevestiging verandert er iets. Geheimen en instellingen van de beta blijven zoals ze zijn.
# - Een fout, een verkeerd antwoord of Ctrl+C sluit het script niet. Stoppen doe je door STOP te typen.
param([Parameter(Mandatory = $true)][string]$Ref)
$ErrorActionPreference = 'Stop'
$hier = Split-Path -Parent $MyInvocation.MyCommand.Path
$programma = Join-Path $hier 'beta-herstel.mjs'
$script:uitkomst = 0
$namen = @('KG_REF', 'KG_IN_TOKEN', 'PGPASSWORD', 'KG_BEVESTIGING')

. (Join-Path $hier 'beta-vragen.ps1')
$vragen = @(
  @{ naam = 'KG_IN_TOKEN'; vraag = 'Tijdelijk Supabase-token (sbp_...)'; kort = 'token' },
  @{ naam = 'PGPASSWORD'; vraag = 'Databasewachtwoord van de beta'; kort = 'databasewachtwoord' }
)

try {
  foreach ($n in $namen) { Remove-Item "Env:$n" -ErrorAction SilentlyContinue }
  $pakket = Join-Path $hier '..\tests\integratie'
  if (-not ((Test-Path (Join-Path $pakket 'node_modules\pg')) -and (Test-Path (Join-Path $pakket 'node_modules\@supabase\supabase-js')))) {
    Stop-Hier 'de hulppakketten ontbreken in thuisplanner\supabase\tests\integratie. Er is niets online gedaan.'
  }
  [Console]::TreatControlCAsInput = $true

  Write-Host "`n== 1. Twee geheimen (plakken mag; je ziet alleen sterretjes)" -ForegroundColor Cyan
  $env:KG_REF = $Ref
  foreach ($nr in 1..$vragen.Count) { Read-Waarde $vragen $nr }

  $zin = "herstel beta $Ref"
  while ($true) {
    Write-Host "`n== 2. Controle vooraf (er verandert niets)" -ForegroundColor Cyan
    Remove-Item Env:KG_BEVESTIGING -ErrorAction SilentlyContinue
    node $programma vooraf
    if ($LASTEXITCODE -ne 0) { Read-Herstel $vragen; continue }

    $env:KG_BEVESTIGING = Read-Bevestiging $zin 'Om op te ruimen en te testen'
    Write-Host "`n== 3. Opruimen en testen (laat dit venster open)" -ForegroundColor Yellow
    node $programma uitvoeren
    if ($LASTEXITCODE -eq 0) { break }
    Read-Herstel $vragen
  }
  Write-Host "`nKlaar. Trek het token nu in (Supabase: Account -> Access Tokens)." -ForegroundColor Green
}
catch {
  if ("$_" -ne 'thuisplanner-gestopt') { Write-Host ('FOUT: ' + $_) -ForegroundColor Red; $script:uitkomst = 1 }
}
finally {
  foreach ($n in $namen) { Remove-Item "Env:$n" -ErrorAction SilentlyContinue }
  try { [Console]::TreatControlCAsInput = $false } catch { }
  Write-Host "`nAlle ingevoerde waarden gewist uit dit proces." -ForegroundColor Green
}
exit $script:uitkomst
