# Prérequis à créer et configurer avant GitHub Actions

Avant de générer et d’activer les workflows `.github/workflows/` (`ci.yml`, `desktop-build.yml`, `mobile-build.yml`, `release.yml`), voici exactement tout ce que **vous devez créer, décider et configurer vous-même**.

> Aucun workflow GitHub Actions n’a encore été créé afin que vous puissiez valider et préparer vos accès, identifiants et secrets en toute sécurité.

---

## 1. Dépôt GitHub et identité de l’application

À préparer par vos soins :
- [ ] **Créer un dépôt GitHub** (privé ou public selon votre choix) pour `digital-mind-creative-studio`.
- [ ] **Définir l’identifiant unique de bundle (Bundle ID)** définitif, par exemple : `com.digitalmind.creativestudio` (impossible à changer facilement après publication Android/iOS).
- [ ] **Créer les icônes officielles** en haute résolution (`1024×1024` PNG carré sur fond opaque `#4F0000` ou `#FFFFFF`) pour générer les jeux `.ico`, `.icns`, PNG Android et Asset Catalog iOS.
- [ ] **Activer les permissions GitHub Actions** dans `Settings → Actions → General → Workflow permissions → Read and write permissions` (indispensable pour que `release.yml` puisse créer une Release et attacher les installateurs).
- [ ] **Configurer la protection de la branche `main`** (recommandé) afin d’exiger la réussite de `ci.yml` avant fusion.

---

## 2. Prérequis locaux pour initialiser la couche Tauri 2 (Bureau + Mobile)

La version actuelle livrée est l’application web complète (React 19 + TypeScript + Vite + Tailwind + Express). Pour compiler les binaires natifs via GitHub Actions, vous devrez valider la présence du dossier `src-tauri/` (Rust + Cargo + Tauri CLI 2) :
- [ ] **Installer Rust (`rustup`)** et Node.js 22 LTS sur votre machine de dev pour initialiser et tester `npx tauri init`.
- [ ] **Préparer les dépendances système** si vous testez localement sous Ubuntu/Debian : `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `build-essential`.
- [ ] **Valider les fichiers générés** : `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/capabilities/default.json` et l’intégration du plugin SQLite (`tauri-plugin-sql`) pointant vers `database/migrations/001_initial_schema.sql`.

---

## 3. Comptes développeurs, certificats et secrets GitHub par plateforme

Sans certificats, GitHub Actions peut produire des **paquets non signés** (avertissements SmartScreen sous Windows, Gatekeeper sous macOS, installation manuelle APK sur Android). Pour des paquets **signés prêts pour la production**, créez ces éléments **sans jamais les committer dans le dépôt** :

### A. Windows (`.exe` NSIS / `.msi`)
- [ ] **Option non signée (test)** : aucun secret requis, mais Windows SmartScreen affichera un avertissement.
- [ ] **Option signée (production)** : acquérir un certificat de signature de code (OV ou EV) ou utiliser Azure Trusted Signing, puis ajouter dans GitHub Secrets :
  - `WINDOWS_CERTIFICATE_BASE64` (certificat `.pfx` encodé en Base64)
  - `WINDOWS_CERTIFICATE_PASSWORD`

### B. macOS (`.dmg` / `.app` + notarisation)
- [ ] **Compte Apple Developer Program** (payant, annuel) indispensable pour la signature et la notarisation.
- [ ] Générer un certificat *Developer ID Application* depuis Apple Developer / Trousseau d’accès, puis l’exporter en `.p12`.
- [ ] Créer un mot de passe spécifique pour l’application (ou clé App Store Connect API `.p8`).
- [ ] Secrets GitHub à configurer :
  - `APPLE_CERTIFICATE` (`.p12` en Base64)
  - `APPLE_CERTIFICATE_PASSWORD`
  - `APPLE_SIGNING_IDENTITY` (ex. `Developer ID Application: Votre Nom (TEAMID)`)
  - `APPLE_ID`
  - `APPLE_PASSWORD` (mot de passe spécifique d’app)
  - `APPLE_TEAM_ID`

### C. Linux (`.AppImage`, `.deb`, `.rpm`)
- [ ] Aucun certificat obligatoire pour démarrer la compilation sur le runner `ubuntu-22.04` / `ubuntu-24.04`.
- [ ] Optionnel : clé GPG si vous souhaitez signer vos paquets `.deb` / `.rpm`.

### D. Android (`.apk` et `.aab`)
- [ ] Installer Android Studio / JDK 17 pour générer votre **keystore de signature** :
  ```bash
  keytool -genkey -v -keystore digitalmind-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias digitalmind
  ```
- [ ] Conserver une copie hors ligne sécurisée du fichier `.jks` et des mots de passe (perte = impossible de mettre à jour une app déjà publiée).
- [ ] Secrets GitHub à configurer :
  - `ANDROID_KEYSTORE_BASE64` (fichier `.jks` en Base64)
  - `ANDROID_KEYSTORE_PASSWORD`
  - `ANDROID_KEY_ALIAS`
  - `ANDROID_KEY_PASSWORD`
- [ ] *(Optionnel — Google Play)* : compte Google Play Console si vous souhaitez diffuser le fichier `.aab`.

### E. iOS (`.ipa` signé)
- [ ] **Compte Apple Developer Program** obligatoire (sans ce compte, le runner macOS ne peut pas produire d’`.ipa` installable sur un iPhone réel).
- [ ] Créer l’App ID correspondant au Bundle ID dans Apple Developer.
- [ ] Créer un **Certificat de distribution Apple** (`.p12`) et un **Profil de provisioning** (`.mobileprovision` Ad-Hoc, App Store ou Development).
- [ ] Secrets GitHub à configurer :
  - `IOS_CERTIFICATE_BASE64`
  - `IOS_CERTIFICATE_PASSWORD`
  - `IOS_PROVISIONING_PROFILE_BASE64`
  - `IOS_TEAM_ID`

### F. Mises à jour automatiques Tauri (optionnel)
- [ ] Générer une paire de clés de signature updater via `npx tauri signer generate -w ~/.tauri/digitalmind.key`.
- [ ] Placer la clé publique dans `src-tauri/tauri.conf.json` et ajouter dans GitHub Secrets :
  - `TAURI_SIGNING_PRIVATE_KEY`
  - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`

