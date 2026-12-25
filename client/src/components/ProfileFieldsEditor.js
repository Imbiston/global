import { Autocomplete, Stack, TextField } from "@mui/material";
import React from "react";
import { COUNTRIES } from "../helpers/countries";
import { isLoggedIn } from "../helpers/authHelper";
import { useI18n } from "../helpers/i18n";
import IdentifierField from "./IdentifierField";

// Text fields of the profile editor. Images (avatar/banner) and the banner
// color are handled directly by ProfileEditDialog through the banner menu.
const ProfileFieldsEditor = ({ values, onChange }) => {
  const { t } = useI18n();
  const handle = (field) => (e) => onChange(field, e.target.value);
  const user = isLoggedIn();

  return (
    <Stack spacing={1.5} sx={{ width: "100%" }}>
      <IdentifierField
        fullWidth
        name="username"
        label={t("profileFields.username")}
        value={values.username}
        onChange={(value) => onChange("username", value)}
        currentUid={user && user.userId}
      />

      <TextField
        fullWidth
        name="biography"
        label={t("profileFields.bio")}
        value={values.biography}
        onChange={handle("biography")}
        multiline
        minRows={2}
        maxRows={4}
        helperText={t("profileFields.bioHelp", {
          count: (values.biography || "").length,
        })}
        inputProps={{ maxLength: 250 }}
      />

      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        sx={{ width: "100%" }}
      >
        <TextField
          fullWidth
          name="city"
          label={t("profileFields.city")}
          value={values.city}
          onChange={handle("city")}
          inputProps={{ maxLength: 80 }}
        />

        <Autocomplete
          fullWidth
          autoHighlight
          options={COUNTRIES}
          value={values.country || null}
          onChange={(e, value) => onChange("country", value || "")}
          renderInput={(params) => (
            <TextField
              {...params}
              label={t("profileFields.country")}
              name="country"
            />
          )}
          noOptionsText={t("profileFields.noCountry")}
        />
      </Stack>

      <TextField
        fullWidth
        name="website"
        label={t("profileFields.website")}
        type="url"
        value={values.website}
        onChange={handle("website")}
        placeholder="https://example.com"
        helperText={t("profileFields.websiteHelp")}
        inputProps={{ maxLength: 200 }}
      />
    </Stack>
  );
};

export default ProfileFieldsEditor;
