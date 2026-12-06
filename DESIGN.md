# Design do Tamagochi Me — "Painel e-ink"

O site segue o modelo feito no Claude Design para o painel e-ink do Tamagochi
(TRMNL 7,5" P&B e reTerminal E1002 colorido). Papel branco, tinta preta,
bordas retas e grossas, hachuras no lugar de meios-tons, rótulos em mono
caixa alta e quatro cores semânticas. **Nada é arredondado, nada tem sombra
difusa, nada tem gradiente ou blur.**

## Tokens (app/globals.css + tailwind.config.ts)

| Token Tailwind | Uso |
|---|---|
| `bg-paper` / `text-paper` | fundo (branco) |
| `bg-paper-2` | fundo de caixa interna (`#f4f4f0`) |
| `text-ink`, `border-ink` | tinta principal (preto) |
| `text-ink-2` | texto secundário (`#4a4a4a`) |
| `text-ink-3` | texto terciário / placeholder (`#8a8a8a`) |
| `border-rule-soft` | divisória suave (`#d8d8d2`) |
| `done` (verde) | meta batida, concluído, positivo |
| `part` (azul) | em andamento, parcial, informativo |
| `low` (vermelho) | atrasado, alerta, apagar, negativo |
| `hi` (amarelo) + `text-on-hi` | destaque / score |

Há dois modos, trocados na barra lateral: **Cor** (padrão) e **P&B**
(`<html class="bw">`), em que done/part/low/hi viram preto e as barras e
células usam hachura. Por isso **nunca** use `bg-blue-500`, `text-emerald-400`
etc.: use só os tokens acima. A cor identifica estado, não categoria —
Água, Passos, Leitura… não têm mais cada um sua cor; o ícone já identifica.

Fontes: `font-sans` = Space Grotesk (texto, títulos em `font-bold`),
`font-mono` = IBM Plex Mono (rótulos, números, datas). Carregadas no
`app/layout.tsx` via Google Fonts.

## Classes de componente (globals.css, @layer components)

| Classe | O que é |
|---|---|
| `panel` | caixa principal: `border-2 border-ink bg-paper p-4 sm:p-5` |
| `panel-soft` | caixa com borda fina suave (para blocos secundários) |
| `inset` | caixa interna: `border border-ink bg-paper-2 p-3` |
| `label` / `label-muted` | rótulo mono 11px caixa alta, tracking `0.12em` |
| `panel-title` | título de seção: `label` + flex justify-between + mb-3 |
| `num` | número em mono semibold tabular |
| `score` | bloco de score: fundo hi (amarelo) texto preto; P&B = preto/branco |
| `tag`, `tag-solid`, `tag-done`, `tag-part`, `tag-low`, `tag-hi` | etiqueta com borda 2px, mono 10px caixa alta |
| `btn`, `btn-solid`, `btn-hi`, `btn-done`, `btn-low`, `btn-ghost` | botões; mod. `btn-sm`, `btn-icon` |
| `input`, `field-label` | campos de formulário (borda 2px, foco = sombra dura 2px) |
| `seg` + `<button class="active">` | controle segmentado / abas |
| `track` + `bar bar-done|bar-part|bar-low|bar-ink|bar-hi` | barra de progresso com trilho de borda 2px (`track-lg` = mais alta) |
| `cell lv0…lv4`, `lv-future` | célula de heatmap em 5 níveis (0 vazio → 4 cheio) |
| `hatch`, `hatch-dense`, `dots` | hachuras utilitárias |
| `today-ring` | marca de "hoje" (outline 2px) |
| `scrim` | fundo pontilhado dos modais |
| `dialog` | caixa de modal: borda 2px + `shadow-hard-lg` |
| `rule` / `rule-soft` | divisória horizontal (2px tinta / 1px suave) |
| `shadow-hard`, `shadow-hard-sm`, `shadow-hard-lg` | sombra dura deslocada (único tipo de sombra permitido) |

## Primitivas React (`components/ui/index.tsx`)

`Panel`, `PanelTitle`, `Inset`, `Label`, `Num`, `Score`, `Tag`, `Button`,
`Field`, `inputCls`, `Seg`, `Track`, `barState(pct)`, `level(pct)`,
`LEVEL_CLASS`, `StatTile`, `Empty`, `Modal`, `IconBox`, `cx`.

`CalendarHeatmap` (components/CalendarHeatmap.tsx) agora espera `colorClass`
no formato `lv1…lv4` e exporta `HeatmapLegend`.

## Moldura de página (`components/AppShell.tsx`)

Toda página autenticada usa:

```tsx
<AppShell title="Filmes" subtitle="Assistidos, watchlist e estatísticas." icon={Film} right={<Score>68%</Score>}>
  …conteúdo (space-y-4)…
</AppShell>
```

O AppShell já inclui a `Sidebar` e o cabeçalho com a régua de 3px (como o
modelo). Remova de cada página o `<main className="min-h-screen bg-[#08101a]">`,
o `<Sidebar />` e o `<header>` antigos.

## Tabela de conversão (classes antigas → novas)

| Antes (tema escuro) | Agora |
|---|---|
| `rounded-[2rem] border border-white/10 bg-white/5 p-5 shadow-glow backdrop-blur-xl` | `panel` |
| `rounded-2xl border border-white/5 bg-slate-900/40 p-4` (card interno) | `inset` |
| `text-xs font-medium uppercase tracking-widest text-slate-500` | `label-muted` (ou `panel-title` se for título da seção) |
| `text-white`, `text-slate-100/200/300` | `text-ink` |
| `text-slate-400/500` | `text-ink-2` |
| `text-slate-600` | `text-ink-3` |
| `bg-[#08101a]`, `bg-[#0d1b2a]`, `bg-slate-800/900` | `bg-paper` ou `bg-paper-2` |
| `border-white/5`, `border-white/10` | `border-ink` (2px em caixas) ou `border-rule-soft` (divisórias finas) |
| `divide-white/5` | `divide-rule-soft` |
| `rounded-*` | remover (tudo reto) |
| `shadow-glow`, `shadow-xl`, `backdrop-blur-*`, `bg-gradient-*` | remover (usar `shadow-hard-*` só em modais/tooltips) |
| botão de ação principal (`border-X-500/30 bg-X-500/10 text-X-300`) | `btn` (ou `btn-solid` para a ação primária, `btn-low` para apagar) |
| botão de abas `bg-tamagochi-500 text-slate-950` / `text-slate-400` | `seg` com `active` (ou `<Seg />`) |
| `inputCls` local | `'input'` (ou importe `inputCls` de `@/components/ui`) |
| `Modal`/`Field` locais | `Modal`/`Field` de `@/components/ui` (apague os locais) |
| cores por hábito (`bg-blue-500`, `text-emerald-400`, `text-violet-300`…) | `bar-done/part/low` conforme o estado; texto `text-ink`; ícones `text-ink` |
| `text-red-400` (erro/apagar) | `text-low` / `btn-low` |
| `text-emerald-400` (positivo) | `text-done` |
| `text-orange-300` (streak/fogo) | `text-hi` no modo cor fica fraco sobre branco: use `text-ink` com ícone `Flame` |
| `ring-1 ring-white/30 ring-offset-[#08101a]` (hoje) | `today-ring` |
| heatmap `bg-violet-500/30…` por intensidade | `lv1…lv4` |
| `text-[9px] text-slate-500` (eixos de gráfico) | `font-mono text-[9px] font-semibold text-ink-2` |
| `animate-spin rounded-full border-4 …` | `animate-spin border-4 border-ink border-t-transparent` |

Gráficos de barra: barras retas (`rounded-t-sm` → nada), preenchimento
`bar-done` quando bate a meta, `bar-part` quando parcial, `bar-low` quando
baixo, `lv-future`/`bg-paper-2 border border-rule-soft` para dias futuros ou
zero; linha de meta tracejada em `border-ink`.

Tooltips: `dialog px-2 py-1 shadow-hard-sm` com texto mono.

Listas de itens (livros, filmes, sessões): linhas separadas por `rule-soft`
(`divide-y divide-rule-soft`), capa/avatar quadrados com `border border-ink`.

## Regras

1. Mantenha **toda a lógica, dados e features**: só a aparência muda.
2. Não deixe nenhuma classe de cor do Tailwind padrão (`slate`, `blue`,
   `violet`, `emerald`, `rose`, `amber`…). Grep antes de terminar:
   `grep -nE "(slate|blue|violet|emerald|rose|amber|cyan|teal|purple|sky|orange|yellow|indigo|lime|red|green)-[0-9]" arquivo`.
3. Nada de `rounded-*`, `backdrop-blur`, `shadow-glow`, `bg-gradient-*`,
   `bg-white/…`, `border-white/…`, `bg-black/…`.
4. Mobile primeiro: as páginas são usadas no celular (390px) com a barra
   inferior; confira que nada estoura na largura.
5. Preview visual: suba `bash /tmp/claude-0/s/069356963061/scratchpad/mock/preview.sh`
   (uma vez, em background; porta 3100, Firebase simulado com dados de
   exemplo) e tire screenshots com
   `node /tmp/claude-0/s/069356963061/scratchpad/mock/shot.mjs <nome> </rota> [both|desktop|mobile] [color|bw]`.
