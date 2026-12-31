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
# - Een verkeerde invoer kost je niet alles: na een mislukte controle voer je alleen die ene waarde opnieuw in, en ook het
#   bewaren van K1_PEPPER en de bevestiging kun je herhalen. Faalt het uitvoeren zelf, dan
#   wacht het script: na overleg gaat het met dezelfde waarden verder, en wat er al goed staat, blijft staan.
# - K1_PEPPER bewaar je in je wachtwoordmanager (nodig voor verwijderen.ps1, later niet meer op te vragen). Je plakt hem een
#   keer terug als bewijs dat hij bewaard is, voordat er iets online verandert. Klembord kwijt of verkeerd geplakt: kies K.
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
# Wat er nog in de invoer staat (een extra regel die met het plakken meekwam) mag de volgende vraag niet beantwoorden.
function Clear-Invoer {
  Start-Sleep -Milliseconds 150
  try { $Host.UI.RawUI.FlushInputBuffer() } catch { }   # geen echt venster (een test): dan valt er niets te wissen
}
function Read-Tekst([string]$vraag) {
  Clear-Invoer
  return ([string](Read-Host $vraag)).Trim()
}
function Read-Geheim([string]$vraag) {
  Clear-Invoer
  $s = Read-Host $vraag -AsSecureString
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b).Trim() }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}
# Klembordwerk op een eigen, korte thread van dit proces. Wie het klembord het laatst vulde of wiste, blijft de eigenaar, en
# een thread die op een vraag wacht, antwoordt niet: je wachtwoordmanager bleef dan secondenlang hangen bij het kopieren.
# Na het einde van deze thread is er geen eigenaar meer. De waarde blijft in het geheugen van dit proces.
function Invoke-Klembord([string]$werk, [string]$waarde) {
  $ruimte = [RunspaceFactory]::CreateRunspace()
  $ruimte.ApartmentState = 'STA'
  $ruimte.ThreadOptions = 'UseNewThread'
  $ps = [PowerShell]::Create()
  try {
    $ruimte.Open()
    $ps.Runspace = $ruimte
    [void]$ps.AddScript("`$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName System.Windows.Forms; " + $werk).AddArgument($waarde)
    [void]$ps.Invoke()
  } finally { $ps.Dispose(); $ruimte.Dispose() }
}
# Naar het klembord, maar niet in de klembordgeschiedenis (Win+V) of de synchronisatie van Windows.
function Set-KlembordGeheim([string]$waarde) {
  Invoke-Klembord @'
    $d = New-Object System.Windows.Forms.DataObject
    $d.SetData([System.Windows.Forms.DataFormats]::UnicodeText, $args[0])
    foreach ($f in 'CanIncludeInClipboardHistory', 'CanUploadToCloudClipboard', 'ExcludeClipboardContentFromMonitorProcessing') {
      $d.SetData($f, (New-Object IO.MemoryStream(, [byte[]](0, 0, 0, 0))))
    }
    [System.Windows.Forms.Clipboard]::SetDataObject($d, $true)
'@ $waarde
}
function Clear-Klembord {
  try { Invoke-Klembord '[System.Windows.Forms.Clipboard]::SetDataObject((New-Object System.Windows.Forms.DataObject), $true)' '' }
  catch { Write-Host 'LET OP: het klembord is niet gewist (in gebruik door een ander programma).' -ForegroundColor Yellow }
}
function Read-Waarde([int]$nummer) {
  switch ($nummer) {
    1 { $env:KG_IN_TOKEN = Read-Geheim '1/6 Tijdelijk Supabase-token (sbp_...)' }
    2 { $env:PGPASSWORD = Read-Geheim '2/6 Databasewachtwoord van de beta' }
    3 { $env:KG_IN_SITEKEY = Read-Tekst '3/6 Turnstile-sitekey (openbaar, 0x4...)' }
    4 { $env:KG_IN_TURNSTILE = Read-Geheim '4/6 Geheime Turnstile-sleutel (0x4...)' }
    5 { $env:KG_IN_LETTERMINT = Read-Geheim '5/6 Lettermint-token van de beta' }
    6 { $env:KG_IN_WEBHOOK = Read-Geheim '6/6 Webhookgeheim van de beta (whsec_...)' }
  }
}
# Na een fout: een waarde opnieuw, alleen opnieuw controleren, of stoppen. De andere waarden blijven in het geheugen.
function Read-Herstel([string]$melding, [string]$reden) {
  Write-Host "`n$melding" -ForegroundColor Yellow
  Write-Host '1 Supabase-token, 2 databasewachtwoord, 3 sitekey, 4 geheime Turnstile-sleutel, 5 Lettermint-token, 6 webhookgeheim'
  while ($true) {   # wacht zo lang als nodig: stoppen wist alle waarden, dus alleen met S
    $keuze = Read-Tekst 'Typ 1 t/m 6 = die waarde opnieuw invoeren, C = opnieuw controleren, S = stoppen'
    if ($keuze -eq 'S') { Stop-Hier $reden }
    if ($keuze -eq 'C') { return }
    if ($keuze -match '^[1-6]$') { Read-Waarde ([int]$keuze); Write-Host 'Nog een waarde? Typ het nummer. Anders: C.' }
  }
}
# K1_PEPPER laten bewaren en terugplakken. Ging het mis (klembord overschreven, verkeerd geplakt), dan kan dezelfde waarde
# nog eens naar het klembord, zonder de zes andere waarden opnieuw in te voeren. Alles blijft in het geheugen van dit proces.
function Confirm-Bewaard([string]$waarde) {
  foreach ($poging in 1..10) {
    try {
      try {
        Set-KlembordGeheim $waarde
        Write-Host "`nK1_PEPPER staat op je klembord. Bewaar hem in je wachtwoordmanager als: Thuisplanner beta K1_PEPPER"
        Write-Host '(staat die naam er al van een eerdere, afgebroken poging, overschrijf hem dan).'
      } catch { Write-Host 'Het klembord is nu niet te gebruiken. Kies K om het nog eens te proberen.' -ForegroundColor Yellow }
      $keuze = Read-Tekst 'B = bewaard, K = zet dezelfde waarde opnieuw op het klembord, S = stoppen'
    } finally { Clear-Klembord }
    if ($keuze -eq 'S') { Stop-Hier 'gestopt op jouw verzoek. Er is niets gewijzigd.' }
    if ($keuze -ne 'B') { continue }
    try { $terug = Read-Geheim 'Kopieer hem nu uit je wachtwoordmanager en plak hem hier' } finally { Clear-Klembord }
    if ($terug -ceq $waarde) { return }
    Write-Host "Dit is niet dezelfde waarde: je plakte $($terug.Length) tekens, het moeten er $($waarde.Length) zijn. Er is niets gewijzigd." -ForegroundColor Yellow
    Write-Host 'Dezelfde waarde komt nu opnieuw op je klembord. Vervang wat je bewaarde en probeer het nog eens.' -ForegroundColor Yellow
  }
  Stop-Hier 'K1_PEPPER is na tien keer niet goed bewaard. Er is niets gewijzigd.'
}
# Een eerder bewaarde K1_PEPPER die nog niet online staat, mag opnieuw gebruikt worden; terugplakken is meteen het bewijs.
function Read-Pepper {
  foreach ($poging in 1..10) {
    $keuze = Read-Tekst 'Heb je K1_PEPPER al bewaard bij een eerdere poging? J = ja, die gebruiken, N = nee, een nieuwe maken, S = stoppen'
    if ($keuze -eq 'S') { break }
    if ($keuze -eq 'N') { return '' }
    if ($keuze -ne 'J') { continue }
    try { $terug = Read-Geheim 'Kopieer K1_PEPPER uit je wachtwoordmanager en plak hem hier' } finally { Clear-Klembord }
    if ($terug -cmatch '^[A-Za-z0-9+/]{43}=$') { return $terug }
    Write-Host "Dit is geen K1_PEPPER: je plakte $($terug.Length) tekens, het moeten er 44 zijn. Er is niets gewijzigd." -ForegroundColor Yellow
  }
  Stop-Hier 'gestopt bij K1_PEPPER. Er is in deze stap niets gewijzigd.'
}
# De getypte bevestiging. Een typefout mag over; zonder precies deze tekst wordt er niets uitgevoerd.
function Confirm-Uitvoeren([string]$tekst) {
  foreach ($poging in 1..5) {
    $env:KG_BEVESTIGING = Read-Tekst "`nTyp precies '$tekst' om dit uit te voeren, of S om te stoppen"
    if ($env:KG_BEVESTIGING -ceq $tekst) { return }
    if ($env:KG_BEVESTIGING -eq 'S') { break }
    Write-Host 'Dat is niet precies deze tekst. Er is niets gewijzigd.' -ForegroundColor Yellow
  }
  Stop-Hier 'geen bevestiging gegeven. Er is niets gewijzigd.'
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
  foreach ($nummer in 1..6) { Read-Waarde $nummer }
  if ($NietLeeg) { $env:KG_IN_NIET_LEEG = '1' }

  $pepper = ''
  while ($true) {
    Write-Host "`n== 2. Controle vooraf: rechten, de stand en wat er verandert" -ForegroundColor Cyan
    Remove-Item Env:KG_IN_PEPPER -ErrorAction SilentlyContinue
    node $programma vooraf
    $code = $LASTEXITCODE
    if ($code -ne 0 -and $code -ne 10) {
      Read-Herstel 'De controle vooraf slaagde niet. De controle zelf wijzigt niets; je andere waarden blijven staan.' 'gestopt na de controle vooraf.'
      continue
    }
    if (-not $Uitvoeren) {
      Write-Host "`nPROEFSTAND: alleen gecontroleerd, er is niets gewijzigd. Uitvoeren: hetzelfde commando met -Uitvoeren." -ForegroundColor Green
      throw 'thuisplanner-gestopt'   # naar het opruimen, met uitkomst 0
    }

    # 10 = K1_PEPPER staat nog niet online. Staat hij er wel, dan blijft hij staan en gaat er geen waarde mee.
    if ($code -eq 10) {
      if (-not $pepper) {
        Write-Host "`n== 3. K1_PEPPER bewaren" -ForegroundColor Yellow
        $pepper = Read-Pepper
        if (-not $pepper) {
          $bytes = New-Object byte[] 32
          [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
          $pepper = [Convert]::ToBase64String($bytes)
          Confirm-Bewaard $pepper
        }
        Write-Host 'Goed bewaard.' -ForegroundColor Green
      }
      $env:KG_IN_PEPPER = $pepper
    }

    Confirm-Uitvoeren "inrichten beta $Ref"
    Write-Host "`n== 4. Uitvoeren en controleren (laat dit venster open)" -ForegroundColor Yellow
    node $programma uitvoeren
    if ($LASTEXITCODE -eq 0) { break }
    Read-Herstel 'Niet alles is gelukt (zie hierboven). LAAT DIT VENSTER OPEN en overleg eerst: je waarden blijven staan, en C gaat straks verder.' 'gestopt nadat het uitvoeren niet lukte (zie hierboven wat wel en niet is gedaan).'
  }
  Write-Host "`nKlaar. Trek het token nu in (Supabase: Account -> Access Tokens)." -ForegroundColor Green
}
catch {
  if ("$_" -ne 'thuisplanner-gestopt') { Write-Host ('FOUT: ' + $_) -ForegroundColor Red; $script:uitkomst = 1 }
}
finally {
  foreach ($n in $namen) { Remove-Item "Env:$n" -ErrorAction SilentlyContinue }
  Remove-Variable bytes, pepper -ErrorAction SilentlyContinue
  Write-Host "`nAlle ingevoerde waarden gewist uit dit proces." -ForegroundColor Green
}
exit $script:uitkomst
