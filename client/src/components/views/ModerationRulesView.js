import { Box, Card, Container, Divider, Stack, Typography } from "@mui/material";
import React from "react";
import { Link } from "react-router-dom";
import Navbar from "../Navbar";
import GridLayout from "../GridLayout";
import Sidebar from "../Sidebar";
import { useI18n } from "../../helpers/i18n";

const Section = ({ title, children }) => (
  <Box>
    <Typography variant="subtitle1" sx={{ fontWeight: 800, mb: 0.5 }}>{title}</Typography>
    <Typography variant="body2" color="text.secondary" component="div" sx={{ whiteSpace: "pre-wrap" }}>{children}</Typography>
  </Box>
);

const ModerationRulesView = () => {
  const { lang } = useI18n();
  const fr = lang === "fr";
  return (
    <Container component="main">
      <Navbar />
      <GridLayout
        left={
          <Stack spacing={2}>
            <Card sx={{ p: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 800 }}>
                {fr ? "R?gles de la communaut? & mod?ration" : "Community rules & moderation"}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {fr
                  ? "Ces r?gles s'appliquent ? tous les contenus (posts, commentaires, profils, messages). Elles visent ? garder Global s?r et respectueux."
                  : "These rules apply to all content (posts, comments, profiles, messages). They exist to keep Global safe and respectful."}
              </Typography>
            </Card>
            <Card sx={{ p: 2 }}>
              <Stack spacing={2} divider={<Divider flexItem />}>
                <Section title={fr ? "Contenus interdits" : "Prohibited content"}>
                  {fr
                    ? "? Harc?lement, menaces, incitation ? la haine ou ? la violence.\n? Contenu sexuel impliquant des mineurs, exploitation ou violence sexuelle.\n? Spam, arnaques, phishing, liens malveillants, usurpation d'identit?.\n? Doxxing (publication de donn?es personnelles d'autrui sans consentement).\n? Contenu ill?gal ou promotion d'activit?s ill?gales.\n? Contournement des syst?mes de s?curit? ou de mod?ration."
                    : "? Harassment, threats, hate or incitement to violence.\n? Sexual content involving minors, exploitation or sexual violence.\n? Spam, scams, phishing, malicious links, impersonation.\n? Doxxing (sharing someone's personal data without consent).\n? Illegal content or promotion of illegal activities.\n? Circumventing security or moderation systems."}
                </Section>
                <Section title={fr ? "Sanctions possibles" : "Possible actions"}>
                  {fr
                    ? "Selon la gravit? et la r?p?tition : avertissement, suppression de contenu, restriction temporaire, suspension du compte, bannissement. Les d?cisions peuvent ?tre prises par l'?quipe de mod?ration."
                    : "Depending on severity and repetition: warning, content removal, temporary restriction, account suspension, ban. Decisions may be taken by the moderation team."}
                </Section>
                <Section title={fr ? "Signalements" : "Reports"}>
                  {fr
                    ? "Tout membre peut signaler un post ou un profil depuis le menu (?). Les signalements sont examin?s par l'?quipe. Les abus de signalement peuvent eux-m?mes ?tre sanctionn?s."
                    : "Any member can report a post or profile from the (?) menu. Reports are reviewed by the team. Abuse of reporting may itself be sanctioned."}
                </Section>
                <Section title={fr ? "Contestation (appel)" : "Appeals"}>
                  {fr
                    ? "Si ton compte est suspendu ou banni, tu re?ois un message du bot @global avec le motif et un lien pour contester. Tu peux aussi d?poser un appel depuis ton profil. L'?quipe examine chaque appel."
                    : "If your account is suspended or banned, you receive a message from the @global bot with the reason and an appeal link. You can also submit an appeal from your profile. The team reviews each appeal."}
                </Section>
                <Section title={fr ? "Transparence" : "Transparency"}>
                  {fr
                    ? "Les actions de mod?ration sont journalis?es. Nous ne supprimons pas de contenu de fa?on arbitraire : chaque dossier repose sur un signalement ou une d?tection."
                    : "Moderation actions are logged. We do not remove content arbitrarily: each case is based on a report or a detection."}
                </Section>
              </Stack>
            </Card>
            <Card sx={{ p: 2 }}>
              <Typography variant="body2" color="text.secondary">
                {fr ? "Besoin d'aide ? " : "Need help? "}
                <Link to="/help">{fr ? "Centre d'assistance" : "Help Center"}</Link>
                {" ? "}
                <Link to="/terms">{fr ? "Conditions" : "Terms"}</Link>
              </Typography>
            </Card>
          </Stack>
        }
        right={<Sidebar />}
      />
    </Container>
  );
};

export default ModerationRulesView;
