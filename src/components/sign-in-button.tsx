"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function SignInButton({ callbackURL = "/grupos" }: { callbackURL?: string }) {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await authClient.signIn.social({ provider: "google", callbackURL });
      }}
      className="btn-primary"
    >
      {pending ? "Abrindo o Google…" : "Entrar com Google"}
    </button>
  );
}
