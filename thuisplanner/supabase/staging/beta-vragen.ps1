# Thuisplanner: de vragen van beta-herstel.ps1, beta-afronden.ps1 en beta-verhuizen.ps1. Wordt door die scripts geladen; niet los
# starten. Waarden staan alleen in de omgeving van het proces; het script dat dit laadt, wist ze aan het eind.
# Een fout, een verkeerd antwoord of Ctrl+C sluit een script niet. Stoppen doe je door STOP te typen.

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
# $vragen: een lijst van @{ naam = omgevingsvariabele; vraag = tekst; kort = korte naam; open = $true als het geen geheim is }
function Read-Waarde($vragen, [int]$nummer) {
  $v = $vragen[$nummer - 1]
  $waarde = Read-Regel "$nummer/$($vragen.Count) $($v.vraag)" -Geheim:(-not $v.open)
  Set-Item "Env:$($v.naam)" $waarde
}
# Wacht net zo lang tot je kiest; een ander antwoord telt niet.
function Read-Herstel($vragen) {
  Write-Host "`nNiet gelukt; zie hierboven. Je waarden blijven staan. Overleg eerst en laat dit venster open." -ForegroundColor Yellow
  $nummers = (1..$vragen.Count | ForEach-Object { "$_ = $($vragen[$_ - 1].kort) opnieuw" }) -join ', '
  while ($true) {
    $keuze = Read-Regel "C = opnieuw controleren en verder, $nummers, STOP = stoppen"
    if ($keuze -eq 'C') { return }
    if ($keuze -eq 'STOP') { Stop-Hier 'op jouw verzoek.' }
    if ($keuze -match '^[1-9]$' -and [int]$keuze -le $vragen.Count) { Read-Waarde $vragen ([int]$keuze) }
  }
}
# Geeft pas antwoord als de tekst precies klopt.
function Read-Bevestiging([string]$zin, [string]$waarvoor) {
  while ($true) {
    Write-Host "`n$waarvoor, typ precies: $zin"
    $antwoord = Read-Regel 'Bevestiging (of STOP)'
    if ($antwoord -eq 'STOP') { Stop-Hier 'geen bevestiging gegeven. Er is bij deze poging niets gewijzigd.' }
    if ($antwoord -ceq $zin) { return $antwoord }
    Write-Host "Dat is niet precies deze tekst: $($antwoord.Length) tekens, het moeten er $($zin.Length) zijn. Er is niets gewijzigd." -ForegroundColor Yellow
  }
}
function New-Exportmap([string]$soort) { return Join-Path $env:USERPROFILE ("Thuisplanner-export\$soort-" + (Get-Date -Format 'yyyyMMdd-HHmmss')) }
function Test-Gevuld([string]$map) { return (Test-Path $map) -and [bool](Get-ChildItem $map -Force | Select-Object -First 1) }
