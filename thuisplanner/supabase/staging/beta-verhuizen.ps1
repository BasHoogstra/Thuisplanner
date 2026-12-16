# Thuisplanner: de verhuizing van staging naar de beta (sessie 3): export van staging (alleen lezen), terugzetten in de beta en
# vergelijken. Verandert de beta ONLINE: alleen na het aparte akkoord van de producteigenaar. Staging wordt nooit beschreven.
# Draaiboek 4d.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\thuisplanner\supabase\staging\beta-verhuizen.ps1 -Ref <beta-kenmerk>
#   Standaard is dit de PROEFSTAND: alleen lezen, op beide projecten.
#   -Uitvoeren        dezelfde controle, en daarna (na een getypte bevestiging) verhuizen en vergelijken
#   -ExportMap <map>  na een stop: de map van de eerste poging; die export wordt dan hergebruikt
#   -VerwijderExport -ExportMap <map>   de tijdelijke export verwijderen; kan alleen na een geslaagde vergelijking
#
# - Geheimen typ of plak je bij een verborgen vraag. Ze staan alleen tijdens dit script in de omgeving van dit proces en worden
#   aan het eind gewist, ook bij een fout. De export bevat persoonsgegevens en blijft alleen op deze computer.
param([Parameter(Mandatory = $true)][string]$Ref, [switch]$Uitvoeren, [string]$ExportMap, [switch]$VerwijderExport)
$ErrorActionPreference = 'Stop'
$hier = Split-Path -Parent $MyInvocation.MyCommand.Path
$programma = Join-Path $hier 'beta-verhuizen.mjs'
$script:uitkomst = 0
$namen = @('KG_REF', 'KG_IN_TOKEN', 'KG_IN_WW_STAGING', 'KG_IN_WW_BETA', 'KG_IN_MAP', 'KG_BEVESTIGING')

function Stop-Hier([string]$reden) {
  Write-Host "GESTOPT: $reden" -ForegroundColor Red
  $script:uitkomst = 1
  throw 'thuisplanner-gestopt'
}
function Read-Geheim([string]$vraag) {
  $s = Read-Host $vraag -AsSecureString
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b).Trim() }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}

try {
  foreach ($n in $namen) { Remove-Item "Env:$n" -ErrorAction SilentlyContinue }
  if ($VerwijderExport) {
    if ($Uitvoeren -or -not $ExportMap) { Stop-Hier '-VerwijderExport gaat alleen samen met -ExportMap. Er is niets verwijderd.' }
    $env:KG_IN_MAP = $ExportMap
    $zin = 'verwijder export ' + (Split-Path -Leaf $ExportMap)
    $env:KG_BEVESTIGING = Read-Host "Staat de versleutelde kopie veilig? Typ precies '$zin' (iets anders stopt)"
    if ($env:KG_BEVESTIGING -cne $zin) { Stop-Hier 'geen bevestiging gegeven. Er is niets verwijderd.' }
    node $programma verwijder-export
    if ($LASTEXITCODE -ne 0) { Stop-Hier 'de export is niet verwijderd (zie hierboven).' }
    throw 'thuisplanner-gestopt'   # naar het opruimen, met uitkomst 0
  }

  $pakket = Join-Path $hier '..\tests\integratie'
  if (-not (Test-Path (Join-Path $pakket 'node_modules\pg'))) {
    Write-Host "`n== 0. Hulppakketten installeren (eenmalig)" -ForegroundColor Cyan
    Push-Location $pakket
    try { npm ci --no-audit --no-fund } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { Stop-Hier 'de hulppakketten zijn niet geinstalleerd. Er is niets online gedaan.' }
  }
  if (-not $ExportMap) { $ExportMap = Join-Path $env:USERPROFILE ('Thuisplanner-export\staging-' + (Get-Date -Format 'yyyyMMdd-HHmmss')) }

  Write-Host "`n== 1. Drie geheime waarden (plakken mag; je ziet ze niet)" -ForegroundColor Cyan
  $env:KG_REF = $Ref
  $env:KG_IN_MAP = $ExportMap
  $env:KG_IN_TOKEN = Read-Geheim '1/3 Tijdelijk Supabase-token (sbp_...)'
  $env:KG_IN_WW_STAGING = Read-Geheim '2/3 Databasewachtwoord van STAGING'
  $env:KG_IN_WW_BETA = Read-Geheim '3/3 Databasewachtwoord van de BETA'

  Write-Host "`n== 2. Alleen lezen: staging en de beta" -ForegroundColor Cyan
  node $programma vooraf
  if ($LASTEXITCODE -ne 0) { Stop-Hier 'de controle vooraf slaagde niet. Er is niets gewijzigd.' }
  if (-not $Uitvoeren) {
    Write-Host "`nPROEFSTAND: alleen gecontroleerd, er is niets gewijzigd. Uitvoeren: hetzelfde commando met -Uitvoeren." -ForegroundColor Green
    throw 'thuisplanner-gestopt'   # naar het opruimen, met uitkomst 0
  }

  Write-Host "`nVanaf nu voert niemand meer iets in op staging." -ForegroundColor Yellow
  $zin = "verhuis staging naar beta $Ref"
  $env:KG_BEVESTIGING = Read-Host "Typ precies '$zin' (iets anders stopt)"
  if ($env:KG_BEVESTIGING -cne $zin) { Stop-Hier 'geen bevestiging gegeven. Er is niets gewijzigd.' }
  Write-Host "`n== 3. Verhuizen en vergelijken (laat dit venster open)" -ForegroundColor Yellow
  node $programma uitvoeren
  if ($LASTEXITCODE -ne 0) { Stop-Hier 'niet alles is gelukt (zie hierboven). Er is geen tweede poging gedaan. Eerst overleggen.' }
  Write-Host "`nKlaar. Trek het token nu in (Supabase: Account -> Access Tokens)." -ForegroundColor Green
}
catch {
  if ("$_" -ne 'thuisplanner-gestopt') { Write-Host ('FOUT: ' + $_) -ForegroundColor Red; $script:uitkomst = 1 }
}
finally {
  foreach ($n in $namen) { Remove-Item "Env:$n" -ErrorAction SilentlyContinue }
  Write-Host "`nAlle ingevoerde waarden gewist uit dit proces." -ForegroundColor Green
}
exit $script:uitkomst
