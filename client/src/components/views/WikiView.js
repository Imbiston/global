import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  List,
  ListItemButton,
  ListItemText,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import React from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "@phosphor-icons/react";

const CodeBlock = ({ children, title }) => (
  <Box sx={{ mt: 1, mb: 1.5 }}>
    {title && (
      <Typography variant="caption" color="text.secondary">
        {title}
      </Typography>
    )}
    <Box
      component="pre"
      sx={{
        m: 0,
        mt: 0.5,
        p: 1.5,
        borderRadius: 2,
        cornerShape: "squircle",
        bgcolor: "action.hover",
        border: "1px solid",
        borderColor: "divider",
        fontSize: 12.5,
        lineHeight: 1.6,
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
        overflowX: "auto",
      }}
    >
      {children}
    </Box>
  </Box>
);

const ParamTable = ({ rows }) => (
  <Box sx={{ overflowX: "auto", mt: 1 }}>
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell sx={{ fontWeight: 800 }}>Paramètre</TableCell>
          <TableCell sx={{ fontWeight: 800 }}>Type</TableCell>
          <TableCell sx={{ fontWeight: 800 }}>Requis</TableCell>
          <TableCell sx={{ fontWeight: 800 }}>Description</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.name}>
            <TableCell sx={{ fontFamily: "monospace", fontSize: 12.5 }}>
              {row.name}
            </TableCell>
            <TableCell>{row.type}</TableCell>
            <TableCell>{row.required}</TableCell>
            <TableCell>{row.desc}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </Box>
);

// Detailed table: field, type, explanation and example.
const FieldTable = ({ rows }) => (
  <Box sx={{ overflowX: "auto", mt: 1 }}>
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell sx={{ fontWeight: 800 }}>Champ</TableCell>
          <TableCell sx={{ fontWeight: 800 }}>Type</TableCell>
          <TableCell sx={{ fontWeight: 800 }}>Description</TableCell>
          <TableCell sx={{ fontWeight: 800 }}>Exemple</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.name}>
            <TableCell sx={{ fontFamily: "monospace", fontSize: 12.5 }}>
              {row.name}
            </TableCell>
            <TableCell>{row.type}</TableCell>
            <TableCell>{row.desc}</TableCell>
            <TableCell sx={{ fontFamily: "monospace", fontSize: 12 }}>
              {row.example}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </Box>
);

const H = ({ children }) => (
  <Typography variant="h5" sx={{ fontWeight: 800 }}>
    {children}
  </Typography>
);

const Sub = ({ children }) => (
  <Typography variant="subtitle1" sx={{ fontWeight: 700, mt: 1 }}>
    {children}
  </Typography>
);

const P = ({ children }) => (
  <Typography color="text.secondary" sx={{ mt: 0.5 }}>
    {children}
  </Typography>
);

const Bullets = ({ items }) => (
  <Stack component="ul" sx={{ pl: 2.5, m: 0, color: "text.secondary" }}>
    {items.map((item, index) => (
      <li key={index}>{item}</li>
    ))}
  </Stack>
);

