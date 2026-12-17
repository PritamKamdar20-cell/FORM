import { Mail } from "lucide-react";
import type { ContactKind } from "../data/about";

/**
 * Small outline glyphs for the contact channels. Instagram and YouTube are
 * drawn here because Lucide no longer ships brand icons; they use the same
 * 1.8px stroke as the Lucide set so they sit consistently beside it.
 */
export function BrandGlyph({ kind, size = 20 }: { kind: ContactKind; size?: number }) {
  if (kind === "instagram") {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <rect x="3.3" y="3.3" width="17.4" height="17.4" rx="5.2" />
        <circle cx="12" cy="12" r="4.1" />
        <circle cx="17" cy="7" r="1.05" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (kind === "youtube") {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
        <rect x="2.8" y="5.6" width="18.4" height="12.8" rx="4.2" />
        <path d="M10.3 9.2v5.6l4.8-2.8-4.8-2.8Z" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return <Mail size={size} aria-hidden="true" />;
}
