import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { searchStore } from "@/lib/steam";

export async function GET(request: NextRequest) {
  // Só usuários logados usam a busca, para o endpoint não virar proxy aberto.
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 100) return NextResponse.json({ items: [] });

  try {
    const items = await searchStore(q);
    return NextResponse.json({ items: items.slice(0, 10) });
  } catch {
    return NextResponse.json({ error: "Busca na Steam indisponível" }, { status: 502 });
  }
}
