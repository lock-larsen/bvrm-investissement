# Journal des intégrations Neon

## 00 — Audit du prototype

**Description.** Le site est une application Next.js à page unique, exportée en HTML statique. L’accueil, les cotations, les graphiques, le parcours d’ouverture, l’espace investisseur, les relevés et l’assistance sont des vues React. Les titres et leurs prix sont des exemples locaux ; les graphiques sont illustratifs. Le formulaire d’ouverture ne transmet pas le fichier. Le portefeuille repart de 100 000 FCFA fictifs à chaque chargement. Dépôt, retrait, attestation et assistance ne déclenchent aucun service externe.

**Comment ça marche ?** L’authentification doit précéder le dossier investisseur et l’envoi des pièces. Next.js fournit les routes serveur, Neon Auth gère les identités, PostgreSQL conserve les données applicatives et le stockage privé conserve les pièces. La simulation doit rester clairement identifiée. Les opérations réelles exigent des intégrations BRVM/SGI, paiements et messagerie officielles, un processus de contrôle KYC et une validation métier.

## 01 — Projet PostgreSQL à Francfort

**Description.** Projet `bvrm-investissement` (`square-leaf-22729552`), région `aws-eu-central-1`, base `bvrm`, PostgreSQL 18.

**Comment ça marche ?** Le projet regroupe la base, les identités et les services Neon. La branche `main` est prête à héberger le schéma.

**Vérifications.** Région confirmée dans la réponse de création, relue via la fiche du projet et confirmée dans la liste des projets. Branche `main` en état `ready`.
