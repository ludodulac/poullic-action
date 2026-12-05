# Suivi des missions — Poullic Action
2026-12-01
- M1 Audit et architecture : inventaire Cloudflare et lecture ciblée des 8 fichiers source effectués ; dépôt cible vide/public confirmé ; architecture proposée et référence rédigée. Facturation non accessible (403 Billing Read), documentation des quotas à confirmer. Aucun déploiement ni création de ressources. Audit ciblé, pas de test d'exécution de la source.
- M2 Code de fondation enregistré : migrations, sessions, invitations à usage unique, révocation, ACL GET/HEAD, rubriques publiques préparatoires. Activation bloquée. Restent tests d'intégration D1/R2, limitation login, amorçage administrateur, contrôle facturation et création ressources. Aucun déploiement. M2 non validée en production.
- M3 À faire : éditeur blocs/colonnes, publication, bibliothèque, import multipart 200 Mio, quotas, recherche, PDF ouvrir/télécharger, tests accès direct.
- M4 À faire : 8 pôles, tableau de bord, missions, sous-tâches, commentaires, historique, documents.
- M5 À faire : CRM, relances, calendrier, chronologie et liens.
- M6 À faire : cartographie, réseau national, analyses environnementales et sources.
- M7 À faire : tests complets, mobile, sécurité, sauvegardes, RGPD, vérification facturation et quotas, validation humaine avant publication.
## Reprise
Lire PROJET-POULLIC-ACTION.md et ce fichier ; vérifier main et ressources réelles avant mutation. Une branche principale, pas de workflow superflu. Ne jamais écrire dans les autres projets. Ne pas mettre de données sensibles dans GitHub. Bloquer toute activation payante. Consigner chaque résultat réel, tests, commits et blocages ici.

M2 complément : limitation globale login 30/minute, script d'amorçage hors dépôt, quatre tests supplémentaires. Facturation retestée : 403 billing:read manquant. Tests intégration et activation restent bloqués/non validés.

M2 infrastructure : relevé manuel utilisateur Workers Free, R2 Paid, utilisation 1,6 Go-mois, 898 A, 14 170 B, coût 0 USD. API facturation toujours 403. D1 dédiée créée juridiction EU ; R2 Standard WEUR créé, accès managed désactivé et aucun domaine custom. Trois migrations appliquées avec succès, huit tables vérifiées. Aucun Worker déployé, aucun compte réel créé. Tests JS non exécutés. Plafond 2 Go à implémenter M3 avant import. Aucun changement d'abonnement.

M2 Worker poullic-action-api créé avec les trois modules GitHub, bindings D1/R2 dédiés, ENABLE_SITE=false. Upload accepté ; workers.dev et previews désactivés et vérifiés. Assets statiques non transférés à ce stade. Tests JS et intégration non exécutés ; premier administrateur non initialisé. Aucun site publié.

M2 : HTML/CSS transférés via assets upload, headers configurés, binding ASSETS confirmé avec DB et MEDIA. ENABLE_SITE=false, workers.dev et previews désactivés après upload. Premier compte administrateur actif créé en D1, aucun jeton émis avant ouverture contrôlée. Requête SQL réelle réussie ; intégration HTTP et authentification réelle restent à valider. Résultats CI non récupérés indépendamment. Aucun abonnement modifié.

M3 en cours : migration 0004 appliquée en D1, métadonnées et quota 2 Go ; library.mjs et quatre tests ajoutés ; multipart.mjs démarrage, transfert borné 8 Mio et abandon ajoutés. Finalisation, concurrence abandon/transfert, récupération après panne, nettoyage et routes restent à traiter. Aucun déploiement M3 ni test R2 réel à ce stade.

