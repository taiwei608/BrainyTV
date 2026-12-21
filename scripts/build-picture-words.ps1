$ErrorActionPreference = 'Stop'
$voice = New-Object -ComObject SAPI.SpVoice
$token = New-Object -ComObject SAPI.SpObjectToken
$token.SetId('HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Speech\Voices\Tokens\TTS_MS_ZH-TW_HANHAN_11.0')
$voice.Voice = $token
$voice.Rate = -2
$words = [regex]::Matches((Get-Content picture-words.js -Encoding UTF8 -Raw), "\['[ㄅ-ㄩ]','([^']+)'")
if ($words.Count -ne 37) {throw 'Expected 37 words'}
for ($i=0;$i -lt $words.Count;$i++) {
  $stream = New-Object -ComObject SAPI.SpFileStream
  $stream.Format.Type = 18
  $stream.Open((Join-Path $PWD "assets/audio/pokemon/$($i+1).wav"),3,$false)
  $voice.AudioOutputStream = $stream
  $word = $words[$i].Groups[1].Value
  [void] $voice.Speak($word,0)
  $stream.Close()
}
