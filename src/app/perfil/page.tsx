import { Suspense } from "react";
import { requireUser } from "@/lib/session";
import { linkSteamProfile } from "@/app/actions/groups";
import { steamProfileUrl } from "@/lib/steam";
import { SimpleActionForm } from "@/components/simple-action-form";
import { ThemePicker } from "@/components/theme-picker";
import { Avatar, Loading } from "@/components/ui";

export default function ProfilePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  const user = await requireUser();
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Avatar name={user.name} image={user.image} size={48} />
        <h1 className="text-2xl font-bold">{user.name}</h1>
      </div>

      <section className="card space-y-3">
        <h2 className="font-semibold">Perfil Steam</h2>
        {user.steamId ? (
          <p className="text-sm">
            Vinculado:{" "}
            <a href={steamProfileUrl(user.steamId)} target="_blank" rel="noopener noreferrer" className="link">
              {user.steamId}
            </a>
          </p>
        ) : (
          <p className="text-sm text-amber-400">Nenhum perfil vinculado.</p>
        )}
        <SimpleActionForm
          action={linkSteamProfile}
          name="steam"
          placeholder="https://steamcommunity.com/id/seu-perfil"
          submitLabel={user.steamId ? "Trocar" : "Vincular"}
          maxLength={200}
        />
        <p className="text-xs text-slate-500">
          O cálculo de progresso (fase 3) vai ler suas conquistas. Para isso, em Steam → Editar perfil →
          Privacidade, deixe &quot;Detalhes dos jogos&quot; como Público.
        </p>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Aparência</h2>
        <ThemePicker />
      </section>
    </div>
  );
}
