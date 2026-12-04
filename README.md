# Poullic Action

Site éditorial avec pages publiques, pages privées, administration et médiathèque.

## Comptes membres

1. Dans **Administration → Membres**, ajoute l’adresse e-mail. Le prénom et le nom sont facultatifs.
2. Sur la fiche, utilise **Générer le lien d’activation**, puis **Copier le lien**. Transmets-le manuellement à cette personne. Il expire après 24 h, fonctionne une seule fois et un renouvellement annule le précédent.
3. Le membre choisit un mot de passe d’au moins 12 caractères avec le lien, puis se connecte avec son e-mail et son mot de passe. Les pages privées deviennent accessibles ; les brouillons restent exclus.
4. La suspension ferme les sessions et invalide les liens. Un changement d’adresse exige une nouvelle activation. Il n’y a ni inscription publique, ni envoi automatique, ni récupération en libre-service.

La connexion à l’administration garde **ADMIN_CODE** et ses sessions. Le code visiteur partagé n’est plus accepté. N’ajoute ni valeur de code ni compte réel au dépôt.

## Vérification hors production

```sh
node --test tests/*.test.mjs worker/tests/*.test.mjs
```

Les tests d’intégration initialisent toutes les migrations dans SQLite en mémoire avec des données de test. Utiliser Node.js 22 ou plus récent. La migration `0013_member_activation.sql` invalide les anciennes sessions membres sans fermer les sessions administrateur ; `0014_member_auth_limits.sql` ajoute la limitation des tentatives. Si la mise en ligne est autorisée ultérieurement, vérifier l’état des migrations avant le déploiement, sans les rejouer à l’aveugle. Voir `worker/wrangler.example.toml` pour la structure des bindings.

Test navigateur facultatif (Linux, Chromium, Worker et D1/R2 locaux) :

```sh
npm install --no-save --package-lock=false miniflare@4.20260730.0 playwright@1.65.2 @sparticuz/chromium@158.0.0
node scripts/test-member-browser.mjs
```
