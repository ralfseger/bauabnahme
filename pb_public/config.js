/* Hinweis für Anmeldemaske und App-Kopf, z. B. „Testbetrieb“ oder „Demo“.
   Das Testsystem (Adresse bauabnahme-test…) zeigt immer „Testsystem“.
   Für den Echtbetrieb hinten "Testbetrieb" durch "" ersetzen. */
window.BA_HINWEIS = /^(bauabnahme-test|localhost|127\.)/.test(location.hostname) ? "Testsystem" : "Testbetrieb";
