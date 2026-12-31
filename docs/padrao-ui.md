# Padrão de UI

Este documento registra os padrões de tela já aprovados. Ele vale junto com as convenções de
estilo do `CLAUDE.md`: só classes Tailwind, tokens em `tailwind.config.js` (`brand`, `success`,
`warning`, `danger`), nenhum `.css` novo e nenhuma variante `dark:`, porque o app só tem tema
claro.

## Equipe

Desenho aprovado pelo Victor em 19/11/2026: https://claude.ai/artifact/MtjAdpDW7CAi4hC72w1TW1

**Toda mudança na tela Equipe segue esta seção.** Se o desenho mudar, esta seção muda junto, no
mesmo commit.

### Permissão nova

Permissão nova entra em `DESCRICAO_DAS_PERMISSOES` (`src/lib/equipe.ts`), com `rotulo`,
`descricao`, `grupo` (`'ver'` ou `'fazer'`) e, se for arriscada, `risco: true`. Ela também ganha
um ícone em `ICONES_DAS_PERMISSOES` (`src/components/equipe/iconesDePermissoes.ts`), que é um
`Record` de todas as chaves e não compila sem ele. **Nunca entra como caixinha solta.** A linha,
o grupo, as etiquetas e os perfis Cobrador e Gerente saem dessa lista sozinhos.

A chave nova também precisa existir no tipo `Permissoes` e na regra de `membros`, mas isso é
dado, não UI: ver `docs/armadilhas.md`.

### Permissões existentes

Uma linha por item de `DESCRICAO_DAS_PERMISSOES`, na ordem da tela. Permissão nova entra primeiro
em `DESCRICAO_DAS_PERMISSOES` e depois nesta lista. O perfil Gerente liga todas.

| Chave | Rótulo | Grupo | Ícone | Risco |
| --- | --- | --- | --- | --- |
| `financeiro` | Financeiro geral | ver | `Wallet` | não |
| `caixaDoDia` | Caixa do dia | ver | `CalendarDays` | não |
| `exportar` | Exportar dados | fazer | `Download` | não |
| `cancelar` | Cancelar vendas e pagamentos | fazer | `Ban` | sim |

### Título de seção

`text-xs font-bold uppercase tracking-wider text-slate-600`. Exemplo: "Permissões", no topo do
`SeletorDePermissoes`.

### Cartão

`rounded-xl border border-slate-200 bg-white overflow-hidden`, com as linhas separadas por
`divide-y divide-slate-100`. Cada grupo ("Pode ver", "Pode fazer") tem um cartão, com um
subtítulo acima em `text-[13px] font-semibold text-slate-600`. Grupo sem permissão não aparece.

### Linha de permissão

`LinhaDePermissao`, `min-h-16 px-3.5 py-3`, da esquerda para a direita:

- ícone num quadrado `h-9 w-9 rounded-lg bg-slate-100 text-slate-700`;
- título `text-sm font-semibold` e, embaixo, a descrição `text-[13px] text-slate-500`;
- o `Interruptor`, à direita.

Tocar em qualquer parte da linha alterna. A linha é um `<label>` em volta do interruptor: o
toque no texto ou no ícone vira um clique no botão, e o toque no próprio botão não se repete.

### Tom de risco

Para permissão com `risco: true`: fundo da linha `bg-danger-soft`, título e descrição
`text-danger` e o ícone num quadrado `bg-white text-danger`. Hoje só "Cancelar vendas e
pagamentos" usa esse tom.

### "Sempre liberado"

Uma faixa fixa, sem interruptor, entre os perfis e os grupos: ícone `Lock`, título "Sempre
liberado" e o texto "Clientes, Rotas e o carnê de cada cliente". Classes:
`rounded-xl border border-brand-100 bg-brand-50`, título em `text-brand-800` e texto em
`text-brand-700`.

### Interruptor

`src/components/ui/Interruptor.tsx`: `<button type="button" role="switch" aria-checked>`, 48×28
(`h-7 w-12`), com trilho `bg-brand-600` ligado e `bg-slate-300` desligado. A bolinha é branca, de
22 px, e vai para a direita quando liga. O foco aparece com
`focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2`. As props são
`ligado`, `aoMudar`, `idDoRotulo` (vira o `aria-labelledby`) e `desabilitado`.

### Perfis

Um grupo de três botões com `aria-pressed`: Cobrador, Gerente e Personalizado, em
`grid grid-cols-3 gap-1 rounded-xl bg-slate-200 p-1`. O botão ativo fica em
`bg-white font-bold shadow-sm`. O perfil ativo vem de `perfilDe(permissoes)`: tudo desligado é
Cobrador, tudo ligado é Gerente e qualquer mistura é Personalizado. Cobrador e Gerente aplicam
`permissoesDoPerfil`. Personalizado não muda nada: é o que sobra quando se mexe num interruptor.