## Clôture technique M2 — 2026-12-01
Socle installé, site désactivé. Six tests ACL locaux réussis précédemment. Six contrôles auth sur D1 réelle réussis (invitation, redemption, réutilisation refusée, session, révocation, nettoyage), adaptateur REST séquentiel : atomicité native non testée. Sept assertions Worker exécutées en environnement de test avec doubles DB/R2 et route bibliothèque neutralisée : fermeture 503, origine interdite, GET/HEAD privé 404, aucune lecture R2, format jeton/hash, cookie sécurisé. Toutes réussies. CI GitHub non vérifiable par le connecteur (filtre PR). Clôture de l'implémentation M2, pas de recette production. Reporter explicitement à M7 avant toute ouverture : CI, transaction D1 native et concurrence, parcours HTTP navigateur, R2 réel, contrôle quotas/facturation et protection anti-abus. M3 reste en cours. Aucun changement de publication ou abonnement.

M3 complément : API import et nettoyage codés (nettoyage non planifié), interface bibliothèque, recherche limitée 100 résultats, édition métadonnées, téléchargement nommé, éditeur sections/colonnes/blocs, sauvegarde versionnée, publication/masquage, rendu visiteur responsive et sélection documentaire. Projection publique exclut références aux documents non publics. Cinq assertions du modèle de page exécutées via environnement Cloudflare : toutes réussies. Restent ouverture PDF sûre, publication documentaire, tests routes/stockage et concurrence multipart, récupération, ergonomie et déploiement fermé. Aucun déploiement M3.

M3 : développement initial clôturé, version déployée fermée (ENABLE_SITE=false, workers.dev et previews désactivés). 13 contrôles simulés import/accès réussis, 5 assertions pages réussies, écriture/lecture identique/suppression R2 REST réelle réussie (39 octets synthétiques). M7 avant ouverture : navigateur, vrai multipart 200 Mio, concurrence et récupération, PDF inline, activation et test cron, ergonomie et compléments éditeur, CI. Aucun document réel publié.

M4 : migrations 0005/0006 appliquées, huit pôles réels, dashboard privé, tâches versionnées, membres et invitations, affectations, sous-tâches, commentaires, liens documentaires filtrés, historique et indicateurs. 5 assertions accès simulées + 2 assertions visibilité documentaire réussies. Restent déploiement fermé, tests intégrés et compléments édition/description, notes de pôles, pagination et audit atomique.

## Changement de périmètre validé par le propriétaire
Site éditorial uniquement. M4 coordination et M5 CRM/calendrier abandonnées ; M6 ramenée à des pages éditoriales. Retirer routes, interfaces et tables inutiles après vérification. Conserver administration, bibliothèque, éditeur et recette finale. Ne pas ouvrir le site avant validation.

## 2026-12-04 : comptes membres individuels

- M1 : reprise après `c4be4a64` et `8d985ab6`. Activation transactionnelle, connexion individuelle, révocation des sessions et limitation des tentatives. Le code administrateur est conservé ; le code visiteur partagé est retiré.
- M2 : création par e-mail seul, état affiché, génération, renouvellement et copie individuelle du lien valable 24 h. Transmission manuelle uniquement.
- M3 : formulaire membre sur le site, activation, connexion et déconnexion. Les visiteurs peuvent lire les pages publiques ; les comptes actifs connectés accèdent aux pages privées et à leurs fichiers. L’éditeur visuel est conservé.
- M4 : suite Node/SQLite et scénario Chromium sur Worker/D1/R2 locaux, en taille ordinateur et téléphone. Les tests utilisent des comptes et fichiers fictifs. Validation et modifications uniquement sur la branche `feat/member-activation`, sans fusion, déploiement ni migration sur la base de production.

## 2026-12-05 : mise en production des comptes membres

- Branche intégrée dans `main` au commit `0bbd76c5`. Export SQL préalable contrôlé et point de restauration D1 relevé. Les migrations `0012`, `0013` et `0014` ont été appliquées dans un lot après essai sur une copie de la base.
- Version Cloudflare `039ac2b7-688c-444b-8959-469c42b0d8a6` active à 100 %. Les 30 pages ont conservé leur statut (16 privées, 14 brouillons).
- Administration authentifiée, éditeur et médiathèque ouverts en production. Création et génération du lien testées dans l’administration ; activation à usage unique, connexion, accès privé et déconnexion testés avec un compte fictif. Comptes de recette retirés. Aucun changement de forfait ni nouveau service payant.
