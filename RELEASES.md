# Générer les releases multiplateformes (Windows, macOS, Linux, Android)

L’application est prête à être compilée en vrais installateurs natifs avec **Tauri 2** (Rust + WebView natif) grâce à `src-tauri/` et aux workflows GitHub Actions dans `.github/workflows/`.

## Méthode 1 — Releases automatiques via GitHub Actions (Recommandé)

1. Créez un dépôt GitHub et poussez ce projet sur la branche `main`.
2. Dans GitHub : **Settings → Actions → General → Workflow permissions**, activez **Read and write permissions**.
3. Pour générer **tous les installateurs** d’un coup (Windows `.exe`/`.msi`, macOS `.dmg`, Linux `.deb`/`.AppImage`/`.rpm`, Android `.apk`) :
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
4. Rendez-vous dans l’onglet **Releases** (ou **Actions → Artefacts**) de votre dépôt GitHub pour télécharger et tester vos installateurs sur chaque machine.

Vous pouvez aussi lancer un build de test à tout moment sans créer de tag depuis **Actions → Release Desktop / Release Mobile → Run workflow**.

## Méthode 2 — Compiler localement sur votre machine

Prérequis : Node.js 22+, Rust (`rustup`), et les dépendances WebView de votre OS (sous Ubuntu/Debian : `libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf build-essential libxdo-dev libssl-dev`).

```bash
npm install
npm run tauri:icons
npm run tauri:build
```

Les installateurs générés se trouvent dans `src-tauri/target/release/bundle/`.

## Notes importantes

- **Clés API IA (optionnelles)** : la version bureau fonctionne hors ligne sans clé. Si vous lancez le serveur local Node (`npm run build && npm start`), copiez `.env.example` en `.env` pour activer Gemini, OpenAI, Claude, Mistral, Groq ou OpenRouter côté serveur.
- **Signature (optionnelle)** : sans certificat Windows/Apple/Android, les paquets générés fonctionnent pour vos tests personnels (avec un avertissement standard de sécurité OS lors du premier lancement). Consultez `PREREQUIS_GITHUB_ACTIONS.md` si vous souhaitez ajouter vos certificats plus tard.
