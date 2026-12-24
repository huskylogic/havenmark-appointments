"use client";

import { useActionState, useState } from "react";
import { authenticate, type AuthState } from "./actions";

export default function LoginForm() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [state, action, pending] = useActionState<AuthState, FormData>(authenticate, {});

  return (
    <form action={action} className="stack">
      <h1>{mode === "signin" ? "Sign in" : "Create your account"}</h1>
      <input type="hidden" name="mode" value={mode} />
      {mode === "signup" && (
        <label>
          Business name
          <input name="firm_name" placeholder="e.g. Lakeside Travel" autoComplete="organization" />
        </label>
      )}
      <label>
        Email
        <input name="email" type="email" required autoComplete="email" />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          required
          minLength={mode === "signup" ? 8 : undefined}
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
        />
      </label>
      {state.error && <p className="err" role="alert">{state.error}</p>}
      {state.message && <p className="okmsg" role="status">{state.message}</p>}
      <button className="btn pri" disabled={pending}>
        {pending ? "One moment…" : mode === "signin" ? "Sign in" : "Create account"}
      </button>
      <p className="meta">
        {mode === "signin" ? "New here? " : "Already have an account? "}
        <button type="button" className="link" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
          {mode === "signin" ? "Create an account" : "Sign in"}
        </button>
      </p>
    </form>
  );
}
