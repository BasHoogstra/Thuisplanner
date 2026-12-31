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
#   aan het eind gewist.
# - Een fout, een verkeerd antwoord of Ctrl+C sluit het script niet: je waarden blijven staan en met C ga je verder. Typ STOP om
#   te stoppen.
param([Parameter(Mandatory = $true)][string]$Ref, [switch]$Uitvoeren, [string]$ExportMap)
$ErrorActionPreference = 'Stop'
$hier = Split-Path -Parent $MyInvocation.MyCommand.Path
$programma = Join-Path $hier 'beta-afronden.mjs'
$script:uitkomst = 0
$namen = @('KG_REF', 'KG_IN_TOKEN', 'PGPASSWORD', 'KG_IN_PEPPER', 'KG_IN_ADRESSEN', 'KG_IN_MAP', 'KG_BEVESTIGING')

. (Join-Path $hier 'beta-vragen.ps1')
$vragen = @(
  @{ naam = 'KG_IN_TOKEN'; vraag = 'Tijdelijk Supabase-token (sbp_...)'; kort = 'token' },
  @{ naam = 'PGPASSWORD'; vraag = 'Databasewachtwoord van de beta'; kort = 'databasewachtwoord' },
  @{ naam = 'KG_IN_PEPPER'; vraag = 'Thuisplanner beta K1_PEPPER (uit je wachtwoordmanager)'; kort = 'K1_PEPPER' },
  @{ naam = 'KG_IN_ADRESSEN'; vraag = 'Alle testadressen, met een komma ertussen'; kort = 'testadressen'; open = $true }
)

try {
  foreach ($n in $namen) { Remove-Item "Env:$n" -ErrorAction SilentlyContinue }
  $pakket = Join-Path $hier '..\tests\integratie'
  if (-not (Test-Path (Join-Path $pakket 'node_modules\pg'))) {
    Write-Host "`n== 0. Hulppakketten installeren (eenmalig)" -ForegroundColor Cyan
    Push-Location $pakket
    try { npm ci --no-audit --no-fund } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { Stop-Hier 'de hulppakketten zijn niet geinstalleerd. Er is niets online gedaan.' }
  }
  if (-not $ExportMap) { $ExportMap = New-Exportmap 'beta' }
  [Console]::TreatControlCAsInput = $true

  Write-Host "`n== 1. Vier waarden (plakken mag; van de geheime zie je alleen sterretjes)" -ForegroundColor Cyan
  $env:KG_REF = $Ref
  foreach ($nr in 1..$vragen.Count) { Read-Waarde $vragen $nr }

  while ($true) {
    Write-Host "`n== 2. Alleen lezen: wat staat er in de beta" -ForegroundColor Cyan
    $env:KG_IN_MAP = $ExportMap
    Remove-Item Env:KG_BEVESTIGING -ErrorAction SilentlyContinue
    node $programma vooraf
    if ($LASTEXITCODE -ne 0) { Read-Herstel $vragen; continue }
    if (-not $Uitvoeren) {
      Write-Host "`nPROEFSTAND: alleen gecontroleerd, er is niets gewijzigd. Uitvoeren: hetzelfde commando met -Uitvoeren." -ForegroundColor Green
      throw 'thuisplanner-gestopt'   # naar het opruimen, met uitkomst 0
    }

    $env:KG_BEVESTIGING = Read-Bevestiging "verwijder testaccounts beta $Ref" 'Om te verwijderen'
    Write-Host "`n== 3. Uitvoeren en controleren (laat dit venster open)" -ForegroundColor Yellow
    node $programma uitvoeren
    if ($LASTEXITCODE -eq 0) { break }
    Read-Herstel $vragen
    # De back-up van deze poging blijft staan; een volgende poging maakt zo nodig een eigen back-up.
    if (Test-Gevuld $ExportMap) { $ExportMap = New-Exportmap 'beta' }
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
