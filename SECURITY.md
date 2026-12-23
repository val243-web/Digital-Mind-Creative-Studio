# Sécurité — Digital Mind Creative Studio

- Ne committez jamais de clés API, certificats Apple (`.p12`), profils de provisioning (`.mobileprovision`), keystores Android (`.jks`), mots de passe ou bases de données locales personnelles.
- Configurez les secrets de build exclusivement via **GitHub Secrets**.
- En local, le verrou d’accès (code PIN ou mot de passe) est haché avec **PBKDF2-SHA256** et un sel aléatoire.
- Les clés API optionnelles (`GEMINI_API_KEY`, `UNSPLASH_ACCESS_KEY`, `PEXELS_API_KEY`, `PIXABAY_API_KEY`) sont lues uniquement côté serveur (`server.ts`).
- Les paquets non signés générés sans certificats déclenchent des avertissements système (SmartScreen / Gatekeeper) et ne sont pas équivalents à des versions de production notarisées.
