import { useEffect, useState } from "react";

/** Phones get the 320×50 banner; wider screens get the 728×90 leaderboard. */
export const SMALL_SCREEN = "(max-width: 799px)";

function readSmallScreen(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(SMALL_SCREEN).matches;
}

/** True on screens narrow enough for the 320×50 banner. */
export function useSmallScreen(): boolean {
  const [small, setSmall] = useState(readSmallScreen);
  useEffect(() => {
    const mq = window.matchMedia(SMALL_SCREEN);
    const onChange = () => setSmall(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return small;
}
