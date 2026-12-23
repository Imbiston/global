import { createContext } from "react";

// "light" | "dark" | "system" preference shared across the app.
export const ColorModeContext = createContext({
  preference: "system",
  mode: "light",
  setPreference: () => {},
});
