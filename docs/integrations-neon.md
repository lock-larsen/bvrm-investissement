# Journal de reprise de l’intégration Neon

## 01 — Audit du dépôt restauré et des services

**Description.** La version restaurée contient des vues publiques et un espace simulé en mémoire. L’inscription affiche une première étape avec nom complet, e-mail, pays, type de pièce, fichier et accord. Il n’y a pas de page de connexion dans ce commit. Les anciens fichiers d’exemple contenaient des identifiants : les exemples actuels doivent rester vides et la configuration réelle rester hors Git.

**Comment ça marche ?** La mise en page et les champs existants de l’étape 1 restent identiques. L’étape 2 complète la sécurité du compte. PostgreSQL enregistre les champs de l’interface, Neon Auth l’identité et le mot de passe, et les buckets privés le contenu des fichiers.

**Vérifications.** 1. Projet existant à Francfort et schéma existant recensés. 2. Neon Auth confirme le code obligatoire à l’inscription et la révocation des sessions après réinitialisation. 3. Sept buckets privés et fonction de relevé déjà déployée, aucune recréation de ces ressources.

## 02 — Données d’inscription et type de compte

**Description.** Les deux migrations initiales existaient déjà sur Neon. La troisième conserve les profils existants et les renomme `bvrm.users`. Elle ajoute l’e-mail issu de la session vérifiée, le type de pièce, la référence du fichier privé et la date de fin du parcours. Le pays reste un code associé aux libellés existants. L’accord est versionné dans `bvrm.consent`. Les comptes créés sur le site sont `standard` ; le type `admin` est réservé, sans interface ni droit administrateur côté site.

**Comment ça marche ?** Le fichier est associé au même compte et au même type de document par une clé étrangère. Le compte est finalisé avec le consentement et la soumission du dossier dans la même transaction.

**Vérifications.** Sur la branche d’intégration : 1. Création avec le rôle par défaut et tentative de promotion refusée. 2. Mauvais type de pièce refusé ; bonne pièce, consentement et dossier confirmés. 3. Lecture et réutilisation de la pièce par un autre compte refusées. Les données de test ont été annulées. Migration appliquée sur `main` après ces trois contrôles.

## 03 — Création du compte sans changement du formulaire d’identité

**Description.** Le site conserve la grille, le panneau, les textes, les champs, les choix et les classes de la première étape. L’étape de sécurité reprend le même panneau. Le code est envoyé et vérifié par Neon Auth ; Next.js transmet la pièce au bucket privé seulement après authentification et vérification de l’adresse.

**Comment ça marche ?** Remplir « Votre identité », choisir un mot de passe, saisir le code reçu, puis attendre la confirmation « Compte créé ». Si le dépôt échoue, le compte vérifié peut reprendre son inscription et sélectionner de nouveau la pièce. Les fichiers et mots de passe temporaires ne sont pas placés dans le stockage du navigateur.

**Vérifications.** 1. Aucune modification CSS ; les champs, libellés et classes du premier écran ont été contrôlés sur la version compilée. 2. Inscription d’une identité fictive sur la branche de test ; Neon a refusé la connexion avant vérification et Next.js a refusé l’envoi de fichier anonyme. 3. Écriture S3 d’un fichier factice, refus de lecture anonyme et avec le jeton d’écriture, puis retrait de la pièce de test. La réception et l’utilisation d’un code dans le navigateur restent à confirmer avec une boîte contrôlée.

## 04 — Connexion et profil

**Description.** L’écran de connexion utilise la grille et le panneau existants. La page investisseur et chacune de ses API contrôlent la session vérifiée et l’inscription terminée. Le profil modifie le nom, le téléphone et le pays. Neon Auth conserve l’adresse de connexion et les mots de passe.

**Comment ça marche ?** Se connecter par e-mail, puis ouvrir le profil. Pour un changement de mot de passe, saisir l’ancien et le nouveau. Pour un oubli, demander un code, le saisir et choisir un nouveau mot de passe. Le changement ferme les autres sessions ; la réinitialisation ferme les sessions existantes.

**Vérifications.** Accès direct à la page et aux trois API refusé sans session ; compte fictif non vérifié refusé par Neon ; mode OTP et révocation relus dans la configuration Neon. La connexion positive, la modification du mot de passe et la révocation effective après réinitialisation attendent l’essai avec une adresse contrôlée.

## 05 — Activités de l’investisseur

**Description.** Portefeuille, ordres, réservations, annulations, demandes de dépôt/retrait/attestation, justificatifs, assistance et export CSV. PostgreSQL fournit les prix illustratifs et calcule les frais. Les ordres à cours limité restent en attente. La Neon Function de Francfort génère le CSV après autorisation par Next.js.

