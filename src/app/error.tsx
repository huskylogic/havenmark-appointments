"use client";

/** Mostly seen when an update was published while a page was open. A reload fixes that. */
export default function ErrorPage() {
  return (
    <div className="auth">
      <div className="card pad auth-card">
        <h1>Please reload this page</h1>
        <p>It may have been updated while you had it open. If you just saved something, check that it went through.</p>
        <div><button className="btn pri" onClick={() => window.location.reload()}>Reload</button></div>
      </div>
    </div>
  );
}
