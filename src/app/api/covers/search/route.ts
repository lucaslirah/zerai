import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { searchCovers } from "@/lib/covers";

export async function GET(request: NextRequest) {
  // Só usuários logados usam a busca, para o endpoint não virar proxy aberto.
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 120) return NextResponse.json({ items: [] });

  try {
    return NextResponse.json({ items: await searchCovers(q) });
  } catch {
    return NextResponse.json({ error: "Busca de capas indisponível" }, { status: 502 });
  }
}
