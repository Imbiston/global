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
import React, { useState } from "react";
import { Link } from "react-router-dom";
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

const WikiView = () => {
  const [active, setActive] = useState("overview");

  const sections = [
    { id: "overview", label: "Vue d'ensemble" },
    { id: "start", label: "Démarrage" },
    { id: "posts", label: "Posts" },
    { id: "profile", label: "Profils" },
    { id: "meta", label: "Aperçus & images" },
    { id: "sitemap", label: "Sitemap" },
    { id: "errors", label: "Erreurs & limites" },
    { id: "privacy", label: "Confidentialité" },
    { id: "roadmap", label: "Roadmap & bots" },
  ];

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
            src={process.env.PUBLIC_URL + "/global-avatar.png"}
            alt=""
            sx={{ width: 30, height: 30, objectFit: "contain" }}
          />
          <Typography variant="h6" sx={{ fontWeight: 800 }}>
            Global Wiki
          </Typography>
        </Stack>
        <List sx={{ py: 0, px: 0 }}>
          {sections.map((section) => (
            <ListItemButton
              key={section.id}
              component="a"
              href={"#" + section.id}
              selected={active === section.id}
              onClick={() => setActive(section.id)}
              sx={{ borderRadius: 2, cornerShape: "squircle", mb: 0.25 }}
            >
              <ListItemText
                primary={section.label}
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
        <Stack spacing={2} sx={{ maxWidth: 900 }}>
                <Card id="overview" sx={{ p: { xs: 2, sm: 3 } }}>
                  <Typography variant="h4" sx={{ fontWeight: 800 }}>
                    Wiki de l'API Global
                  </Typography>
                  <Typography color="text.secondary" sx={{ mt: 1 }}>
                    Documentation des endpoints publics de Global. Tout ce qui
                    est décrit ici est déjà en ligne sur le déploiement Vercel.
                    Les données publiques sont accessibles sans clé, dans la
                    limite des règles de confidentialité du site.
                  </Typography>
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
                </Card>

                <Card id="start" sx={{ p: { xs: 2, sm: 3 } }}>
                  <Typography variant="h5" sx={{ fontWeight: 800 }}>
                    Démarrage
                  </Typography>
                  <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                    Aucune inscription n'est nécessaire pour lire les données
                    publiques. Envoie simplement une requête GET.
                  </Typography>
                  <CodeBlock title="Premier appel">{`curl "https://<ton-domaine>/api/v1/posts?limit=5"`}</CodeBlock>
                  <CodeBlock title="En JavaScript">{`const res = await fetch("/api/v1/posts?limit=5");
const { data } = await res.json();
console.log(data[0].author, data[0].content);`}</CodeBlock>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mt: 1 }}>
                    Bonnes pratiques
                  </Typography>
                  <Stack component="ul" sx={{ pl: 2.5, m: 0, color: "text.secondary" }}>
                    <li>Respecte le cache (60 s côté serveur) et le rate limit.</li>
                    <li>N'essaie pas de contourner les restrictions de confidentialité.</li>
                    <li>Identifie ton bot avec un User-Agent clair.</li>
                    <li>Ne stocke que les données dont tu as besoin.</li>
                  </Stack>
                </Card>

                <Card id="posts" sx={{ p: { xs: 2, sm: 3 } }}>
                  <Typography variant="h5" sx={{ fontWeight: 800 }}>
                    Posts
                  </Typography>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, mt: 1 }}>
                    GET /api/v1/posts
                  </Typography>
                  <Typography color="text.secondary">
                    Liste les derniers posts publics, du plus récent au plus
                    ancien.
                  </Typography>
                  <ParamTable
                    rows={[
                      { name: "limit", type: "number", required: "non (20)", desc: "Nombre de posts, de 1 à 50." },
                      { name: "id", type: "string", required: "non", desc: "Si fourni, renvoie un seul post et ignore limit." },
                    ]}
                  />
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
                  <CodeBlock title="Un seul post">{`curl "https://<ton-domaine>/api/v1/posts?id=-P8vhPesBpZe7bVF29DR"`}</CodeBlock>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mt: 1 }}>
                    Champs
                  </Typography>
                  <Stack component="ul" sx={{ pl: 2.5, m: 0, color: "text.secondary" }}>
                    <li><code>id</code> : identifiant du post.</li>
                    <li><code>url</code> : lien public du post.</li>
                    <li><code>author</code> : pseudo de l'auteur (jamais son UID).</li>
                    <li><code>content</code> : texte markdown du post.</li>
                    <li><code>createdAt</code> : timestamp en millisecondes.</li>
                    <li><code>counts</code> : likes, commentaires, reposts, vues.</li>
                  </Stack>
                </Card>

                <Card id="profile" sx={{ p: { xs: 2, sm: 3 } }}>
                  <Typography variant="h5" sx={{ fontWeight: 800 }}>
                    Profils
                  </Typography>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, mt: 1 }}>
                    GET /api/v1/profile
                  </Typography>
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
  "website": "https://wouaff.web.app",
  "createdAt": 1700000000000,
  "private": false
}`}</CodeBlock>
                  <Alert severity="warning" sx={{ mt: 1 }}>
                    Profil privé : seuls <code>username</code>, <code>url</code> et{" "}
                    <code>avatarUrl</code> sont renvoyés (<code>private: true</code>),
                    le reste est vide. Un compte suspendu ou banni répond 404.
                  </Alert>
                </Card>

                <Card id="meta" sx={{ p: { xs: 2, sm: 3 } }}>
                  <Typography variant="h5" sx={{ fontWeight: 800 }}>
                    Aperçus & images
                  </Typography>
                  <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                    Endpoints utilisés par les aperçus de liens (Open Graph) et
                    par les images.
                  </Typography>
                  <CodeBlock>{`GET /api/meta?username=<pseudo>   → HTML du site avec les balises OG du profil
