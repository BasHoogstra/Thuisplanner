# Thuisplanner: de beta na het testen afronden (sessie 2): back-up, testaccounts verwijderen, bewijzen dat de beta leeg is en dat
# de verhuizing erop kan. Verandert iets ONLINE: alleen na het akkoord van de producteigenaar. Draaiboek 4c.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\thuisplanner\supabase\staging\beta-afronden.ps1 -Ref <beta-kenmerk>
#   Standaard is dit de PROEFSTAND: alleen lezen en tonen wat er zou verdwijnen.
#   -Uitvoeren        hetzelfde overzicht, en daarna (na een getypte bevestiging) back-up, verwijderen en controleren
#   -ExportMap <map>  een andere, nieuwe map voor de back-up (standaard in je gebruikersmap, onder Thuisplanner-export)
#
# - Alleen het project van beta in omgevingen.json. Staat er iets in dat niet bij je testadressen hoort, dan verdwijnt er niets.
# - Geheimen typ of plak je bij een verborgen vraag. Ze staan alleen tijdens dit script in de omgeving van dit proces en worden
#   aan het eind gewist, ook bij een fout.
param([Parameter(Mandatory = $true)][string]$Ref, [switch]$Uitvoeren, [string]$ExportMap)
$ErrorActionPreference = 'Stop'
$hier = Split-Path -Parent $MyInvocation.MyCommand.Path
$programma = Join-Path $hier 'beta-afronden.mjs'
$script:uitkomst = 0
$namen = @('KG_REF', 'KG_IN_TOKEN', 'PGPASSWORD', 'KG_IN_PEPPER', 'KG_IN_ADRESSEN', 'KG_IN_MAP', 'KG_BEVESTIGING')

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
  $pakket = Join-Path $hier '..\tests\integratie'
  if (-not (Test-Path (Join-Path $pakket 'node_modules\pg'))) {
    Write-Host "`n== 0. Hulppakketten installeren (eenmalig)" -ForegroundColor Cyan
    Push-Location $pakket
    try { npm ci --no-audit --no-fund } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { Stop-Hier 'de hulppakketten zijn niet geinstalleerd. Er is niets online gedaan.' }
  }
  if (-not $ExportMap) { $ExportMap = Join-Path $env:USERPROFILE ('Thuisplanner-export\beta-' + (Get-Date -Format 'yyyyMMdd-HHmmss')) }

  Write-Host "`n== 1. Vier waarden (plakken mag; de geheime zie je niet)" -ForegroundColor Cyan
  $env:KG_REF = $Ref
  $env:KG_IN_MAP = $ExportMap
  $env:KG_IN_TOKEN = Read-Geheim '1/4 Tijdelijk Supabase-token (sbp_...)'
  $env:PGPASSWORD = Read-Geheim '2/4 Databasewachtwoord van de beta'
  $env:KG_IN_PEPPER = Read-Geheim '3/4 Thuisplanner beta K1_PEPPER (uit je wachtwoordmanager)'
  $env:KG_IN_ADRESSEN = [string](Read-Host '4/4 Alle testadressen, met een komma ertussen')

  Write-Host "`n== 2. Alleen lezen: wat staat er in de beta" -ForegroundColor Cyan
  node $programma vooraf
  if ($LASTEXITCODE -ne 0) { Stop-Hier 'de controle vooraf slaagde niet. Er is niets gewijzigd.' }
  if (-not $Uitvoeren) {
    Write-Host "`nPROEFSTAND: alleen gecontroleerd, er is niets gewijzigd. Uitvoeren: hetzelfde commando met -Uitvoeren." -ForegroundColor Green
    throw 'thuisplanner-gestopt'   # naar het opruimen, met uitkomst 0
  }

  $zin = "verwijder testaccounts beta $Ref"
  $env:KG_BEVESTIGING = Read-Host "`nTyp precies '$zin' (iets anders stopt)"
  if ($env:KG_BEVESTIGING -cne $zin) { Stop-Hier 'geen bevestiging gegeven. Er is niets gewijzigd.' }
  Write-Host "`n== 3. Uitvoeren en controleren (laat dit venster open)" -ForegroundColor Yellow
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
