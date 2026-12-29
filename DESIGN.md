# Design — Stepal + mascote do Tamagochi

Visual amigável e macio: fundo creme com um degradê suave (pêssego à esquerda,
menta à direita), cartões brancos com cantos de 20px e sombra leve, tipografia
arredondada (Nunito) e verde como cor principal. O mascote do Tamagochi (a gota
com broto, em `public/mascot/`) aparece na marca, no cabeçalho de cada página e
nos estados da tela.

A página de **Creatina** é a referência do modelo: botão redondo "Tomei hoje",
semana em quadradinhos, cartão de sequência e o ano inteiro em quadradinhos
verdes/bege.

## Onde fica cada coisa

| Arquivo | Papel |
| --- | --- |
| `app/globals.css` | Tokens (variáveis CSS) e classes de componente |
| `tailwind.config.ts` | Liga os tokens às classes do Tailwind |
| `components/ui/index.tsx` | Primitivas React: Panel, Seg, Track, StatTile, Modal… |
| `components/AppShell.tsx` | Moldura da página: barra lateral + cabeçalho com mascote |
| `components/Sidebar.tsx` | Navegação desktop, barra inferior e gaveta no celular |

## Tokens

| Token | Valor | Uso |
| --- | --- | --- |
| `--bg` | `#faf6ef` | Fundo creme da página |
| `--ink` / `-2` / `-3` | `#2b2520` / `#6f655b` / `#a69b8c` | Texto principal, secundário, rótulos |
| `--paper` | `#ffffff` | Cartões |
| `--paper-2` / `-3` | `#f6f0e6` / `#efe7da` | Bege de apoio, trilhos, quadradinho vazio |
| `--line` / `--line-soft` | `#ece3d5` / `#f3ede3` | Bordas e divisórias |
| `--c-done` | `#2fbf6c` | Verde: feito, cor principal |
| `--c-part` | `#f5a83b` | Mel: em andamento |
| `--c-low` | `#ef6b5b` | Coral: atrasado / alerta |
| `--c-hi` | `#ffd25e` | Sol: destaque |

Cada semântica tem uma versão `-soft` (fundo de etiqueta e botão claro) e um tom
de texto mais escuro (`--t-done` etc.) para ter contraste no branco.

### Nomes herdados

As páginas foram escritas com nomes de token da versão anterior. Eles continuam
valendo e agora significam:

| Classe | Resultado |
| --- | --- |
| `text-ink` | Texto escuro |
| `bg-ink` | Verde principal sólido (seleção, ícone conquistado) |
| `border-ink`, `border-2`, `border-3` | Linha bege de 1px; caixas com borda ganham canto de 14px |
| `bg-paper` / `bg-paper-2` | Cartão branco / bege de apoio |
| `shadow-hard*` | Sombras suaves |
| `font-mono` | Nunito (não há mais fonte mono) |
| `hatch`, `hatch-dense`, `dots` | Texturas bege suaves para vazio / bloqueado |

## Classes de componente

| Classe | Uso |
| --- | --- |
| `panel` | Cartão branco principal |
| `inset` | Caixa bege dentro de um cartão (tiles de estatística) |
| `label`, `label-muted` | Rótulo pequeno em caixa alta, como "HOJE · 6 DE DEZEMBRO" |
| `num` | Número grande em peso black |
| `score` | Pílula verde clara de destaque |
| `tag`, `tag-done/part/low/hi/solid` | Etiquetas em pílula |
| `btn`, `btn-solid/done/low/hi/ghost`, `btn-sm`, `btn-icon` | Botões em pílula |
| `input`, `field-label` | Campos de formulário |
| `seg` (+ `.active`) | Abas: trilho bege, aba ativa em cartão branco |
| `track`, `bar-done/part/low/hi/ink` | Barra de progresso |
| `cell`, `lv0`…`lv4`, `lv-future` | Quadradinhos do heatmap: bege = faltou, verdes = feito |
| `today-ring` | Anel verde de "hoje" |
| `scrim`, `dialog` | Fundo e caixa de modal |

## Regras

- Escreva nomes de classe por extenso. O Tailwind só gera classes que aparecem
  literalmente no código, então use mapas como `BUTTON_CLASS` em vez de
  `` `btn-${variant}` ``.
- Cores em variável CSS não aceitam o modificador de opacidade (`bg-paper/70`).
  Use um token `-soft` ou um valor fixo.
- Página nova: componha com `AppShell` e `Panel`. Se ela tiver um mascote próprio,
  registre em `PAGE_MASCOT` dentro de `components/AppShell.tsx`.
- Áreas de estudo usam cores próprias fixas, listadas nos próprios componentes.

