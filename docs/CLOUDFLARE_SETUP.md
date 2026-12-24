# Protection Cloudflare (vrai blocage côté serveur/edge)

## Pourquoi pas `glo-bal.vercel.app` ?
Le DNS de `*.web.app` est géré par Google. Cloudflare ne peut donc **pas** se placer devant `https://glo-bal.vercel.app`. Il faut un domaine que tu contrôles (ex. `colibri.xo.je`), proxé par Cloudflare, qui pointe vers le Hosting Firebase. Le gate JS actuel reste une deuxième couche sur `glo-bal.vercel.app`.

## 1. Ajouter le domaine dans Firebase Hosting
1. Console Firebase → **Hosting** → **Add custom domain**.
2. Saisis ton domaine (ex. `colibri.xo.je`) et vérifie la propriété.
3. Firebase te donne des enregistrements **A / AAAA** (et parfois un TXT de vérification). Note-les.

## 2. Mettre Cloudflare devant le domaine
1. Cloudflare → **Add a site** → saisis le domaine racine (ex. `xo.je`).
2. Cloudflare te donne 2 nameservers. Change-les chez ton registrar (là où tu as acheté le domaine).
3. Attends l’activation (parfois quelques heures).
4. DNS → ajoute les enregistrements donnés par Firebase :
   - `A` / `AAAA` du domaine/proxy → valeurs Firebase.
   - **Proxy status : Proxied (nuage orange)**.
   - Garde le TXT de vérification Firebase si demandé.
5. Vérifie que `https://colibri.xo.je` charge bien le site via Cloudflare.

## 3. Activer Bot Fight Mode
Cloudflare → **Security → Bots** → active **Bot Fight Mode** (gratuit).
Ajoute aussi une règle **Rate Limiting** (ex. 100 requêtes / minute / IP sur `colibri.xo.je/*`) pour limiter le scraping massif.

## 4. Déployer le Worker (gate UA serveur)
Les fichiers sont dans `cloudflare/` :
- `bot-gate-worker.js` : redirige bots IA / scrapers / headless et le honeypot `/__bot_trap` vers **https://www.wikipedia.org/**, sinon proxy vers `glo-bal.vercel.app`.
- `wrangler.toml` : à adapter avec ton domaine et ton `zone_id` (visible dans Cloudflare → overview de la zone).

```bash
npm install -g wrangler
wrangler login
# édite cloudflare/wrangler.toml (pattern + zone_id)
wrangler deploy --config cloudflare/wrangler.toml
```

Vérifie :
```bash
curl -s -o NUL -D - https://colibri.xo.je/ | findstr /i "HTTP/ location"
curl -s -o NUL -D - -A "GPTBot/1.0" https://colibri.xo.je/ | findstr /i "HTTP/ location"
curl -s -o NUL -D - https://colibri.xo.je/__bot_trap | findstr /i "HTTP/ location"
```
Attendu : humain `200`, GPTBot et honeypot `302 Location: https://www.wikipedia.org/`.

## 5. Après le déploiement
- Mets `https://colibri.xo.je` comme lien canonique (déjà possible dans `client/public/index.html`) et partage ce domaine plutôt que `glo-bal.vercel.app`.
- Les bons crawlers (Googlebot, Bingbot, previews) restent autorisés par le Worker pour ne pas casser le SEO.
- `glo-bal.vercel.app` reste accessible : une attaque directe sur cette URL contourne Cloudflare. Ce n’est pas le chemin canonique, donc à éviter de diffuser.

## Limites connues
- Les fichiers statiques servis directement par Firebase (`/static/**`, `/antispider.js`) restent publics si on les demande sur `glo-bal.vercel.app`. Le Worker protège le domaine proxé.
- Aucun gate côté client n’est inviolable : la protection réelle vient du edge (Cloudflare) + des règles Firebase déjà durcies.
