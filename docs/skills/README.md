# Thuisplanner-skills (kopie ter naslag)

In deze map staan kopieën van de vijf Thuisplanner-skills die Bas als plugin in de Claude-app heeft geïnstalleerd. Zo
kan Codex ze lezen, en laat een wijziging een spoor na. De werkende versie staat in de pluginmap van de Claude-app. Wie
een skill aanpast, werkt ook de kopie hier bij, in dezelfde PR.

**Rangorde:** een skill is een algemene werkinstructie. Bij een tegenstrijdigheid gaan altijd voor:

- de verplichte leesvolgorde uit `CLAUDE.md`: `PRODUCT_PRINCIPLES.md` → `docs/productkompas-beslissingen.md` →
  `docs/roadmap.md` → de relevante documentatie;
- de werkafspraken van Bas: akkoord per stap, en geen opgeslagen toegang zonder akkoord.

| Skill | Wanneer | Wie gebruikt hem |
| --- | --- | --- |
| [Feedbackverwerker](thuisplanner-feedbackverwerker.md) | Gezinsfeedback of post-its op het Figma-bord verwerken | Een sessie, op verzoek van de regie; levert aan de regie |
| [Productdesigner](thuisplanner-productdesigner.md) | Een UX-vraag of ontwerpkeuze (Overzicht, Agenda 2.0, UX 2.0) | De sessie van dat werkpakket |
| [Gezinstester](thuisplanner-gezinstester.md) | Een gebouwde wijziging per gebruikersscenario testen | De bouwende sessie of de bèta-integrator |
| [Releasecontrole](thuisplanner-releasecontrole.md) | Go/no-go voor de bèta, migraties, de verhuizing, externe gezinnen, of een uitzondering van de poortwachter | De bèta-integrator of de eigenaar van de PR |
| [Regievoering](thuisplanner-regievoering.md) | Dagoverzicht, acties voor Bas, overdracht tussen sessies | Alleen de regie-sessie |

Een gewone PR naar staging die aan de regels van `docs/automatisch-mergen.md` voldoet, heeft geen skill nodig. De
poortwachter, Codex en CI zijn daarvoor genoeg.

Vastgelegd op 20 december 2026, na de controle van 19 december (botsingen T1–T15, voorstellen 1–7).

**Verschil met de geïnstalleerde versie:** de link naar het Figma-bord is hier weggelaten, omdat deze repository openbaar
is. Verder is de tekst gelijk.
