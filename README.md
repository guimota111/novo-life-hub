# Tamagochi Me

Projeto inicial de tracker de hábitos usando:

- Next.js App Router
- TypeScript
- Tailwind CSS
- Firebase Auth, Firestore e Hosting
- Lucide Icons

## Estrutura

- `app/` - interface App Router e página inicial
- `components/` - Sidebar e componentes das páginas
- `lib/firebase.ts` - configuração do Firebase client
- `app/api/water/route.ts` - endpoint (token NFC) para incremento de água
- `app/api/creatine/increment/route.ts` - endpoint para incremento de creatina
- `app/api/health/import/route.ts` - importação do Health Auto Export
- `app/api/auth/register/route.ts` e `app/api/invites/route.ts` - cadastro por convite

## Design

O visual segue o design system Stepal com o mascote do Tamagochi: fundo creme,
cartões brancos arredondados, fonte Nunito e verde como cor principal. Tokens e
classes estão em `DESIGN.md`; as primitivas React em `components/ui/index.tsx`
e a moldura de página em `components/AppShell.tsx`.

## Funcionalidades

- **Dashboard**: Visão geral com cards de progresso
- **Hidratação**: Controle via NFC/iOS Shortcuts (POST /api/water?token=...)
- **Creatina**: Controle de suplementação via NFC/entrada manual (POST /api/creatine/increment)
- **Saúde**: Importação de dados do Health Auto Export
- **Conhecimento**: Leitura e estudos
- **Lazer**: Filmes, Séries e Jogos (`components/MediaPage.tsx` + `lib/media.ts`), com busca no TMDB para filmes e séries
- **Exportar preferências**: botão "Exportar .md" em Filmes, Séries, Jogos e Leitura gera um Markdown com notas, gêneros e listas (só a página atual ou as quatro) para colar em uma IA e pedir indicações (`lib/preferencesMarkdown.ts`)

## Rivalidade

Em `/rivalidade` qualquer usuário cria uma competição (métrica + período, até
92 dias e 12 pessoas) e chama amigos com o link `/rivalidade?entrar=CODIGO`.
Os dados ficam em `rivalries/{id}`, só acessíveis pelo servidor
(`app/api/rivalries`). Para o ranking, o servidor lê os `daily_logs` de cada
participante e devolve só o valor da métrica da competição, dia a dia.
"Metas batidas" usa as metas de cada um (1 ponto por meta diária batida).

## Amigos (lazer e hábitos)

Em `/amigos` (grupo Lazer) cada um vê o que os outros usuários estão
assistindo, lendo e jogando, com as notas: "Agora" (em andamento ou terminado
há pouco), "Indicações" (nota 7 ou mais e que você ainda não tem, com botão
para pôr na sua lista) e "Por pessoa" (lista do amigo e o que vocês dois
avaliaram). Só aparece quem escolheu "Mostrar meu lazer"
(`users/{uid}/settings/sharing.lazer`; sem escolha vale `SHARING_DEFAULT` em
`lib/social.ts`). Os dados saem pela rota `/api/social/lazer` (Admin SDK),
só com título, autor, gêneros, capa, situação, nota e data; as anotações
escritas nunca saem da conta. As regras do Firestore não mudam.

A aba **Hábitos** de `/amigos` compara passos, água, leitura, estudo, meditação,
academia e metas batidas em 7 dias ou 4 semanas: ranking com a variação sobre o
período anterior e um duelo dia a dia com um amigo. A escolha é separada do
lazer: só entra quem tocou em "Mostrar meus hábitos"
(`users/{uid}/settings/sharing.habitos`; padrão `HABITS_SHARING_DEFAULT = false`).
A rota `/api/social/habitos` devolve só os números de cada dia; "metas batidas"
é calculado no servidor com as metas de cada um, que não saem da conta.
Em "Por pessoa" o lazer mostra também o "gosto em comum" (100% menos 10 pontos
por ponto de diferença média nas notas).

## Metas anuais

Em `/metas-anuais` a pessoa escolhe, para cada hábito, a porcentagem do ano em
que quer bater a meta diária. Fica em `users/{uid}/settings/annual_goals_{ano}`.
Na academia a conta é sobre os treinos planejados (meta semanal), para descanso
não virar falha. O mascote comenta o ritmo e a projeção na página e na aba Hoje
(`lib/annualGoals.ts`): a projeção é a média entre o ritmo do ano e o dos últimos
28 dias, e só aparece depois de 14 dias. Em dezembro já dá para definir o ano
seguinte.

## Contas e convites

O app é multiusuário, mas só para convidados: cada pessoa gera até 5 códigos em
**Perfil** e o amigo cria a conta em `/login?convite=CODIGO`. O cadastro passa
por `/api/auth/register`, que valida o convite com o Admin SDK. Para ninguém
burlar isso pelo SDK do Firebase, deixe desligado no console:
Authentication > Settings > User actions > **Enable create (sign-up)**.

Cada usuário só lê os próprios dados (`users/{uid}`); os outros só veem o
apelido em `public_profiles/{uid}`. As regras ficam em `firestore.rules` e são
publicadas com `firebase deploy --only firestore:rules` (o workflow de deploy
publica só o App Hosting).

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
