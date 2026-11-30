# Roosterwijzer · Conservatorium Kortrijk

Een website waarmee leerlingen en ouders een lesweek zonder overlap vinden, en een
beheerpagina waarmee het secretariaat de roosters van **Muziek, Woord en Dans** opbouwt.

- **`index.html` – publieke site.** Leerlingen kiezen wat ze volgen (één of meer domeinen),
  hun leerjaar, instrument, wanneer en waar ze kunnen. Ze krijgen meteen voorstellen,
  bovenaan als kaartjes, en kunnen per les een ander moment kiezen.
- **`beheer.html` – beheer.** Hier maak je elke les zelf aan, in een tabel of door te slepen
  in het weekrooster. Je werkt aan een nieuw schooljaar zonder dat iemand het ziet, en
  publiceert het pas als het klaar is.

Er zijn geen externe bibliotheken en er is geen build-stap.

## 1. Beheer

### Schooljaren
- **Nieuw schooljaar**: leeg (leerplan en locaties van het vorige jaar worden overgenomen,
  de lessen niet) of een kopie van een bestaand jaar met alle lessen.
- Een nieuw jaar is een **concept**: het wordt automatisch bewaard, maar niemand buiten
  het beheer ziet het. Met **Voorbeeld** bekijk je de publieke site met dat concept.
- **Publiceren** vraagt vijf bevestigingen na elkaar (de laatste: de naam van het jaar
  typen). Het jaar dat dan publiek stond, gaat naar het archief. Er wordt eerst een
  back-up van gemaakt, die meteen gedownload wordt; er staat ook een downloadknop.
- Aan het gepubliceerde jaar kan je verder werken, maar dan bewaar je met een klik
  (**Bewaren (meteen publiek)**), omdat elke wijziging meteen zichtbaar is.

### Lessen maken
Het rooster start leeg. Elke les maak je zelf:
- **Weekrooster**: dubbelklik op een lege plek, of kies **Nieuwe les**. Sleep een les naar
  een ander uur of een andere dag; sleep de onderrand om de duur te wijzigen.
  Met het toetsenbord: Enter opent de les, Alt + pijltjes verplaatst een kwartier of een
  dag, Alt + Shift + pijltjes wijzigt de duur.
- **Lessen**: alle lessen in één tabel, te sorteren en meteen aan te passen.
- Een klik op een les opent het **bewerkpaneel**: domein, groeps- of individuele les, vak,
  instrument, leerjaren, richting, groep, reeks, dag en uren, locatie, leerkracht,
  bezetting en een interne notitie (die komt niet op de publieke site).
- **Reeks**: lessen met dezelfde reeks horen samen (bv. MCV op dinsdag én donderdag).
- **Individuele les**: vul de periode in waarin de leerkracht lesgeeft. Leerlingen zien
  het hele blok; het precieze uur wordt later afgesproken.

### Bezetting
Per les duid je aan hoe vol ze is, zoals de bezettingsaanduiding van de NMBS:
groen (veel plaats), geel (enkele plaatsen bezet), oranje (bijna volzet) en rood
(volzet). **Volzet sluit de les**: ze verschijnt niet meer op de publieke site.
Drukkere lessen komen lager in de voorstellen.

### Ongedaan maken
Elke wijziging kan je ongedaan maken en opnieuw doen (tot 40 stappen), met de knoppen
in de zijbalk of met Ctrl/Cmd+Z en Ctrl/Cmd+Shift+Z.

### Weekrooster: filters
Domein, graad + leerjaar (meerdere tegelijk, bv. 2.1–2.4; een klik op "2e graad" kiest ze
allemaal), locatie, groepslessen, individuele lessen, leerkracht en een zoekveld. Dezelfde
filters werken in de lessentabel.

### Combinaties
Hoe goed gaan twee domeinen samen, bv. muziek en dans? Voor elk leerjaar van het ene
domein en elk leerjaar van het andere toont de tabel hoeveel lesgroepen nog met minstens
één groep van het andere domein te combineren zijn, zonder overlap en met genoeg reistijd.
Klik op een vakje voor de details. Individuele lessen en volzette groepen tellen niet mee.

### Overzicht
Problemen (onvolledige lessen, leerkrachten op twee plaatsen tegelijk, groepslessen die
altijd botsen) en punten om na te kijken (te weinig reistijd, lessen die bij geen
onderdeel van het leerplan passen en dus niet zichtbaar zijn, leerjaren waarvoor nog niet
alle lessen bestaan). Klik op een melding om de les te openen.

### Leerplan en locaties
Per domein en graad: leerjaren, richtingen en onderdelen. Een onderdeel zegt welke
vakken (lesnamen) erbij horen. De publieke site zoekt per onderdeel de lessen met hetzelfde
domein, een vak uit de lijst en het juiste leerjaar. **Het meegeleverde leerplan is een
voorbeeld**: pas het aan naar het echte leerplan. Bij Locaties stel je lesplaatsen en
reistijden in.

