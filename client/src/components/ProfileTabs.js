import { Tab, Tabs } from "@mui/material";
import React from "react";
import { useI18n } from "../helpers/i18n";

const ProfileTabs = (props) => {
  const { t } = useI18n();
  const handleChange = (e, newValue) => {
    props.setTab(newValue);
  };

  return (
    <Tabs
      value={props.tab}
      onChange={handleChange}
      variant="scrollable"
      scrollButtons={false}
      aria-label={t("nav.profile")}
      sx={{
        minHeight: 46,
        borderBottom: "1px solid",
        borderColor: "divider",
        // No horizontal scrollbar on small screens.
        "& .MuiTabs-scroller": {
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
        },
        "& .MuiTabs-indicator": {
          height: 3,
          borderRadius: "3px 3px 0 0",
        },
        "& .MuiTab-root": {
          textTransform: "none",
          fontWeight: 700,
          fontSize: 14.5,
          minHeight: 46,
          minWidth: 80,
          color: "text.secondary",
          transition: "color 0.2s ease",
        },
        "& .Mui-selected": { color: "primary.main" },
      }}
    >
      <Tab label={t("profile.tab.posts")} value="posts" />
      <Tab label={t("profile.tab.liked")} value="liked" />
      <Tab label={t("profile.tab.comments")} value="comments" />
      <Tab label={t("profile.tab.media")} value="media" />
    </Tabs>
  );
};

export default ProfileTabs;
