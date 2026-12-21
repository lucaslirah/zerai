import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-4 py-12 text-center">
      <h1 className="text-2xl font-bold">Página não encontrada</h1>
      <p className="text-slate-400">Ela não existe ou você não tem acesso a ela.</p>
      <Link href="/grupos" className="link">
        Voltar para seus grupos
      </Link>
    </div>
  );
}