### Etiquetas

`EtiquetasDePermissoes`, no cartão do membro, abaixo do e-mail. Cada permissão ligada vira uma
etiqueta
`inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700`,
com o ícone da permissão em 14 px. Sem nenhuma ligada, aparece só o texto "Sem permissões
extras", em `py-1 text-xs font-semibold text-slate-500`, sem contorno nem fundo e alinhado à
esquerda do cartão. O contorno tracejado do desenho saiu a pedido do Victor, em 19/11/2026.

### Cartão da lista

Um cartão por membro, `flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5`,
de cima para baixo:

- `Avatar` de 40 px (`h-10 w-10`) com `iniciaisDe(nome)`, destacado quando ativo; ao lado, o
  nome em `text-[15px] font-semibold` (cinza, `text-slate-600`, quando desativado), o
  `StatusPill` Ativo (sucesso) ou Desativado (neutro), "Pendente" (marca) quando há gravação
  sem confirmação, e o e-mail em `text-[13px] text-slate-500 truncate`;
- `EtiquetasDePermissoes`, só para quem está ativo;
- um único botão secundário "Gerenciar", alinhado à direita, com texto `text-brand-600` e
  `aria-label` "Gerenciar {nome}", para o leitor de tela saber de quem é cada botão.

Desativar, reativar e mudar permissões ficam todos dentro do card "Gerenciar funcionário",
nunca soltos no cartão.

### Botões

- Primário: `bg-brand-600`, texto branco.
- Secundário: `border border-slate-200 bg-white`.
- Perigo: `border border-red-200 text-danger`.
- Desabilitado (envio do modal): `disabled:bg-slate-200 disabled:text-slate-600`.

### Toque

Todo alvo de toque tem no mínimo 44 px de altura (`min-h-11`). A linha de permissão tem 64 px
(`min-h-16`).

### Modal

Os modais da Equipe usam `ModalDeFormulario`: tela cheia no celular e caixa no computador,
com o rodapé fixo e o botão de salvar sempre visível, acima da barra do iPhone. Sem as props
opcionais abaixo, ele é o mesmo de todos os formulários do app: X "Fechar sem salvar" no topo e
"Cancelar" mais o botão de envio no rodapé.

| Prop | O que faz |
| --- | --- |
| `envioDesabilitado` | Desabilita só o botão de envio. Cancelar e o X continuam fechando. |
| `rodape` | Conteúdo no rodapé fixo, acima dos botões (aviso de internet, "Alterações não salvas."). |
| `acoes` | Substitui "Cancelar" e o botão de envio. Botões aqui são `type="button"`. |
| `rotuloDeFechar` | O `aria-label` do X. O padrão é "Fechar sem salvar". |
| `cabecalho` | Conteúdo abaixo do título, ainda na faixa branca do topo. |

O miolo fica dentro de um `<form>`: todo botão que não envia é `type="button"`.

### Novo funcionário

- Seção "Acesso" (título de seção) com um cartão branco
  (`rounded-xl border border-slate-200 bg-white p-4`) com Nome, E-mail e `CampoDeSenha`. Abaixo,
  o `SeletorDePermissoes`.
- `CampoDeSenha` (`src/components/equipe/CampoDeSenha.tsx`): rótulo "Senha", botão de olho
  dentro do campo ("Mostrar a senha" e "Esconder a senha", alternando `type` entre password e
  text) e botão "Gerar" ao lado, com `RefreshCw`, que preenche com `gerarSenha()` e mostra a
  senha. A dica é "Mínimo de 6 caracteres. No fim, você vê a senha de novo para enviar a ele.".
  Continua `autoComplete="new-password"` mesmo visível, para o navegador não preencher a senha
  salva do dono, e sem maiúscula automática, correção nem verificação ortográfica.
- No `rodape`, o ícone `Wifi` com "Criar a conta precisa de internet.", em
  `text-[13px] text-slate-500`. Sem internet (`useEstaOnline`), o texto vira "Sem internet agora.
  Conecte para criar a conta." e o envio fica desabilitado com o rótulo "Sem internet".

### Conta criada

Criada a conta, o mesmo `<dialog>` troca o conteúdo: o `FormularioNovoFuncionario` devolve o
mesmo `ModalDeFormulario` na mesma posição, e o React reaproveita o diálogo aberto.

- Título "Conta criada" e o nome como subtítulo; `rotuloDeFechar="Fechar"`; `acoes` com um só
  botão secundário "Concluir", de largura inteira.
