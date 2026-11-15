import { Card, Container, Stack, Typography } from "@mui/material";
import React from "react";
import Navbar from "../Navbar";
import Footer from "../Footer";

const sections = {
  privacy: {
    title: "Privacy Policy",
    body: [
      "Colibri collects only the data needed to run the service: your email address and password (stored by Firebase Authentication — your email is never displayed publicly), your username, bio, avatar URL, interests, posts, comments, likes, follows and private messages.",
      "To personalize your feed and profile suggestions, Colibri records first-party signals such as the posts you view, like and comment on, the time you spend on posts, your follows and your declared interests. This data stays inside Colibri's Firebase database and is never sold or shared with advertisers.",
      "Your messages are stored in Firebase Realtime Database and are only accessible to the two participants of each conversation. When end-to-end encryption is enabled, message contents are encrypted on your device before being stored.",
      "Images you upload are stored on Firebase Storage. GIFs are served by GIPHY: when a GIF is displayed, your browser contacts GIPHY servers, which may see your IP address under GIPHY's own privacy policy.",
      "We do not sell your personal data. We do not use third-party advertising trackers or analytics cookies.",
      "Under GDPR and similar regulations, you have the right to access, correct or delete your personal data. You can delete your account at any time from your profile settings (Edit profile > Delete account), which removes your profile, posts, comments, likes and follows. You can also contact the site administrator for any other request.",
      "Data is hosted on Google Firebase infrastructure. See https://firebase.google.com/support/privacy for details on how Google processes data.",
    ],
  },
  terms: {
    title: "Terms of Service",
    body: [
      "By using Colibri you agree to these terms. You must provide accurate information when creating an account and keep your credentials confidential.",
      "You are responsible for the content you post, including text, images and GIFs. Do not post illegal content, harassment, spam, hate speech, non-consensual intimate images, or content that violates someone else's rights or copyright.",
      "You may not scrape, automate or abuse the service, attempt to access other users' data, or interfere with the security of the platform.",
      "We may remove content or suspend accounts that break these rules.",
      "The service is provided as-is, without warranty. We are not liable for loss of data or service interruptions.",
    ],
  },
  cookies: {
    title: "Cookie Policy",
    body: [
      "Colibri uses browser local storage to keep you logged in and to remember your cookie consent choice. This is essential storage, not tracking.",
      "We do not use advertising cookies or third-party trackers. Firebase Authentication may set its own technical cookies to manage your session.",
      "You can clear local storage at any time via your browser settings, which will log you out and reset this notice.",
    ],
  },
};

const LegalView = ({ page }) => {
  const content = sections[page] || sections.privacy;

  return (
    <Container component="main">
      <Navbar />
      <Card sx={{ my: 3 }}>
        <Stack spacing={2}>
          <Typography variant="h4">{content.title}</Typography>
          {content.body.map((paragraph, i) => (
            <Typography key={i} color="text.secondary">
              {paragraph}
            </Typography>
          ))}
          <Typography variant="caption" color="text.secondary">
            Last updated: November 2026
          </Typography>
        </Stack>
      </Card>
      <Footer />
    </Container>
  );
};

export default LegalView;
