import { Box, Stack } from "@mui/material";
import React, { useLayoutEffect, useRef, useState } from "react";
import CertificationPromo from "./CertificationPromo";
import FindUsers from "./FindUsers";
import Footer from "./Footer";
import SidebarSearch from "./SidebarSearch";
import TopHashtags from "./TopHashtags";

// Right column: search on top, then trends (hashtags + words), then suggested people.
// The search bar stays pinned while the cards below scroll with the page,
// and the cards lock in place once their bottom edge is visible.
const Sidebar = () => {
  const cardsRef = useRef(null);
  const [cardsTop, setCardsTop] = useState(0);
  // Search box height (8px pad + 48px pill) + the 8px gap to the first card.
  const SEARCH_OFFSET = 64;

  // Scroll with the page until the bottom of the menu is on screen, then
  // stop (stick). A menu shorter than the viewport simply sticks right
  // under the search bar, like before.
  useLayoutEffect(() => {
    const el = cardsRef.current;
    if (!el) return undefined;
    const update = () => {
      const height = el.offsetHeight;
      const viewport = window.innerHeight;
      setCardsTop(Math.min(SEARCH_OFFSET, viewport - height));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <Stack spacing={1} sx={{ height: "100%" }}>
      <SidebarSearch />
      <Box
        ref={cardsRef}
        sx={{
          position: "sticky",
          top: `${cardsTop}px`,
        }}
      >
        <Stack spacing={1}>
          <CertificationPromo />
          <TopHashtags />
          <FindUsers />
          <Footer />
        </Stack>
      </Box>
    </Stack>
  );
};

export default Sidebar;
