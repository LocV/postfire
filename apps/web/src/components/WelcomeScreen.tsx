import React from "react";

interface WelcomeScreenProps {
  onStart: () => void;
  onRestore: () => void;
  onExploreSample: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  onStart,
  onRestore,
  onExploreSample,
}) => {
  return (
    <section className="card welcome" data-testid="welcome-screen">
      <div className="badge badge-ok" style={{ marginBottom: 14 }}>
        Stored locally &amp; encrypted on this device — never uploaded
      </div>
      <h1>Plan Roth conversions and what your heirs keep</h1>
      <p className="takeaway-line" style={{ maxWidth: 560, margin: "0 auto 10px", fontWeight: 600 }}>See how Roth conversions could change the taxes you and your heirs pay, and what your heirs keep.</p>
      <p className="card-sub" style={{ maxWidth: 560, margin: "0 auto 14px" }}>
        See the conversion amount for each year, Medicare income surcharges and tax cliffs, multi-property
        hold-vs-sell timing, and state relocation comparisons — calculated 100% in your browser.
      </p>
      <div className="welcome-actions">
        <button
          type="button"
          className="btn btn-primary"
          data-testid="welcome-start"
          onClick={onStart}
        >
          Start my plan
        </button>
        <button
          type="button"
          className="btn"
          data-testid="welcome-restore"
          onClick={onRestore}
        >
          Restore from .fire-backup
        </button>
      </div>
      <div style={{ marginTop: 14 }}>
        <button
          type="button"
          className="btn-link"
          data-testid="welcome-sample"
          onClick={onExploreSample}
        >
          Try with sample household →
        </button>
      </div>
    </section>
  );
};
