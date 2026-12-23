import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { isLoggedIn } from "./authHelper";

const isTypingTarget = (el) => {
  if (!el) return false;
  const tag = el.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    el.isContentEditable === true
  );
};

// Global shortcuts: "/" focuses search, "n" starts a new post.
// Ignored while typing in a field or with a modifier held.
export const useKeyboardShortcuts = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;

      if (event.key === "/") {
        event.preventDefault();
        navigate("/search");
      } else if (event.key.toLowerCase() === "n" && isLoggedIn()) {
        event.preventDefault();
        navigate("/create");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate]);
};

// Mounted inside the router so the hook can navigate.
export const KeyboardShortcuts = () => {
  useKeyboardShortcuts();
  return null;
};

export default KeyboardShortcuts;