## Telas largas

O conteúdo ocupa toda a largura da tela (`AppShell` não tem largura máxima). Para
os cartões não ficarem só esticados, eles se dividem em mais colunas: `2xl`
(1536 px), `3xl` (1800 px) e `4xl` (2300 px), estes dois definidos em
`tailwind.config.ts`. Página nova com cartões empilhados: agrupe-os numa grade
`2xl:grid-cols-2`. Heatmap do ano usa `heat-fluid` + `heat-grid`
(`app/globals.css`), que aumentam o quadradinho até preencher a linha.

## Dashboard em grade bento (aba Hoje)

A aba **Hoje** de `app/page.tsx` é montada por `components/dashboard/TodayBento.tsx`
numa grade bento: cartões menores, cada um com um desenho próprio e ações
diretas. As cores continuam as do Stepal; o redesign mexeu só na forma.

| Cartão | O que mostra | Dado |
| --- | --- | --- |
| Progresso de hoje | Anel do % do dia, hábitos completos, mascote | `daily_logs` |
| Água | Copo que enche com onda, marcadores de 500 ml, − / + 250 ml e +500/+750/+1L | `daily_logs.water_ml` |
| Top 3 do dia | Três prioridades com check redondo | `day_notes.top3` |
| Metas do ano | Mascote comentando ritmo e projeção, uma fala por vez | `settings/annual_goals_{ano}` + `daily_logs` |
| Hábitos | Os 7 hábitos: check redondo, barra fina, 7 pontinhos, sequência, comparação com ontem. Academia e creatina marcam no próprio check | `daily_logs` |
| Passos / Leitura | Número grande + barrinhas dos últimos 7 dias com linha da meta | `daily_logs` |
| Foco | Anéis de estudo e meditação (cartão largo) | `daily_logs` |
| Sequências | Seis maiores sequências com barra até o próximo marco (3, 7, 14, 21, 30…) | calculado |
| Equilíbrio da semana | Radar da média de cada hábito nos últimos 7 dias | calculado |
| Semana do corpo | Academia e creatina de segunda a domingo, treinos vs meta semanal | `daily_logs` |
| Constância | Heatmap de 22 semanas, cor pelo % do dia | `daily_logs` |
| Uma linha por dia | Uma frase do dia e as dos dias anteriores | `day_notes.line` |
| Esvaziar a cabeça | Uma ideia por linha, vira pílula que se risca | `settings/brain_dump` |

### Dados novos

- `users/{uid}/day_notes/{AAAA-MM-DD}`: `top3`, `line`. Fica
  fora de `daily_logs` de propósito: amigos, rivalidade e aparelhos leem
  `daily_logs`, e anotações pessoais não devem passar por lá.
- `users/{uid}/settings/brain_dump`: `{ text }`, uma ideia por linha.
- As regras do Firestore não mudaram: `users/{uid}/**` já é só do dono.
- Leitura e escrita ficam em `lib/dayNotes.ts`.

### Classes novas (em `app/globals.css`)

| Classe | Uso |
| --- | --- |
| `bento` | Grade: 1 coluna no celular, 2 no tablet, 4 no desktop, 6 a partir de 1800 px e 8 a partir de 2300 px |
| `bento-card` | Cartão da grade (entra com `card-in`) |
| `card-head`, `card-chip`, `card-meta` | Cabeçalho: chip verde com ícone, rótulo, meta à direita |
| `big-num` | Número grande que encolhe com a tela (`clamp`) |
| `check-circle` (+ `.is-done`) | Check redondo; feito = verde cheio com `check-pop` |
| `dot`, `dot-done`, `dot-part`, `dot-today` | Pontinhos dos últimos dias |
| `btn-round`, `btn-round-solid` | Botões redondos de − / + |
| `line-input` | Campo sem moldura (Top 3) |
| `ring-track`, `ring-done/part/low` | Anéis de progresso (o traço anima) |
| `glass-fill`, `wave`, `drop-fall`, `radar-shape` | Animações do copo e do radar |

### Regras do dashboard

- Texto informativo pequeno usa `text-ink-2`. `--ink-3` tem contraste 2,7:1 no
  branco e só serve para enfeite (borda do check vazio, marca de hoje).
- Toda animação nova fica sob `prefers-reduced-motion` em `globals.css`.
- Cartão novo entra em `TodayBento` como componente próprio; dado novo vai para
  `day_notes` (por dia) ou `settings` (geral), nunca para `daily_logs`.
- Spans da grade: `sm:col-span-2` para cartão largo, `lg:row-span-2` só para a
  lista de hábitos. Confira o celular (390 px) antes de aumentar um cartão.
