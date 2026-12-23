# Digital Mind Creative Studio

**Système d’exploitation créatif personnel, local-first et en français**, conçu pour centraliser le design graphique, le branding, la création de carrousels, la veille visuelle, le calendrier éditorial, la gestion de projets et les automatisations locales.

> **État réel actuel (v1.0.0 — Base Web & Architecture Multiplateforme)** : l’application complète en français tourne dès aujourd’hui en mode **Web / Full-Stack (React 19 + TypeScript + Vite + Tailwind + Express)** avec persistance locale (`localStorage`), chiffrement local PBKDF2, exports réels **PNG / JPEG / SVG / PDF / JSON**, recherche **Wikimedia Commons** et assistant IA optionnel côté serveur. La couche native **Tauri 2 (Windows, macOS, Linux, Android, iOS)** et les workflows **GitHub Actions** sont prêts à être initialisés une fois les prérequis décrits dans [`PREREQUIS_GITHUB_ACTIONS.md`](./PREREQUIS_GITHUB_ACTIONS.md) validés.

---

## 1. Présentation du projet

- **Nom** : Digital Mind Creative Studio
- **Type** : Outil personnel (ni SaaS, ni abonnement, ni multi-tenant, ni inscription cloud obligatoire)
- **Identité visuelle** : Blanc `#FFFFFF`, Bordeaux `#4F0000`, Noir `#171717`, Gris clair `#F5F5F5`
- **Typographies** : `Cormorant Garamond` (titres), `Plus Jakarta Sans` (interface), `IBM Plex Mono` (données & mesures)
- **Langue** : Français intégral

## 2. Architecture

- **Frontend partagé** : React 19, TypeScript, Vite, Tailwind CSS v4, Zustand (état persistant local-first), Lucide React, `jsPDF`.
- **Moteur graphique & export** : Canevas interactif HTML/SVG réactif (souris & tactile) + moteur de rendu HTML5 Canvas haute définition exportant en **PNG**, **JPEG**, **SVG**, **PDF** (simple ou carrousel multi-pages) et **JSON**.
- **Backend léger optionnel (`server.ts`)** : Express servant Vite en dev, la route `/api/ai/suggest` (Interactions API Gemini côté serveur) et le proxy autorisé `/api/inspirations/search` (Wikimedia Commons public + clés optionnelles).
- **Base de données locale** :
  - Version Web actuelle : persistance structurée `localStorage` (`dmcs_studio_db_v1`) avec sauvegardes JSON et empreinte SHA-256.
  - Couche native Tauri 2 : migration SQLite versionnée prête dans [`database/migrations/001_initial_schema.sql`](./database/migrations/001_initial_schema.sql) couvrant les 23 entités.
- **Connectivité** : gestionnaire central affichant l’état **En ligne / Hors ligne / Reconnexion**.

## 3. Prérequis techniques

- **Développement Web actuel** : Node.js 20+ (22 LTS recommandé), npm.
- **Build natif Tauri 2 ultérieur** : Rust (`rustup`), Cargo, dépendances système GTK/WebKit2GTK (Linux), Visual Studio Build Tools (Windows), Xcode (macOS/iOS), Android SDK + JDK 17 (Android).

## 4. Installation pour les développeurs

```bash
# 1. Installer les dépendances
npm install

# 2. Copier la configuration d'environnement (optionnel)
cp .env.example .env

# 3. Lancer l'environnement de développement (port 3000)
npm run dev

# 4. Vérifier le typage TypeScript
npm run lint

# 5. Compiler la version production Web
npm run build
```

## 5. Installation pour les utilisateurs (multiplateforme)

Les installateurs natifs (`.exe`, `.msi`, `.dmg`, `.AppImage`, `.deb`, `.rpm`, `.apk`, `.aab`, `.ipa`) seront produits via GitHub Actions et attachés aux **GitHub Releases** après validation de [`PREREQUIS_GITHUB_ACTIONS.md`](./PREREQUIS_GITHUB_ACTIONS.md).

