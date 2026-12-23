import React, { useEffect, useRef, useState } from "react";

const easeOutCubic = (p) => 1 - Math.pow(1 - p, 3);
const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Animates a number from its previous value to the new one (up or down).
// Used for likes, views, comments, reposts…
const CountUp = ({ value, duration = 600, format = (n) => String(n) }) => {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);
  const rafRef = useRef(0);

  useEffect(() => {
    const from = currentRef.current;
    const to = target;
    if (from === to) return undefined;
    if (prefersReducedMotion()) {
      currentRef.current = to;
      setDisplay(to);
      return undefined;
    }

    const start = performance.now();
    cancelAnimationFrame(rafRef.current);
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const current = Math.round(from + (to - from) * easeOutCubic(progress));
      currentRef.current = current;
      setDisplay(current);
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        currentRef.current = to;
        setDisplay(to);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, duration]);

  return <>{format(display)}</>;
};

export default CountUp;
