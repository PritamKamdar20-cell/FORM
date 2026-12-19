import { ListChecks, ListOrdered, TriangleAlert } from "lucide-react";
import type { MoveGuide } from "../types";

/**
 * Instructions, warning and rules for one exercise, yoga pose or game.
 * Shown in the form modal, the live set logger and the activity log modal.
 */
export function GuidePanel({ guide, compact = false, className = "" }: { guide: MoveGuide; compact?: boolean; className?: string }) {
  return (
    <div className={`guide${compact ? " guide--compact" : ""}${className ? ` ${className}` : ""}`}>
      <section className="guide__card guide__card--how" aria-label="Instructions">
        <h4>
          <ListOrdered size={14} aria-hidden="true" /> Instructions
        </h4>
        <ol>
          {guide.instructions.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </section>
      <section className="guide__card guide__card--warn" aria-label="Warning">
        <h4>
          <TriangleAlert size={14} aria-hidden="true" /> Warning
        </h4>
        <ul>
          {guide.warnings.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      </section>
      <section className="guide__card guide__card--rules" aria-label="Rules">
        <h4>
          <ListChecks size={14} aria-hidden="true" /> Rules
        </h4>
        <ul>
          {guide.rules.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