**Comment ça marche ?** Passer un ordre ou déposer une demande depuis l’espace privé. Les données restent disponibles au rechargement. Une annulation libère les fonds ou les titres réservés. Les demandes simulées ne déclenchent aucun paiement ou ordre de marché. Un service de revue KYC, les fournisseurs de paiement et les connexions officielles BRVM/SGI sont nécessaires avant usage réel.

**Vérifications.** 1. Sur la branche de test : frais, débit unique lors d’un rejeu et refus de vendre des titres indisponibles. 2. Réservation puis restitution des espèces et des titres, refus de lire ou annuler l’ordre d’un autre compte. 3. Fonction existante vérifiée par HTTPS : refus 401 sans autorisation valide, CSV 200 avec le secret serveur. Les parcours depuis une session vérifiée restent à confirmer.

## 06 — Exécution Next.js et accès aux services

**Description.** Next.js utilise une connexion PostgreSQL native avec TLS vérifié. Les requêtes HTTPS du pilote précédent expiraient depuis le poste de test ; le port PostgreSQL natif répond. Les requêtes de relevé utilisent la pile HTTPS native. Le contexte de chaque investisseur est fixé dans la transaction et disparaît à sa fin. L’ancien verrou npm contenait des entrées sans version ; elles ont été complétées à partir du registre.

**Comment ça marche ?** Lancer Next.js côté serveur avec les paramètres locaux hors Git. Les identifiants applicatifs sont limités aux écritures nécessaires. Le test navigateur isolé utilise `http://localhost:3028/inscription` et le type CNI. Seule une pièce fictive doit être utilisée. Pour la mise en ligne, configurer l’origine HTTPS et un expéditeur dédié dans Neon Auth.

**Vérifications.** 1. Build de production et TypeScript réussis. 2. Vérification npm du verrou (`npm ci --dry-run`) et contrôle de l’absence de secrets dans l’exemple. 3. Connexion native confirmée sur les deux branches : rôle limité, contexte RLS réinitialisé après transaction et 70 cotations sur `main`.

## 09 — Restructuration de la base et inscription écrite dans les deux magasins

**Description.** La base a été reprise à zéro (`db/db.sql`) : toutes les colonnes `user_id` sont en `uuid`, `bvrm.users` référence directement `neon_auth.user(id)` (RESTRICT), l'e-mail ne vit que dans Neon Auth et l'achèvement de l'inscription est calculé (`bvrm.account_status`) à partir de la pièce d'identité non refusée. Les anciennes migrations 002 à 006 sont obsolètes ; `db/migration.sql` fournit `bvrm.register_user` et `bvrm.account_status`.

**Comment ça marche ?** À l'inscription, la route d'authentification valide les données d'identité (prénoms, nom, téléphone, pays, case « Autre pays » alignée sur le code `ZZ`), crée le compte Neon Auth, puis écrit le profil côté PostgreSQL via `bvrm.register_user` (idempotent, avec le contexte RLS `bvrm.user_id`), y compris le dossier KYC en brouillon. Un échec d'écriture n'empêche pas le compte Neon Auth et se répare à la finalisation de l'espace, qui rappelle `register_user` avant le dépôt. Le dépôt écrit d'abord l'objet S3 (`{user_id}/{object_key}`, bucket = type de pièce), puis la ligne `bvrm.document`, puis soumet le KYC ; plus aucune ligne fantôme sans objet stocké. L'espace lit `bvrm.account_status` ; le portefeuille espèces n'existe qu'après validation du dossier par le back-office.

**Vérifications.** 1. `db/db.sql` et `db/migration.sql` rejoués sur PostgreSQL 18 (rôle applicatif limité, émulation Neon) : profil, KYC brouillon, pièce unique, soumission, `registration_complete` à vrai, isolation RLS d'un tiers. 2. TypeScript et build de production réussis. 3. Toutes les requêtes des routes espace et dépôt rejouées sous `bvrm_app` : profils, documents, opérations, support, refus du nom légal après soumission.

## 08 — Provisionnement du compte et déblocage de l’inscription

**Description.** Depuis le déplacement du dépôt de pièce dans l’espace, la ligne `bvrm.users` n’était écrite qu’au dépôt, mais l’espace échouait avant d’afficher le formulaire d’ouverture : l’ouverture du portefeuille simulé (`bvrm.open_demo_wallet`) tombait sur la clé étrangère vers `bvrm.users` encore absente (erreur 23503 au chargement) et tout nouvel inscrit restait bloqué sur « Espace temporairement indisponible ». La conversion entre compte applicatif et identité Neon Auth est désormais formelle et typée.