---

## 4. Clés d’API optionnelles (ne jamais committer)

L’application fonctionne **totalement hors ligne et sans aucune clé**. Si vous souhaitez activer les modules en ligne optionnels dans votre déploiement serveur ou environnement de build :
- `GEMINI_API_KEY` : Assistant IA optionnel (côté serveur uniquement).
- `UNSPLASH_ACCESS_KEY` : Recherche photo Unsplash (créer une app sur unsplash.com/developers).
- `PEXELS_API_KEY` : Recherche photo Pexels (pexels.com/api).
- `PIXABAY_API_KEY` : Recherche photo Pixabay (pixabay.com/api/docs).
- *(Wikimedia Commons fonctionne directement sans clé API).*
- *(Pinterest : aucune clé ni téléchargement automatique activé afin de respecter les droits d’auteur — sauvegarde par lien manuel uniquement).*

---

## 5. Checklist avant le premier lancement de `release.yml`

1. Vous avez créé le dépôt GitHub et poussé le code source validé.
2. Vous avez choisi votre Bundle ID final et fourni l’icône `1024×1024`.
3. Vous avez ajouté les secrets souhaités (au minimum `ANDROID_KEYSTORE_*` pour un APK signé ; les plateformes sans secrets Apple/Windows seront soit ignorées, soit publiées en **Draft / non signées** avec avertissement explicite).
4. Vous avez confirmé le numéro de version sémantique (ex. `v1.0.0`).

Dès que vous aurez confirmé ces éléments, nous pourrons générer `.github/workflows/ci.yml`, `desktop-build.yml`, `mobile-build.yml` et `release.yml`.
