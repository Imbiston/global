import {
  Alert,
  Box,
  Button,
  Card,
  Container,
  Divider,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../Navbar";
import GridLayout from "../GridLayout";
import Sidebar from "../Sidebar";
import { useI18n } from "../../helpers/i18n";
import { isLoggedIn } from "../../helpers/authHelper";
import {
  SUPPORT_CATEGORIES,
  createSupportTicket,
  getMySupportTickets,
} from "../../api/support";

const FAQ = {
  fr: [
    { q: "Comment r?initialiser mon mot de passe ?", a: "Utilise \"Mot de passe oubli?\" sur la page de connexion. Tu recevras un email de r?initialisation." , cat: "account" },
    { q: "Comment signaler un contenu ou un profil ?", a: "Ouvre le menu (?) d'un post ou d'un profil puis choisis \"Signaler\" et le motif." , cat: "moderation" },
    { q: "Pourquoi mon compte est suspendu ?", a: "Tu re?ois un message du bot @global avec le motif et un lien pour contester. Tu peux aussi r?pondre depuis ton profil." , cat: "moderation" },
    { q: "Comment prot?ger mon compte ?", a: "Utilise un mot de passe fort (8+ caract?res, lettre + chiffre) et consulte l'historique de s?curit? dans Param?tres > S?curit?." , cat: "security" },
    { q: "Mes messages sont-ils priv?s ?", a: "Les messages directs utilisent le chiffrement de bout en bout (E2E) quand les cl?s sont disponibles." , cat: "privacy" },
    { q: "Comment supprimer mon compte ?", a: "Param?tres > Donn?es > Supprimer mon compte. Cette action est irr?versible." , cat: "account" },
    { q: "Comment fonctionne la certification ?", a: "La certification (Plus/Gold) est attribu?e par l'?quipe selon des crit?res d'?ligibilit?. Voir Param?tres > Certification." , cat: "other" },
    { q: "J'ai trouv? un bug, que faire ?", a: "Envoie un ticket ci-dessous en choisissant la cat?gorie \"Bug\" avec le plus de d?tails possible." , cat: "bug" },
  ],
  en: [
    { q: "How do I reset my password?", a: "Use \"Forgot password\" on the login page. You'll receive a reset email.", cat: "account" },
    { q: "How do I report content or a profile?", a: "Open the (?) menu on a post or profile, then choose \"Report\" and a reason.", cat: "moderation" },
    { q: "Why is my account suspended?", a: "You'll get a message from the @global bot with the reason and an appeal link. You can also appeal from your profile.", cat: "moderation" },
    { q: "How do I secure my account?", a: "Use a strong password (8+ chars, letter + number) and check Security history in Settings > Security.", cat: "security" },
    { q: "Are my messages private?", a: "Direct messages use end-to-end encryption (E2E) when keys are available.", cat: "privacy" },
    { q: "How do I delete my account?", a: "Settings > Data > Delete my account. This is irreversible.", cat: "account" },
    { q: "How does certification work?", a: "Certification (Plus/Gold) is granted by the team based on eligibility criteria. See Settings > Certification.", cat: "other" },
    { q: "I found a bug, what should I do?", a: "Send a ticket below with category \"Bug\" and as much detail as possible.", cat: "bug" },
  ],
};

const CAT_LABELS = {
  account: { fr: "Compte", en: "Account" },
  security: { fr: "S?curit?", en: "Security" },
  moderation: { fr: "Mod?ration", en: "Moderation" },
  content: { fr: "Contenu", en: "Content" },
  bug: { fr: "Bug", en: "Bug" },
  feature: { fr: "Suggestion", en: "Feature request" },
  privacy: { fr: "Confidentialit?", en: "Privacy" },
  other: { fr: "Autre", en: "Other" },
};

const statusLabel = (s, lang) => {
  const map = { open: {fr:"Ouvert",en:"Open"}, pending:{fr:"En cours",en:"Pending"}, resolved:{fr:"R?solu",en:"Resolved"} };
  return (map[s] && (map[s][lang] || map[s].en)) || s;
};

const HelpView = () => {
  const { lang } = useI18n();
  const user = isLoggedIn();
  const L = (fr, en) => (lang === "fr" ? fr : en);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [subject, setSubject] = useState("");
  const [ticketCat, setTicketCat] = useState("account");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [tickets, setTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(false);

  const faq = FAQ[lang] || FAQ.en;

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return faq.filter((item) => {
      if (cat !== "all" && item.cat !== cat) return false;
      if (!needle) return true;
      return (item.q + " " + item.a).toLowerCase().includes(needle);
    });
  }, [faq, q, cat]);

  const loadTickets = async () => {
    if (!user) return;
    setLoadingTickets(true);
    const rows = await getMySupportTickets();
    setTickets(rows);
    setLoadingTickets(false);
  };

  useEffect(() => { loadTickets(); /* eslint-disable-next-line */ }, [user && user.userId]);

  const submit = async () => {
    setError(""); setNotice("");
    if (!user) { setError(L("Connecte-toi pour envoyer une demande.","Sign in to send a request.")); return; }
    setSending(true);
    const res = await createSupportTicket({ subject, category: ticketCat, message });
    setSending(false);
    if (res.error) { setError(res.error); return; }
    setSubject(""); setMessage(""); setTicketCat("account");
    setNotice(L("Demande envoy?e. Tu peux suivre son statut ci-dessous.","Request sent. You can track its status below."));
    loadTickets();
  };

  return (
    <Container component="main">
      <Navbar />
      <GridLayout
        left={
          <Stack spacing={2}>
            <Card sx={{ p: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 800 }}>
                {L("Centre d'assistance", "Help Center")}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {L("FAQ, conseils et contact avec l'?quipe.", "FAQ, tips and contact with the team.")}
              </Typography>
            </Card>

            <Card sx={{ p: 2 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                {L("Rechercher dans l'aide", "Search help")}
              </Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <TextField fullWidth size="small" placeholder={L("Rechercher?","Search?")} value={q} onChange={(e) => setQ(e.target.value)} />
                <TextField select size="small" value={cat} onChange={(e) => setCat(e.target.value)} sx={{ minWidth: 180 }}>
                  <MenuItem value="all">{L("Toutes les cat?gories","All categories")}</MenuItem>
                  {SUPPORT_CATEGORIES.map((c) => (
                    <MenuItem key={c} value={c}>{(CAT_LABELS[c] && (CAT_LABELS[c][lang] || CAT_LABELS[c].en)) || c}</MenuItem>
                  ))}
                </TextField>
              </Stack>
            </Card>

            <Card sx={{ p: 2 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                {L("Questions fr?quentes","Frequently asked questions")}
              </Typography>
              <Stack spacing={1.5} divider={<Divider flexItem />}>
                {filtered.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">{L("Aucun r?sultat.","No results.")}</Typography>
                ) : filtered.map((item, i) => (
                  <Box key={i}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{item.q}</Typography>
                    <Typography variant="body2" color="text.secondary">{item.a}</Typography>
                  </Box>
                ))}
              </Stack>
            </Card>

            <Card sx={{ p: 2 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                {L("Contacter le support","Contact support")}
              </Typography>
              {error && <Alert severity="error" sx={{ mb: 1 }} onClose={() => setError("")}>{error}</Alert>}
              {notice && <Alert severity="success" sx={{ mb: 1 }}>{notice}</Alert>}
              <Stack spacing={1.25}>
                <TextField size="small" label={L("Sujet","Subject")} value={subject} onChange={(e) => setSubject(e.target.value)} inputProps={{ maxLength: 120 }} />
                <TextField select size="small" label={L("Cat?gorie","Category")} value={ticketCat} onChange={(e) => setTicketCat(e.target.value)}>
                  {SUPPORT_CATEGORIES.map((c) => (
                    <MenuItem key={c} value={c}>{(CAT_LABELS[c] && (CAT_LABELS[c][lang] || CAT_LABELS[c].en)) || c}</MenuItem>
                  ))}
                </TextField>
                <TextField size="small" label={L("Message","Message")} value={message} onChange={(e) => setMessage(e.target.value)} multiline minRows={3} maxRows={8} inputProps={{ maxLength: 2000 }} helperText={message.length + "/2000"} />
                <Button variant="contained" onClick={submit} disabled={sending || !user} sx={{ alignSelf: "flex-start" }}>
                  {sending ? L("Envoi?","Sending?") : L("Envoyer","Send")}
                </Button>
                {!user && <Typography variant="caption" color="text.secondary">{L("Connecte-toi pour envoyer une demande.","Sign in to send a request.")}</Typography>}
              </Stack>
            </Card>

            <Card sx={{ p: 2 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                {L("Mes demandes","My requests")}
              </Typography>
              {!user ? (
                <Typography variant="body2" color="text.secondary">{L("Connecte-toi pour voir tes demandes.","Sign in to see your requests.")}</Typography>
              ) : loadingTickets ? (
                <Typography variant="body2" color="text.secondary">{L("Chargement?","Loading?")}</Typography>
              ) : tickets.length === 0 ? (
                <Typography variant="body2" color="text.secondary">{L("Aucune demande pour le moment.","No requests yet.")}</Typography>
              ) : (
                <Stack spacing={1} divider={<Divider flexItem />}>
                  {tickets.map((t) => (
                    <Box key={t.id}>
                      <Stack direction="row" justifyContent="space-between" gap={1} flexWrap="wrap">
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{t.subject}</Typography>
                        <Typography variant="caption" color="text.secondary">{statusLabel(t.status, lang)}</Typography>
                      </Stack>
                      <Typography variant="caption" color="text.secondary">
                        {(CAT_LABELS[t.category] && (CAT_LABELS[t.category][lang] || CAT_LABELS[t.category].en)) || t.category}
                      </Typography>
                      <Typography variant="body2" sx={{ mt: 0.5, whiteSpace: "pre-wrap" }}>{t.message}</Typography>
                      {t.replies && Object.values(t.replies).sort((a,b)=>(a.at||0)-(b.at||0)).map((r, idx) => (
                        <Box key={idx} sx={{ mt: 0.75, pl: 1.5, borderLeft: "2px solid", borderColor: "divider" }}>
                          <Typography variant="caption" color="text.secondary">{L("R?ponse de l'?quipe","Team reply")}{r.byName ? " (@"+r.byName+")" : ""}</Typography>
                          <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>{r.message}</Typography>
                        </Box>
                      ))}
                    </Box>
                  ))}
                </Stack>
              )}
            </Card>

            <Card sx={{ p: 2 }}>
              <Typography variant="body2" color="text.secondary">
                {L("Voir aussi : ","See also: ")}
                <Link to="/moderation-rules">{L("R?gles de mod?ration","Moderation rules")}</Link>
                {" ? "}
                <Link to="/privacy">{L("Confidentialit?","Privacy")}</Link>
              </Typography>
            </Card>
          </Stack>
        }
        right={<Sidebar />}
      />
    </Container>
  );
};

export default HelpView;
