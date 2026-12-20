param([switch]$ConfirmSend)
$ErrorActionPreference = 'Stop'
if (!$ConfirmSend) { throw 'Use -ConfirmSend para autorizar dos mensajes reales de prueba.' }
$identity = 'http://localhost:3001/api/v1'
$clinical = 'http://localhost:3000/api/v1'
$sessions = @()
function Invoke-MaterniaPost($Url, $Body, $Session) {
  Invoke-RestMethod -Uri $Url -Method Post -ContentType 'application/json' -Body ($Body | ConvertTo-Json -Depth 8) -WebSession $Session
}
function New-MaterniaSession($Email) {
  $null = Invoke-RestMethod -Uri "$identity/login" -Method Post -ContentType 'application/json' -Body (@{email=$Email;password='MaterniaDemo2026!'} | ConvertTo-Json) -SessionVariable created
  $script:sessions += $created
  return $created
}
try {
  $nurse = New-MaterniaSession 'enfermeria@maternia.test'
  $doctor = New-MaterniaSession 'obstetra@maternia.test'
  $status = Invoke-RestMethod -Uri "$identity/telegram/status" -WebSession $doctor
  if ($status.mode -ne 'live' -or !$status.connected) { throw 'Telegram real no está conectado.' }
  $available = Invoke-RestMethod -Uri "$clinical/telegram/chats" -WebSession $doctor
  if (@($available.chats).Count -ne 1) { throw 'Se requiere un único chat privado iniciado para identificar al solicitante.' }
  $chat = $available.chats[0]
  if (!$env:TEST_CHAT_LABEL -or $chat.label -ne $env:TEST_CHAT_LABEL) { throw 'Define TEST_CHAT_LABEL con el nombre del chat autorizado.' }
  $stamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  $today = (Get-Date).ToString('yyyy-MM-dd')
  $patient = Invoke-MaterniaPost "$clinical/patients" @{identifier="LIVE-TEST-$stamp";name="Paciente de prueba Telegram $stamp";initialHistory=@{notes='Datos ficticios para prueba de conexión'}} $nurse
  $rule = Invoke-MaterniaPost "$clinical/rules" @{code="LIVE-TEST-$stamp";version=1;type='EMBARAZO';intervalDays=1;warningDays=1;reminderDays=1;validFrom=$today;approved=$true} $doctor
  $episode = Invoke-MaterniaPost "$clinical/episodes" @{patientId=$patient.id;type='EMBARAZO';inputs=@{referenceDate=$today}} $doctor
  $consult = Invoke-MaterniaPost "$clinical/consultations" @{patientId=$patient.id;episodeId=$episode.id;date=$today;reason='Control de prueba académica';notes='Sin datos clínicos reales'} $doctor
  $event = Invoke-MaterniaPost "$clinical/follow-up" @{episodeId=$episode.id;ruleId=$rule.id;inputDate=$today} $doctor
  $null = Invoke-MaterniaPost "$clinical/follow-up/$($event.id)/confirm" @{} $doctor
  $appointment = Invoke-MaterniaPost "$clinical/appointments" @{patientId=$patient.id;eventId=$event.id;date=(Get-Date).AddDays(1).ToString('o')} $doctor
  $recommendation = Invoke-MaterniaPost "$clinical/recommendations" @{consultationId=$consult.id;text='MATERNIA: recomendación ficticia de prueba de notificaciones. No requiere ninguna acción.';authorize=$true} $doctor
  foreach ($purpose in @('RECORDATORIO','RECOMENDACION')) {
    $null = Invoke-MaterniaPost "$clinical/contacts" @{patientId=$patient.id;telegramId=$chat.id;verified=$true;consent=$true;purpose=$purpose} $nurse
  }
  $reminder = Invoke-MaterniaPost "$clinical/messages" @{patientId=$patient.id;purpose='RECORDATORIO';appointmentId=$appointment.id} $doctor
  $advice = Invoke-MaterniaPost "$clinical/messages" @{patientId=$patient.id;purpose='RECOMENDACION';recommendationId=$recommendation.id} $doctor
  [pscustomobject]@{Paciente=$patient.name;Recordatorio=$reminder.state;Recomendacion=$advice.state;Resultado=$advice.result}
} finally {
  foreach ($s in $sessions) { try { Invoke-RestMethod -Uri "$identity/logout" -Method Post -WebSession $s | Out-Null } catch { } }
}
