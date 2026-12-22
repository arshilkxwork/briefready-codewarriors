import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page">
      <header className="masthead">
        <p className="wordmark">
          Brief<span>Ready</span>
        </p>
      </header>
      <section className="step" style={{ maxWidth: "36rem" }}>
        <h1>Page not found</h1>
        <p style={{ marginTop: "0.6rem", color: "var(--ink-soft)" }}>
          That link doesn&apos;t match a page on BriefReady.
        </p>
        <div className="row-actions">
          <Link
            href="/"
            className="btn btn-primary"
            style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}
          >
            Back to home
          </Link>
        </div>
      </section>
    </main>
  );
}