- **Windows 10/11** : installateur `.exe` / `.msi` (signer pour éviter l’alerte SmartScreen).
- **macOS** : image `.dmg` / `.app` (signature & notarisation Apple requises pour ouverture directe sans avertissement Gatekeeper).
- **Ubuntu / Debian** : `.AppImage` (rendre exécutable) ou `.deb`.
- **Android** : `.apk` pour installation directe / test, `.aab` pour Google Play.
- **iOS** : nécessite macOS + Xcode + compte Apple Developer pour produire un `.ipa` signé.

## 6. Activation et premier lancement

Aucune clé de licence ni abonnement n’est demandé. Au premier démarrage, un **assistant en 6 étapes** s’affiche :
1. Bienvenue
2. Profil personnel
3. Compte local et verrouillage (code PIN 4–6 chiffres ou mot de passe, haché via PBKDF2-SHA256)
4. Import du Brand Kit (logos, variation, charte PDF, couleur signature)
5. Configuration de l’espace de travail & format par défaut
6. Accès au tableau de bord

## 7. Guide d’utilisation des modules

- **Tableau de bord** : vue d’ensemble, actions rapides, designs récents, tâches actives, calendrier éditorial, inspirations récentes et historique d’exports.
- **Design Studio** : formats Instagram Carré/Portrait/Story, Facebook et dimensions libres ; insertion de textes, formes, lignes, icônes SVG et images locales ; glisser-déposer (souris & tactile), guides magnétiques, grille, rotation, opacité, groupement, calques, annuler/rétablir (`Ctrl+Z`/`Ctrl+Y`), raccourcis clavier, thèmes Brand Kit et export **PNG / JPEG / SVG / PDF**.
- **Carousel Studio** : projets multi-diapositives, ajout/duplication/réorganisation/suppression, application globale d’un thème Brand Kit, aperçu mode swipe et export groupé **PDF multi-pages** ou **série PNG**.
- **Modèles (Template Library)** : modèles JSON éditables, favoris, recherche, filtres par catégorie, import/export JSON et ouverture directe dans le Design Studio.
- **Brand Kit** : identité éditoriale, palette chromatique avec calcul de contraste **WCAG 2.1**, typographies, logos et charte PDF, export JSON.
- **Inspiration Studio** : moodboard local hors ligne, collections, ajout manuel de liens (y compris Pinterest sans téléchargement automatique) et recherche en ligne **Wikimedia Commons** (plus Unsplash/Pexels/Pixabay si clés serveur configurées).
- **Content Studio** : campagnes, calendrier éditorial (vues Liste & Calendrier), légendes, hashtags et statuts de publication.
- **Projets & Tâches** : barres de progression par projet, sous-tâches cochables, vue **Kanban** et vue **Échéances**.
- **Médiathèque** : import multi-fichiers local, dossiers, recherche, métadonnées et aperçus.
- **Automatisations** : règles supervisées avec contrôle de permissions (sauvegarde JSON horodatée, synchronisation Brand Kit, export package carrousel, inventaire multi-formats) et journal d’exécutions.
- **Assistant IA (optionnel)** : aide rédactionnelle et direction artistique via `/api/ai/suggest` (désactivable et non requis hors ligne).
- **Paramètres** : profil, changement de PIN/mot de passe, verrouillage immédiat, thème clair/sombre, sauvegardes/restaurations JSON (modes fusion ou remplacement), état des intégrations en lecture seule et historique d’exports.

## 8. Usage hors ligne et en ligne

- **Fonctionne hors ligne** : Tableau de bord, Design Studio, Carousel Studio, Modèles, Brand Kit, Content Studio, Projets, Médiathèque, Automatisations locales, exports et base locale.
- **Nécessite Internet** : recherche externe d’inspirations (Wikimedia/API) et Assistant IA optionnel.

## 9. GitHub Releases & 10. Construction des releases

Les workflows CI/CD ne sont pas encore activés tant que les prérequis de [`PREREQUIS_GITHUB_ACTIONS.md`](./PREREQUIS_GITHUB_ACTIONS.md) n’ont pas été préparés. Ne publiez jamais de secrets, clés privées ou certificats dans le dépôt.

## 11. Déploiement mobile

