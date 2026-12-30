import React from "react";

interface SampleBannerProps {
  hasSavedPlan?: boolean;
  onBackToSavedPlan?: () => void;
  onStartOwnPlan: () => void;
  onKeepExploring: () => void;
}

export const SampleBanner: React.FC<SampleBannerProps> = ({
  hasSavedPlan = false,
  onBackToSavedPlan,
  onStartOwnPlan,
  onKeepExploring,
}) => {
  return (
    <div className="sample-banner alert alert-ok" role="status" data-testid="sample-banner">
      <div className="sample-banner-text">
        <span aria-hidden="true">ⓘ</span>{" "}
        <strong>You&apos;re viewing a sample household.</strong> These numbers aren&apos;t yours.
      </div>
      <div className="sample-banner-actions no-print">
        {hasSavedPlan && onBackToSavedPlan && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            data-testid="sample-back-to-saved"
            onClick={onBackToSavedPlan}
          >
            Back to my saved plan
          </button>
        )}
        <button
          type="button"
          className={hasSavedPlan ? "btn btn-sm" : "btn btn-primary btn-sm"}
          data-testid="sample-start-own"
          onClick={onStartOwnPlan}
        >
          Start my own plan
        </button>
        <button type="button" className="btn btn-sm" onClick={onKeepExploring}>
          Keep exploring
        </button>
      </div>
    </div>
  );
};
