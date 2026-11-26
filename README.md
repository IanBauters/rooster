# Roosterwijzer – Muziek, Conservatorium Kortrijk

Twee delen:

- **`index.html` – publieke site.** Een leerling (of ouder) stelt in 5 stappen een
  lesweek samen zonder overlap.
- **`beheer.html` – beheer.** Hier bouw je de roosters. Overlappingen en slechte
  matches zie je meteen.

## 1. Publieke site
- Links staan 5 stappen: voor wie, welk jaar, wat, waar, wanneer.
- Zodra het instrument gekozen is, toont de site het beste weekrooster. Met de pijltjes
  blader je door de andere voorstellen. Klik op een les om een ander moment te kiezen.
- **Instrumentles = één blok.** Het rooster toont de volledige periode waarin de
  leerkracht aanwezig is, zonder geschat uur. Leerlingen die al les volgen, kiezen eerst.
  Het exacte uur spreekt de leerkracht af. Een bepaald uur is dus niet gegarandeerd.
  Voorstellen met meer vrije tijd binnen het blok krijgen voorrang.
- Weergave Week of Lijst (gsm), afdrukken, agenda-export (.ics), deelbare link.

## 2. Beheer
| Onderdeel | Wat je er doet |
|---|---|
| **Overzicht** | Alle problemen, met fouten (rood) en aandachtspunten (geel). Klik op een probleem om naar de les te springen. |
| **Matchmatrix** | Per leerjaar: kan een leerling uit groep X instrument Y volgen? Het getal = aantal combineerbare instrumentblokken (incl. reistijd, en in de 3e graad een passend ensemble). |
| **Weekbeeld** | De week van één leerkracht, locatie of leerjaar. Overlappingen staan naast elkaar en zijn rood omrand. |
| **Lessen** | Tabellen per soort les: rechtstreeks bewerken, rij toevoegen, dupliceren, verwijderen, zoeken. |
| **Locaties en reistijd** | Namen van locaties en de geschatte reistijd tussen locaties. |

Wat wordt gecontroleerd:
- een leerkracht op twee plaatsen tegelijk;
- twee groepslessen tegelijk;
- een groepsles binnen het eigen aanwezigheidsblok (minder uren voor individuele les);
- te weinig reistijd tussen locaties;
- groepen en instrumenten die niet te combineren zijn;
- lesmomenten van één groep die botsen;
- ontbrekende gegevens (uur, dag, locatie, leerkracht, leerjaar);
- dubbele regels;
- gelijkaardige namen (tikfout?).

**Voorbeeld** opent de publieke site met je niet-bewaarde wijzigingen.

### Twee manieren van werken
**a) Lokaal, zonder server.** Dubbelklik `beheer.html`. Wijzigingen blijven in deze
browser bewaard. Met **Download rooster.js** krijg je het nieuwe databestand. Vervang
daarmee `data/rooster.js` om het te publiceren.

**b) Op de Synology, met server.** Je meldt je aan met een wachtwoord.
**Bewaren en publiceren** zet het rooster meteen live voor iedereen. Bij elke keer
bewaren maakt de server een back-up. Onder Overzicht → Vorige versies zet je een
vorige versie terug.

## 3. Installeren op de Synology (Docker via Taakplanner)
1. Installeer **Container Manager** in het Pakketcentrum.
2. Maak de map `docker/roosterwijzer/app` aan en zet daarin de inhoud van deze zip.
3. Open `synology/installeer.sh` en vul bij `WACHTWOORD=` een sterk wachtwoord in.
   Pas eventueel `POORT` aan.
4. Ga naar Configuratiescherm → Taakplanner → Maken → Geactiveerde taak →
   Door gebruiker gedefinieerd script.
   - Gebruiker: **root**
   - Gebeurtenis: **Opstarten**
   - Script: `sh /volume1/docker/roosterwijzer/app/synology/installeer.sh`
5. Selecteer de taak en kies **Uitvoeren**.

- Publieke site: `http://<NAS>:8080`
- Beheer: `http://<NAS>:8080/beheer.html` (gebruiker `beheer`)

Een nieuwe versie installeren: vervang de inhoud van `app` en voer de taak opnieuw uit.
Het rooster zelf staat apart in `docker/roosterwijzer/data` en blijft dus bewaard.