GET /api/meta?id=<postId>        → HTML du site avec les balises OG du post
GET /api/image?id=<imageId>      → l'image binaire (Content-Type réel, cache 1 an)
GET /sitemap.xml                → plan du site dynamique`}</CodeBlock>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    /api/image
                  </Typography>
                  <Typography color="text.secondary">
                    Sert une image stockée sur Global par son identifiant
                    (8 à 40 caractères <code>[A-Za-z0-9_-]</code>). Renvoie 400
                    pour un id invalide, 404 si l'image n'existe pas.
                  </Typography>
                </Card>

                <Card id="sitemap" sx={{ p: { xs: 2, sm: 3 } }}>
                  <Typography variant="h5" sx={{ fontWeight: 800 }}>
                    Sitemap
                  </Typography>
                  <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                    <code>/sitemap.xml</code> est généré à la demande : pages
                    statiques, posts publics et profils de la base. Il est
                    mis en cache 10 minutes au niveau du CDN.
                  </Typography>
                  <CodeBlock title="Exemple">{`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://<ton-domaine>/</loc></url>
  <url><loc>https://<ton-domaine>/p/-P8vhPesBpZe7bVF29DR</loc></url>
  <url><loc>https://<ton-domaine>/@biston</loc></url>
</urlset>`}</CodeBlock>
                </Card>

                <Card id="errors" sx={{ p: { xs: 2, sm: 3 } }}>
                  <Typography variant="h5" sx={{ fontWeight: 800 }}>
                    Erreurs & limites
                  </Typography>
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
                  <Typography color="text.secondary" sx={{ mt: 1.5 }}>
                    Rate limit actuel : 60 requêtes/minute par IP pour les
                    endpoints v1 (30 pour le sitemap, 240 pour les images).
                    La réponse 429 contient l'en-tête <code>Retry-After</code>.
                  </Typography>
                </Card>

                <Card id="privacy" sx={{ p: { xs: 2, sm: 3 } }}>
                  <Typography variant="h5" sx={{ fontWeight: 800 }}>
                    Confidentialité
                  </Typography>
                  <Stack spacing={1} sx={{ mt: 0.5, color: "text.secondary" }}>
                    <Typography>
                      L'API n'expose que des données déjà publiques dans
                      l'application et respecte les mêmes règles :
                    </Typography>
                    <Stack component="ul" sx={{ pl: 2.5, m: 0 }}>
                      <li>profils privés : contenu masqué ;</li>
                      <li>comptes bloqués / masqués / suspendus / bannis : exclus ;</li>
                      <li>jamais d'e-mail, de réglages de confidentialité ni de statut staff ;</li>
                      <li>l'auteur d'un post est identifié par son pseudo, pas par son UID.</li>
                    </Stack>
                    <Typography>
                      Pour toute question :{" "}
                      <a href="mailto:global.support@icloud.com">
                        global.support@icloud.com
                      </a>
                      .
                    </Typography>
                  </Stack>
                </Card>

                <Card id="roadmap" sx={{ p: { xs: 2, sm: 3 } }}>
                  <Typography variant="h5" sx={{ fontWeight: 800 }}>
                    Roadmap & bots
                  </Typography>
                  <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                    L'écriture via l'API et les comptes de bots sont
                    volontairement <b>désactivés</b> pour le moment. Le plan
                    (authentification par clé hachée, scopes, badge visible,
                    validation côté règles) est dans{" "}
                    <code>docs/PUBLIC-API.md</code>.
                  </Typography>
                  <Alert severity="info" sx={{ mt: 1.5 }}>
                    L'API de lecture est stable en v1. Les évolutions
                    ajouteront de nouveaux endpoints sans casser ceux-ci.
                  </Alert>
                </Card>
        </Stack>
      </Box>
    </Box>
  );
};

export default WikiView;
