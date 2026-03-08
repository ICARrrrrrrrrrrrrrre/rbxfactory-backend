# 🚀 RBX Factory Backend — Guide de déploiement Railway

## ⚠️ AVANT TOUT — Regénère tes tokens Discord !
Tes tokens ont été partagés publiquement. Va sur https://discord.com/developers/applications et :
1. Sélectionne ton application
2. Onglet "Bot" → Reset Token → copie le nouveau token
3. Onglet "OAuth2" → Client Secret → Reset → copie le nouveau secret

---

## ÉTAPE 1 — Créer un compte GitHub (si pas déjà fait)
→ https://github.com → Sign up (gratuit)

---

## ÉTAPE 2 — Mettre le code sur GitHub
1. Va sur https://github.com/new
2. Nom du repo : `rbxfactory-backend`
3. Clique "Create repository"
4. Sur la page suivante, clique "uploading an existing file"
5. Glisse-dépose TOUS les fichiers du ZIP
6. Clique "Commit changes"

---

## ÉTAPE 3 — Créer un compte Railway
→ https://railway.app → Login with GitHub (gratuit, 5$/mois de crédits offerts)

---

## ÉTAPE 4 — Déployer sur Railway
1. Clique "New Project"
2. Clique "Deploy from GitHub repo"
3. Sélectionne `rbxfactory-backend`
4. Railway détecte Node.js automatiquement et lance le déploiement

---

## ÉTAPE 5 — Ajouter les variables d'environnement
Dans Railway → ton projet → onglet "Variables" → ajoute :

| Variable | Valeur |
|----------|--------|
| DISCORD_CLIENT_ID | 1432289351034998834 |
| DISCORD_CLIENT_SECRET | (ton NOUVEAU secret) |
| DISCORD_BOT_TOKEN | (ton NOUVEAU token) |
| GUILD_ID | (l'ID de ton serveur Discord — clic droit sur le serveur → Copier l'identifiant) |
| SESSION_SECRET | rbxfactory_2024_secret |
| FRONTEND_URL | https://ton-site.base44.app |
| DISCORD_REDIRECT_URI | (à remplir à l'étape 6) |

---

## ÉTAPE 6 — Obtenir l'URL Railway et configurer Discord
1. Dans Railway → Settings → Domains → "Generate Domain"
2. Tu obtiens une URL genre `rbxfactory-backend.up.railway.app`
3. Retourne dans la variable DISCORD_REDIRECT_URI et mets :
   `https://rbxfactory-backend.up.railway.app/auth/discord/callback`
4. Va sur https://discord.com/developers/applications → ton app → OAuth2 → Redirects
5. Ajoute cette même URL

---

## ÉTAPE 7 — Connecter Base44 à Railway
Dans ton site Base44, remplace les appels API par ton URL Railway.
Par exemple `/api/status` devient `https://rbxfactory-backend.up.railway.app/api/status`

---

## ✅ C'est tout !
Ton backend est en ligne 24h/24, les bots des utilisateurs tournent sur Railway.