- Miolo `ContaCriada` (`src/components/equipe/ContaCriada.tsx`): `CircleCheck` num círculo
  `h-14 w-14 rounded-full bg-success-soft text-success`, o título "A conta de {primeiro nome}
  está pronta", o aviso de que a senha só aparece desta vez, um cartão com E-mail e Senha
  (cada um com botão de copiar só com ícone, de 44 px), a caixa cinza "Mensagem pronta"
  (`bg-slate-100 whitespace-pre-line`), o link primário "Enviar pelo WhatsApp" e o botão
  secundário "Copiar mensagem".
- Todos os botões são `type="button"`, porque estão dentro do `<form>`.
- Copiar usa `navigator.clipboard.writeText` e o botão mostra "Copiado" por 2 s. Se falhar, ou
  se o navegador não tiver a área de transferência, aparece "Não deu para copiar. Selecione o
  texto e copie.".

### Gerenciar funcionário

- Título "Gerenciar funcionário" e, no `cabecalho`, o `CabecalhoDoMembro`
  (`src/components/equipe/CabecalhoDoMembro.tsx`): `Avatar` de 48 px (`h-12 w-12 text-base`),
  destacado quando ativo, o nome em `text-base font-semibold`, o `StatusPill`, "Pendente" e o
  e-mail em `text-[13px] text-slate-500 truncate`. O card recebe o membro da lista, então o
  cabeçalho acompanha o servidor com o card aberto; os interruptores guardam o que foi mexido.
- O miolo é o `SeletorDePermissoes`. "Salvar alterações" fica com `envioDesabilitado` enquanto
  `mesmasPermissoes(atuais, do membro)`, e o `rodape` diz "Nenhuma alteração para salvar." ou
  "Alterações não salvas.", em `text-xs text-slate-500`.
- Membro ativo: seção "Zona de risco", com o título de seção em `text-danger` e um cartão
  `rounded-xl border border-red-200 bg-white p-3.5`: "Desativar o acesso de {primeiro nome}", o
  texto em `text-[13px] text-slate-500` e o botão de perigo "Desativar acesso", que abre a
  confirmação. Ver `docs/armadilhas.md`, src/pages/EquipePage.tsx.
- Membro desativado: no lugar da zona de risco, a seção "Acesso desativado", com o texto
  "{primeiro nome} não entra no app. Ao reativar, volta com as permissões marcadas acima." e o
  botão secundário "Reativar acesso".
- Desativar e reativar gravam e fecham o card. Se os interruptores foram mexidos, as permissões
  são gravadas antes, para a mudança não se perder sem aviso.

## Rotas

### Balão do número

Pedido do Victor em 30/11/2026: o número de ordem do card da rota se edita num balão pequeno,
ancorado no botão "+" (ou no número), e não no `ModalDeFormulario`.

- **Quando usar:** um campo só, numa edição rápida a partir de um item da lista. Formulário com
  mais de um campo, ou que precisa de rolagem, continua no `ModalDeFormulario`.
- **Componente:** `NumeroNaRota` (`src/components/rotas/NumeroNaRota.tsx`). É um `<dialog>` aberto
  com `showModal()`, com `aria-label` "Número na rota de {nome}", `backdrop:bg-slate-900/40` (a
  tela escurece como nos outros modais) e `fixed m-0 overflow-visible bg-transparent p-0`.
- **Posição:** o card passa o `getBoundingClientRect()` do botão tocado (`evento.currentTarget`),
  e o balão calcula `top` e `left` num `useLayoutEffect`, depois de abrir e se medir. Abre 4 px
  abaixo do botão, alinhado à esquerda dele. Com o meio do botão na metade de baixo da tela, abre
  4 px acima, para o teclado do celular não cobrir. Nunca fica a menos de 8 px da borda da tela.
  O `showModal()` vai no mesmo `useLayoutEffect`: fechado, o `<dialog>` não tem tamanho para medir.
- **Fechar:** tocar fora (o clique cai no próprio `<dialog>`, `evento.target ===
  evento.currentTarget`), o "x" ou Esc (`onClose`). O conteúdo fica num `<div>` interno, para o
  toque dentro do balão não fechar. Fechar nunca grava.
