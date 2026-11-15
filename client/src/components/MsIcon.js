import React, { useEffect, useRef, useState } from "react";

// Google Material Symbols (outlined). `fill` toggles the FILL axis for
// stateful icons like thumb_up.
// When the icon's appearance changes (name/fill/color), it plays a
// small pop animation so state switches feel smooth.
const MsIcon = ({
  name,
  size = 24,
  fill = false,
  color,
  style = {},
  ...rest
}) => {
  const signature = `${name}|${fill}|${color}`;
  const prevSignature = useRef(signature);
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    if (prevSignature.current !== signature) {
      prevSignature.current = signature;
      setAnimating(true);
      const timer = setTimeout(() => setAnimating(false), 320);
      return () => clearTimeout(timer);
    }
  }, [signature]);

  return (
    <span
      className={
        "material-symbols-outlined" + (animating ? " ms-icon-anim" : "")
      }
      aria-hidden="true"
      style={{
        fontSize: size,
        color,
        lineHeight: 1,
        display: "inline-flex",
        transition: "color 0.2s ease",
        fontVariationSettings: `'FILL' ${fill ? 1 : 0}`,
        ...style,
      }}
      {...rest}
    >
      {name}
    </span>
  );
};

export default MsIcon;
