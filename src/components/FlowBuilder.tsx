import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Flower2, Play, Plus, Trash2 } from "lucide-react";
import type { CustomFlow } from "../types";
import { EXERCISE_MAP } from "../data/exercises";
import {
  FLOW_RESTS,
  FLOW_REST,
  MAX_FLOW_POSES,
  YOGA_POSES,
  flowMinutes,
  moveFlowPose,
  sanitizeFlowPoses,
} from "../data/flows";
import { Chip, Modal } from "./ui";
import { SafetyDialog, type SafetyRequest } from "./SafetyDialog";
import { useConfirm } from "../lib/confirm";
import { uid } from "../lib/calc";

/**
 * Custom flow builder for yoga: name it, add poses in order, pick the rest
 * between them and save. It is the yoga counterpart of "Custom session +
 * split", kept deliberately single-step — no split, no days, no weekdays;
 * the saved flow lands straight in the Yoga flows list.
 */
export function FlowBuilder({
  editing,
  onClose,
  onCreate,
  onUpdate,
  onStart,
}: {
  /** The saved flow being changed, or null when building a new one. */
  editing: CustomFlow | null;
  onClose: () => void;
  onCreate: (flow: CustomFlow) => void;
  onUpdate: (flow: CustomFlow) => void;
  onStart: (flow: CustomFlow) => void;
}) {
  const confirm = useConfirm();
  const [name, setName] = useState(editing?.name ?? "");
  const [rest, setRest] = useState(editing?.rest ?? FLOW_REST);
  const [poses, setPoses] = useState<string[]>(() => (editing ? sanitizeFlowPoses(editing.exercises) : []));
  // Adding a pose asks for the safety warning first; the picked id waits here until it is confirmed.
  const [safety, setSafety] = useState<SafetyRequest | null>(null);

  const remaining = YOGA_POSES.filter((p) => !poses.includes(p.id));
  // A restored flow may carry a rest that is not one of the usual choices; keep it selectable.
  const rests = Array.from(new Set<number>([...FLOW_RESTS, rest])).sort((a, b) => a - b);

  const addPose = (id: string) => {
    if (!id || poses.includes(id) || poses.length >= MAX_FLOW_POSES) return;
    const poseName = EXERCISE_MAP[id]?.name ?? id;
    setSafety({
      title: `Before you add ${poseName}`,
      subtitle: "It joins this flow's pose list — you can still remove it or change the order before saving.",
      moves: [id],
      confirmLabel: "Add pose",
    });
  };

  const confirmAddPose = () => {
    const id = safety?.moves[0];
    setSafety(null);
    if (!id) return;
    setPoses((list) => (list.includes(id) || list.length >= MAX_FLOW_POSES ? list : sanitizeFlowPoses([...list, id])));
  };

  const move = (index: number, dir: -1 | 1) => setPoses((list) => moveFlowPose(list, index, dir));

  const removePose = async (id: string) => {
    const poseName = EXERCISE_MAP[id]?.name ?? "this pose";
    const ok = await confirm({
      title: `Remove ${poseName}?`,
      body: "It will be taken out of this flow. The other poses keep their order.",
      detail: "You can add it back before saving.",
      confirmLabel: "Remove pose",
      destructive: true,
    });
    if (!ok) return;
    setPoses((list) => list.filter((p) => p !== id));
  };

  const problem =
    name.trim().length < 2 ? "Give your flow a name." : poses.length === 0 ? "Add at least one pose." : null;

  const save = (andStart: boolean) => {
    if (problem) return;
    const flow: CustomFlow = {
      id: editing?.id ?? uid("flow"),
      name: name.trim().replace(/\s+/g, " ").slice(0, 40),
      rest: Math.min(60, Math.max(5, Math.round(rest))),
      minutes: flowMinutes(poses.length),
      exercises: poses,
      createdAt: editing?.createdAt ?? Date.now(),
    };
    if (editing) onUpdate(flow);
    else onCreate(flow);
    onClose();
    if (andStart) onStart(flow);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? "Edit custom flow" : "Custom flow"}
      description="Name your flow, add yoga poses in the order you want to do them, and pick the rest between them. No split and no weekdays — it saves straight to Yoga flows."
      wide
    >
      <div className="plan-flow flow-builder">
        <p className="plan-step__count">
          <Flower2 size={14} aria-hidden="true" /> Your flow
          <span>
            {poses.length} {poses.length === 1 ? "pose" : "poses"} · about {flowMinutes(poses.length)} min
          </span>
        </p>

        <label className="field">
          <span>Flow name</span>
          <input
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Morning stretch"
          />
        </label>

        {editing && (
          <p className="plan-week-edit__note">
            Editing your saved “{editing.name}”. Saving replaces its poses and their order.
          </p>
        )}

        <p className="plan-step__label">Rest between poses</p>
        <div className="filter-row filter-row--tight" role="group" aria-label="Rest between poses">
          {rests.map((s) => (
            <Chip key={s} active={rest === s} onClick={() => setRest(s)}>
              {s}s
            </Chip>
          ))}
        </div>

        <p className="plan-step__label plan-step__label--days">Poses, in order</p>
        <div className="plan-day flow-pose-day">
          {poses.length === 0 ? (
            <p className="plan-day__empty">No poses yet — add your first one below.</p>
          ) : (
            <ol className="flow-pose-list" aria-label="Poses in this flow">
              {poses.map((id, i) => {
                const pose = EXERCISE_MAP[id];
                const poseName = pose?.name ?? id;
                return (
                  <li key={id}>
                    <span className="flow-pose-list__num">{String(i + 1).padStart(2, "0")}</span>
                    <div className="plan-ex-list__name">
                      <strong>{poseName}</strong>
                      <small>{pose?.equipment}</small>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Move ${poseName} up`}
                      title="Move up"
                      onClick={() => move(i, -1)}
                      disabled={i === 0}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Move ${poseName} down`}
                      title="Move down"
                      onClick={() => move(i, 1)}
                      disabled={i === poses.length - 1}
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Remove ${poseName}`}
                      title="Remove pose"
                      onClick={() => void removePose(id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                );
              })}
            </ol>
          )}

          <label className="plan-day__add">
            <Plus size={14} />
            <select
              value=""
              aria-label="Add a pose to this flow"
              disabled={remaining.length === 0 || poses.length >= MAX_FLOW_POSES}
              onChange={(e) => {
                addPose(e.target.value);
                e.target.value = "";
              }}
            >
              <option value="">
                {remaining.length === 0 || poses.length >= MAX_FLOW_POSES ? "No more poses to add" : "Add a pose…"}
              </option>
              {remaining.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="plan-modal__foot">
          <p className="form-actions__hint">
            <Flower2 size={14} aria-hidden="true" />{" "}
            {problem ??
              `Saves to Yoga flows — ${poses.length} ${poses.length === 1 ? "pose" : "poses"}, about ${flowMinutes(poses.length)} min.`}
          </p>
          <div className="plan-modal__buttons">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => save(true)} disabled={Boolean(problem)}>
              <Play size={15} /> Save &amp; start
            </button>
            <button type="button" className="btn btn--primary" onClick={() => save(false)} disabled={Boolean(problem)}>
              <Check size={16} /> {editing ? "Save changes" : "Save flow"}
            </button>
          </div>
        </div>
      </div>
      <SafetyDialog request={safety} onCancel={() => setSafety(null)} onConfirm={confirmAddPose} />
    </Modal>
  );
}
