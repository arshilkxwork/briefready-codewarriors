"use client";

// A saved draft could bring the same error back on reload, so this clears it.
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="page">
      <h1>Something went wrong</h1>
      <p>Your pasted text never left this tab unless you chose Check with AI. Start again and paste it once more.</p>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => {
          try { sessionStorage.clear(); } catch {}
          reset();
        }}
      >
        Start again
      </button>
    </main>
  );
}
