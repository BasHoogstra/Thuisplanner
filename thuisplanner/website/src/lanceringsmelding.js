// Thuisplanner-website: de spamcontrole van de lanceringsmelding. Alleen in de bouw als de melding aan staat
// (gegevens.json). Cloudflare Turnstile wordt pas geladen als iemand het formulier gebruikt (focus of invoer), niet bij
// het openen van de pagina. Het formulier zelf is gewone HTML en post naar /api/lanceringsmelding; de server controleert
// het Turnstile-antwoord en weigert zonder.
(function () {
  'use strict';
  var formulier = document.getElementById('lanceringsformulier');
  var vak = document.getElementById('lm-turnstile');
  if (!formulier || !vak) return;
  var geladen = false;
  var klaar = false;
  var wachtOpVersturen = false;

  function laad() {
    if (geladen) return;
    geladen = true;
    window.tpTurnstileKlaar = function () {
      window.turnstile.render(vak, {
        sitekey: vak.getAttribute('data-sitekey'),
        action: 'lanceringsmelding',
        appearance: 'interaction-only',
        language: 'nl',
        'response-field-name': 'cf-turnstile-response',
        callback: function () {
          klaar = true;
          if (wachtOpVersturen) formulier.requestSubmit();
        },
        'expired-callback': function () { klaar = false; },
      });
    };
    var s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=tpTurnstileKlaar';
    s.async = true;
    document.head.appendChild(s);
  }

  formulier.addEventListener('focusin', laad);
  formulier.addEventListener('input', laad);
  formulier.addEventListener('submit', function (e) {
    if (klaar) return;
    // Nog geen antwoord van Turnstile: even wachten en daarna vanzelf versturen.
    e.preventDefault();
    wachtOpVersturen = true;
    laad();
  });
})();
