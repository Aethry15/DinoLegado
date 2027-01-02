BEGIN;
SET LOCAL ROLE prod_migrator;
SET LOCAL TIME ZONE 'UTC';
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='8s';
SET LOCAL search_path=pg_catalog,public;
-- Preserve the existing article IDs, translations, dates and notification receipts.
UPDATE news n SET type='tid_start'
FROM "OfficialNews" o
WHERE n.id=o."newsId" AND o.category='event' AND n.type='update'
 AND n.slug IN ('interdojo-2027-01-11','interdojo-2027-02-08');

DO $tid$
DECLARE
 m date;
 d date;
 pub timestamp;
 k text;
 nid integer;
BEGIN
 FOR m IN SELECT generate_series(date_trunc('month',now()),date_trunc('month',now())+interval '1 month',interval '1 month')::date LOOP
  d:=m+7+((8-extract(isodow from m)::integer)%7);
  IF d<date '2027-01-11' OR d<=current_date THEN CONTINUE; END IF;
  pub:=CASE WHEN d=date '2027-01-11' THEN timestamp '2027-01-02 05:00' ELSE (d-7)::timestamp END;
  k:='interdojo-'||to_char(d,'YYYY-MM-DD');
  IF EXISTS(SELECT FROM news WHERE slug=k) THEN CONTINUE; END IF;
  INSERT INTO news(slug,type,"isPublished","publishedAt","updatedAt") VALUES(k,'tid_start',true,pub,now()) ON CONFLICT(slug) DO NOTHING RETURNING id INTO nid;
  IF nid IS NULL THEN CONTINUE; END IF;
  INSERT INTO "OfficialNews"("newsId",category) VALUES(nid,'event');
  INSERT INTO news_translations("newsId",lang,title,content,"updatedAt")
  SELECT nid,l,CASE WHEN d=date '2027-01-11' THEN title1 ELSE title2 END,
   CASE WHEN d=date '2027-01-11' THEN body1 ELSE replace(body2,'@',to_char(d,'YYYY-MM-DD')) END,now()
  FROM (VALUES
('ES'::"Language",$copy$¡Llega el primer Torneo Inter-Dojo de DinoLegado!$copy$,$copy$¡Maestros, ha llegado el momento de demostrar de qué están hechos!

Después de innumerables entrenamientos y desafíos, el Dojo abrirá sus puertas a los mejores maestros de Dinoland. La estrategia, la preparación y la sinergia entre tus Dinos serán fundamentales para alcanzar la gloria. ¿Quién conseguirá la prestigiosa Medalla Zen y se convertirá en nuestro primer campeón?

## Reglas de esta edición
- **Inicio:** 11 de enero de 2027 a las 00:00 UTC.
- **Modalidad:** 3 vs. 3.
- **Nivel máximo:** 50.
- Veneno permitido.
- Sin objetos equipables ni mágicos.
- Sin Dinos de rango.

## Clasificatorias
Participa en los desafíos diarios del Dojo y acumula puntos. Los 64 mejores maestros pasarán a la fase de grupos y lucharán por llegar a la gran final.

¡El primer Dino que elijas representará a tu equipo durante todo el torneo!

## Recompensas
Los 64 clasificados recibirán **un huevo de Tufufu cada uno**. Además, según tu posición final, recibirás la siguiente parte del pozo de oro y los premios adicionales indicados.

- **Campeón** — 15 %, huevo de Tufufu raro, caja legendaria, 2 Napodinos de oro
- **Subcampeón** — 10 %, huevo de Tufufu raro, 1 Napodino de oro
- **3–4** — 7,5 %, 1 Napodino de oro
- **5–8** — 4 %, 1 Napodino de oro
- **9–16** — 2 %
- **17–32** — 1 %
- **33–48** — 0,75 %
- **49–64** — 0,625 %

Los porcentajes son por participante. También habrá premios al alcanzar los 1.000, 2.000 y 2.500 puntos en las clasificatorias.

## ¡Que comience el espectáculo!
Gracias a todos los maestros que participaron en la elección del formato. Sus opiniones y entusiasmo nos ayudan a seguir construyendo esta aventura juntos.

¡Prepara a tus mejores Dinos, estudia a tus rivales y escribe tu nombre en la historia de DinoLegado!

**64 maestros. 192 Dinos. Un solo campeón.**$copy$,$copy$¡Prepárate para el Torneo Inter-Dojo!$copy$,$copy$Maestros, el próximo Torneo Inter-Dojo comenzará el **@ a las 00:00 UTC**. Tienen una semana para preparar a sus Dinos y afinar su estrategia. ¡Gracias por participar y mucha suerte en el Dojo!$copy$),
('EN'::"Language",$copy$DinoLegado’s first Inter-Dojo Tournament is coming!$copy$,$copy$Masters, it’s time to show what you’re made of!

After countless training sessions and challenges, the Dojo will open its doors to Dinoland’s finest masters. Strategy, preparation and teamwork between your Dinos will be key. Who will claim the coveted Zen Medal and become our first champion?

## Rules for this edition
- **Start:** January 11, 2027 at 00:00 UTC.
- **Format:** 3 vs. 3.
- **Maximum level:** 50.
- Poison is allowed.
- No equippable or magical items.
- No ranked Dinos.

## Qualifiers
Earn points in the daily Dojo challenges. The top 64 masters advance to the group stage and fight for a place in the grand final.

The first Dino you select will represent your team throughout the tournament!

## Rewards
All 64 qualifiers will receive **one Tofufu egg each**. Your final position also earns you the following share of the gold pool and any listed extras.

- **Champion** — 15 %, rare Tofufu egg, legendary box, 2 Gold Napodinos
- **Runner-up** — 10 %, rare Tofufu egg, 1 Gold Napodino
- **3–4** — 7.5 %, 1 Gold Napodino
- **5–8** — 4 %, 1 Gold Napodino
- **9–16** — 2 %
- **17–32** — 1 %
- **33–48** — 0.75 %
- **49–64** — 0.625 %

Percentages are per player. You can also earn rewards at 1,000, 2,000 and 2,500 points in the qualifiers.

## Let the show begin!
Thank you to every master who helped choose the format. Your ideas and enthusiasm help shape this adventure.

Prepare your best Dinos, study your rivals and make DinoLegado history!

**64 masters. 192 Dinos. One champion.**$copy$,$copy$Get ready for the Inter-Dojo Tournament!$copy$,$copy$Masters, the next Inter-Dojo Tournament starts on **@ at 00:00 UTC**. You have a week to train your Dinos and refine your strategy. Thank you for taking part and good luck in the Dojo!$copy$),
('FR'::"Language",$copy$Le premier Tournoi Inter-Dojo de DinoLegado approche !$copy$,$copy$Maîtres, le moment est venu de montrer de quoi vous êtes capables !

Après tant d’entraînements et de défis, le Dojo ouvrira ses portes aux meilleurs maîtres de Dinoland. La stratégie, la préparation et la complémentarité de vos Dinos feront la différence. Qui remportera la prestigieuse Médaille Zen et deviendra notre premier champion ?

## Règles de cette édition
- **Début :** le 11 janvier 2027 à 00:00 UTC.
- **Format :** 3 contre 3.
- **Niveau maximal :** 50.
- Poison autorisé.
- Aucun objet à équiper ni objet magique.
- Dinos de rang interdits.

## Qualifications
Cumulez des points lors des défis quotidiens du Dojo. Les 64 meilleurs maîtres passeront à la phase de groupes et tenteront de se qualifier pour la grande finale.

Le premier Dino sélectionné représentera votre équipe tout au long du tournoi !

## Récompenses
Chacun des 64 qualifiés recevra **un œuf de Toufufu**. Selon votre classement final, vous recevrez aussi la part du butin en or et les récompenses supplémentaires indiquées ci-dessous.

- **Champion** — 15 %, œuf de Toufufu rare, coffre légendaire, 2 Napodinos d’or
- **Finaliste** — 10 %, œuf de Toufufu rare, 1 Napodino d’or
- **3–4** — 7,5 %, 1 Napodino d’or
- **5–8** — 4 %, 1 Napodino d’or
- **9–16** — 2 %
- **17–32** — 1 %
- **33–48** — 0,75 %
- **49–64** — 0,625 %

Les pourcentages s’appliquent à chaque participant. Des récompenses vous attendent aussi à 1 000, 2 000 et 2 500 points lors des qualifications.

## Que le spectacle commence !
Merci à tous les maîtres qui ont participé au choix du format. Vos idées et votre enthousiasme nous aident à construire cette aventure ensemble.

Préparez vos meilleurs Dinos, étudiez vos adversaires et entrez dans l’histoire de DinoLegado !

**64 maîtres. 192 Dinos. Un seul champion.**$copy$,$copy$Préparez-vous pour le Tournoi Inter-Dojo !$copy$,$copy$Maîtres, le prochain Tournoi Inter-Dojo débutera le **@ à 00:00 UTC**. Vous avez une semaine pour préparer vos Dinos et peaufiner votre stratégie. Merci de votre participation et bonne chance au Dojo !$copy$),
('DE'::"Language",$copy$Das erste Inter-Dojo-Turnier von DinoLegado steht bevor!$copy$,$copy$Meister, zeigt, was in euch steckt!

Nach unzähligen Trainingseinheiten und Herausforderungen öffnet das Dojo bald seine Tore für die besten Meister von Dinoland. Strategie, Vorbereitung und das Zusammenspiel eurer Dinos werden entscheidend sein. Wer holt sich die begehrte Zen-Medaille und wird unser erster Champion?

## Regeln dieser Ausgabe
- **Beginn:** 11. Januar 2027 um 00:00 UTC.
- **Format:** 3 gegen 3.
- **Höchststufe:** 50.
- Gift ist erlaubt.
- Keine Ausrüstungsgegenstände oder magischen Gegenstände.
- Keine Rang-Dinos.

## Qualifikation
Sammelt Punkte bei den täglichen Herausforderungen im Dojo. Die besten 64 Meister ziehen in die Gruppenphase ein und kämpfen um einen Platz im großen Finale.

Der zuerst ausgewählte Dino vertritt euer Team während des gesamten Turniers!

## Belohnungen
Alle 64 Qualifizierten erhalten **je ein Tofufu-Ei**. Je nach Platzierung bekommt ihr zusätzlich den folgenden Anteil am Goldtopf und die aufgeführten Extras.

- **Platz 1** — 15 %, seltenes Tofufu-Ei, legendäre Truhe, 2 Goldene Napodinos
- **Platz 2** — 10 %, seltenes Tofufu-Ei, 1 Goldener Napodino
- **3–4** — 7,5 %, 1 Goldener Napodino
- **5–8** — 4 %, 1 Goldener Napodino
- **9–16** — 2 %
- **17–32** — 1 %
- **33–48** — 0,75 %
- **49–64** — 0,625 %

Die Prozentangaben gelten pro Person. Auch bei 1.000, 2.000 und 2.500 Punkten in der Qualifikation gibt es Belohnungen.

## Die Show beginnt!
Danke an alle Meister, die über das Format abgestimmt haben. Mit euren Ideen und eurer Begeisterung gestaltet ihr dieses Abenteuer mit.

Bereitet eure besten Dinos vor, studiert eure Gegner und schreibt Geschichte in DinoLegado!

**64 Meister. 192 Dinos. Ein Champion.**$copy$,$copy$Macht euch bereit für das Inter-Dojo-Turnier!$copy$,$copy$Meister, das nächste Inter-Dojo-Turnier beginnt am **@ um 00:00 UTC**. Ihr habt eine Woche Zeit, eure Dinos vorzubereiten und eure Strategie zu verfeinern. Danke fürs Mitmachen und viel Glück im Dojo!$copy$)
  ) AS texts(l,title1,body1,title2,body2);
 END LOOP;
END $tid$;
COMMIT;
