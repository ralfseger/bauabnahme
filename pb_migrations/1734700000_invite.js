/// <reference path="../pb_data/types.d.ts" />
// Deutsche Einladungs-/Passwort-Mail, Link 3 Tage gültig
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  users.passwordResetToken.duration = 3 * 24 * 3600;
  users.resetPasswordTemplate.subject = "Dein Zugang zur {APP_NAME}";
  users.resetPasswordTemplate.body =
    '<p>Hallo,</p>' +
    '<p>für dich ist ein Zugang zur App <strong>{APP_NAME}</strong> eingerichtet (oder ein neues Passwort angefordert) worden.</p>' +
    '<p>Dein Benutzername: <strong>{RECORD:email}</strong></p>' +
    '<p><a class="btn" href="{APP_URL}/passwort.html?token={TOKEN}" target="_blank" rel="noopener">Passwort festlegen</a></p>' +
    '<p>Der Link ist 3 Tage gültig. Danach meldest du dich unter <a href="{APP_URL}">{APP_URL}</a> an.<br>' +
    'Tipp für iPhone/iPad: Seite in Safari öffnen → Teilen → „Zum Home-Bildschirm“.</p>' +
    '<p><i>Falls du diese Mail nicht erwartet hast, kannst du sie ignorieren.</i></p>' +
    '<p>Viele Grüße<br>{APP_NAME}</p>';
  app.save(users);
}, (app) => {});
