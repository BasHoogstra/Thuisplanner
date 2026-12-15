# Thuisplanner: de beta in een keer inrichten: inloginstellingen (B6), geheimen, mail-hook, captcha en Vault (bundel III), en
# de controles die zonder de app kunnen (deel van bundel V). Verandert iets ONLINE: alleen na het akkoord van de
# producteigenaar. docs/thuisplanner-beta-omgeving-draaiboek.md, 4b. Het werk doet beta-inrichten.mjs.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\thuisplanner\supabase\staging\beta-inrichten.ps1 -Ref <beta-kenmerk>
#   Standaard is dit de PROEFSTAND: alleen lezen en tonen wat er zou veranderen.
#   -Uitvoeren        hetzelfde overzicht, en daarna (na een getypte bevestiging) schrijven en controleren
#   -NietLeeg         er staan al testaccounts in de beta (dan geen proefverhuizing)
#
# - Alleen het project van beta in thuisplanner/omgevingen.json; elk ander kenmerk wordt geweigerd, ook staging.
# - Elk geheim typ of plak je een keer, bij een verborgen vraag. Ze staan alleen tijdens dit script in de omgeving van dit
#   proces: niet op het scherm, niet in argumenten, niet in een bestand. Aan het eind worden ze gewist, ook bij een fout.
# - Eerst alleen lezen en tonen wat er verandert; pas na de getypte bevestiging wordt er geschreven.
# - K1_PEPPER bewaar je in je wachtwoordmanager (nodig voor verwijderen.ps1, later niet meer op te vragen). Je plakt hem een
#   keer terug als bewijs dat hij bewaard is, voordat er iets online verandert.
param([Parameter(Mandatory = $true)][string]$Ref, [switch]$Uitvoeren, [switch]$NietLeeg)
$ErrorActionPreference = 'Stop'
$hier = Split-Path -Parent $MyInvocation.MyCommand.Path
$programma = Join-Path $hier 'beta-inrichten.mjs'
$script:uitkomst = 0
$namen = @('KG_REF', 'KG_IN_TOKEN', 'PGPASSWORD', 'KG_IN_SITEKEY', 'KG_IN_TURNSTILE', 'KG_IN_LETTERMINT', 'KG_IN_WEBHOOK', 'KG_IN_PEPPER', 'KG_BEVESTIGING', 'KG_IN_NIET_LEEG')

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
# Naar het klembord, maar niet in de klembordgeschiedenis (Win+V) of de synchronisatie van Windows.
function Set-KlembordGeheim([string]$waarde) {
  Add-Type -AssemblyName System.Windows.Forms
  $d = New-Object System.Windows.Forms.DataObject
  $d.SetData([System.Windows.Forms.DataFormats]::UnicodeText, $waarde)
  foreach ($f in 'CanIncludeInClipboardHistory', 'CanUploadToCloudClipboard', 'ExcludeClipboardContentFromMonitorProcessing') {
    $d.SetData($f, (New-Object IO.MemoryStream(, [byte[]](0, 0, 0, 0))))
  }
  [System.Windows.Forms.Clipboard]::SetDataObject($d, $true)
}
function Clear-Klembord {
  Add-Type -AssemblyName System.Windows.Forms
  [System.Windows.Forms.Clipboard]::Clear()
}

