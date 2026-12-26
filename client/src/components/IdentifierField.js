import { Box, InputAdornment, TextField } from "@mui/material";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { isPseudoAvailable } from "../api/users";
import {
  cleanIdentifierInput,
  isValidIdentifier,
  sanitizeIdentifierTyping,
} from "../helpers/identifier";
import { useI18n } from "../helpers/i18n";

// Identifier input with a permanent, non-deletable "@" prefix.
// Checks availability live and turns red (outline, label and typed text)
// with a short shake when the identifier is already taken.
const IdentifierField = ({
  name,
  value,
  onChange,
  currentUid,
  disabled,
  size,
  autoFocus,
  label,
  helperText,
  errorText,
  shakeSignal,
  onUnavailableChange,
  onCheckingChange,
  sx,
}) => {
  const { t } = useI18n();
  const wrapRef = useRef(null);
  const onUnavailableRef = useRef(onUnavailableChange);
  onUnavailableRef.current = onUnavailableChange;
  const onCheckingRef = useRef(onCheckingChange);
  onCheckingRef.current = onCheckingChange;
  const [taken, setTaken] = useState(false);

  const triggerShake = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    el.classList.remove("identifier-shake");
    // Force reflow so the animation replays on consecutive failures.
    void el.offsetWidth;
    el.classList.add("identifier-shake");
  }, []);

  useEffect(() => {
    const clean = cleanIdentifierInput(value);
    if (!isValidIdentifier(clean)) {
      setTaken(false);
      onUnavailableRef.current?.(false);
      onCheckingRef.current?.(false);
      return undefined;
    }

    let cancelled = false;
    onCheckingRef.current?.(true);
    const timer = setTimeout(async () => {
      const available = await isPseudoAvailable(clean, currentUid).catch(
        () => true
      );
      if (cancelled) return;
      const isTaken = !available;
      setTaken(isTaken);
      onUnavailableRef.current?.(isTaken);
      onCheckingRef.current?.(false);
      if (isTaken) triggerShake();
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      onCheckingRef.current?.(false);
    };
  }, [value, currentUid, triggerShake]);

  useEffect(() => {
    if (shakeSignal) triggerShake();
  }, [shakeSignal, triggerShake]);

  const showTaken = taken || Boolean(errorText);
  const message = showTaken
    ? errorText || t("setup.usernameUnavailable")
    : helperText;

  return (
    <Box ref={wrapRef} sx={{ width: "100%" }}>
      <TextField
        fullWidth
        name={name}
        size={size}
        autoFocus={autoFocus}
        disabled={disabled}
        label={label || t("setup.username")}
        value={value}
        onChange={(e) => onChange(sanitizeIdentifierTyping(e.target.value))}
        onBlur={() => onChange(cleanIdentifierInput(value))}
        error={showTaken}
        helperText={message}
        inputProps={{ maxLength: 30, inputMode: "text", autoCapitalize: "none" }}
        InputProps={{
          startAdornment: (
            <InputAdornment
              position="start"
              aria-hidden
              sx={{
                color: showTaken ? "error.main" : "text.secondary",
                fontWeight: 700,
                fontSize: size === "small" ? 15 : 18,
                userSelect: "none",
                pointerEvents: "none",
                mr: 0.25,
              }}
            >
              @
            </InputAdornment>
          ),
        }}
        sx={{
          "& .MuiOutlinedInput-root": { borderRadius: "16px" },
          "& .MuiInputBase-input": {
            color: showTaken ? "error.main" : undefined,
          },
          ...sx,
        }}
      />
    </Box>
  );
};

export default IdentifierField;
