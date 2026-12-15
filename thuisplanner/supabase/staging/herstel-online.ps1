# Thuisplanner: een export terugzetten in het (lege) bètaproject, of alleen vergelijken (F-2; export.mjs, herstel-online).
# Alleen het project van de omgeving beta uit thuisplanner/omgevingen.json; elk ander kenmerk wordt geweigerd.
#
#   terugzetten:  powershell -NoProfile -ExecutionPolicy Bypass -File .\thuisplanner\supabase\staging\herstel-online.ps1 -Ref <bèta-kenmerk> -ExportMap <map>
#   met bestanden: ... -MetBestanden   (vraagt ook de service-rolsleutel; alleen als de export bestanden bevat)
#   proef:         ... -Proef          (bundel V: een proefexport schrijven en vergelijken in een transactie die altijd
#                                      wordt teruggedraaid; er blijft niets staan. Bevestiging: 'proef beta <kenmerk>')
#   alleen lezend: ... -Vergelijk      (vergelijkt het bètaproject met de export; schrijft niets)
#
# - De session-pooler-URI plak je met [YOUR-PASSWORD] of [YOUR-DATABASE-PASSWORD] erin: daar staat geen geheim in.
# - Het wachtwoord (en de service-rolsleutel) typ je bij een verborgen prompt. Ze staan alleen tijdens dit script in
#   PGPASSWORD en OPSLAG_SLEUTEL van dit proces, nooit in argumenten, bestanden of logs, en worden aan het eind gewist.
# - export.mjs controleert vóór er iets geschreven wordt: het kenmerk (alleen bèta, nooit staging of Huisplan), TLS met
#   supabase-root-ca.crt, dezelfde migraties, een leeg doel, en de getypte bevestiging 'herstel beta <kenmerk>'.
# - Bij een fout stopt het script meteen. Het voert nooit zelf een tweede poging uit.
param([Parameter(Mandatory = $true)][string]$Ref, [Parameter(Mandatory = $true)][string]$ExportMap, [switch]$Vergelijk, [switch]$Proef, [switch]$MetBestanden)
$ErrorActionPreference = 'Stop'
$hier = Split-Path -Parent $MyInvocation.MyCommand.Path
$export = Join-Path $hier 'export.mjs'

function Stop-Hier([string]$reden) {
  Write-Host "GESTOPT: $reden" -ForegroundColor Red
  $script:uitkomst = 1
  throw 'thuisplanner-gestopt'
}
function Lees-Geheim([string]$vraag) {
  $s = Read-Host $vraag -AsSecureString
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}
$script:uitkomst = 0

try {
  if ($Proef -and ($Vergelijk -or $MetBestanden)) { Stop-Hier '-Proef gaat niet samen met -Vergelijk of -MetBestanden.' }
  Write-Host "`n== 0. De export zelf (controlesommen en tellingen, zonder verbinding)" -ForegroundColor Cyan
  node $export controleer $ExportMap
  if ($LASTEXITCODE -ne 0) { Stop-Hier 'de export is niet in orde. Er is niets uitgevoerd.' }
  # Een export met bestanden gaat alleen in zijn geheel: zonder -MetBestanden stopt het hier, vóór het wachtwoord.
  # Zonder lijst 'bestanden' in het manifest: 0 (@($null).Count is in PowerShell 1, review Codex #120).
  $manifest = Get-Content -Raw -Encoding UTF8 (Join-Path $ExportMap 'manifest.json') | ConvertFrom-Json
  $aantalBestanden = if ($null -eq $manifest.bestanden) { 0 } else { @($manifest.bestanden).Count }
  if ($aantalBestanden -gt 0 -and -not $MetBestanden -and -not $Vergelijk) { Stop-Hier "de export bevat $aantalBestanden bestand(en): gebruik -MetBestanden. Er is niets uitgevoerd." }

  $uri = Read-Host 'Plak de Session pooler-URI van het betaproject (met [YOUR-PASSWORD] of [YOUR-DATABASE-PASSWORD] erin)'
  $env:DB_URL = $uri.Trim().Replace(':[YOUR-PASSWORD]@', '@').Replace(':[YOUR-DATABASE-PASSWORD]@', '@')
  $env:PGPASSWORD = Lees-Geheim 'Databasewachtwoord (wordt niet getoond)'
  $env:KG_REF = $Ref
  if ($MetBestanden) {
    $env:OPSLAG_URL = "https://$Ref.supabase.co"
    $env:OPSLAG_SLEUTEL = Lees-Geheim 'Service-rolsleutel van het betaproject (wordt niet getoond)'
  }

  if ($Vergelijk) {
    Write-Host "`n== 1. Alleen lezend: het betaproject vergelijken met de export" -ForegroundColor Cyan
    node $export vergelijk-online $ExportMap
    if ($LASTEXITCODE -ne 0) { Stop-Hier 'het betaproject is niet gelijk aan de export (of de controle weigerde).' }
    if ($MetBestanden) {
      node $export vergelijk-bestanden-online $ExportMap
      if ($LASTEXITCODE -ne 0) { Stop-Hier 'de bestanden zijn niet gelijk aan de export.' }
    }
    return
  }

  if ($Proef) {
    Write-Host "`n== 1. Proef: controles, bevestiging, schrijven, vergelijken en terugdraaien (een transactie)" -ForegroundColor Cyan
    node $export proef-online $ExportMap
    if ($LASTEXITCODE -ne 0) { Stop-Hier 'de proef slaagde niet of is geweigerd (zie hierboven).' }
    return
  }

  Write-Host "`n== 1. Controles, bevestiging en terugzetten van de rijen (een transactie)" -ForegroundColor Yellow
  node $export herstel-online $ExportMap
  if ($LASTEXITCODE -ne 0) { Stop-Hier 'het terugzetten slaagde niet of is geweigerd (zie hierboven).' }
  if ($MetBestanden) {
    Write-Host "`n== 2. De bestanden terugzetten en op inhoud vergelijken" -ForegroundColor Yellow
    node $export herstel-bestanden-online $ExportMap
    if ($LASTEXITCODE -ne 0) { Stop-Hier 'het terugzetten van de bestanden slaagde niet of is geweigerd.' }
    node $export vergelijk-bestanden-online $ExportMap
    if ($LASTEXITCODE -ne 0) { Stop-Hier 'de bestanden zijn niet gelijk aan de export.' }
  }
  Write-Host "`nTeruggezet en gelijk aan de export." -ForegroundColor Green
}
catch {
  if ("$_" -ne 'thuisplanner-gestopt') { Write-Host ('FOUT: ' + $_) -ForegroundColor Red; $script:uitkomst = 1 }
}
finally {
  Remove-Item Env:PGPASSWORD, Env:DB_URL, Env:KG_REF, Env:OPSLAG_URL, Env:OPSLAG_SLEUTEL -ErrorAction SilentlyContinue
  Write-Host "`nWachtwoord, sleutel en verbinding gewist uit dit proces." -ForegroundColor Green
}
exit $script:uitkomst