**Comment ça marche ?** La migration `db/006-provisioning.sql` aligne les types : les colonnes `user_id` des dix tables applicatives passent en `uuid`, type réel de `neon_auth.user(id)` (Better Auth). Les clés étrangères sont recréées, les politiques RLS comparent désormais `user_id::text` au contexte de session, et la clé étrangère `users_account_identity` relie `bvrm.users(user_id)` à `neon_auth.user(id)` (suppression en cascade, existant non revérifié). Toute valeur non convertible est signalée avec un exemple avant toute écriture ; la migration est rejouable. `bvrm.provision_user` crée la ligne de compte depuis les données vérifiées de la session. Le chargement de l’espace provisionne le compte avant d’ouvrir le portefeuille, un seul appel par transaction, rejouable sans effet. Le formulaire de finalisation reste affiché tant que l’ouverture n’est pas terminée, même après un dépôt qui a échoué.

**Vérifications.** 1. Toute la chaîne 001 à 006 rejouée sur PostgreSQL 18 avec le rôle applicatif limité, le contexte RLS et un `neon_auth.user` en uuid : conversion des dix tables, clés étrangères et dix politiques recréées. 2. Session vérifiée sans profil : provisioning, portefeuille, ordres (marché et limite), dépôt, complétion et rechargement réussis ; provisioning rejoué sans effet ; identité inconnue refusée par la clé étrangère ; migration rejouée sans effet ; profil ancien non uuid signalé avant conversion. 3. TypeScript et build de production réussis.

## 07 — Invalidation des anciens accès

**Description.** Après accord, l’ancien jeton S3 exposé dans Git a été révoqué. Le mot de passe du rôle propriétaire a été renouvelé sur `main` et `integration`. Les nouveaux paramètres restent hors Git.

**Comment ça marche ?** Next.js utilise un compte PostgreSQL distinct sans privilèges administrateur, un jeton limité à l’écriture S3 et un secret dédié pour la fonction de relevé. Les paramètres exposés dans l’ancien commit ne doivent plus être utilisés, même s’ils restent présents dans l’historique.

**Vérifications.** Neon confirme que l’ancien jeton est inactif, que le jeton de remplacement est limité à l’écriture et que le rôle applicatif lit toujours les 70 cotations après la rotation. La connexion directe depuis le poste a réussi avant la rotation ; certains contrôles directs ultérieurs ont expiré alors que le contrôle du même rôle via le connecteur Neon réussissait.
# Journal des intégrations Neon

## 00 — Audit du prototype

**Description.** Le site est une application Next.js à page unique, exportée en HTML statique. L’accueil, les cotations, les graphiques, le parcours d’ouverture, l’espace investisseur, les relevés et l’assistance sont des vues React. Les titres et leurs prix sont des exemples locaux ; les graphiques sont illustratifs. Le formulaire d’ouverture ne transmet pas le fichier. Le portefeuille repart de 100 000 FCFA fictifs à chaque chargement. Dépôt, retrait, attestation et assistance ne déclenchent aucun service externe.

**Comment ça marche ?** L’authentification doit précéder le dossier investisseur et l’envoi des pièces. Next.js fournit les routes serveur, Neon Auth gère les identités, PostgreSQL conserve les données applicatives et le stockage privé conserve les pièces. La simulation doit rester clairement identifiée. Les opérations réelles exigent des intégrations BRVM/SGI, paiements et messagerie officielles, un processus de contrôle KYC et une validation métier.

## 01 — Projet PostgreSQL à Francfort

**Description.** Projet `bvrm-investissement` (`square-leaf-22729552`), région `aws-eu-central-1`, base `bvrm`, PostgreSQL 18.

**Comment ça marche ?** Le projet regroupe la base, les identités et les services Neon. La branche `main` est prête à héberger le schéma.

**Vérifications.** Région confirmée dans la réponse de création, relue via la fiche du projet et confirmée dans la liste des projets. Branche `main` en état `ready`.

## 10 — Dépôt d'activation, numéro de série et créditure par l'admin

