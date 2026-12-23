/* Hinweis in Anmeldemaske und App-Kopf. Richtet sich nach der Adresse, damit beide Systeme
   denselben Code nutzen: Echtsystem grün „Echtbetrieb“, Testsystem orange „Testsystem“.
   Bei jeder anderen Adresse (z. B. IP im Heimnetz) ist das System nicht erkennbar. */
(() => {
  const h = location.hostname;
  const echt = /^bauabnahme\./.test(h);
  const test = /^(bauabnahme-test\.|localhost$|127\.)/.test(h);
  window.BA_HINWEIS = echt ? "Echtbetrieb" : test ? "Testsystem" : "Lokaler Zugriff";
  window.BA_ECHT = echt;
})();
