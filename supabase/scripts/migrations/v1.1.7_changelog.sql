-- Migration v1.1.7 — Changelog (multilingue)
-- La table app_changelogs est créée par v1.1.0_changelog.sql.
-- Au lancement, l'app affiche une seule fois la ligne dont "version" correspond
-- EXACTEMENT à la version installée (Constants.expoConfig.version) — voir hooks/useAppUpdateCheck.ts.
--
-- La v1.1.7 met en avant l'avance du chrono pendant un match.
--
-- Format localisé (depuis v1.1.2) :
--   title : objet { "fr": "...", "en": "...", "de": "...", "es": "..." }  (stocké en texte JSON)
--   items : objet { "fr": [ { emoji, title, text } ], "en": [...], ... }
-- Le hook résout la langue active, avec repli langue courante → fr → en → première dispo.
-- published = false : passer à true une fois le build disponible sur les stores.

INSERT INTO app_changelogs (version, title, items, published)
VALUES (
  '1.1.7',
  '{"fr":"Quoi de neuf ?","en":"What''s new?","de":"Was ist neu?","es":"¿Qué hay de nuevo?"}',
  '{
    "fr": [
      {"emoji":"⏩","title":"Avancez le chrono en un geste","text":"Recalez-le sur celui de la salle en plein match. Touchez le chrono pour ajouter 1 s, 10 s, 30 s ou 1 min, ou restez appuyé sur ⏩ pour faire défiler le temps."},
      {"emoji":"🏀","title":"Qui est sur le terrain ?","text":"Les filtres du match signalent les joueurs sur le terrain et affichent leur temps de jeu."},
      {"emoji":"👥","title":"Équipes prêtes tout de suite","text":"Une nouvelle équipe est utilisable dès sa création, sans validation."},
      {"emoji":"🔑","title":"Connexion plus simple","text":"Renvoyez l''e-mail de confirmation depuis l''écran de connexion, avec des messages d''erreur plus clairs."}
    ],
    "en": [
      {"emoji":"⏩","title":"Move the clock forward in one gesture","text":"Match it to the gym clock in the middle of a game. Tap the clock to add 1 s, 10 s, 30 s or 1 min, or hold ⏩ to fast-forward."},
      {"emoji":"🏀","title":"Who is on the court?","text":"The game filters highlight the players on the court and show their playing time."},
      {"emoji":"👥","title":"Teams ready right away","text":"A new team can be used as soon as it is created, with no approval needed."},
      {"emoji":"🔑","title":"Easier sign-in","text":"Resend the confirmation email from the sign-in screen, with clearer error messages."}
    ],
    "de": [
      {"emoji":"⏩","title":"Spieluhr mit einem Griff vorstellen","text":"Gleiche sie mitten im Spiel an die Hallenuhr an. Tippe auf die Uhr, um 1 s, 10 s, 30 s oder 1 min hinzuzufügen, oder halte ⏩ gedrückt, um vorzuspulen."},
      {"emoji":"🏀","title":"Wer steht auf dem Feld?","text":"Die Spielfilter heben die Spieler auf dem Feld hervor und zeigen ihre Spielzeit."},
      {"emoji":"👥","title":"Teams sofort einsatzbereit","text":"Ein neues Team ist direkt nach dem Erstellen nutzbar, ohne Freigabe."},
      {"emoji":"🔑","title":"Einfachere Anmeldung","text":"Sende die Bestätigungs-E-Mail direkt vom Anmeldebildschirm erneut, mit verständlicheren Fehlermeldungen."}
    ],
    "es": [
      {"emoji":"⏩","title":"Adelanta el cronómetro con un gesto","text":"Ajústalo al del pabellón en pleno partido. Toca el cronómetro para añadir 1 s, 10 s, 30 s o 1 min, o mantén pulsado ⏩ para que el tiempo avance más rápido."},
      {"emoji":"🏀","title":"¿Quién está en la pista?","text":"Los filtros del partido señalan a los jugadores en pista y muestran su tiempo de juego."},
      {"emoji":"👥","title":"Equipos listos al instante","text":"Un equipo nuevo se puede usar nada más crearlo, sin validación."},
      {"emoji":"🔑","title":"Inicio de sesión más sencillo","text":"Reenvía el correo de confirmación desde la pantalla de inicio de sesión, con mensajes de error más claros."}
    ]
  }'::jsonb,
  false
)
ON CONFLICT (version) DO NOTHING;
