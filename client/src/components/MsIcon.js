import React, { useEffect, useRef, useState } from "react";
import {
  House,
  MagnifyingGlass,
  PaperPlaneTilt,
  Users,
  SealCheck,
  DotsThree,
  X,
  CheckCircle,
  User,
  Plus,
  ThumbsUp,
  Heart,
  Checks,
  Check,
  ChatCircle,
  Eye,
  Repeat,
  SignOut,
  Bell,
  BookmarkSimple,
  GearSix,
  Question,
} from "@phosphor-icons/react";

// Phosphor icons (MIT): one icon per name, rendered in the outline
// ("regular") weight by default and in the solid ("fill") weight when
// `fill` is true. That keeps both states the exact same drawing.
const ICONS = {
  home: House,
  search: MagnifyingGlass,
  send: PaperPlaneTilt,
  group: Users,
  verified: SealCheck,
  more_vert: DotsThree,
  close: X,
  check_circle: CheckCircle,
  person: User,
  add: Plus,
  thumb_up: Heart,
  done_all: Checks,
  done: Check,
  comment: ChatCircle,
  visibility: Eye,
  repeat: Repeat,
  share: PaperPlaneTilt,
  logout: SignOut,
  notifications: Bell,
  bookmark: BookmarkSimple,
  settings: GearSix,
};

// When the icon's appearance changes (name/fill/color), play a small pop
// animation so state switches feel smooth.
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

  const Icon = ICONS[name] || Question;

  return (
    <Icon
      aria-hidden="true"
      size={size}
      weight={fill ? "fill" : "regular"}
      color={color}
      className={animating ? "ms-icon-anim" : undefined}
      style={{
        display: "inline-flex",
        lineHeight: 1,
        transition: "color 0.2s ease",
        ...style,
      }}
      {...rest}
    />
  );
};

export default MsIcon;
