import { useEffect, useMemo, useState } from "react";
import { ExternalLink, ImageOff, Pause, Play } from "lucide-react";
import type { Exercise } from "../types";
import { MOTION } from "../data/motion";
import { mediaFor } from "../data/formMedia";
import { MuscleFigure } from "./MuscleFigure";
import { GuidePanel } from "./GuidePanel";
import { exerciseGuide } from "../data/exerciseGuides";

function prefersReducedMotion() {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Form demo built from real reference photographs collected from the internet
 * (see data/formMedia.ts for the sources and licences). When the source has a
 * start and end frame they alternate like a two-frame clip; the pause button
 * and reduced-motion setting stop the loop. Beside the photo, a human muscle
 * figure highlights the muscles the move works, front or back view.
 */
export function FormDemo({ exercise, className = "" }: { exercise: Exercise; className?: string }) {
  const motion = MOTION[exercise.pattern] ?? MOTION.squat;
  const muscles = exercise.muscles?.length ? exercise.muscles : motion.muscles;
  const patternMuscles = motion.muscles;
  const media = useMemo(() => mediaFor(exercise.id), [exercise.id]);
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    setBad({});
    setFrame(0);
    setPlaying(true);
  }, [exercise.id]);

  const frames = useMemo(() => (media ? media.frames.filter((src) => !bad[src]) : []), [media, bad]);
  const looping = frames.length > 1;

  useEffect(() => {
    if (!looping || !playing || prefersReducedMotion()) return;
    const id = window.setInterval(() => setFrame((f) => (f + 1) % frames.length), 1100);
    return () => window.clearInterval(id);
  }, [looping, playing, frames.length]);

  const shown = frames.length ? frame % frames.length : 0;
  const phase = !media || !frames.length ? "" : looping ? (shown === 0 ? "Start position" : "End position") : "Reference photo";

  return (
    <div className={`form-demo ${className}`}>
      <div className="form-demo__stage">
        {media && frames.length ? (
          <div className="form-demo__photos">
            {media.frames.map((src) => {
              if (bad[src]) return null;
              const index = frames.indexOf(src);
              return (
                <img
                  key={src}
                  src={src}
                  alt={`${media.label} — ${looping ? (index === 0 ? "start position" : "end position") : "reference photo"}`}
                  className={index === shown ? "is-active" : ""}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setBad((prev) => ({ ...prev, [src]: true }))}
                />
              );
            })}
          </div>
        ) : (
          <div className="form-demo__missing" role="img" aria-label="No reference photo yet">
            <ImageOff size={22} />
            <p>No reference photo in the open library for this move yet.</p>
          </div>
        )}

        {looping && frames.length > 1 && (
          <button
            type="button"
            className="form-demo__toggle"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? "Pause the form clip" : "Play the form clip"}
          >
            {playing ? <Pause size={12} /> : <Play size={12} />}
            {playing ? "Pause" : "Play"}
          </button>
        )}
        {phase && <span className="form-demo__phase">{phase}</span>}
      </div>

      <MuscleFigure key={exercise.id} muscles={muscles} patternMuscles={patternMuscles} />

      <div className="form-demo__notes">
        <p className="form-demo__form">{exercise.keyPoint ?? motion.form}</p>
        <p className="form-demo__cue">{exercise.cue}</p>
        {media && (
          <p className="form-demo__source">
            Reference: {media.label}
            {media.label.toLowerCase() !== exercise.name.toLowerCase() && " (closest match in the open photo library)"}
            {" · "}
            <a href={media.href} target="_blank" rel="noreferrer noopener">
              {media.credit} <ExternalLink size={10} />
            </a>
          </p>
        )}
      </div>

      <GuidePanel className="form-demo__guide" guide={exerciseGuide(exercise)} />
    </div>
  );
}
