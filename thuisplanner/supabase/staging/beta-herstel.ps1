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

function Stop-Hier([string]$reden) {
  Write-Host "GESTOPT: $reden" -ForegroundColor Red
  $script:uitkomst = 1
  throw 'thuisplanner-gestopt'
}
function Get-Plaktekst {
  $ruimte = [RunspaceFactory]::CreateRunspace()
  $ruimte.ApartmentState = 'STA'
  $ps = [PowerShell]::Create()
  try {
    $ruimte.Open()
    $ps.Runspace = $ruimte
    [void]$ps.AddScript('Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Clipboard]::GetText()')
    return [string]($ps.Invoke() -join '')
  } catch { return '' } finally { $ps.Dispose(); $ruimte.Dispose() }
}
# Een eigen invoerregel: toets voor toets, zodat Ctrl+C (vaak bedoeld als kopieren) het script niet afbreekt.
function Read-Regel([string]$vraag, [switch]$Geheim) {
  Start-Sleep -Milliseconds 150
  while ([Console]::KeyAvailable) { [void][Console]::ReadKey($true) }   # wat nog van een vorige keer plakken overbleef
  Write-Host "${vraag}: " -NoNewline
  $regel = New-Object Text.StringBuilder
  while ($true) {
    $toets = [Console]::ReadKey($true)
    $extra = ''
    if ($toets.Key -eq 'Enter' -or $toets.KeyChar -eq [char]13 -or $toets.KeyChar -eq [char]10) { break }
    if ($toets.KeyChar -eq [char]3) {
      Write-Host "`n(Ctrl+C stopt dit script niet. Kopieren: selecteer met de muis en klik rechts. Stoppen: typ STOP.)" -ForegroundColor Yellow
      [void]$regel.Clear()
      Write-Host "${vraag}: " -NoNewline
      continue
    }
    if ($toets.Key -eq 'Backspace' -or $toets.KeyChar -eq [char]8) {
      if ($regel.Length) { [void]$regel.Remove($regel.Length - 1, 1); Write-Host "`b `b" -NoNewline }
      continue
    }
    if ($toets.KeyChar -eq [char]22) { $extra = ((Get-Plaktekst) -split "[`r`n]")[0] }
    elseif (-not [char]::IsControl($toets.KeyChar)) { $extra = [string]$toets.KeyChar }
    if ($extra) {
      [void]$regel.Append($extra)
      if ($Geheim) { Write-Host ('*' * $extra.Length) -NoNewline } else { Write-Host $extra -NoNewline }
    }
  }
  Write-Host ''
  return $regel.ToString().Trim()
}
function Read-Waarde([int]$nummer) {
  if ($nummer -eq 1) { $env:KG_IN_TOKEN = Read-Regel '1/2 Tijdelijk Supabase-token (sbp_...)' -Geheim }
  else { $env:PGPASSWORD = Read-Regel '2/2 Databasewachtwoord van de beta' -Geheim }
}
# Wacht net zo lang tot je kiest; een ander antwoord telt niet.
function Read-Herstel {
  Write-Host "`nNiet gelukt; zie hierboven. Je waarden blijven staan. Overleg eerst en laat dit venster open." -ForegroundColor Yellow
  while ($true) {
    $keuze = Read-Regel 'C = opnieuw controleren en verder, 1 = token opnieuw, 2 = databasewachtwoord opnieuw, STOP = stoppen'
    if ($keuze -eq 'C') { return }
    if ($keuze -eq 'STOP') { Stop-Hier 'op jouw verzoek.' }
    if ($keuze -match '^[12]$') { Read-Waarde ([int]$keuze) }
  }
}

try {
  foreach ($n in $namen) { Remove-Item "Env:$n" -ErrorAction SilentlyContinue }
  $pakket = Join-Path $hier '..\tests\integratie'
  if (-not ((Test-Path (Join-Path $pakket 'node_modules\pg')) -and (Test-Path (Join-Path $pakket 'node_modules\@supabase\supabase-js')))) {
    Stop-Hier 'de hulppakketten ontbreken in thuisplanner\supabase\tests\integratie. Er is niets online gedaan.'
  }
  [Console]::TreatControlCAsInput = $true

  Write-Host "`n== 1. Twee geheimen (plakken mag; je ziet alleen sterretjes)" -ForegroundColor Cyan
  $env:KG_REF = $Ref
  Read-Waarde 1
  Read-Waarde 2

  $zin = "herstel beta $Ref"
  while ($true) {
    Write-Host "`n== 2. Controle vooraf (er verandert niets)" -ForegroundColor Cyan
    Remove-Item Env:KG_BEVESTIGING -ErrorAction SilentlyContinue
    node $programma vooraf
    if ($LASTEXITCODE -ne 0) { Read-Herstel; continue }

    do {
      Write-Host "`nOm op te ruimen en te testen, typ precies: $zin"
      $antwoord = Read-Regel 'Bevestiging (of STOP)'
      if ($antwoord -eq 'STOP') { Stop-Hier 'geen bevestiging gegeven. Er is niets gewijzigd.' }
      if ($antwoord -cne $zin) { Write-Host "Dat is niet precies deze tekst: $($antwoord.Length) tekens, het moeten er $($zin.Length) zijn. Er is niets gewijzigd." -ForegroundColor Yellow }
    } until ($antwoord -ceq $zin)
    $env:KG_BEVESTIGING = $antwoord
    Write-Host "`n== 3. Opruimen en testen (laat dit venster open)" -ForegroundColor Yellow
    node $programma uitvoeren
    if ($LASTEXITCODE -eq 0) { break }
    Read-Herstel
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
