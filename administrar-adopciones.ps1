# Ejecutar desde PowerShell con acceso administrativo al Docker local de Mimo.
param(
    [ValidateSet('Pendientes','Verificar','Suspender','Denuncias','Ocultar')]
    [string]$Accion = 'Pendientes',
    [Guid]$Id
)
$ErrorActionPreference = 'Stop'
if ($Accion -notin @('Pendientes','Denuncias') -and (!$Id -or $Id -eq [Guid]::Empty)) {
    throw 'Indica el identificador con -Id.'
}
$sql = switch ($Accion) {
    'Pendientes' { "SELECT s.user_id,s.title,u.email FROM shelters s JOIN users u ON u.id=s.user_id WHERE NOT verified" }
    'Verificar' { "UPDATE shelters SET verified=true WHERE user_id='$Id' AND user_id IN (SELECT id FROM users WHERE lower(email) NOT LIKE '%@petgram.local' AND coalesce(google_sub,'') NOT LIKE 'google-demo-%') RETURNING title" }
    'Suspender' { "UPDATE shelters SET verified=false WHERE user_id='$Id' RETURNING title" }
    'Denuncias' { "SELECT a.id,a.name,a.publisher,s.title,a.status,r.reason FROM adoption_reports r JOIN adoptions a ON a.id=r.adoption_id LEFT JOIN shelters s ON s.user_id=a.owner_id AND a.publisher='shelter'" }
    'Ocultar' { "UPDATE adoptions SET moderated=true,status='No disponible' WHERE id='$Id' AND owner_id IS NOT NULL RETURNING name" }
}
$sql | docker compose --project-directory $PSScriptRoot exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
if ($LASTEXITCODE -ne 0) { throw 'No se pudo completar la consulta.' }