try {
  foreach ($n in $namen) { Remove-Item "Env:$n" -ErrorAction SilentlyContinue }
  $pakket = Join-Path $hier '..\tests\integratie'
  if (-not ((Test-Path (Join-Path $pakket 'node_modules\pg')) -and (Test-Path (Join-Path $pakket 'node_modules\@supabase\supabase-js')))) {
    Write-Host "`n== 0. Hulppakketten installeren (eenmalig)" -ForegroundColor Cyan
    Push-Location $pakket
    try { npm ci --no-audit --no-fund } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { Stop-Hier 'de hulppakketten zijn niet geinstalleerd. Er is niets online gedaan.' }
  }

  Write-Host "`n== 1. Zes waarden (plakken mag; de geheime zie je niet)" -ForegroundColor Cyan
  $env:KG_REF = $Ref
  $env:KG_IN_TOKEN = Read-Geheim '1/6 Tijdelijk Supabase-token (sbp_...)'
  $env:PGPASSWORD = Read-Geheim '2/6 Databasewachtwoord van de beta'
  $env:KG_IN_SITEKEY = ([string](Read-Host '3/6 Turnstile-sitekey (openbaar, 0x4...)')).Trim()
  $env:KG_IN_TURNSTILE = Read-Geheim '4/6 Geheime Turnstile-sleutel (0x4...)'
  $env:KG_IN_LETTERMINT = Read-Geheim '5/6 Lettermint-token van de beta'
  $env:KG_IN_WEBHOOK = Read-Geheim '6/6 Webhookgeheim van de beta (whsec_...)'
  if ($NietLeeg) { $env:KG_IN_NIET_LEEG = '1' }

  Write-Host "`n== 2. Alleen lezen: de stand en wat er verandert" -ForegroundColor Cyan
  node $programma vooraf
  $code = $LASTEXITCODE
  if ($code -ne 0 -and $code -ne 10) { Stop-Hier 'de controle vooraf slaagde niet. Er is niets gewijzigd.' }
  if (-not $Uitvoeren) {
    Write-Host "`nPROEFSTAND: alleen gecontroleerd, er is niets gewijzigd. Uitvoeren: hetzelfde commando met -Uitvoeren." -ForegroundColor Green
    throw 'thuisplanner-gestopt'   # naar het opruimen, met uitkomst 0
  }

  if ($code -eq 10) {
    Write-Host "`n== 3. K1_PEPPER bewaren" -ForegroundColor Yellow
    $bytes = New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $env:KG_IN_PEPPER = [Convert]::ToBase64String($bytes)
    try {
      Set-KlembordGeheim $env:KG_IN_PEPPER
      Write-Host 'Er staat nu een nieuwe waarde op je klembord. Bewaar die in je wachtwoordmanager als: Thuisplanner beta K1_PEPPER'
      Write-Host '(staat die naam er al van een eerdere, afgebroken poging, overschrijf hem dan).'
      Read-Host 'Bewaard? Druk op Enter; daarna wis ik het klembord' | Out-Null
    } finally { Clear-Klembord }
    try { $terug = Read-Geheim 'Kopieer hem nu uit je wachtwoordmanager en plak hem hier' } finally { Clear-Klembord }
    if ($terug -cne $env:KG_IN_PEPPER) { Stop-Hier 'dit is niet dezelfde waarde; hij is dus niet goed bewaard. Er is niets gewijzigd.' }
    Write-Host 'Goed bewaard.' -ForegroundColor Green
  }

  $env:KG_BEVESTIGING = Read-Host "`nTyp precies 'inrichten beta $Ref' om dit uit te voeren (iets anders stopt)"
  if ($env:KG_BEVESTIGING -cne "inrichten beta $Ref") { Stop-Hier 'geen bevestiging gegeven. Er is niets gewijzigd.' }
  Write-Host "`n== 4. Uitvoeren en controleren (laat dit venster open)" -ForegroundColor Yellow
  node $programma uitvoeren
  if ($LASTEXITCODE -ne 0) { Stop-Hier 'niet alles is gelukt (zie hierboven). Er is geen tweede poging gedaan. Eerst overleggen.' }
  Write-Host "`nKlaar. Trek het token nu in (Supabase: Account -> Access Tokens)." -ForegroundColor Green
}
catch {
  if ("$_" -ne 'thuisplanner-gestopt') { Write-Host ('FOUT: ' + $_) -ForegroundColor Red; $script:uitkomst = 1 }
}
finally {
  foreach ($n in $namen) { Remove-Item "Env:$n" -ErrorAction SilentlyContinue }
  Remove-Variable bytes, terug -ErrorAction SilentlyContinue
  Write-Host "`nAlle ingevoerde waarden gewist uit dit proces." -ForegroundColor Green
}
exit $script:uitkomst