Wil je het van buiten het schoolnetwerk bereiken, zet er dan een reverse proxy met
HTTPS voor (DSM → Aanmeldingsportaal → Geavanceerd → Reverse proxy). Zonder HTTPS
gaat het wachtwoord onversleuteld over het netwerk.

## 4. Bestanden
| Bestand | Inhoud |
|---|---|
| `data/rooster.json` / `data/rooster.js` | Het rooster (de .js is wat de site laadt; de server maakt die zelf aan) |
| `data/leerplan.js` | Wat een leerling per graad/leerjaar/richting volgt |
| `js/app.js`, `js/i18n.js`, `css/app.css` | Publieke site |
| `js/beheer.js`, `css/beheer.css` | Beheer |
| `js/formaat.js` | Leesbare opmaak van het databestand |
| `server/server.js`, `Dockerfile`, `synology/installeer.sh` | Server (Node.js, geen extra pakketten) |

## 5. Huisstijl Kortrijk
Volgens het huisstijlhandboek (versie juni 2021) is het Conservatorium een stadsdienst.
- **Logo:** het hoofdlogo van Stad Kortrijk, geen sublogo. De naam
  "Conservatorium" staat als label in Exo 2 naast het logo, zoals bij De Warande en Bib Kortrijk.
  Op het web: de liggende (secundaire) versie, hier wit op de donkere zijbalk.
  **Zet het officiële logobestand in `img/logo-kortrijk-liggend-wit.svg`** (zie `img/LEESMIJ.txt`).
- **Kleuren:**
  - rood `#e30613` (Pantone 485) enkel voor titels en het dienstlabel (knoppen en keuzes zijn neutraal: wit op de zijbalk, donkergrijs op de witte pagina);
  - donkergrijs `#394346` voor tekst;
  - zwart `#1d1d1b` voor de zijbalk;
  - de lesvlakken zijn 25%-gradaties van secundaire kleuren.
- **Lettertypes:** Exo 2 (primair) en Open Sans (langere teksten), meegeleverd in `fonts/`
  (SIL Open Font License).

## 6. Toegankelijkheid
Gecontroleerd met:
- **axe-core** (WCAG 2.1 AA) op 1440, 1024 en 390 px breed: geen meldingen.
- **Toetsenbordtests** (eigen script):
  - bij het kiezen in de stappen blijft de focus op het gekozen veld;
  - Enter op een les opent het detailvenster met de focus erin;
  - Escape sluit het en zet de focus terug op de les.
- **Contrast van bedieningselementen en focusranden** (WCAG 1.4.11, minimaal 3:1):
  - focusrand wit op de donkere zijbalk, blauw `#0065b0` op de witte pagina;
  - schakelaars en invulvelden met een zichtbare rand.
- **Herschikken op 320 px breed:** geen horizontaal scrollen.
- **Geen automatische sprong** naar een volgende stap bij het kiezen van een waarde (WCAG 3.2.2).

Nog niet getest met echte hulpmiddelen. Graad dat na met VoiceOver op Mac/iPhone en
met de zoom van Safari op 200 %. Automatische tests vangen niet alles.

## 7. Na te kijken met het conservatorium
1. Instrumentencarrousel: nu enkel als richting in 2.1.
2. Vierde graad, PAD en derde graad volwassenen: vakkenpakket aangenomen.
3. Kleine ensembles: de dag stond in de pdf verschoven. De rijen staan gemarkeerd als
   "Nakijken". Het beheer toont dat twee ervan botsen met een ander ensemble van
   dezelfde leerkracht (P. De Block, zaterdag).
4. "Groepsmusiceren – Jong Talent" heeft geen leesbare dag en is niet opgenomen.
5. De reistijden zijn schattingen. Het beheer meldt 3 leerkrachten met maar 15 minuten
   tussen twee locaties.

## 8. Taal (Frans)
Vertaald, maar standaard uit (`window.TALEN_ACTIEF = ["nl"]` in `js/i18n.js`).

Het conservatorium is een stedelijke dienst in het Nederlandse taalgebied. Andere talen
mogen daar enkel uitzonderlijk, als gemarkeerde vertaling, voor een specifiek doelpubliek
(adviezen van de Vaste Commissie voor Taaltoezicht). Leg het voor aan de juridische
dienst van de stad voor je het aanzet.
