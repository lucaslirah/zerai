import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { SignInButton } from "@/components/sign-in-button";

export default function Home() {
  return (
    <div className="mx-auto max-w-xl space-y-6 py-12 text-center">
      <h1 className="text-4xl font-bold">
        Zera<span className="text-emerald-400">í</span>
      </h1>
      <p className="text-lg text-slate-300">
        A fila de jogos do seu grupo: o que cada um quer zerar, o que vocês vão jogar juntos e
        quando é a próxima jogatina.
      </p>
      <Suspense fallback={null}>
        <SignInOrRedirect />
      </Suspense>
    </div>
  );
}

async function SignInOrRedirect() {
  const user = await getCurrentUser();
  if (user) redirect("/grupos");
  return <SignInButton />;
}
