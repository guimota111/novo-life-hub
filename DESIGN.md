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
- Áreas de estudo e blocos do Expediente usam cores próprias fixas, listadas nos
  próprios componentes.
