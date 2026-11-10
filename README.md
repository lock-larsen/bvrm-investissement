# BVRM INVESTISSEMENT
Prototype interactif en français : Next.js 16, React 19, Tailwind 4, Framer Motion, Formik et Yup. Composants locaux dans components/ui, dialogue accessible Radix selon la convention shadcn.

```sh
npm ci
npm run dev -- --port 3000
```

L’application utilise le serveur Next.js avec Node.js 22 : `npm run build` puis `npm start`. L’export statique ne peut pas exécuter les routes privées. Les paramètres de connexion sont décrits dans `.env.example` ; copier le fichier vers `.env.local` et saisir les valeurs via l’environnement d’hébergement. Ne jamais publier les secrets. Utiliser la connexion Neon poolée avec `sslmode=verify-full` et un compte PostgreSQL membre de `bvrm_runtime`, jamais le propriétaire de la base. L’hébergement doit autoriser les sorties vers Neon sur les ports TCP 5432 et HTTPS 443. Configurer `APP_ORIGIN` sur l’origine exacte de Next.js et l’ajouter aux domaines de confiance de Neon Auth pour un déploiement HTTPS.

Le [journal des intégrations](docs/integrations-neon.md) décrit les migrations et les contrôles. Les cotations sont illustratives, les mouvements sont simulés et les documents doivent être fictifs.