- **Android APK** : installation directe pour test.
- **Android AAB** : distribution Google Play.
- **iOS signé (`.ipa`)** : requiert macOS, Xcode, certificat de distribution et profil de provisioning Apple.

## 12. Dépannage

- **Assistant IA indisponible** : vérifiez la présence de `GEMINI_API_KEY` côté serveur. L’application reste pleinement fonctionnelle sans IA.
- **Recherche Unsplash/Pexels/Pixabay indisponible** : renseignez les variables serveur correspondantes dans `.env` ou utilisez **Wikimedia Commons** (sans clé).
- **Stockage navigateur plein** : exportez une sauvegarde JSON et réduisez le poids des images importées (limite conseillée : 4 Mo par fichier dans le navigateur).

## 13. Sécurité et confidentialité

- Authentification locale hachée côté client avec **PBKDF2-SHA256** et sel aléatoire.
- Aucune clé API ni secret n’est saisi ni exposé dans le navigateur.
- Vérification d’URL sûres (`https:` / `http:` / `data:image/` / assets locaux) et respect des licences visuelles.

## 14. Journal des modifications

Consultez [`CHANGELOG.md`](./CHANGELOG.md).

---

## 15. Évolution V3 — Moteur graphique & édition avancée

Les fonctionnalités V3 étendent la base V2 sans supprimer aucun module ni aucune donnée locale (migration automatique de `schemaVersion: 1` vers `schemaVersion: 2`).

### Matrice honnête de compatibilité du Centre d’import

| Format | Niveau de support navigateur | Détails |
| --- | --- | --- |
| `PNG`, `JPEG`, `WebP`, `GIF`, `BMP` | **Complet (image aplatie)** | Validation, dimensions, prévisualisation et envoi vers le Reconstruction Engine. |
| `SVG` | **Éditable (partiel, assaini)** | Analyse DOMParser sécurisée (suppression de `<script>`, `foreignObject`, gestionnaires `on*` et URL `javascript:`). |
| `PDF` | **Inspection + aperçu** | Vérification de la signature `%PDF` ; le rendu multipage éditable complet nécessite un adaptateur natif/worker. |
| `TIFF`, `ORA` | **Partiel / Adaptateur requis** | Détection de signature binaire ; préservation du fichier original et conversion recommandée en `PNG`/`SVG`. |
| `PSD`, `PSB`, `AI` | **Adaptateur natif requis** | Signature binaire vérifiée (`8BPS` pour PSD/PSB). Aucune fausse promesse d’import de calques propriétaires dans le navigateur : exportez en `PNG`/`SVG`/`PDF` ou connectez un adaptateur desktop Tauri. |

### Moteur de reconstruction de design & limites

- Analyse **100 % locale et hors ligne** via HTML5 Canvas (aucune clé IA payante requise) : estimation du fond, palette dominante, détection de zones horizontales contrastées (titres, corps, filets, blocs images) et scores de confiance.
- Limites connues : l’OCR textuel fin sur polices décoratives et la décomposition sémantique complexe d’objets superposés nécessitent une relecture humaine dans le Design Studio (le calque de référence verrouillé est proposé pour ajuster facilement la composition).

### Nouveaux modules V3

- **Production créative** : formats prêts à l’emploi (réseaux sociaux, branding, publicité, web, couvertures, impression **300 DPI** avec fond perdu et traits de coupe).
- **Design Studio enrichi** : barre de menus, **Pinceau**, **Gomme**, **Pipette**, règles en pixels, modes de fusion, masques non destructifs, réglages photo et filtres préréglés, typographie avancée et historique nommé.
- **Export avancé** : `PNG`, `JPEG`, `WebP`, `SVG`, `PDF`, fond transparent, traits de coupe, préréglages rapides et estimation de taille.
- **Centre de personnalisation** : thèmes clair/sombre/système/personnalisé, accent, échelle d’interface, visibilité des panneaux, règles et raccourcis clavier.
- **Note impression CMJN** : les navigateurs rendent les canevas en espace **RVB** ; les documents prépresse conservent leurs repères de coupe, fond perdu et mention `300 DPI / CMYK`, mais la conversion ICC finale doit être validée avant tirage offset.