### Afdrukken / PDF
Weekrooster, lessen, combinaties en het overzicht hebben een knop **Afdrukken / PDF**.
Kies in het afdrukvenster "Bewaar als PDF". Het weekrooster wordt per dag als tabel
afgedrukt, met de gekozen filters.

### Gebruikers en aanmelden
Op de server meld je aan met je e-mailadres.
- De eerste keer dat je `beheer.html` opent, vul je je e-mailadres in: je wordt de eerste
  **beheerder**. Daarna voeg je anderen toe bij **Gebruikers**.
- **Beheerders** kunnen publiceren en gebruikers beheren; **redacteurs** kunnen roosters
  maken en aanpassen.
- **Aanmelden met een link per e-mail is ingebouwd, maar staat uit.** Voorlopig volstaat
  een e-mailadres dat bij Gebruikers staat. Zet `MAGIC_LINK="aan"` in het
  installatiescript zodra er een mailserver gekoppeld is. Tot dan komen de links in
  `data/mail-uitbox.log` en in het logboek van de container; het versturen zelf moet nog
  gekoppeld worden (functie `verstuurLink` in `server/server.js`).
- Let op: zolang de link per e-mail uit staat, kan iedereen die een geldig e-mailadres
  kent, aanmelden. Zet de site dus nog niet open voor het internet.

## 2. Twee manieren om te werken

**a) Lokaal, zonder server** (bv. via GitHub Pages of door `beheer.html` te openen).
Alles blijft in deze browser. Er is geen aanmelding. Publiceren downloadt `rooster.js`:
zet dat bestand in de map `data/` van de website. Je krijgt ook automatisch een back-up
van het vorige jaar.

**b) Op de Synology, met server.** Alles staat op de NAS, met aanmelding, gebruikers
en back-ups.
1. Installeer **Container Manager** in DSM.
2. Zet de inhoud van deze map in `/volume1/docker/roosterwijzer/app`.
3. Open `synology/installeer.sh` en kies de poort en (later) de instelling voor de link per e-mail.
4. **Configuratiescherm › Taakplanner › Maken › Geactiveerde taak › Door gebruiker
   gedefinieerd script**. Gebruiker `root`, gebeurtenis `Opstarten`, script:
   `sh /volume1/docker/roosterwijzer/app/synology/installeer.sh`
5. Voer de taak één keer handmatig uit.

- Publieke site: `http://<NAS>:8080/`
- Beheer: `http://<NAS>:8080/beheer.html`
- Gegevens: `/volume1/docker/roosterwijzer/data` (`store.json` met alle schooljaren,
  `gebruikers.json`, en `backups/` met een kopie bij publiceren en hoogstens om de 10
  minuten bij bewaren).

Gebruik voor de echte site HTTPS (bv. via de omgekeerde proxy van DSM) en zet dan
`COOKIE_SECURE=aan`.

## 3. Bestanden

| Bestand | Wat |
| --- | --- |
| `index.html`, `js/app.js`, `css/app.css` | Publieke site |
| `beheer.html`, `css/beheer.css` | Beheer |
| `js/beheer.js` | Beheer: opslag, aanmelden, ongedaan maken, menu |
| `js/beheer-week.js` | Filters, weekrooster met slepen, bewerkpaneel |
| `js/beheer-tabellen.js` | Lessentabel, leerplan, locaties |
| `js/beheer-analyse.js` | Overzicht, combinaties, schooljaren & publiceren, gebruikers |
| `js/kern.js` | Rekenkern (opties, plannen, voorstellen), gedeeld door site, beheer en server |
| `js/formaat.js` | Maakt `data/rooster.js` leesbaar |
| `js/i18n.js` | Teksten NL/FR |
| `data/rooster.js` | Het gepubliceerde schooljaar (leeg tot je publiceert) |
| `server/server.js` | Server (Node.js, geen extra pakketten) |
| `Dockerfile`, `synology/installeer.sh` | Installatie op de Synology |

## 4. Huisstijl en toegankelijkheid
Huisstijl Stad Kortrijk: rood enkel voor titels, donkergrijze tekst, Exo 2 en Open Sans
(meegeleverd in `fonts/`), lesvlakken in 25%-tinten van de secundaire kleuren.

Beide pagina's zijn getest met axe-core (WCAG 2.1 AA) in Chrome, zonder meldingen, en met
het toetsenbord (stappen, detailvenster, bewerkpaneel, slepen met Alt + pijltjes,
dialoogvensters). Niet getest: schermlezers (VoiceOver, NVDA) en Safari. De bezetting
staat er altijd ook in tekst bij (zichtbaar of voor schermlezers), want geel op wit is
op zich te weinig contrast.

## 5. Taal
De Franse vertaling staat uit (`window.TALEN_ACTIEF = ["nl"]` in `js/i18n.js`), tot de
taalwetgeving voor een stedelijke dienst nagekeken is. De nieuwe teksten van deze
versie hebben nog geen Franse vertaling.