**Description.** Conformément au parcours validé par le client : après le dépôt de la pièce d'identité (CNI), le compte n'est pas encore actif. L'investisseur crée son dépôt d'activation (100 000 FCFA minimum) : la plateforme génère un numéro de série unique (`BVRM-AAAA-XXXXXX`, propre à l'opération) qu'il envoie à son agent par WhatsApp (lien de partage prérempli). La demande reste « En attente de confirmation de l'agent ». L'admin (back-office, rôle unique fusionnant agent et admin) encaisse puis crédite la demande : le compte espèces est ouvert (dossier KYC approuvé exigé), le solde est crédité, le compte est activé et le client reçoit un e-mail de confirmation via Resend. Les recharges suivantes exigent 10 000 FCFA minimum. Tant que le compte n'est pas activé, les ordres sont refusés (espace consultable). Les retraits restent des demandes simples, hors flux « numéro de série ».

**Comment ça marche ?** La migration `db/007-activation.sql` (rejouable) ajoute `bvrm.users.activated_at`, les colonnes `serial_code` (index unique partiel), `is_activation`, `credited_at` et `contact_email` à `bvrm.operation_request`, le motif `deposit` dans le journal d'espèces, la table `bvrm.staff` (annuaire des administrateurs : nom complet et téléphone, identités et mots de passe gérés par Neon Auth, jamais de mot de passe stocké en base, lecture et écriture encadrées par RLS) et deux fonctions `bvrm_core` : `request_deposit(montant, canal, e-mail)` applique les minimums (100 000 avant activation, 10 000 ensuite) et génère le numéro de série en base ; `credit_deposit(demande)` ouvre le compte espèces si besoin, crédite, journalise, horodate et active. Le back-office (`/back-office`) s'appuie sur la session Neon Auth de l'investisseur : seuls les comptes dont l'e-mail vérifié figure dans `bvrm.staff` y accèdent ; il se connecte avec un rôle PostgreSQL distinct (`BACKOFFICE_DATABASE_URL`, membre de `bvrm_backoffice`, jamais partagé avec l'application investisseur). L'administrateur modifie son profil (nom complet, téléphone) et son mot de passe depuis l'onglet « Mon profil » et ajoute de nouveaux administrateurs (compte Neon Auth + inscription dans l'annuaire) depuis l'onglet « Administrateurs ». La notification Resend exige `RESEND_API_KEY` (et optionnellement `RESEND_FROM`) ; sans clé, la créditure reste valide et l'absence d'envoi est consignée. Pour un existant, appliquer la migration `db/012-staff-neon-auth.sql` (rejouable) qui remplace `display_name`/`password_hash` par `full_name`/`phone`. Premier admin : créer le compte dans la console Neon (Auth → Users, e-mail vérifié puis « Make admin »), puis l'enregistrer avec `DATABASE_URL` (rôle migration) : `node scripts/add-staff.cjs admin@exemple.com "Nom complet" "+2250700000000"`.

**Vérifications.** 1. `npx tsc --noEmit` et build de production réussis. 2. `db/007-activation.sql` rejouable ; contraintes du journal reconstruites avec noms explicites ; politiques RLS ajoutées pour `bvrm_core` (demandes, utilisateurs) et `bvrm_backoffice` (staff). 3. Chemin nominal attendu : pièce déposée → demande d'activation 100 000 → numéro de série → crédit admin (après KYC approuvé) → compte activé, solde crédité, e-mail envoyé → recharges dès 10 000 ; refus des ordres et des dépôts < minimum avant activation.

## 11 — Salle de marché : exécution des ordres et fiche investisseur

**Description.** Les ordres (achats et ventes d'actions et d'obligations) transmis par les investisseurs restent « pending » jusqu'à décision de la salle de marché. Le back-office gagne un onglet « Ordres » : liste complète des ordres avec nature du titre (action ou obligation, coupon et échéance pour les obligations), sens, type, quantité, prix, frais et statut, filtres (recherche, sens, nature, statut) et actions « Exécuter » / « Annuler » sur les ordres en attente. Il gagne aussi un onglet « Investisseurs » : liste des clients avec KYC, activation, encours espèces et titres ; un clic ouvre la fiche détaillée (bouton retour en haut) avec informations personnelles, dépôts/retraits, portefeuille détenu et historique des ordres achetés et vendus.

**Comment ça marche ?** La migration `db/010-orders-backoffice.sql` (rejouable, `bvrm_owner`) élargit la politique `order_select_staff` de `bvrm.trade_order` à l'historique complet, ajoute les politiques et `GRANT SELECT` de lecture pour `bvrm_backoffice` sur `bvrm.cash_account`, `bvrm.cash_ledger_entry` et `bvrm.holding`, et accorde `EXECUTE` sur `bvrm.cancel_order(uuid)`. Aucune écriture directe : l'exécution passe par `bvrm.execute_order` (déjà accordée) et l'annulation par `bvrm.cancel_order`, toutes deux `SECURITY DEFINER` (`bvrm_core`) appelées dans le contexte du propriétaire via `set_config('bvrm.user_id', …)` ; les soldes ne bougent que par le journal d'espèces. La route `/api/back-office` expose `GET ?investor=<uuid>` (fiche), la liste des ordres et des investisseurs, et les actions `execute-order` / `cancel-order`.

**Vérifications.** 1. `npx tsc --noEmit` et build de production réussis. 2. `db/db.sql` harmonisé : une installation fraîche produit le même état qu'après la migration 010. 3. Chemin nominal attendu : ordre d'achat en attente → « Exécuter » → ligne de titres créée, réservation convertie, statut « Exécuté » ; annulation → réservation libérée ; fiche investisseur conforme aux politiques RLS (`bvrm_backoffice`, jamais membre de `bvrm_core`).

## 12 — Référentiel de marché : instruments, conditions obligataires et cotations

**Description.** Sans référentiel en base, toute transmission d'ordre (achat ou vente) échouait en « Titre inconnu. » (HTTP 400) : la route `/api/investisseur` résout le code saisi dans `bvrm.instrument` avant d'appeler `bvrm.place_order`, et aucune migration ne chargeait le catalogue — l'ancien `scripts/seed-demo.cjs` ciblait le schéma abandonné (`tradable_demo`, `maturity_label`, `variation`).

**Comment ça marche ?** La migration `db/011-market-data.sql` (rejouable, `bvrm_owner`) charge le catalogue affiché au public (`app/data.ts`, source unique) : 7 secteurs, la source de cotations `prototype-demo`, 48 actions et 19 obligations négociables (`is_tradable`), 3 indices BRVM non négociables, les conditions obligataires (`bvrm.bond_terms` : coupon, échéance) et les cours de la séance de référence du 6 novembre 2026 (`bvrm.quote`, utilisé par les ordres « au marché »). Les tables de marché étant en FORCE ROW LEVEL SECURITY, des politiques de gestion `*_manage FOR ALL TO bvrm_owner` (même approche que 009) autorisent le rejeu du seed. Des assertions finales annulent la transaction si le catalogue, les conditions ou les cotations sont incomplets. `scripts/seed-demo.cjs` exécute désormais ce fichier : `DATABASE_URL=… node scripts/seed-demo.cjs` (rôle `bvrm_owner`).

**Vérifications.** 1. Fichier généré depuis `app/data.ts` (aucune transcription manuelle), structure SQL validée. 2. Correspondances vérifiées : pays (`bvrm.country` déjà peuplé par db.sql), secteurs insérés dans la même transaction, contraintes `kind`/`is_tradable`, prix > 0. 3. Après exécution : l'ordre d'achat puis de vente d'une action et d'une obligation passe (validation, réservation, exécution back-office).

## 13 — Constructeur SQL : fragments de requête et sonde back-office fiabilisée

**Description.** Les onglets « Ordres » et « Investisseurs » du back-office restaient vides avec le message de dégradation, alors que `/api/diagnostic?probe=back-office` rapportait migrations et privilèges corrects. Cause : le constructeur `sql` de `lib/db.ts` transforme chaque `${…}` en paramètre `$N` — il n'effectue pas de substitution de texte. Les requêtes interpolant des fragments SQL (`select ${orderColumns} ${orderFrom}…`, choix execute/cancel) partaient donc à Postgres sous la forme `select $1 $2` (erreur 42601). Les requêtes n'interpolant que des valeurs (demandes, KYC) fonctionnaient, et la sonde, qui construisait son SQL en texte pur, contournait le bug sans le voir.

**Comment ça marche ?** `lib/db.ts` expose désormais `raw(texte, valeurs)` pour les requêtes à fragments. Les requêtes Ordres/Investisseurs (liste, fiche, décision execute/cancel) sont centralisées dans `lib/backoffice-queries.ts` et consommées par `/api/back-office` et par la sonde : `GET /api/diagnostic?probe=back-office` rejoue maintenant les VRAIES requêtes par le même chemin que l'API (`staffRun` + constructeur), section `queries` du rapport (`orders_rows`, `investors_rows` ou message d'erreur). En cas d'échec résiduel, l'API renvoie `degraded.reason` et l'interface l'affiche.

**Vérifications.** 1. Reproduction locale du schéma complet (rôles, FORCE RLS, politiques, migrations 007→011, données) sous PostgreSQL embarqué : les requêtes interpolées en fragments échouaient (`select $1 $2`, 42601), les versions `raw()` passent. 2. `place_order` (investisseur) puis `cancel_order` (staff, forme `$1::uuid`) validés de bout en bout. 3. `npx tsc --noEmit` et build de production réussis.
