/// <reference path="../pb_data/types.d.ts" />
// App-Symbol je nach Adresse: Testsystem bekommt das Haus mit „Test“, alle anderen das Haus ohne Zusatz.
// Der Server liefert gleich das richtige Bild, damit Safari kein falsches Symbol übernimmt.
routerAdd("GET", "/symbol/{datei}", (e) => {
  const namen = { "logo-180.png": "apple-touch-icon", "logo-192.png": "icon-192", "logo-32.png": "favicon-32",
    "haus-180.png": "apple-touch-icon", "haus-192.png": "icon-192", "haus-32.png": "favicon-32" }; // haus-*: frühere Adressen
  const name = namen[e.request.pathValue("datei")];
  if (!name) return e.string(404, "nicht gefunden");
  const test = /^(bauabnahme-test\.|localhost(:|$)|127\.)/.test(e.request.host);
  e.response.header().set("Cache-Control", "no-cache");
  return e.fileFS($os.dirFS(__hooks + "/../pb_public"), name + (test ? "-haus-test-orange" : "") + ".png");
});
