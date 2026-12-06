import { NextRequest, NextResponse } from 'next/server';
import { searchTv, getTvDetails } from '@/lib/tmdb';

// GET /api/series/search?q=<nome>  → lista de sugestões de séries do TMDB
// GET /api/series/search?id=<id>   → detalhes (criador, gêneros, temporadas, capa)
export async function GET(request: NextRequest) {
  const q  = request.nextUrl.searchParams.get('q')?.trim();
  const id = Number(request.nextUrl.searchParams.get('id'));

  try {
    if (id) return NextResponse.json(await getTvDetails(id));
    if (q && q.length >= 2) return NextResponse.json({ results: await searchTv(q) });
    return NextResponse.json({ error: 'Envie q (mín. 2 letras) ou id' }, { status: 400 });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'Falha ao consultar o TMDB' }, { status: 502 });
  }
}
