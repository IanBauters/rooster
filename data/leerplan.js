/*
  Roosterwijzer – leerplan (domein Muziek)
  Welke onderdelen volgt een leerling per graad en leerjaar?

  Soorten onderdelen:
    groepsvak       één vast lesmoment uit GROEPSVAKKEN (filter op vak/richting)
    reeks           een groep met meerdere vaste lesmomenten (MCV tweede graad)
    instrument      1 uur individuele les binnen een aanwezigheidsblok
    groepsmusiceren 1 uur ensemble (GROEPSMUSICEREN)
    carrousel       1 uur instrumentencarrousel
    pad             1 uur Live/Studio Electronics binnen een venster
    prelude         Prelude-les (volwassenen)
    keuze           optionele vakken die de leerling zelf kan toevoegen

  "aanname: true" = regel die nog door het conservatorium bevestigd moet worden.
*/
window.LEERPLAN = {
  LESDUUR_INSTRUMENT: 60,

  jongeren: {
    graden: [
      {
        graad: 1, naam: "Eerste graad", leerjaren: ["1.1", "1.2"],
        info: "Eén uur muziek per week (Opmaatjes). In Kortrijk deelt de administratie de groepen in; muziek kan op dezelfde dag gecombineerd worden met dans of woord.",
        richtingen: { algemeen: {
          naam: "Muziek",
          onderdelen: [ { id: "opmaatjes", soort: "groepsvak", vak: "Opmaatjes", label: "Opmaatjes" } ]
        } }
      },
      {
        graad: 2, naam: "Tweede graad", leerjaren: ["2.1", "2.2", "2.3", "2.4"],
        info: "Twee uur MCV (muziekcultuurvorming) in dezelfde groep en één uur instrument of zang per week.",
        richtingen: {
          klassiek: {
            naam: "Klassiek",
            onderdelen: [
              { id: "mcv", soort: "reeks", vak: "MCV", label: "MCV (2 x 1 uur)" },
              { id: "instrument", soort: "instrument", stijl: "klassiek", label: "Instrument / zang (1 uur)" }
            ]
          },
          jpr: {
            naam: "Jazz-Pop-Rock",
            onderdelen: [
              { id: "mcv", soort: "reeks", vak: "MCV", label: "MCV (2 x 1 uur)" },
              { id: "instrument", soort: "instrument", stijl: "jpr", label: "Instrument / zang JPR (1 uur)" }
            ]
          },
          carrousel: {
            naam: "Instrumentencarrousel",
            leerjaren: ["2.1"], aanname: true,
            onderdelen: [
              { id: "mcv", soort: "reeks", vak: "MCV", label: "MCV (2 x 1 uur)" },
              { id: "carrousel", soort: "carrousel", label: "Instrumentencarrousel (1 uur)" }
            ]
          }
        }
      },
      {
        graad: 3, naam: "Derde graad", leerjaren: ["3.1", "3.2", "3.3"],
        info: "Geen MCV meer: één uur Muzieklab, één uur groepsmusiceren en één uur instrument of zang per week.",
        richtingen: {
          klassiek: {
            naam: "Klassiek",
            onderdelen: [
              { id: "muzieklab", soort: "groepsvak", vak: "Muzieklab Klassiek", label: "Muzieklab Klassiek (1 uur)" },
              { id: "groepsmusiceren", soort: "groepsmusiceren", stijl: "klassiek", label: "Groepsmusiceren (1 uur)" },
              { id: "instrument", soort: "instrument", stijl: "klassiek", label: "Instrument / zang (1 uur)" }
            ],
            keuze: true
          },
          jpr: {
            naam: "Jazz-Pop-Rock",
            onderdelen: [
              { id: "muzieklab", soort: "groepsvak", vak: "Muzieklab JPR", label: "Muzieklab JPR (1 uur)" },
              { id: "groepsmusiceren", soort: "groepsmusiceren", stijl: "jpr", label: "Combo / groepsmusiceren JPR (1 uur)" },
              { id: "instrument", soort: "instrument", stijl: "jpr", label: "Instrument / zang JPR (1 uur)" }
            ],
            keuze: true
          },
          pad: {
            naam: "PAD (Productie, Audiotechnieken en DJ)", aanname: true,
            onderdelen: [
              { id: "muzieklabpad", soort: "groepsvak", vak: "Muzieklab PAD", label: "Muzieklab PAD" },
              { id: "klanklab", soort: "groepsvak", vak: "Klanklab PAD", label: "Klanklab PAD" },
              { id: "pad", soort: "pad", label: "Live/Studio Electronics (individueel, 1 uur)" }
            ]
          }
        }
      },
      {
        graad: 4, naam: "Vierde graad", leerjaren: ["4.1", "4.2", "4.3"], aanname: true,
        info: "Eén uur groepsmusiceren en één uur instrument of zang per week, aan te vullen met keuzevakken.",
        richtingen: {
          klassiek: {
            naam: "Klassiek",
            onderdelen: [
              { id: "groepsmusiceren", soort: "groepsmusiceren", stijl: "klassiek", label: "Groepsmusiceren (1 uur)" },
              { id: "instrument", soort: "instrument", stijl: "klassiek", label: "Instrument / zang (1 uur)" }
            ],
            keuze: true
          },
          jpr: {
            naam: "Jazz-Pop-Rock",
            onderdelen: [
              { id: "groepsmusiceren", soort: "groepsmusiceren", stijl: "jpr", label: "Combo / groepsmusiceren JPR (1 uur)" },
              { id: "instrument", soort: "instrument", stijl: "jpr", label: "Instrument / zang JPR (1 uur)" }
            ],
            keuze: true
          },
          pad: {
            naam: "PAD (Productie, Audiotechnieken en DJ)",
            onderdelen: [
              { id: "muzieklabpad", soort: "groepsvak", vak: "Muzieklab PAD", label: "Muzieklab PAD" },
              { id: "klanklab", soort: "groepsvak", vak: "Klanklab PAD", label: "Klanklab PAD" },
              { id: "pad", soort: "pad", label: "Live/Studio Electronics (individueel, 1 uur)" }
            ]
          }
        }
      }
    ]
  },

  volwassenen: {
    graden: [
      {
        graad: 0, naam: "Prelude (beginners)", leerjaren: ["Prelude"],
        info: "Beginnerscursus met 16 instrumentlessen in kleine groepjes, gespreid over het schooljaar.",
        richtingen: { algemeen: { naam: "Prelude", onderdelen: [ { id: "prelude", soort: "prelude", label: "Prelude-les" } ] } }
      },
      {
        graad: 2, naam: "Tweede graad volwassenen", leerjaren: ["2.1", "2.2", "2.3"],
        info: "Lessen 's avonds of op zaterdag: twee uur MCV en één uur instrument of zang per week.",
        richtingen: {
          klassiek: { naam: "Klassiek", onderdelen: [
            { id: "mcv", soort: "volw-mcv", richting: "klassiek", label: "MCV Klassiek (2 uur)" },
            { id: "instrument", soort: "instrument", stijl: "klassiek", label: "Instrument (1 uur)" } ] },
          vocaal: { naam: "Vocaal", onderdelen: [
            { id: "mcv", soort: "volw-mcv", richting: "vocaal", label: "MCV Vocaal (2 uur)" },
            { id: "instrument", soort: "instrument", stijl: "klassiek", vast: "zang", label: "Zang (1 uur)" } ] },
          jpr: { naam: "Jazz-Pop-Rock", onderdelen: [
            { id: "mcv", soort: "volw-mcv", richting: "jpr", label: "MCV JPR (2 uur)" },
            { id: "instrument", soort: "instrument", stijl: "jpr", label: "Instrument / zang JPR (1 uur)" } ] }
        }
      },
      {
        graad: 3, naam: "Derde graad volwassenen", leerjaren: ["3.1", "3.2", "3.3"], aanname: true,
        info: "Muzieklab, groepsmusiceren en instrument of zang. Keuzevakken (muziekcultuur, -geschiedenis, ...) kunnen erbij.",
        richtingen: {
          klassiek: { naam: "Klassiek", onderdelen: [
            { id: "muzieklab", soort: "volw-lab", richting: "klassiek", label: "Muzieklab Klassiek (1 uur)" },
            { id: "groepsmusiceren", soort: "groepsmusiceren", stijl: "klassiek", label: "Groepsmusiceren (1 uur)" },
            { id: "instrument", soort: "instrument", stijl: "klassiek", label: "Instrument / zang (1 uur)" } ], keuze: true },
          jpr: { naam: "Jazz-Pop-Rock", onderdelen: [
            { id: "muzieklab", soort: "volw-lab", richting: "jpr", label: "Muzieklab JPR (1 uur)" },
            { id: "groepsmusiceren", soort: "groepsmusiceren", stijl: "jpr", label: "Combo (1 uur)" },
            { id: "instrument", soort: "instrument", stijl: "jpr", label: "Instrument / zang JPR (1 uur)" } ], keuze: true }
        }
      }
    ]
  }
};