- **Conteúdo:** `rounded-xl bg-white p-2 shadow-lg`, com um `<form>` numa linha só (`flex
  items-center gap-1.5`), para Enter salvar:
  - campo com rótulo `sr-only` "Número de ordem", que aceita "3" ou "3.1" (a vírgula vale como
    ponto), `inputMode="decimal"`, `maxLength={8}`, `h-11 w-20 text-center text-lg font-bold
    tabular-nums`, com foco e o texto selecionado ao abrir. Decimal, e não `numeric`: no iPhone o
    teclado numérico não tem ponto nem vírgula, e o decimal em pt-BR mostra a vírgula. A largura
    `w-20` cabe "12.10";
  - Salvar: botão de envio de 44 px (`h-11 w-11`), `bg-brand-600 text-white`, ícone `Check`,
    `aria-label="Salvar"`;
  - Tirar o número, só com o cliente numerado: 44 px, `border border-red-200 text-danger`, ícone
    `Trash2`, `aria-label="Tirar o número"`;
  - Fechar: 44 px, sem borda, `text-slate-500`, ícone `X`, `aria-label="Fechar"`, `type="button"`.
- **Abaixo da linha**, só quando houver: o erro em `text-xs text-danger`, com `role="alert"` e
  ligado ao campo por `aria-describedby`, e o aviso da lista não sincronizada em
  `text-xs text-warning`. Os dois têm `max-w-[15rem]`, para o balão crescer o mínimo.

### Card cinza: ausente de dia anterior

Pedido do dono em 22/12/2026 (tarefa AU3): diferenciar, na rota de hoje, quem já foi procurado e
não estava de quem ninguém visitou.

- **Quando aparece:** `estado.ausenteEm` não nulo e situação `'pendente'`. O card fica na seção do
  dia, na ordem do número dele, sem seção própria. Marcado Ausente de novo hoje, continua cinza.
  Visitado hoje, volta ao branco esmaecido (`opacity-60`) de qualquer visitado, no mesmo lugar.
- **Classes:** `bg-slate-200` no lugar de `bg-white`, `border-slate-300` na borda (a de "arrastando"
  continua `border-brand-600`) e na divisória dos botões, e `text-slate-600` no endereço e na
  referência. O fundo da página é `bg-slate-50` e a `StatusPill` neutra é `bg-slate-100`: com esses
  tons o card não se destacaria. Em `bg-slate-200`, `text-slate-500` tem contraste 3,86, abaixo dos
  4,5 exigidos para texto pequeno; `text-slate-600` tem 6,15. Não use `opacity`: é o visual do
  visitado.
- **Etiquetas:** "Visita pendente desde…" e "Cobrança pendente desde…" saem neutras, e não em
  perigo, também depois de marcado hoje. Sem marca de hoje, mostra "Ausente em {data}", neutra.
  Marcado Ausente hoje, a amarela "Ausente" fica no lugar dela; visitado hoje, a verde "Visitado".
- **Botões:** os mesmos de qualquer pendente.
- **KPIs:** "Ausentes" conta os ausentes de hoje e os cinzas, cada cliente uma vez. "Visitas
  atrasadas" conta só os atrasados sem ausência de dia anterior. O cinza visitado hoje conta só em
  "Visitados". O atrasado sem ausência anterior, marcado Ausente hoje, conta nos dois até amanhã.

### Arraste entre blocos

Pedido do dono em 01/12/2026 (tarefas S4b e S4c): na rota de hoje, o separador "Visitas de dias
anteriores" divide a lista em dois blocos, e o arraste pode passar de um para o outro.

- **Pendente solto no bloco do dia:** fica encaixado ali só hoje, no lugar onde foi solto, e não
  muda de número. Amanhã, sem visita marcada, volta aos pendentes. O card não ganha selo novo: o
  "Visita pendente desde…" já mostra que ele é pendente.
- **Encaixado arrastado de volta aos pendentes:** perde o encaixe e volta ao lugar do número dele.
  É o jeito de desfazer um arraste errado.
- **Cliente do dia solto nos pendentes:** nada muda.
- **O separador é alvo de soltura**, só na rota de hoje (`useDroppable`, id `'fim-do-dia'`): solto
  nele, o cliente fica como último do bloco do dia. Sem ele não haveria como chegar lá: sobre o
  último cliente do dia o arrastado fica antes dele, e sobre o primeiro pendente conta como
  pendentes. Enquanto um card está sobre o separador, ele ganha `rounded-lg bg-danger-soft`, o
  fundo suave do mesmo tom do texto `text-danger`, sem mudar de tamanho.
- **Prévia do arraste:** o separador está no `SortableContext` (`useSortable` com
  `disabled: { draggable: true }`), logo antes do primeiro pendente, e se desloca junto com os
  cards. Quem não está sendo arrastado nunca troca de bloco na prévia. Vindo de cima e sobre o
  separador, a prévia mostra o card antes dele, no fim do bloco do dia, que é onde ele fica.
- **Leitor de tela:** sobre o separador, o anúncio diz "no fim dos clientes do dia" no lugar de
  "na posição X de N", porque o separador não é um card.
