# Turbo City Rush : version installable

Le jeu est une PWA : une fois en ligne sur GitHub Pages, on peut l'installer comme une application (téléphone ou PC) et y jouer **hors ligne en solo**. Le multijoueur passe toujours par le serveur Render.

## 1. Jeu sur GitHub Pages
1. Mets **tous les fichiers de ce dossier** à la racine de ton dépôt GitHub (`index.html`, `manifest.webmanifest`, `sw.js`, `icons/`, `.nojekyll`, `server.js`, `package.json`).
2. Dépôt → **Settings → Pages** → Source : *Deploy from a branch* → branche `main`, dossier `/ (root)`.
3. Ton jeu est à `https://TON-PSEUDO.github.io/NOM-DU-DEPOT/`.

## 2. Serveur sur Render (inchangé)
`server.js` et `package.json` sont tes fichiers d'origine. Dans Render → ton service → **Environment** :
- `ALLOWED_ORIGINS` = `https://TON-PSEUDO.github.io` (l'adresse **sans** le nom du dépôt, sans `/` final).
- Si tu laisses cette variable vide, tout le monde peut se connecter (pratique pour tester).
- Si tu ouvres `index.html` directement depuis ton disque (`file://`), le navigateur envoie l'origine « null » : le serveur la refuse dès que `ALLOWED_ORIGINS` est rempli. Passe par l'adresse GitHub Pages.

## 3. Installer le jeu
- **Android / Chrome / Edge / PC** : bouton **⬇ INSTALLER LE JEU** dans le menu (ou menu du navigateur → *Installer l'application*).
- **iPhone / iPad (Safari)** : Partager → *Sur l'écran d'accueil*.

## 4. Publier une mise à jour
Pousse les fichiers modifiés sur GitHub, puis **change le numéro de version dans `sw.js`** (`const V = 'tcr-v1'` → `'tcr-v2'`…). Les joueurs reçoivent la nouvelle version au prochain lancement.

## Bon à savoir
- Hors ligne : course et entraînement marchent, pas le multijoueur.
- Render gratuit s'endort après un moment d'inactivité : le jeu le réveille dès l'ouverture, la première connexion peut quand même prendre ~30 s.
- Pour transformer la PWA en vrai fichier `.apk` ou `.exe`, il faut un outil d'emballage (PWABuilder, Capacitor, Electron).
