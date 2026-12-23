# Global Recommendation Engine (GRE)

Moteur de recommandation de Global. Il tourne **côté client** (l’app est un SPA React sur Firebase : il n’y a pas de serveur d’API dédié aux recommandations), sur les données déjà présentes dans la Realtime Database.

## 1. Données réellement disponibles

| Donnée | Où | Utilisée |
|---|---|---|
| Posts (texte, médias, sondages, compteurs) | `postit/posts` | oui |
| Likes | `postit/postLikes`, `postit/userPostLikes` | oui |
| Commentaires | `postit/postComments`, `postit/userPostComments` | oui |
| Reposts / citations | `postit/posts.repostOf`, `postit/userReposts` | oui |
| Enregistrements | `postit/savedPosts` | oui |
| Abonnements | `postit/follows`, `postit/followers` | oui |
| Vues (durée de consultation) | `postit/userPostViews` | oui |
| Discussions | `postit/userChats`, `chats` | oui |
| Profil, bio, intérêts choisis, certifications | `profils`, `certifications` | oui |
| Recherches récentes | `localStorage` | oui |
| Blocages / sourdines | `postit/blocks`, `postit/mutes` | oui (exclusion) |
| Retours explicites | `postit/recommendationFeedback` | oui (nouveau) |
| Impressions / clics sur recommandations | non stockés | non |
| Affectation A/B | non stockée | non |

## 2. Architecture

```
client/src/engine/
  config.js        Poids, seuils, limites, demi-vie (tout centralisé)
  signals.js       Décroissance temporelle, normalisations
  diversity.js     Re-classement par diversité (auteur / sujet)
  trends.js        Détection de tendances (vélocité, auteurs, persistance, anomalie)
  predictions.js   Projections statistiques simples + incertitude
  evaluation.js    Métriques hors ligne (precision@k, recall@k, nDCG@k, MRR, MAE)
  feedback.js      Retours explicites stockés dans Firebase
  analytics.js     Compteurs réels et latences (localStorage)
  index.js         Point d’entrée public
```

Le classement des posts reste dans `api/recommendations.js` (construction du contexte utilisateur : mots-clés, idf, poids d’auteurs, graines sociales), mais **tous ses coefficients viennent maintenant de `engine/config.js`**.

## 3. Compréhension des intérêts

Signaux positifs : likes, commentaires, reposts, enregistrements, abonnements, discussions, vues, recherches locales, intérêts explicitement choisis (`profils/{uid}/interests`), bio.
Signaux négatifs : blocages, sourdines, retours « pas intéressé / voir moins ».
Neutres : simple affichage.
Chaque interaction est pondérée par une **décroissance exponentielle** (demi-vie 7 jours pour les intérêts, 14 pour les interactions) : une interaction isolée ne définit pas durablement un intérêt, les anciens intérêts s’estompent. Aucune caractéristique sensible n’est déduite.

## 4. Score d’un post

```
score = topic × 80
      + authorAffinity
      + (suivi ? social × 8 : 0)
      + min(25, likesSociaux) × 1
      + engagement × 1
      + freshness × e^(-âgeJours/3)
      + min(18, interactions/heure^0.8) × 1
      + ownBoost (max(0, 120 − 30 × âgeJours))
      − vu × 30
```

Puis **diversité** : re-classement glissant (fenêtre 12) avec pénalité de 15 par répétition d’auteur et plafond dur de 2 posts par auteur.

Toutes les valeurs sont dans `GRE_CONFIG.weights` et `GRE_CONFIG.limits` : ce sont des valeurs de départ à ajuster avec des évaluations réelles, pas des coefficients « optimaux scientifiquement ».

## 5. Tendances

Pour chaque hashtag sur 7 jours :
- `velocity = (posts 24h + 1) / (posts 24–48h + 1)` (lissée) ;
- `authors` (auteurs distincts), `days` (jours d’activité), `total` ;
- statut : `emerging` (aucun post la veille, ≥2 aujourd’hui), `rising` (v ≥ 1,5), `stable`, `falling` (v ≤ 0,6) ;
- **anomalie** si ≥5 posts par auteur ou v > 6 avec <2 auteurs (score mis à 0) ;
- fiable seulement si ≥3 auteurs et non anomal.

## 6. Prédictions

Régression linéaire par moindres carrés sur une série journalière :
- valeur estimée, période, date de calcul, nombre d’échantillons, méthode ;
- **incertitude** = 1,96 × RMSE (≈95 %) ;
- erreur du modèle (RMSE) et moyenne de référence ;
- refus explicite (`not-enough-data`) s’il y a moins de 3 points : jamais de prédiction inventée.

## 7. Retours utilisateur

`postit/recommendationFeedback/{uid}/{postId}` = `{ type, at }` avec `not_interested`, `less_like_this`, `more_like_this`, `mute_author`, `hide_topic`.
Les types négatifs **masquent réellement** le post du fil (`api/posts.js`), et le menu d’un post propose « Pas intéressé ».

## 8. Évaluation hors ligne

`engine/evaluation.js` implémente precision@k, recall@k, nDCG@k, MRR, MAE (et `diversity.js` le taux de diversité). Pour comparer deux versions du moteur : rejouer un jeu de posts et d’interactions historiques, calculer ces métriques, ne déployer que si la qualité **et** la diversité ne régressent pas (pas seulement le taux de clic).

## 9. Tests

```
cd client
npm test
```
20 tests passent : `engine/engine.test.js` (décroissance, diversité, tendances, prédictions, métriques) et `helpers/mediaSafetyCore.test.js`.

## 10. Limites honnêtes

- Moteur **côté client** : coût de calcul dans le navigateur, pas d’entraînement ML, pas de modèle de séries temporelles avancé.
- Pas d’impressions ni de clics sur recommandations stockés → pas encore de A/B testing ni de mesure du CTR en production (les compteurs `analytics.js` sont locaux à l’appareil).
- Les tendances reposent sur les ~40 derniers posts lisibles, pas sur un flux d’événements complet.
- Les seuils de médias/peau sont heuristiques.
- Prochaine étape recommandée : enregistrer impressions/clics (avec minimisation) pour alimenter l’évaluation et l’A/B, puis remplacer les heuristiques par un modèle entraîné hors ligne quand les données suffiront.
