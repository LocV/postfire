import React from "react";

export interface EffectCueProps {
  context: "intake" | "refine";
}

export const EffectCue: React.FC<EffectCueProps> = ({ context }) => (
  <div className="effect-cue">
    <span aria-hidden="true">ⓘ</span>{" "}
    {context === "intake"
      ? "Adding this changes your plan. You can edit it later in Refine Plan."
      : "Changes here update your plan right away."}
  </div>
);
