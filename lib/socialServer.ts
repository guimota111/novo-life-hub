import { adminDb } from '@/lib/firebase-admin';
import { GAMES_CONFIG, MOVIES_CONFIG, SERIES_CONFIG, type MediaConfig, type MediaStatus } from '@/lib/media';
import { SHARING_DEFAULT, titleKey, type SocialFeed, type SocialItem, type SocialPerson } from '@/lib/social';

// Monta o lazer dos amigos só com os campos que podem sair do dono: título,
// autor, gêneros, capa, situação, nota e data. Anotações (notes) ficam de fora.

const KEEP: Record<MediaStatus, number> = { active: 30, done: 60, queued: 30, dropped: 10 };

function trim(items: SocialItem[]): SocialItem[] {
  const sorted = [...items].sort((a, b) => b.date.localeCompare(a.date));
  const used: Record<MediaStatus, number> = { active: 0, done: 0, queued: 0, dropped: 0 };
  return sorted.filter(i => used[i.status]++ < KEEP[i.status]);
}

function fromMedia(cfg: MediaConfig, id: string, d: Record<string, unknown>): SocialItem | null {
  const m = cfg.fromDoc(id, d);
  if (!m.name.trim()) return null;
  let progress: string | undefined;
  if (cfg.kind === 'series' && m.status === 'active') {
    progress = [m.seasonsWatched ? `T${m.seasonsWatched}` : '', m.metric ? `${m.metric} ep` : ''].filter(Boolean).join(' · ') || undefined;
  }
  if (cfg.kind === 'games' && m.platform) progress = m.platform;
  return {
    kind: cfg.kind,
    key: titleKey(cfg.kind, m.name),
    name: m.name,
    creator: m.creator,
    genres: m.genres,
    coverUrl: m.coverUrl,
    status: m.status,
    rating: m.rating,
    date: m.doneDate || m.startDate || m.addedDate || '',
    progress,
  };
}

function fromBook(d: Record<string, unknown>): SocialItem | null {
  const name = typeof d.name === 'string' ? d.name : '';
  if (!name.trim()) return null;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  return {
    kind: 'books',
    key: titleKey('books', name),
    name,
    creator: str(d.author),
    genres: Array.isArray(d.genres) ? d.genres.filter((g): g is string => typeof g === 'string') : [],
    coverUrl: str(d.coverUrl) || undefined,
    status: d.status === 'finished' ? 'done' : 'active',
    rating: typeof d.rating === 'number' && Number.isFinite(d.rating) ? d.rating : undefined,
    date: str(d.finishDate) || str(d.startDate),
  };
}

async function loadItems(uid: string): Promise<SocialItem[]> {
  const user = adminDb.collection('users').doc(uid);
  const media = [MOVIES_CONFIG, SERIES_CONFIG, GAMES_CONFIG];
  const [books, ...mediaSnaps] = await Promise.all([
    user.collection('books').get(),
    ...media.map(cfg => user.collection(cfg.collection).get()),
  ]);
  const items: SocialItem[] = [];
  books.forEach(s => { const it = fromBook(s.data()); if (it) items.push(it); });
  mediaSnaps.forEach((snap, i) => snap.forEach(s => {
    const it = fromMedia(media[i], s.id, s.data());
    if (it) items.push(it);
  }));
  return items;
}

async function isSharing(uid: string): Promise<boolean> {
  const snap = await adminDb.collection('users').doc(uid).collection('settings').doc('sharing').get();
  const v = snap.data()?.lazer;
  return typeof v === 'boolean' ? v : SHARING_DEFAULT;
}

export async function buildSocialFeed(viewer: string): Promise<SocialFeed> {
  const profiles = await adminDb.collection('public_profiles').get();
  const others = profiles.docs.filter(d => d.id !== viewer);

  const [myItems, mySharing, people] = await Promise.all([
    loadItems(viewer),
    isSharing(viewer),
    Promise.all(others.map(async (p): Promise<SocialPerson | null> => {
      if (!(await isSharing(p.id))) return null;
      const items = trim(await loadItems(p.id));
      if (!items.length) return null;
      const name = p.data().displayName;
      return { uid: p.id, displayName: typeof name === 'string' && name ? name : 'Sem apelido', items };
    })),
  ]);

  return {
    me: { sharing: mySharing, items: myItems },
    people: people.filter((p): p is SocialPerson => p !== null)
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR')),
  };
}
