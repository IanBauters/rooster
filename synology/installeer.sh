#!/bin/sh
# Roosterwijzer – installeren of bijwerken op een Synology NAS
#
# Gebruik in DSM:
#   Configuratiescherm > Taakplanner > Maken > Geactiveerde taak > Door gebruiker gedefinieerd script
#   Gebruiker: root · Gebeurtenis: Opstarten (of eenmalig handmatig uitvoeren)
#   Script:    sh /volume1/docker/roosterwijzer/app/synology/installeer.sh
#
# Vooraf: Container Manager installeren en de map "roosterwijzer" (met daarin de
# map "app" = de inhoud van deze zip) in de gedeelde map "docker" zetten.

MAP=/volume1/docker/roosterwijzer
POORT=8080
# Aanmelden met een link per e-mail: "uit" (een gekend e-mailadres volstaat) of "aan"
MAGIC_LINK="uit"
# Webadres van de site, voor de link in de e-mail (bv. https://rooster.example.be)
PUBLIEKE_URL=""

mkdir -p "$MAP/data"
chown 1000:1000 "$MAP/data"

cd "$MAP/app" || exit 1
docker build -t roosterwijzer:latest . || exit 1
docker rm -f roosterwijzer 2>/dev/null
docker run -d \
  --name roosterwijzer \
  --restart unless-stopped \
  -p $POORT:8080 \
  -e MAGIC_LINK="$MAGIC_LINK" \
  -e PUBLIEKE_URL="$PUBLIEKE_URL" \
  -v "$MAP/data":/data \
  roosterwijzer:latest

echo "Roosterwijzer draait op http://<NAS-adres>:$POORT"
echo "Beheer: http://<NAS-adres>:$POORT/beheer.html"
echo "De eerste keer vul je daar je e-mailadres in: je wordt de eerste beheerder."
