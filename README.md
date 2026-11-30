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
In de online versie meld je aan met je e-mailadres.
- De eerste keer dat je `beheer.html` opent, vul je je e-mailadres in: je wordt de eerste
  **beheerder**. Daarna voeg je anderen toe bij **Gebruikers**.
- **Beheerders** kunnen publiceren en gebruikers beheren; **redacteurs** kunnen roosters
  maken en aanpassen.
- **Aanmelden met een link per e-mail is ingebouwd, maar staat uit.** Voorlopig volstaat
  een e-mailadres dat bij Gebruikers staat. Zet `MAGIC_LINK` op `aan`
  in Cloudflare (zie hieronder). Zonder mailservice komen de links enkel in het logboek
  van de Worker.
- Let op: zolang de link per e-mail uit staat, kan iedereen die een geldig e-mailadres
  kent, aanmelden. Zet de site dus nog niet open voor het internet.

## 2. Twee manieren om te werken

**a) Lokaal, zonder aanmelding** (GitHub Pages: `ianbauters.github.io/rooster/beheer.html`).
Alles blijft in die ene browser. Download geregeld een **volledige back-up** (Schooljaren).
Publiceren downloadt `rooster.js`: zet dat bestand in de map `data/` van de repo.

**b) Online op Cloudflare.** Alles staat online, met aanmelding, gebruikers en back-ups.
Gratis plan: tot 1000 bewaringen per dag (het beheer bewaart gebundeld, hoogstens om de 20
seconden). Werk je in de lokale modus en stap je over, zet dan je volledige back-up terug
met **Back-up terugzetten**.

### Installeren op Cloudflare (alles in de browser)
1. Maak een Cloudflare-account. Liefst met een gedeeld werkadres; je kan later altijd
   iemand toevoegen via **Manage Account › Members**.
2. **Storage & Databases › Workers KV › Create**. Naam: `roosterwijzer`. Kopieer de **ID**.
3. Open op GitHub het bestand `wrangler.jsonc`, klik op het potlood, vervang
   `VUL-HIER-DE-KV-ID-IN` door die ID en bewaar (commit).
4. **Workers & Pages › Create › Import a repository**. Koppel GitHub en kies `rooster`.
   Laat de instellingen staan (deploy-commando `npx wrangler deploy`) en klik **Deploy**.
5. Open het adres dat Cloudflare geeft (`….workers.dev/beheer.html`) en vul je e-mailadres
   in: je wordt de eerste beheerder.
6. Elke wijziging op GitHub wordt voortaan vanzelf online gezet.

Eigen webadres: **Workers › roosterwijzer › Settings › Domains & Routes › Add › Custom domain**.

### Aanmelden met een link per e-mail aanzetten
In **Workers › roosterwijzer › Settings › Variables and Secrets**:
`MAGIC_LINK` = `aan`, `MAIL_AFZENDER` = bv. `Roosterwijzer <rooster@jouwdomein.be>`, en als
geheim `RESEND_API_KEY` (een gratis account bij resend.com, met je domein erin ingesteld).

### Reistijden met verkeer (Google)
Bij **Locaties** vul je per locatie een adres in en klik je **Ophalen bij Google**. Google
voorspelt dan per dag en uur (42 momenten per week) hoe lang de rit met de auto duurt; de
planner gebruikt het uur waarop een leerling vertrekt. De vaste reistijden blijven als
reserve. Nodig, één keer:
1. Een project in de Google Cloud console met facturatie, en daarin de **Routes API** aanzetten.
2. Een API-sleutel maken en die beperken tot de Routes API.
3. In Cloudflare bij **Variables and Secrets** het geheim `GOOGLE_MAPS_KEY` toevoegen.

Google rekent per rit. Met 8 locaties vraagt één keer ophalen 42 × 8 × 8 = 2688 ritten;
de gratis hoeveelheid per maand van Google is groter. Zet in de Google Cloud console een
budgetwaarschuwing en een dagelijkse limiet, voor de zekerheid.

### Verhuizen naar een ander Cloudflare-account
Download in het oude account een **volledige back-up**, doe in het nieuwe account stappen
1 tot 5 en kies **Back-up terugzetten**. Iedereen meldt daarna één keer opnieuw aan.

### Veiligheid
- Aanmelden met een ondertekende sessiecookie (HttpOnly, Secure, SameSite=Lax), 12 uur geldig.
- Wijzigingen worden enkel aanvaard vanaf de eigen site (controle op de herkomst).
- Redacteurs kunnen het publieke schooljaar niet rechtstreeks aanpassen en geen jaren verwijderen.
- Teruggezette en bewaarde gegevens worden gecontroleerd; vreemde id's worden geweigerd.
- `_headers` zet beveiligingskoppen (o.a. Content-Security-Policy) op de site in Cloudflare.
- Notities, leerkrachten en hun e-mailadressen komen nooit in het publieke `rooster.js`.
- Zolang de link per e-mail uit staat, kan wie een geregistreerd e-mailadres kent aanmelden.
  Zet het beheer dus pas open voor iedereen als `MAGIC_LINK` aan staat.

## 3. Bestanden

| Bestand | Wat |
| --- | --- |
| `index.html`, `js/app.js`, `css/app.css` | Publieke site |
| `beheer.html`, `css/beheer.css` | Beheer |
| `js/beheer.js` | Beheer: opslag, aanmelden, ongedaan maken, menu |
| `js/beheer-week.js` | Filters, weekrooster met slepen, bewerkpaneel |
| `js/beheer-tabellen.js` | Lessentabel, leerplan, locaties |
| `js/beheer-analyse.js` | Overzicht, combinaties, schooljaren & publiceren, gebruikers |
| `js/kern.js` | Rekenkern (opties, plannen, voorstellen), gedeeld door site, beheer en Cloudflare |
| `js/formaat.js` | Maakt `data/rooster.js` leesbaar |
| `js/i18n.js` | Teksten NL/FR |
| `data/rooster.js` | Het gepubliceerde schooljaar (leeg tot je publiceert) |
| `worker/index.js`, `wrangler.jsonc`, `_headers` | Online versie op Cloudflare (API, opslag in Workers KV, beveiligingskoppen) |
| `js/dko3.js` | Leerkrachten en vakken inlezen uit een DKO3-export |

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
