# Tamagochi Me

Projeto inicial de tracker de hábitos usando:

- Next.js App Router
- TypeScript
- Tailwind CSS
- Firebase Auth, Firestore e Hosting
- Lucide Icons

## Estrutura

- `app/` - interface App Router e página inicial
- `components/` - Sidebar, upload de Health JSON
- `lib/firebase.ts` - configuração do Firebase client
- `app/api/water/increment/route.ts` - endpoint para incremento de água
- `app/api/creatine/increment/route.ts` - endpoint para incremento de creatina
- `app/api/health/upload/route.ts` - endpoint para envio de Health JSON

## Design

O visual segue o modelo "Painel e-ink" (papel, tinta, hachuras, mono em caixa
alta), com dois modos trocáveis na barra lateral: Cor e P&B. Tokens, classes e
a tabela de conversão estão em `DESIGN.md`; as primitivas React em
`components/ui/index.tsx` e a moldura de página em `components/AppShell.tsx`.

## Funcionalidades

- **Dashboard**: Visão geral com cards de progresso
- **Hidratação**: Controle via NFC/iOS Shortcuts (POST /api/water/increment)
- **Creatina**: Controle de suplementação via NFC/entrada manual (POST /api/creatine/increment)
- **Saúde**: Importação de dados do Health Auto Export
- **Conhecimento**: Leitura e estudos
- **Lazer**: Filmes, Séries e Jogos (`components/MediaPage.tsx` + `lib/media.ts`), com busca no TMDB para filmes e séries
- **Exportar preferências**: botão "Exportar .md" em Filmes, Séries, Jogos e Leitura gera um Markdown com notas, gêneros e listas (só a página atual ou as quatro) para colar em uma IA e pedir indicações (`lib/preferencesMarkdown.ts`)

## Configuração

Copie variáveis do Firebase para `.env.local`:

```
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
```

## Rodando localmente

```bash
npm install
npm run dev
```
