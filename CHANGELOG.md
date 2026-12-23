# Journal des modifications — Digital Mind Creative Studio

Toutes les évolutions notables de ce projet sont documentées ici selon le versionnement sémantique (`MAJOR.MINOR.PATCH`).

## [1.1.0] — 2026-12-23 (Évolution V3 — Moteur graphique & création professionnelle)

### Ajouté
- **Centre d’import créatif** : validation binaire par signature (magic bytes), détection honnête des formats raster (`PNG`, `JPEG`, `WebP`, `TIFF`, `BMP`, `GIF`), vectoriel (`SVG` assaini contre XSS, `PDF`) et formats professionnels (`PSD`, `PSB`, `AI`, `ORA` avec statut d’adaptateur natif requis), prévisualisation, rapport d’import et trois modes d’ouverture.
- **Moteur de reconstruction de design (local & hors ligne)** : analyse de pixels sur HTML5 Canvas (palette dominante, estimation du fond, bandes de contenu contrastées, scores de confiance), création de calques éditables avec calque de référence verrouillé et option *Recréer avec mon Brand Kit*.
- **Design Studio enrichi** : barre de menus (*Fichier, Édition, Calque, Filtre, Affichage, Export*), outils **Pinceau**, **Gomme** et **Pipette**, règles graduées en pixels, repères de fond perdu, **modes de fusion**, **masques non destructifs** (rectangle, coins arrondis, cercle, dégradé, inversion), **réglages non destructifs** (luminosité, contraste, saturation, teinte, température, niveaux de gris, sépia, flou, vignette), **filtres préréglés**, typographie avancée (ombre, contour, fond de bloc, majuscules, italique, interlettrage) et **historique nommé**.
- **Production créative** : catalogue versionné (`2026.2`) de formats prêts à l’emploi couvrant réseaux sociaux, branding, publicité, web, couvertures et impression **300 DPI** avec fond perdu et repères de coupe.
- **Export avancé** : ajout du format **WebP**, fond transparent (`PNG`/`WebP`), traits de coupe d’impression, échelles `1× / 2× / 3×`, préréglages d’export rapides, estimation du poids final et avertissement de perte sous 80 %.
- **Centre de personnalisation** : thèmes clair/sombre/système/personnalisé, couleur d’accent, agencements d’espace de travail, échelle d’interface, visibilité des panneaux, règles, intervalle de sauvegarde et raccourcis clavier avec détection de conflits.

### Conservé & migré
- Migration transparente du stockage local `dmcs_studio_db_v1` de `schemaVersion: 1` vers `schemaVersion: 2` sans perte des projets, designs, carrousels, modèles, inspirations ni du Brand Kit existants.

## [1.0.0] — 2026-12-23

### Ajouté
- Interface intégrale en français avec identité éditoriale (`#FFFFFF`, `#4F0000`, `#171717`, `#F5F5F5`) et mode clair/sombre.
- Architecture responsive cross-plateforme (barre latérale bureau + navigation mobile tactile).
- Assistant de premier démarrage en 6 étapes avec sécurité locale (PIN / mot de passe haché PBKDF2-SHA256) et import du Brand Kit.
- Tableau de bord, Design Studio (canevas interactif, calques, groupement, alignement, guides, undo/redo, raccourcis clavier, exports PNG/JPEG/SVG/PDF), Carousel Studio (multi-slides, branding global, aperçu swipe, export PDF/PNG en lot).
- Bibliothèque de modèles JSON, Brand Kit (contraste WCAG 2.1), Inspiration Studio (moodboard local + recherche Wikimedia Commons + liens manuels), Content Studio, Projets & Tâches (Kanban & Échéances), Médiathèque, Centre d’automatisation supervisé, Assistant IA optionnel côté serveur, Paramètres & sauvegardes JSON avec empreinte SHA-256.
- Migration SQLite v1 prête pour la couche native Tauri 2 (`database/migrations/001_initial_schema.sql`).
- Guide complet des prérequis manuels avant activation de GitHub Actions (`PREREQUIS_GITHUB_ACTIONS.md`).
