/*
  Zet de roostergegevens om naar een leesbaar databestand (data/rooster.js).
  Gebruikt door de beheerpagina (downloaden) én door de server (opslaan).
*/
(function (root) {
  function lijn(o) { return JSON.stringify(o); }

  function opmaak(d) {
    const delen = [];
    for (const [k, v] of Object.entries(d)) {
      let w;
      if (Array.isArray(v) && v.length && typeof v[0] === "object") {
        w = "[\n" + v.map((x) => "    " + lijn(x)).join(",\n") + "\n  ]";
      } else if (v && typeof v === "object" && !Array.isArray(v)) {
        w = "{\n" + Object.entries(v).map(([a, b]) => "    " + JSON.stringify(a) + ": " + lijn(b)).join(",\n") + "\n  }";
      } else w = JSON.stringify(v);
      delen.push("  " + JSON.stringify(k) + ": " + w);
    }
    return "{\n" + delen.join(",\n") + "\n}";
  }

  // Leesbare JSON: één les per regel
  function roosterNaarJson(d) { return opmaak(d) + "\n"; }

  function roosterNaarJs(d) {
    return "/*\n  Roosterwijzer – roostergegevens schooljaar " + (d.naam || d.schooljaar) + "\n" +
      "  Dit bestand wordt gemaakt bij het publiceren in de beheerpagina (beheer.html).\n" +
      "  Aanpassen kan ook met de hand: één les per regel.\n" +
      "  Laatst bewaard: " + new Date().toLocaleString("nl-BE") + "\n*/\n" +
      "window.ROOSTER = " + opmaak(d) + ";\n";
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { roosterNaarJs, roosterNaarJson };
  else { root.roosterNaarJs = roosterNaarJs; root.roosterNaarJson = roosterNaarJson; }
})(typeof window !== "undefined" ? window : globalThis);
