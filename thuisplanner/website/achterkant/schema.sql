-- Thuisplanner-website: de lanceringsmelding (Cloudflare D1, SQLite). NOG NIET TOEGEPAST: de database wordt pas
-- aangemaakt na akkoord van de eigenaar (docs/thuisplanner-website.md, sectie 7). Eén tabel, los van de app en van
-- Supabase: hier staan geen huishoudgegevens.
--
-- Wat we bewaren is het minimum om één e-mail te sturen en de toestemming te kunnen aantonen (AVG art. 7):
-- het adres, de status, de versie van de toestemmingstekst en de tijdstippen. Geen IP-adres, geen browsergegevens.
-- Tokens staan alleen als SHA-256-hash; de tokens zelf staan alleen in de mail.
-- Afmelden verwijdert de rij. Onbevestigd ouder dan 7 dagen wordt gewist; na de lanceringsmelding gaat alles weg.
CREATE TABLE IF NOT EXISTS aanmelding (
  id                  INTEGER PRIMARY KEY,
  email               TEXT    NOT NULL UNIQUE CHECK (length(email) BETWEEN 6 AND 254 AND email = lower(email)),
  status              TEXT    NOT NULL CHECK (status IN ('onbevestigd', 'bevestigd')),
  toestemming_versie  TEXT    NOT NULL CHECK (toestemming_versie GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  aangemeld_op        TEXT    NOT NULL,
  bevestigd_op        TEXT,
  bevestig_hash       TEXT    UNIQUE,
  bevestig_verloopt   TEXT,
  afmeld_hash         TEXT    NOT NULL UNIQUE,
  laatste_mail_op     TEXT    NOT NULL,
  CHECK ((status = 'bevestigd') = (bevestigd_op IS NOT NULL)),
  CHECK (status = 'bevestigd' OR (bevestig_hash IS NOT NULL AND bevestig_verloopt IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS aanmelding_opruimen ON aanmelding (status, aangemeld_op);
