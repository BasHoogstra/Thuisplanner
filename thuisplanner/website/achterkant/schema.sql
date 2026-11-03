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

-- De daglimiet op bevestigingsmails (MAILS_PER_DAG_MAX): één regel per verstuurde (of gereserveerde) mail, met alleen het
-- tijdstip. Geen adres, geen koppeling met een aanmelding: zo telt ook een herverzending of een later gewiste aanmelding
-- mee. Reserveren gebeurt in één opdracht (INSERT ... SELECT ... WHERE count < max), dus gelijktijdige verzoeken kunnen
-- de limiet niet samen overschrijden. Regels ouder dan 35 dagen worden gewist (ruimOp).
CREATE TABLE IF NOT EXISTS verzending (
  id  INTEGER PRIMARY KEY,
  op  TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS verzending_op ON verzending (op);

-- Na een herstel van de database (D1 Time Travel) legt de beheerder hier het herstelpunt vast (lanceringsmelding-beheer.mjs
-- herstel-vastleggen). Bevestigde aanmeldingen met een bevestiging op of vóór dat punt zijn geblokkeerd: zij krijgen geen
-- lanceringsmail, omdat een afmelding van na het herstelpunt verloren kan zijn gegaan. Alleen de bezoeker heft dat op, door
-- opnieuw aan te melden en te bevestigen. Het punt kan alleen later worden gezet, nooit eerder of weg (geen beheeropdracht).
CREATE TABLE IF NOT EXISTS herstel (
  id             INTEGER PRIMARY KEY CHECK (id = 1),
  herstelpunt    TEXT    NOT NULL,
  vastgelegd_op  TEXT    NOT NULL
);

-- De verzendstatus van de lanceringsmail, per aanmelding (geen adres; weg zodra de aanmelding weg is). Vóór elk verzoek
-- aan Lettermint wordt de aanmelding hier geclaimd ('bezig'), met de hash van de inhoud en het tijdstip van de eerste
-- poging van deze ronde. De Idempotency-Key is lancering-<aanmelding_id>-<ronde>. Een onzekere uitkomst mag alleen
-- binnen 23 uur na de eerste poging worden herhaald (Lettermint onthoudt de sleutel 24 uur), met dezelfde sleutel en
-- dezelfde inhoud; daarna gaat de status naar 'controle' en verstuurt niets meer automatisch. Alleen na een zekere
-- weigering ('geweigerd') begint een nieuwe ronde met een nieuwe sleutel. Zie docs/thuisplanner-website.md, sectie 7.
CREATE TABLE IF NOT EXISTS lanceringspoging (
  aanmelding_id      INTEGER PRIMARY KEY,
  ronde              INTEGER NOT NULL CHECK (ronde >= 0),
  inhoud_hash        TEXT    NOT NULL,
  eerste_poging_op   TEXT    NOT NULL,
  laatste_poging_op  TEXT    NOT NULL,
  pogingen           INTEGER NOT NULL CHECK (pogingen >= 1),
  status             TEXT    NOT NULL CHECK (status IN ('bezig', 'onzeker', 'geweigerd', 'controle'))
);

-- Een oplopend volgnummer per verzendpoging van de lanceringsmail (en per vastgelegd herstelpunt), met alleen het
-- tijdstip. Wordt nooit gewist. Het beheer schrijft het laatste nummer ook in een journaal buiten de database; staat de
-- database na een herstel op een lager nummer, dan weigert het versturen tot het herstelpunt opnieuw is vastgelegd.
CREATE TABLE IF NOT EXISTS lanceringslog (
  id  INTEGER PRIMARY KEY AUTOINCREMENT,
  op  TEXT    NOT NULL
);
