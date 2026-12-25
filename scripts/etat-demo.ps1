# Garde l'etat de la plateforme avant une repetition, puis le remet.
#   powershell -ExecutionPolicy Bypass -File scripts\etat-demo.ps1 -Sauver
#   powershell -ExecutionPolicy Bypass -File scripts\etat-demo.ps1 -Remettre
# Tout ce qui a ete fait entre les deux (dossiers, decisions, journal) disparait a la remise.
param([switch]$Sauver, [switch]$Remettre)

$ErrorActionPreference = 'Continue'   # docker ecrit sa progression sur stderr
Set-Location (Join-Path $PSScriptRoot '..')
if ($Sauver -eq $Remettre) { Write-Host 'Choisis -Sauver ou -Remettre.' -ForegroundColor Yellow; exit 1 }

$conteneur = "$(docker compose ps -q postgres 2>$null)".Trim()
if (-not $conteneur) { Write-Host 'La base ne tourne pas. Lance d''abord scripts\demarrer.ps1.' -ForegroundColor Red; exit 1 }
$dossier = Join-Path (Get-Location) '.etat-demo'
$copie = Join-Path $dossier 'base.dump'

if ($Sauver) {
    New-Item -ItemType Directory -Force $dossier | Out-Null
    docker exec $conteneur sh -c 'pg_dump -Fc -U \"$POSTGRES_USER\" -d \"$POSTGRES_DB\" -f /tmp/etat.dump'
    if ($LASTEXITCODE) { Write-Host 'La sauvegarde a echoue.' -ForegroundColor Red; exit 1 }
    docker cp "${conteneur}:/tmp/etat.dump" "$copie.neuf" | Out-Null
    if ($LASTEXITCODE) { Write-Host 'La sauvegarde a echoue.' -ForegroundColor Red; exit 1 }
    Move-Item -Force "$copie.neuf" $copie
    Write-Host 'Etat garde. Tu peux repeter la demonstration.' -ForegroundColor Green
    exit 0
}

if (-not (Test-Path $copie)) { Write-Host 'Aucun etat garde : lance d''abord -Sauver.' -ForegroundColor Red; exit 1 }
docker cp $copie "${conteneur}:/tmp/etat.dump" | Out-Null
# La copie est d'abord remise dans une base a part : l'actuelle n'est remplacee que si tout a marche.
docker exec $conteneur sh -ec 'dropdb --if-exists -U \"$POSTGRES_USER\" etat_demo; createdb -U \"$POSTGRES_USER\" etat_demo; pg_restore --exit-on-error -U \"$POSTGRES_USER\" -d etat_demo /tmp/etat.dump'
if ($LASTEXITCODE) { Write-Host 'La remise a echoue. La base actuelle n''a pas change.' -ForegroundColor Red; exit 1 }
docker exec $conteneur sh -ec 'dropdb --force -U \"$POSTGRES_USER\" \"$POSTGRES_DB\"; psql -q -U \"$POSTGRES_USER\" -d postgres -c \"alter database etat_demo rename to \\\"$POSTGRES_DB\\\"\"'
if ($LASTEXITCODE) { Write-Host 'La remise a echoue. La copie est dans .etat-demo\base.dump.' -ForegroundColor Red; exit 1 }
Write-Host 'Etat remis. Recharge la page du navigateur.' -ForegroundColor Green
