/* Hinweis in Anmeldemaske und App-Kopf. Richtet sich nach der Adresse, damit beide Systeme
   denselben Code nutzen: Echtsystem grün „Echtbetrieb“, Testsystem orange „Testsystem“.
   Bei jeder anderen Adresse (z. B. IP im Heimnetz) ist das System nicht erkennbar. */
(() => {
  const h = location.hostname;
  const echt = /^bauabnahme\./.test(h);
  const test = /^(bauabnahme-test\.|localhost$|127\.)/.test(h);
  window.BA_HINWEIS = echt ? "Echtbetrieb" : test ? "Testsystem" : "Lokaler Zugriff";
  window.BA_ECHT = echt;
  /* Testsystem: eigener Name für den Home-Bildschirm. Das Symbol wählt der Server (pb_hooks/symbol.pb.js) */
  if (test) {
    const t = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (t) t.content = "Bauabnahme Test";
  }
})();
