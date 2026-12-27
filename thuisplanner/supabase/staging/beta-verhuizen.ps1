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
#   aan het eind gewist. De export bevat persoonsgegevens en blijft alleen op deze computer.
# - Een fout, een verkeerd antwoord of Ctrl+C sluit het script niet: je waarden blijven staan en met C ga je verder, met dezelfde
#   export. Is staging sinds die export gewijzigd en is de beta nog leeg, dan komt er vanzelf een verse. Typ STOP om te stoppen.
param([Parameter(Mandatory = $true)][string]$Ref, [switch]$Uitvoeren, [string]$ExportMap, [switch]$VerwijderExport)
$ErrorActionPreference = 'Stop'
$hier = Split-Path -Parent $MyInvocation.MyCommand.Path
$programma = Join-Path $hier 'beta-verhuizen.mjs'
$script:uitkomst = 0
$oud = @()
$namen = @('KG_REF', 'KG_IN_TOKEN', 'KG_IN_WW_STAGING', 'KG_IN_WW_BETA', 'KG_IN_MAP', 'KG_BEVESTIGING')

. (Join-Path $hier 'beta-vragen.ps1')
$vragen = @(
  @{ naam = 'KG_IN_TOKEN'; vraag = 'Tijdelijk Supabase-token (sbp_...)'; kort = 'token' },
  @{ naam = 'KG_IN_WW_STAGING'; vraag = 'Databasewachtwoord van STAGING'; kort = 'wachtwoord STAGING' },
  @{ naam = 'KG_IN_WW_BETA'; vraag = 'Databasewachtwoord van de BETA'; kort = 'wachtwoord BETA' }
)

try {
  foreach ($n in $namen) { Remove-Item "Env:$n" -ErrorAction SilentlyContinue }
  if ($VerwijderExport) {
    if ($Uitvoeren -or -not $ExportMap) { Stop-Hier '-VerwijderExport gaat alleen samen met -ExportMap. Er is niets verwijderd.' }
    $env:KG_IN_MAP = $ExportMap
    $zin = 'verwijder export ' + (Split-Path -Leaf $ExportMap)
    [Console]::TreatControlCAsInput = $true
    $env:KG_BEVESTIGING = Read-Bevestiging $zin 'Staat de versleutelde kopie veilig? Om de export te verwijderen'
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
  if (-not $ExportMap) { $ExportMap = New-Exportmap 'staging' }
  [Console]::TreatControlCAsInput = $true

  Write-Host "`n== 1. Drie geheime waarden (plakken mag; je ziet alleen sterretjes)" -ForegroundColor Cyan
  $env:KG_REF = $Ref
  foreach ($nr in 1..$vragen.Count) { Read-Waarde $vragen $nr }

  while ($true) {
    Write-Host "`n== 2. Alleen lezen: staging en de beta" -ForegroundColor Cyan
    $env:KG_IN_MAP = $ExportMap
    Remove-Item Env:KG_BEVESTIGING -ErrorAction SilentlyContinue
    node $programma vooraf
    $code = $LASTEXITCODE
    if ($code -eq 0) {
      if (-not $Uitvoeren) {
        Write-Host "`nPROEFSTAND: alleen gecontroleerd, er is niets gewijzigd. Uitvoeren: hetzelfde commando met -Uitvoeren." -ForegroundColor Green
        throw 'thuisplanner-gestopt'   # naar het opruimen, met uitkomst 0
      }
      Write-Host "`nVanaf nu voert niemand meer iets in op staging." -ForegroundColor Yellow
      $env:KG_BEVESTIGING = Read-Bevestiging "verhuis staging naar beta $Ref" 'Om te verhuizen'
      Write-Host "`n== 3. Verhuizen en vergelijken (laat dit venster open)" -ForegroundColor Yellow
      node $programma uitvoeren
      $code = $LASTEXITCODE
      if ($code -eq 0) { break }
    }
    # 3 = de beta is nog leeg en de export is niet meer actueel: een verse export, zonder vraag.
    if ($code -ne 3) { Read-Herstel $vragen }
    $half = (Test-Gevuld $ExportMap) -and -not (Test-Path (Join-Path $ExportMap 'manifest.json'))
    if ($Uitvoeren -and ($code -eq 3 -or $half)) {
      $oud += $ExportMap
      $ExportMap = New-Exportmap 'staging'
      Write-Host "Er komt een verse export in $ExportMap" -ForegroundColor Yellow
    } elseif ($code -eq 3) { Stop-Hier 'deze export is niet meer actueel. Begin opnieuw zonder -ExportMap. Er is niets gewijzigd.' }
  }
  Write-Host "`nKlaar. Trek het token nu in (Supabase: Account -> Access Tokens)." -ForegroundColor Green
}
catch {
  if ("$_" -ne 'thuisplanner-gestopt') { Write-Host ('FOUT: ' + $_) -ForegroundColor Red; $script:uitkomst = 1 }
}
finally {
  foreach ($n in $namen) { Remove-Item "Env:$n" -ErrorAction SilentlyContinue }
  try { [Console]::TreatControlCAsInput = $false } catch { }
  foreach ($o in $oud) { Write-Host "`nLET OP: in $o staat nog een oudere export met persoonsgegevens. Verwijder die map zelf." -ForegroundColor Yellow }
  Write-Host "`nAlle ingevoerde waarden gewist uit dit proces." -ForegroundColor Green
}
exit $script:uitkomst