// Every page of the wiki: one entry = one page (/wiki/<id>).
const SECTIONS = [
  {
    id: "overview",
    label: "Vue d'ensemble",
    body: (
      <>
        <H>Wiki de l'API Global</H>
        <P>
          Documentation des endpoints publics de Global. Tout ce qui est décrit
          ici est déjà en ligne sur le déploiement Vercel. Les données publiques
          sont accessibles sans clé, dans la limite des règles de confidentialité
          du site.
        </P>
        <Stack direction="row" spacing={1} sx={{ mt: 2, flexWrap: "wrap", gap: 1 }}>
          <Chip label="API v1" color="primary" size="small" />
          <Chip label="Lecture seule" size="small" />
          <Chip label="CORS *" size="small" />
          <Chip label="Sans clé (données publiques)" size="small" />
        </Stack>
        <Alert severity="info" sx={{ mt: 2 }}>
          Base URL : l'origine de ce site (par exemple
          <code> https://ton-domaine.tld</code>).
        </Alert>
        <Sub>Pages de ce wiki</Sub>
        <Bullets
          items={[
            "Démarrage : premier appel, exemples, bonnes pratiques.",
            "Posts : lister les posts et en lire un seul.",
            "Profils : informations publiques d'un membre.",
            "Aperçus : balises Open Graph par URL.",
            "Images : servir une image stockée sur Global.",
            "Sitemap : plan du site dynamique.",
            "Erreurs & limites : codes HTTP et rate limits.",
            "Confidentialité : ce qui n'est jamais exposé.",
            "FAQ et Roadmap : questions et suite du projet.",
          ]}
        />
      </>
    ),
  },
  {
    id: "concepts",
    label: "Concepts",
    body: (
      <>
        <H>Concepts communs</H>
        <Sub>Base URL</Sub>
        <P>
          L'origine du site qui t'héberge (<code>https://ton-domaine.tld</code>).
          Tous les chemins ci-dessous sont relatifs à cette base.
        </P>
        <Sub>Identifiants</Sub>
        <Bullets
          items={[
            "ID de post : 1 à 128 caractères, lettres, chiffres, tiret ou underscore (ex. -P8vhPesBpZe7bVF29DR).",
            "Pseudo : 3 à 30 caractères, minuscules a-z, 0-9, point et underscore ; sans le @ dans les paramètres.",
            "Aucun UID n'est jamais exposé par l'API.",
          ]}
        />
        <Sub>Dates</Sub>
        <P>
          Tous les timestamps sont en <b>millisecondes</b> depuis le 1er janvier
          1970 (Unix epoch). En JavaScript : <code>new Date(createdAt)</code>.
        </P>
        <Sub>Pagination</Sub>
        <P>
          <code>limit</code> + <code>offset</code> : page de 1 à 50 éléments,
          décalage maximal 1000. La réponse indique <code>offset</code> et{" "}
          <code>count</code>.
        </P>
        <Sub>Réponses</Sub>
        <Bullets
          items={[
            "JSON pour /api/v1/*, HTML pour /api/meta, XML pour /sitemap.xml.",
            "Cache CDN : 60 s (API), 300 s (aperçus), 600 s (sitemap), 1 an (images).",
            "CORS ouvert (*) sur les endpoints v1, méthodes GET uniquement.",
          ]}
        />
      </>
    ),
  },
  {
    id: "start",
    label: "Démarrage",
    body: (
      <>
        <H>Démarrage</H>
        <P>
          Aucune inscription n'est nécessaire pour lire les données publiques.
          Envoie simplement une requête GET.
        </P>
        <CodeBlock title="Premier appel">{`curl "https://<ton-domaine>/api/v1/posts?limit=5"`}</CodeBlock>
        <CodeBlock title="En JavaScript">{`const res = await fetch("/api/v1/posts?limit=5");
const { data } = await res.json();
console.log(data[0].author, data[0].content);`}</CodeBlock>
        <Sub>Bonnes pratiques</Sub>
        <Bullets
          items={[
            "Respecte le cache (60 s côté serveur) et le rate limit.",
            "N'essaie pas de contourner les restrictions de confidentialité.",
            "Identifie ton bot avec un User-Agent clair.",
            "Ne stocke que les données dont tu as besoin.",
          ]}
        />
      </>
    ),
  },
  {
    id: "posts",
    label: "Posts",
    body: (
      <>
        <H>Posts</H>
        <Sub>GET /api/v1/posts</Sub>
        <P>
          Liste les derniers posts publics, du plus récent au plus ancien.
        </P>
        <ParamTable
          rows={[
            { name: "limit", type: "number", required: "non (20)", desc: "Nombre de posts, de 1 à 50." },
            { name: "id", type: "string", required: "non", desc: "Si fourni, renvoie un seul post et ignore limit." },
            { name: "offset", type: "number", required: "non (0)", desc: "Décalage de pagination (max 1000)." },
            { name: "sort", type: "string", required: "non (recent)", desc: "recent, oldest, likes, views, comments, reposts." },
            { name: "author", type: "string", required: "non", desc: "Pseudo de l'auteur (sans @)." },
            { name: "q", type: "string", required: "non", desc: "Recherche texte (auteur + contenu)." },
            { name: "since", type: "number", required: "non", desc: "Timestamp minimum (ms)." },
            { name: "until", type: "number", required: "non", desc: "Timestamp maximum (ms)." },
            { name: "hasMedia", type: "boolean", required: "non", desc: "true / false : posts avec ou sans média." },
          ]}
        />
        <CodeBlock title="Exemples">{`# Les 10 posts les plus récents
/api/v1/posts?limit=10

# Les posts les plus likés
/api/v1/posts?sort=likes&limit=10

# Page 2 (10 par page)
/api/v1/posts?limit=10&offset=10

# Posts de @yog contenant "salut"
/api/v1/posts?author=yog&q=salut

# Posts avec une image ou un GIF
/api/v1/posts?hasMedia=true

# Posts publiés en décembre 2026
/api/v1/posts?since=1796083200000&until=1798761600000`}</CodeBlock>
        <CodeBlock title="Réponse 200">{`{
  "data": [
    {
      "id": "-P8vhPesBpZe7bVF29DR",
      "url": "https://<ton-domaine>/p/-P8vhPesBpZe7bVF29DR",
      "author": "yog",
      "content": "Le texte du post",
      "createdAt": 1797374837053,
      "edited": false,
      "counts": { "likes": 4, "comments": 1, "reposts": 0, "views": 87 }
    }
  ],
  "count": 1
}`}</CodeBlock>
        <Sub>Champs de la réponse</Sub>
        <FieldTable
          rows={[
            { name: "id", type: "string", desc: "Identifiant unique du post.", example: "-P8vhPesBpZe7bVF29DR" },
            { name: "url", type: "string", desc: "Lien public du post sur le site.", example: "https://…/p/-P8vhPes…" },
            { name: "author", type: "string", desc: "Pseudo de l'auteur (jamais son UID).", example: "yog" },
            { name: "content", type: "string", desc: "Texte markdown du post (images, liens…).", example: "Salut !" },
            { name: "createdAt", type: "number", desc: "Date de publication, en millisecondes.", example: "1797374837053" },
            { name: "edited", type: "boolean", desc: "true si le post a été modifié.", example: "false" },
            { name: "counts.likes", type: "number", desc: "Nombre de likes.", example: "4" },
            { name: "counts.comments", type: "number", desc: "Nombre de commentaires.", example: "1" },
            { name: "counts.reposts", type: "number", desc: "Nombre de reposts.", example: "0" },
            { name: "counts.views", type: "number", desc: "Nombre de vues.", example: "87" },
          ]}
        />
      </>
    ),
  },
  {
    id: "post",
    label: "Un post",
    body: (
      <>
        <H>Lire un post</H>
        <Sub>GET /api/v1/posts?id=&lt;postId&gt;</Sub>
        <P>
          Renvoie un seul post public. L'identifiant doit être composé de
          lettres, chiffres, tirets ou underscores (1 à 128 caractères).
        </P>
        <CodeBlock>{`curl "https://<ton-domaine>/api/v1/posts?id=-P8vhPesBpZe7bVF29DR"`}</CodeBlock>
        <Bullets
          items={[
            "200 : le post (même format que dans la liste).",
            "400 : identifiant invalide.",
            "404 : post supprimé, masqué, privé ou inexistant.",
          ]}
        />
      </>
    ),
  },
  {
    id: "profile",
    label: "Profils",
    body: (
      <>
        <H>Profils</H>
        <Sub>GET /api/v1/profile</Sub>
        <ParamTable
          rows={[
            { name: "username", type: "string", required: "oui", desc: "Pseudo (3 à 30 caractères : a-z, 0-9, point, underscore), sans le @." },
          ]}
        />
        <CodeBlock title="Réponse 200">{`{
  "username": "biston",
  "url": "https://<ton-domaine>/@biston",
  "avatarUrl": "https://.../i/-P8snSAwPjs_r4T_Nvi_",
  "bannerUrl": "https://...",
  "bio": "CEO @global",
  "city": "Paris",
  "country": "France",
  "website": "https://glo-bal.vercel.app",
  "createdAt": 1700000000000,
  "private": false
}`}</CodeBlock>
        <FieldTable
          rows={[
            { name: "username", type: "string", desc: "Pseudo public du membre.", example: "biston" },
            { name: "url", type: "string", desc: "Lien de son profil sur le site.", example: "https://…/@biston" },
            { name: "avatarUrl", type: "string", desc: "Photo de profil (URL directe ou image Global).", example: "https://…/i/-P8sn…" },
            { name: "bannerUrl", type: "string", desc: "Bannière de profil (vide si profil privé).", example: "https://…" },
            { name: "bio", type: "string", desc: "Biographie (vide si profil privé).", example: "CEO @global" },
            { name: "city", type: "string", desc: "Ville déclarée (vide si profil privé).", example: "Paris" },
            { name: "country", type: "string", desc: "Pays déclaré (vide si profil privé).", example: "France" },
            { name: "website", type: "string", desc: "Site web personnel (vide si privé).", example: "https://glo-bal.vercel.app" },
            { name: "createdAt", type: "number", desc: "Date d'inscription en millisecondes.", example: "1700000000000" },
            { name: "private", type: "boolean", desc: "true si le profil est privé.", example: "false" },
          ]}
        />
        <Alert severity="warning" sx={{ mt: 1 }}>
          Profil privé : seuls <code>username</code>, <code>url</code> et{" "}
          <code>avatarUrl</code> sont renvoyés (<code>private: true</code>), le
          reste est vide. Un compte suspendu ou banni répond 404.
        </Alert>
      </>
    ),
  },
  {
    id: "stats",
    label: "Statistiques",
    body: (
      <>
        <H>Statistiques</H>
        <Sub>GET /api/v1/stats</Sub>
        <P>
          Chiffres agrégés uniquement - jamais de pseudo ni d'identifiant.
        </P>
        <CodeBlock title="Réponse 200">{`{
  "members": 33,
  "online": 1,
  "posts": 8,
  "generatedAt": 1798026727338,
  "partial": false
}`}</CodeBlock>
        <FieldTable
          rows={[
            { name: "members", type: "number", desc: "Nombre total de comptes.", example: "33" },
            { name: "online", type: "number", desc: "Membres actuellement en ligne (aucune identité).", example: "1" },
            { name: "posts", type: "number", desc: "Nombre total de posts indexés.", example: "8" },
            { name: "generatedAt", type: "number", desc: "Date de calcul, en ms.", example: "1798026727338" },
            { name: "partial", type: "boolean", desc: "true si « online » est une estimation sur échantillon.", example: "false" },
          ]}
        />
        <Bullets
          items={[
            "members : nombre de comptes.",
            "posts : nombre total de posts indexés.",
            "online : membres connectés (statut public, dernière activité < 5 min, hors comptes masquant leur activité).",
            "partial : true si l'estimation « en ligne » porte sur un échantillon (grand réseau).",
          ]}
        />
      </>
    ),
  },
  {
    id: "meta",
    label: "Aperçus",
    body: (
      <>
        <H>Aperçus Open Graph</H>
        <P>
          Utilisés quand un lien de Global est partagé (Discord, X, WhatsApp…).
          La fonction lit la base publique et injecte les balises dans le HTML
          du site.
        </P>
        <CodeBlock>{`GET /api/meta?username=<pseudo>   → aperçu du profil
GET /api/meta?id=<postId>        → aperçu du post`}</CodeBlock>
        <Sub>Ce que contient un aperçu de post</Sub>
        <Bullets
          items={[
            "titre : pseudo (@pseudo) ;",
            "description : le texte du post, puis les chiffres des boutons (❤ likes · 👁 vues · 🔁 reposts · 💬 commentaires) ;",
            "image : l'image du post en priorité, puis l'avatar de l'auteur ;",
            "avatar du membre en image secondaire si le post a une image.",
          ]}
        />
        <Sub>Aperçu de profil</Sub>
        <Bullets
          items={[
            "titre : @pseudo ;",
            "description : la bio (ou un texte par défaut) ;",
            "image : l'avatar du membre (servi par /api/image s'il est stocké sur Global).",
          ]}
        />
      </>
    ),
  },
  {
    id: "image",
    label: "Images",
    body: (
      <>
        <H>Images</H>
        <Sub>GET /api/image?id=&lt;imageId&gt;</Sub>
        <P>
          Sert une image stockée sur Global par son identifiant (8 à 40
          caractères <code>[A-Za-z0-9_-]</code>) avec son vrai Content-Type.
        </P>
        <Bullets
          items={[
            "200 : le fichier image (cache 1 an, immuable).",
            "400 : identifiant invalide.",
            "404 : image inexistante (ou type non image).",
            "429 : trop de requêtes.",
          ]}
        />
        <CodeBlock>{`<img src="https://<ton-domaine>/api/image?id=-P8snSAwPjs_r4T_Nvi_" alt="avatar" />`}</CodeBlock>
      </>
    ),
  },
  {
    id: "sitemap",
    label: "Sitemap",
    body: (
      <>
        <H>Sitemap</H>
        <Sub>GET /sitemap.xml</Sub>
        <P>
          Généré à la demande : pages statiques, posts publics et profils de la
          base. Mis en cache 10 minutes au niveau du CDN.
        </P>
        <CodeBlock title="Exemple">{`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://<ton-domaine>/</loc></url>
  <url><loc>https://<ton-domaine>/p/-P8vhPesBpZe7bVF29DR</loc></url>
  <url><loc>https://<ton-domaine>/@biston</loc></url>
</urlset>`}</CodeBlock>
        <P>
          Soumets-le dans Google Search Console pour chaque domaine.
        </P>
      </>
    ),
  },
  {
    id: "errors",
    label: "Erreurs & limites",
    body: (
      <>
        <H>Erreurs & limites</H>
        <Table size="small" sx={{ mt: 1 }}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 800 }}>Code</TableCell>
              <TableCell sx={{ fontWeight: 800 }}>Signification</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {[
              ["200", "Succès"],
              ["204", "Préflight CORS (OPTIONS)"],
              ["400", "Paramètre invalide (id, pseudo)"],
              ["404", "Ressource introuvable ou masquée"],
              ["405", "Méthode non autorisée (GET uniquement)"],
              ["429", "Trop de requêtes : respecte Retry-After"],
              ["503", "Service temporairement indisponible"],
            ].map(([code, meaning]) => (
              <TableRow key={code}>
                <TableCell sx={{ fontFamily: "monospace" }}>{code}</TableCell>
                <TableCell>{meaning}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Sub>Rate limits</Sub>
        <Bullets
          items={[
            "API v1 : 60 requêtes / minute / IP.",
            "Sitemap : 30 / minute.",
            "Images : 240 / minute.",
            "Une réponse 429 contient l'en-tête Retry-After (secondes).",
          ]}
        />
      </>
    ),
  },
  {
    id: "privacy",
    label: "Confidentialité",
    body: (
      <>
        <H>Confidentialité</H>
        <P>
          L'API n'expose que des données déjà publiques dans l'application et
          respecte les mêmes règles.
        </P>
        <Bullets
          items={[
            "profils privés : contenu masqué ;",
            "comptes bloqués / masqués / suspendus / bannis : exclus ;",
            "jamais d'e-mail, de réglages de confidentialité ni de statut staff ;",
            "l'auteur d'un post est identifié par son pseudo, pas par son UID.",
          ]}
        />
        <P>
          Pour toute question :{" "}
          <a href="mailto:global.support@icloud.com">
            global.support@icloud.com
          </a>
          .
        </P>
      </>
    ),
  },
  {
    id: "faq",
    label: "FAQ",
    body: (
      <>
        <H>FAQ</H>
        <Sub>Faut-il une clé API ?</Sub>
        <P>
          Non pour les données publiques. Aucune clé n'est encore distribuée :
          l'écriture via l'API n'est pas ouverte.
        </P>
        <Sub>Puis-je publier des posts avec l'API ?</Sub>
        <P>Pas pour le moment, la fonctionnalité est bloquée.</P>
        <Sub>Pourquoi un post renvoie 404 alors qu'il existe ?</Sub>
        <P>
          Il est peut-être privé, supprimé, d'un compte suspendu/banni ou bloqué
          par rapport à l'auteur.
        </P>
        <Sub>L'API est-elle en français ?</Sub>
        <P>
          Le wiki est en français ; les données sont dans leur langue d'origine
          et les clés JSON sont en anglais.
        </P>
      </>
    ),
  },
  {
    id: "roadmap",
    label: "Roadmap & bots",
    body: (
      <>
        <H>Roadmap & bots</H>
        <P>
          L'écriture via l'API et les comptes de bots sont volontairement
          <b> désactivés</b> pour le moment. Le plan (authentification par clé
          hachée, scopes, badge visible, validation côté règles) est dans{" "}
          <code>docs/PUBLIC-API.md</code>.
        </P>
        <Alert severity="info" sx={{ mt: 1.5 }}>
          L'API de lecture est stable en v1. Les évolutions ajouteront de
          nouveaux endpoints sans casser ceux-ci.
        </Alert>
      </>
    ),
  },
];

const WikiView = () => {
  const { section } = useParams();
  const current = SECTIONS.find((item) => item.id === section) || SECTIONS[0];

  return (
    <Box
      component="main"
      sx={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
        alignItems: "stretch",
        bgcolor: "background.default",
      }}
    >
      {/* Wiki sidebar: title at the top-left, then the table of contents */}
      <Box
        component="aside"
        sx={{
          width: { xs: "100%", md: 280 },
          flexShrink: 0,
          borderRight: { md: "1px solid" },
          borderBottom: { xs: "1px solid", md: "none" },
          borderColor: "divider",
          position: { md: "sticky" },
          top: 0,
          height: { md: "100dvh" },
          overflowY: { md: "auto" },
          p: 2,
        }}
      >
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2 }}>
          <Box
            component="img"
            src={process.env.PUBLIC_URL + "/assets/images/global-avatar.png"}
            alt=""
            sx={{ width: 30, height: 30, objectFit: "contain" }}
          />
          <Typography variant="h6" sx={{ fontWeight: 800 }}>
            Global Wiki
          </Typography>
        </Stack>
        <List sx={{ py: 0, px: 0 }}>
          {SECTIONS.map((item) => (
            <ListItemButton
              key={item.id}
              component={Link}
              to={"/wiki/" + item.id}
              selected={item.id === current.id}
              sx={{ borderRadius: 2, cornerShape: "squircle", mb: 0.25 }}
            >
              <ListItemText
                primary={item.label}
                primaryTypographyProps={{ fontSize: 14, fontWeight: 600 }}
              />
            </ListItemButton>
          ))}
        </List>
        <Button
          component={Link}
          to="/"
          size="small"
          startIcon={<ArrowLeft size={16} />}
          sx={{ mt: 1, textTransform: "none" }}
        >
          Global
        </Button>
      </Box>

      {/* Content: the whole remaining page */}
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          px: { xs: 2, sm: 4 },
          py: { xs: 2, sm: 4 },
        }}
      >
        <Card sx={{ p: { xs: 2, sm: 3 }, maxWidth: 900 }}>
          {current.body}
        </Card>
      </Box>
    </Box>
  );
};

export default WikiView;
