# Armadilhas do Crediário

Este documento reúne os comentários explicativos que antes viviam no código-fonte do Crediário. Eles foram extraídos do código e movidos para cá — o código ficou mais enxuto, mas o raciocínio por trás de várias decisões não pode se perder.

> **Este arquivo é versionado de propósito.** Ele nasceu fora do repositório, como
> `Warnings-N-Cautions.md`, e foi trazido para cá em 28/08/2026 porque o `CLAUDE.md`
> manda lê-lo antes de tocar em três arquivos, e porque novas invariantes serão
> *escritas* nele — documento que precisa ser editado junto com o código tem que
> viver no mesmo commit que o código. Diferente do documento de progresso, aqui não
> há nada pessoal: só invariante técnica por arquivo.

**Leia isto antes de alterar `vite.config.ts`, `src/lib/firebase.ts`, `pwa-assets.config.ts` e `firestore.rules`.** Vários dos comentários abaixo, especialmente os destacados como `> **AVISO**`, registram armadilhas já pagas — bugs que não aparecem no build e que só se manifestam em produção, offline, ou em plataformas específicas (Android, iOS).

Os comentários estão agrupados por arquivo e por invariantes, na ordem indicada no índice.
As referências antigas por linha apontam para o código antes da remoção dos comentários;
para localizar o trecho atual, prefira o arquivo e o nome da função indicados.

## Índice

- [firestore.rules](#firestorerules)
- [firestore.rules — sales, installments e payments](#firestorerules--sales-installments-e-payments)
- [firestore.rules — membros](#firestorerules--membros)
- [tests/regras/ambiente.ts — `veredito`](#testsregrasambientets--veredito)
- [tests/regras/ambiente.ts](#testsregrasambientets)
- [tests/regras/clients.test.ts](#testsregrasclientstestts)
- [src/components/clientes/ListaDeClientes.tsx e PainelDoCliente.tsx](#srccomponentsclienteslistadeclientestsx-e-paineldoclientetsx)
- [src/pages/ClientesPage.tsx](#srcpagesclientespagetsx)
- [src/pages/FinanceiroPage.tsx](#srcpagesfinanceiropagetsx)
- [src/pages/RotasPage.tsx e src/components/rotas/](#srcpagesrotaspagetsx-e-srccomponentsrotas)
- [src/pages/EquipePage.tsx](#srcpagesequipepagetsx)
- [src/components/clientes/FormularioCliente.tsx](#srccomponentsclientesformularioclientetsx)
- [src/data/useCarne.ts](#srcdatausecarnets)
- [src/data/ClientesProvider.tsx](#srcdataclientesprovidertsx)
- [src/lib/acesso.ts e src/data/AcessoProvider.tsx](#srclibacessots-e-srcdataacessoprovidertsx)
- [src/data/criarContaDeFuncionario.ts](#srcdatacriarcontadefuncionariots)
- [src/data/useEquipe.ts](#srcdatauseequipets)
- [src/lib/equipe.ts](#srclibequipets)
- [src/lib/exportacao.ts](#srclibexportacaots)
- [src/data/useCarneDaEmpresa.ts](#srcdatausecarnedaempresats)
- [src/lib/rotas.ts](#srclibrotasts)
- [src/lib/parcelas.ts](#srclibparcelasts)
- [src/lib/financeiro.ts](#srclibfinanceirots)
- [src/lib/cliente.ts](#srclibclientets)
- [src/lib/sync.ts](#srclibsyncts)
- [src/lib/data.ts](#srclibdatats)
- [src/lib/cpf.ts](#srclibcpfts)
- [src/lib/dispositivo.ts](#srclibdispositivots)
- [src/lib/dispositivo.ts — nota antiga](#srclibdispositivots--nota-antiga)
- [Apontamentos do SonarQube recusados de propósito](#apontamentos-do-sonarqube-recusados-de-propósito)
- [scripts/firebase-com-jdk.mjs](#scriptsfirebase-com-jdkmjs)
- [pwa-assets.config.ts](#pwa-assetsconfigts)
- [src/App.tsx](#srcapptsx)
- [src/auth/AuthProvider.tsx](#srcauthauthprovidertsx)
- [src/auth/RequireAuth.tsx](#srcauthrequireauthtsx)
- [src/auth/auth-context.ts](#srcauthauth-contextts)
- [src/components/BrandMark.tsx](#srccomponentsbrandmarktsx)
- [src/components/SetupError.tsx](#srccomponentssetuperrortsx)
- [src/components/layout/SignOutButton.tsx](#srccomponentslayoutsignoutbuttontsx)
- [src/components/layout/TopBar.tsx](#srccomponentslayouttopbartsx)
- [src/components/layout/SyncBadge.tsx](#srccomponentslayoutsyncbadgetsx)
- [src/components/layout/navItems.ts](#srccomponentslayoutnavitemsts)
- [src/components/pwa/PwaPrompt.tsx](#srccomponentspwapwaprompttsx)
- [src/index.css](#srcindexcss)
- [src/lib/firebase.ts](#srclibfirebasets)
- [src/main.tsx](#srcmaintsx)
- [src/vite-env.d.ts](#srcvite-envdts)
- [vite.config.ts](#viteconfigts)
- [Invariantes acrescentadas na varredura de defeitos (08/08/2026)](#invariantes-acrescentadas-na-varredura-de-defeitos-08082026)
- [src/lib/firebase.ts](#srclibfirebasets-1)
- [src/auth/AuthProvider.tsx](#srcauthauthprovidertsx-1)
- [src/App.tsx](#srcapptsx-1)
- [Rejeições de Promise não tratadas](#rejeições-de-promise-não-tratadas)
- [Dados reais nas páginas](#dados-reais-nas-páginas)
- [Invariantes sem dono — o que as Security Rules não expressam (28/08/2026)](#invariantes-sem-dono--o-que-as-security-rules-não-expressam-28082026)
- [1. Unicidade de `numero` — 🟢 com dono desde 21/09/2026](#1-unicidade-de-numero---com-dono-desde-21092026)
- [2. `nomeBusca` ser de fato `normalizar(nome)` — 🟡 dono frágil](#2-nomebusca-ser-de-fato-normalizarnome---dono-frágil)
- [3. `criadoEm` significa "quando sincronizou", não "quando cadastrei" — 🟢 resolvida em 03/09/2026](#3-criadoem-significa-quando-sincronizou-não-quando-cadastrei---resolvida-em-03092026)
- [4. `atualizadoPor` ser mesmo o dispositivo que escreveu — 🟢 aceito](#4-atualizadopor-ser-mesmo-o-dispositivo-que-escreveu---aceito)
- [5. Coerência entre documentos — geração testada e lote no app](#5-coerência-entre-documentos--geração-testada-e-lote-no-app)
- [6. O Admin SDK ignora as regras por completo — 🟢 sem objeto hoje](#6-o-admin-sdk-ignora-as-regras-por-completo---sem-objeto-hoje)
- [7. Dígito verificador de CPF — 🟢 com dono desde 21/09/2026](#7-dígito-verificador-de-cpf---com-dono-desde-21092026)
- [8. O que É exprimível e ainda não foi feito](#8-o-que-é-exprimível-e-ainda-não-foi-feito)
- [9. O curinga `{documento=**}` anulava tudo isto](#9-o-curinga-documento-anulava-tudo-isto)
- [Bloqueador de anúncios × canal do Firestore](#bloqueador-de-anúncios--canal-do-firestore)
- [src/lib/venda.ts — a regra recusa, mas offline ninguém fica sabendo](#srclibvendats--a-regra-recusa-mas-offline-ninguém-fica-sabendo)
- [src/data/useCarne.ts — a venda e as parcelas vão num lote só](#srcdatausecarnets--a-venda-e-as-parcelas-vão-num-lote-só)
- [src/components/layout/useTelaLarga.ts — CSS não resolve, e o custo é leitura](#srccomponentslayoutusetelalargats--css-não-resolve-e-o-custo-é-leitura)
- [.env.development e .env.treino](#envdevelopment-e-envtreino)
- [src/lib/ambiente.ts e src/components/FaixaDeTreino.tsx](#srclibambientets-e-srccomponentsfaixadetreinotsx)
- [vercel.json e a Vercel](#verceljson-e-a-vercel)
- [src/test/ e os testes com jsdom](#srctest-e-os-testes-com-jsdom)

---

## firestore.rules

> **AVISO**
> **POSTURA: negar por padrão.** Uma coleção só se torna gravável depois que a regra dela existe neste arquivo. Não há curinga `{documento=**}` de propósito — ele existia até 28/08/2026 e tornava inerte qualquer regra por-coleção, porque no Firestore basta UMA regra casada permitir para o acesso ser concedido. Ver o item 9 mais abaixo.

Este projeto não tem Cloud Functions e não vai ter (plano Spark), nem service account: não existe credencial administrativa que ignore estas regras. Elas são a validação completa dos dados, não a primeira de várias camadas.

**ACESSO, HOJE:** três caminhos abrem porta, e nenhum deles é claim. `ehDono()` é a conta do dono (`zQKH3lJ6mtYu5uE32PeHcUGZEEs1`, conta própria dele desde 17/10/2026) e abre todas as lojas. `ehTesteNoTreino(businessId)` é a conta de testes do Victor (`B3HGx0RggpXWzy400742432aLw72`, que até 17/10/2026 era o literal de `ehDono()`) e abre só `loja-treino`. As duas são UID literal. Desde 19/11/2026, `membroAtivo(businessId)` abre a loja para a conta cujo uid tem documento em `businesses/{businessId}/membros/{uid}` com `ativo: true`: é o caminho do funcionário, e custa 1 leitura por requisição dele (ver a seção [firestore.rules — membros](#firestorerules--membros)). `pertenceAEmpresa()` depende do custom claim `businessId`, e custom claim só o Admin SDK grava — que este projeto não tem. Ele continua escrito e testado (o emulador forja o claim à vontade), mas não tem como existir em produção.

A ordem em `podeAcessar()` é de propósito: `ehDono() || ehTesteNoTreino() || pertenceAEmpresa() || membroAtivo()`. O `||` das regras para no primeiro verdadeiro, então o `get()` de `membroAtivo()` só roda quando nenhum dos outros abriu. O dono e a conta de testes não pagam leitura extra. Pôr `membroAtivo()` na frente cobraria 1 leitura a mais em cada requisição do dono.

> **AVISO**
> **A conta de testes fica presa à `loja-treino` de propósito.** Ela existe para suporte e
> teste, e é na `loja-treino` que os dois acontecem: `npm run dev`, `preview:treino`, todo
> Preview da Vercel e a branch `treino` gravam lá. A `loja-principal` é do dono, e os
> clientes dela não vão existir em outro lugar além do Firestore e da exportação. Se a conta
> de testes abrisse a `loja-principal`, bastaria um build com `VITE_BUSINESS_ID` errado e
> o Victor logado nele para um cliente de teste ("Maria Teste, R$ 1,00 em 1×") cair no meio
> dos clientes reais — e `delete` é proibido, então ele ficaria lá. Com a trava, essa escrita
> volta `permission-denied`. Suporte em dado real continua possível pelo console do
> Firebase, que não passa por regra.
>
> **Trocar o dono de novo é trocar o literal em três lugares, no mesmo commit:** `ehDono()`
> no `firestore.rules`, `UID_DONO` no `tests/regras/ambiente.ts` e `UID_DONO` no
> `src/lib/acesso.ts`. Trocar só a regra e o teste de regra derruba todo teste que grava como
> dono, em `acesso`, `clients` e `vendas`. Esquecer o `src/lib/acesso.ts` não derruba teste
> de regra nenhum: o dono novo abriria o app, cairia no listener de `membros` como se fosse
> funcionário e veria "Esta conta não tem acesso a esta loja." — e o dono antigo continuaria
> reconhecido no app, mas recusado pela regra. A conta de testes é o mesmo trio:
> `ehTesteNoTreino()`, e `UID_TESTE` nos dois arquivos. E nenhuma das duas pode herdar o
> UID da outra: se `ehDono()` voltasse ao UID antigo, a conta de testes voltaria a abrir
> todas as lojas — é isso que os testes `negado` de `acesso — a conta de testes` pegam.
>
> O teste `o intruso não lê cliente da loja-treino` existe porque, sem ele, `ehTesteNoTreino()`
> podia perder a conferência do UID e abrir a `loja-treino` para qualquer conta autenticada
> sem nenhum teste quebrar. A mutação foi aplicada à mão em 17/10/2026 e sobrevivia.

— referente ao cabeçalho de firestore.rules, `ehDono()` e `ehTesteNoTreino()`

A lista fechada de `camposConhecidos()` é o que transforma um campo digitado errado em erro de escrita, em vez de um documento silenciosamente torto. O preço é que campo novo exige mexer na regra e no teste — que é exatamente a regra do `CLAUDE.md`, não um efeito colateral dela.

— referente a firestore.rules, `camposConhecidos()`

`serverTimestamp()` é resolvido pelo servidor no instante em que a escrita é processada — o mesmo valor de `request.time`. Exigir a igualdade impede o dispositivo de escolher a própria data. Continua valendo para escrita offline: o carimbo nasce quando a fila sobe, não quando foi enfileirada.

— referente a firestore.rules, `carimboDeCriacao()`

`numero` é fixo depois de salvo. No cadastro novo, só com a lista `confiavel`, o app sugere o maior número + 1 (arquivados inclusive, para nunca reaproveitar) e o dono pode trocar, para quem vem da lista de papel (decisão de 30/10). Não tire a sugestão por causa da lista de papel: as duas coisas convivem. `criadoEm` e `cadastradoEm` são fatos históricos — um diz quando sincronizou, o outro quando o dono estava lá.

— referente a firestore.rules, `imutaveisPreservados()`

Sem `delete` pelo app. Um handler com bug apaga sem perguntar, e o histórico do cliente é o ativo mais caro deste sistema. Cadastro errado se resolve com `arquivado: true`. Exclusão de titular (LGPD) é operação do dono pelo console, não da interface.

— referente a firestore.rules, `allow delete: if false`

### `cadastradoEm` — acrescentado na etapa 3 (03/09/2026)

`cadastradoEm` é a data em que o dono **estava na casa do cliente**, lida do relógio do aparelho. Existe porque `criadoEm` não responde isso: ele é `request.time`, o instante em que a fila offline subiu. Cadastro feito numa terça sem sinal que só sincroniza no sábado tem `criadoEm` = sábado, e a diferença não é recuperável depois. É a resolução da armadilha #3.

**String `'YYYY-MM-DD'` e não `Timestamp`:** o que se registra é uma data de calendário no fuso local, não um instante. `Timestamp` obrigaria a escolher uma hora e reintroduziria fuso numa pergunta que não tem fuso. Mesma convenção já decidida para vencimento de parcela.

> **AVISO**
> **Nasceu obrigatório, e essa janela não volta.** O app é o único escritor e sempre preenche o campo; campo que existe em alguns documentos e falta em outros obriga toda consulta futura a tratar o buraco. Só foi possível porque a coleção em produção estava **vazia** em 03/09/2026 (verificado no console). Tornar um campo obrigatório **depois** que existe dado é porta de mão única: `obrigatoriosPresentes()` também vale no `update`, então todo documento antigo sem o campo fica **inatualizável** — e como `delete` é proibido, fica encalhado para sempre. O teste `recusa edição de documento sem cadastradoEm` existe para deixar essa consequência visível.

O regex `^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$` recusa a classe grosseira de lixo (`2026-9-3`, `03/09/2026`, `2026-13-01`, `9999-99-99`) a custo zero. Ele **não** valida 30 de fevereiro — regra não tem calendário, e há um teste afirmando que `2026-02-30` passa. O dono desse resto é o formulário.

— referente a firestore.rules, `tiposValidos()` e `imutaveisPreservados()`

> **AVISO**
> `pertenceAEmpresa()` confere `'businessId' in request.auth.token` **antes** de ler a
> propriedade. Sem esse passo, um usuário autenticado sem o claim faz a expressão **dar
> erro** em vez de devolver `false` — descoberto em 21/09/2026 no simulador do console, que
> reportou *"Property businessId is undefined on object"*.
>
> O acesso era negado do mesmo jeito, porque erro em regra nega. Mas negar por acidente é
> diferente de negar por decisão, e a fragilidade é concreta: `podeAcessar()` é
> `ehDono() || ehTesteNoTreino(...) || pertenceAEmpresa(...)`, e o `||` da linguagem de
> regras faz curto-circuito. Hoje o dono passa porque `ehDono()` resolve primeiro e os outros
> operandos nunca rodam. **Pôr `pertenceAEmpresa()` antes de `ehDono()` — mudança que parece
> inofensiva — faria o erro disparar antes e trancaria o dono para fora dos próprios dados.**
> `ehTesteNoTreino()` fica no meio sem esse risco: só lê `request.auth.uid` e o `businessId`
> do caminho, que existem para toda conta autenticada. Mesmo assim, `ehDono()` continua
> primeiro.
>
> O teste `o dono lê sem ter claim nenhum` existe para quebrar nessa inversão. Ele descreve
> a situação real: nenhum usuário deste projeto tem claim, porque só o Admin SDK grava claim
> e o projeto não tem Admin SDK. A conta de testes também não tem, e os testes dela usam o
> contexto sem claim pelo mesmo motivo.

### Campos de rota no cliente — acrescentados em 13/10/2026

Decisões de 24/09 e 13/10/2026: rota é por dia do mês e mora no próprio cliente, sem
coleção nova. O cliente guarda os dias de visita, a ordem em cada dia e a última marca; a
pendência é derivada, não gravada. Oito campos entram em `camposConhecidos()` e
`tiposValidos()`:

- `diasDeVisita` — lista de inteiros de 1 a 31, sem repetição. Lista vazia vale.
  `hasOnly([1, …, 31])` resolve tipo e faixa de uma vez (`'5'` em string não está na lista), e
  `toSet().size() == size()` recusa o dia repetido.
- `rotaDesde` — data civil.
- `ordemPorDia` — mapa cujas chaves são as strings `'1'` a `'31'` e cujos valores são números.
- `ordemDoDia` — mapa com **exatamente** as chaves `data` (data civil) e `valor` (número).
- `encaixeNoDia` — acrescentado em 01/12/2026, fora dos oito de 13/10. Mapa com a chave
  obrigatória `data` (data civil) e a opcional `depoisDe` (id de cliente, de 1 a 64 caracteres,
  como em `ehIdentificador()`). Chave a mais, mapa sem `data`, `depoisDe` vazio, valor que não é
  mapa e `null` são recusados. Pedido do dono em 01/12/2026: arrastar um cliente do bloco de
  pendentes para o meio do bloco do dia. `data` é o dia em que o encaixe vale, e `depoisDe` é o
  id do cliente logo acima de onde ele foi solto; sem `depoisDe`, ele vai para o topo do bloco do
  dia. `ordemNaRota` não muda.

  **Vale só na `data`, e o campo fica gravado depois dela sem ser lido.** Ninguém apaga o campo
  no dia seguinte: o app o ignora quando `data` não é hoje, e o cliente cuja visita não foi
  marcada volta para os pendentes. É o mesmo desenho do `ordemDoDia`, que também vale só num
  dia. O campo é opcional e sai com `deleteField()`. A regra não confere se `depoisDe` aponta
  para um cliente que existe: ela enxerga só o documento sendo escrito.

  `is map` e `hasAll(['data'])` não têm teste que os guarde. Sem eles, string, lista, `null` e
  mapa sem `data` continuam negados, porque `.keys()` fora de um mapa e `.data` num mapa sem a
  chave dão erro, e erro em regra nega. É negar por acidente (ver o aviso de
  `pertenceAEmpresa()`, acima), e nenhum teste distingue os dois casos. Verificado por mutação à
  mão em 01/12/2026: sem `hasOnly`, cai `recusa encaixeNoDia com chave a mais`; sem
  `ehDataCivil`, caem `com data '2026-13-01'` e `com data em número`; sem `ehIdentificador`,
  caem `com depoisDe ''`, `com depoisDe de 65 caracteres` e `com depoisDe em número`; e exigir
  `depoisDe` derruba os dois testes de aceite `só com data`. Os testes `aceita remover
  encaixeNoDia com deleteField` e `aceita editar o nome de cliente gravado sem encaixeNoDia`
  passam mesmo com a regra antiga, porque o documento sem o campo já era válido. Eles existem
  para pegar quem um dia tornar o campo obrigatório. Testes em
  `describe('clients — encaixe no dia')`.

  > **AVISO**
  > A regra é publicada à mão, e **antes** de qualquer código gravar o campo, pelo mesmo motivo
  > dos outros campos de rota (aviso abaixo).
- `ultimaMarca` (`'visitado'` ou `'ausente'`) e `ultimaMarcaEm` (data civil) — **os dois
  existem juntos ou nenhum**. Removê-los exige apagar os dois no mesmo update.
- `ultimoVisitado` e `visitadoAnterior` — datas civis; `visitadoAnterior` só existe se
  `ultimoVisitado` existir.
- `ausenteAnterior` (22/12/2026) — data civil da ausência que a marca de hoje sobrescreveu. O
  cliente marcado ausente aparece em cinza, no dia seguinte, na mesma seção dos clientes do dia.
  Marcar de novo troca `ultimaMarca`/`ultimaMarcaEm`; sem guardar a data de antes, marcar
  Visitado ou Ausente num cliente cinza o faria mudar de seção, e Desmarcar não o devolveria. É
  o papel que `visitadoAnterior` tem para a visita. Opcional; sai com `deleteField()`.

  **Não é ligado a `ultimaMarca`, e não deve ser.** `visitadoAnterior` exige `ultimoVisitado`,
  mas aqui a mesma exigência quebraria o aparelho que ainda roda o app anterior: ao desmarcar,
  ele apaga `ultimaMarca` e `ultimaMarcaEm` e deixa `ausenteAnterior`, que não conhece. A regra
  recusaria essa escrita, e offline a recusa é silenciosa. `ausenteAnterior` sozinho no documento
  é um estado válido, e quem lê o campo precisa contar com isso.

  Verificado por mutação à mão em 22/12/2026: ligar o campo a `ultimaMarca` derruba `aceita
  apagar ultimaMarca e ultimaMarcaEm mantendo ausenteAnterior`; sem `ehDataCivil`, caem os seis
  `recusa criar/atualizar com ausenteAnterior ...`; pôr o campo em `obrigatoriosPresentes()`
  derruba `aceita remover ausenteAnterior com deleteField` e `aceita editar o nome de cliente
  gravado sem ausenteAnterior`, que passam mesmo com a regra antiga e existem para isso. Testes
  em `describe('clients — ausência anterior')`, mais os dois do cliente pesado.

  > **AVISO**
  > A regra é publicada à mão, e **antes** de qualquer código gravar o campo, pelo mesmo motivo
  > dos outros campos de rota (aviso abaixo).

As duas listas literais (os 31 inteiros e as 31 strings) estão escritas por extenso.

**Todos são opcionais.** Já existe cliente gravado sem eles, e campo obrigatório depois de
haver dado é porta de mão única (ver `cadastradoEm`, acima): `obrigatoriosPresentes()` vale no
update, e todo cliente antigo ficaria inatualizável. Por isso `clienteValido()` em
`tests/regras/ambiente.ts` continua sem campo de rota.

> **AVISO**
> **A regra valida as chaves de `ordemPorDia`, não os valores.** A linguagem de regras não
> percorre os valores de um mapa, então não há como exigir que cada um seja número. Um
> `ordemPorDia['5'] = 'abc'` passa pela regra. **O dono dos valores é o código do app** —
> quem mexer na gravação de `ordemPorDia` não pode contar com a regra para pegar o erro.

**Gravação campo a campo por `FieldPath`.** O app grava `ordemPorDia` com
`new FieldPath('ordemPorDia', '5')`, mexendo em um dia só. A regra não enxerga o update
parcial: `request.resource.data` é o documento inteiro como ficaria depois da escrita, então a
checagem das chaves vale igual — `FieldPath('ordemPorDia', '40')` é negado. Os testes
`aceita gravar um dia de ordemPorDia por FieldPath em cliente sem rota` e `recusa gravar por
FieldPath um dia de ordemPorDia que não existe` cobrem os dois lados.

**`rotaId` continua aceito só por compatibilidade.** O modelo antigo, `routes/{diaDoMes}` com
um `rotaId` único por cliente, caiu com essas decisões, e nenhum código deve gravar o campo.
Ele fica na lista fechada porque tirá-lo seria a mesma porta de mão única ao contrário:
`camposConhecidos()` também vale no update, e cliente que tivesse o campo ficaria
inatualizável.

> **AVISO**
> A regra é publicada à mão, e **antes** de qualquer código gravar esses campos: a regra antiga
> recusa todos eles pela lista fechada, e offline essa recusa chega horas depois, longe de quem
> tocou no botão.

— referente a firestore.rules, `match /clients/{clientId}`, e tests/regras/clients.test.ts,
`describe('clients — rota')`

### Endereço em três campos e próxima cobrança — acrescentados em 30/10/2026

Pedido do dono em 30/10/2026. Quatro campos entram em `camposConhecidos()` e `tiposValidos()`:

- `rua` — string de 1 a 120 caracteres: rua e número, como o dono digitar.
- `bairro` e `cidade` — strings de 1 a 80 caracteres.
- `proximaCobranca` — data civil. Põe o cliente na rota daquela data; a lógica é do app, não da
  regra.

**Todos são opcionais**, pelo mesmo motivo dos campos de rota: já existe cliente gravado sem
eles, e campo obrigatório depois de haver dado é porta de mão única (ver `cadastradoEm`,
acima). Também é o que deixa um aparelho com a versão anterior do app continuar gravando: ele
não conhece os campos e não os manda. Os quatro saem com `deleteField()` numa edição, como os
outros opcionais.

**`endereco` continua aceito**, para os clientes antigos. Tirá-lo da lista fechada seria a
mesma porta de mão única de `rotaId`: `camposConhecidos()` vale no update, e todo cliente que
tivesse o campo ficaria inatualizável. O teste `aceita editar o nome de cliente antigo que só
tem endereco` existe para pegar isso.

> **AVISO**
> Diferente de `endereco`, que aceita string vazia, **`rua`, `bairro` e `cidade` recusam
> `''`**. O formulário que gravar esses campos precisa mandar `deleteField()` (ou omitir o
> campo) quando o dono apagar o texto — gravar `''` volta `permission-denied`, e offline essa
> recusa chega horas depois. É a regra do `CLAUDE.md`: toda restrição que a regra impõe também
> existe no formulário.
>
> A regra é publicada à mão, e **antes** de qualquer código gravar esses campos, pelo mesmo
> motivo dos campos de rota.

— referente a firestore.rules, `match /clients/{clientId}`, e tests/regras/clients.test.ts,
`describe('clients — endereço e próxima cobrança')`

### Ponto de referência — acrescentado em 03/11/2026

Pedido do dono em 03/11/2026: no endereço, "a opção de colocar ponto de referência". Um campo
entra em `camposConhecidos()` e `tiposValidos()`:

- `referencia` — string de 1 a 120 caracteres, como o dono digitar ("Perto da padaria").

**É opcional e sai com `deleteField()`**, pelo mesmo motivo de `rua`, `bairro` e `cidade`: o app
está em uso, há cliente gravado sem o campo, e um aparelho com a versão anterior do app não o
manda. Também como eles, **recusa `''`**: o formulário que gravar o campo precisa omiti-lo ou
mandar `deleteField()` quando o dono apagar o texto.

O teste `aceita remover referencia com deleteField` passa mesmo com a regra antiga, porque o
documento sem o campo já era válido. Ele não prova que a regra aceita o campo — isso é dos
testes que gravam `referencia` — e existe para pegar quem um dia tornar o campo obrigatório.

> **AVISO**
> A regra é publicada à mão, e **antes** de qualquer código gravar o campo, pelo mesmo motivo
> dos campos de rota.

— referente a firestore.rules, `match /clients/{clientId}`, e tests/regras/clients.test.ts,
`describe('clients — endereço e próxima cobrança')`

### Ordem fixa na rota — acrescentada em 30/11/2026

Decisão do Victor em 30/11/2026, a partir de uma ideia do dono: cada cliente ganha um número de
ordem fixo na rota, e todo dia a rota aparece nessa ordem. Um campo entra em
`camposConhecidos()` e `tiposValidos()`:

- `ordemNaRota` — inteiro de 1 a 9999. `0`, `10000`, `-1`, `2.5`, `'7'` e `null` são recusados.

**É opcional**, porque nenhum cliente tem número hoje, e campo obrigatório depois de haver dado é
porta de mão única (ver `cadastradoEm`, acima). **E sai com `deleteField()`**, porque o dono pode
tirar o número de um cliente. Tirar é apagar o campo, não gravar `0` nem `null`: os dois voltam
`permission-denied`, e offline essa recusa chega horas depois. O código que gravar o campo
precisa mandar `deleteField()` quando o dono apagar o número.

**A regra não confere unicidade entre clientes.** Ela enxerga só o documento sendo escrito e não
varre a coleção, e dois aparelhos offline gravariam a mesma ordem de qualquer jeito. Dois clientes
com `ordemNaRota: 5` passam pela regra. Desde 01/12/2026 é também o que o dono quer: ele pediu
números repetidos entre clientes (ver "Sub-ordem e desempate", abaixo). Isto é diferente de
`numero` (ver o item 1 de
[Invariantes sem dono](#1-unicidade-de-numero---com-dono-desde-21092026)).

**`ordemPorDia` e `ordemDoDia` continuam aceitos.** Aparelhos com o app anterior seguem gravando
os dois, e tirá-los da lista fechada seria a porta de mão única de `rotaId`: `camposConhecidos()`
vale no update, e todo cliente que tivesse o campo ficaria inatualizável.

O teste `recusa ordemNaRota fracionário (2.5)` é o único que guarda o `is int`. Sem ele, `'7'` e
`null` continuam negados, porque comparar string ou `null` com número dá erro, e erro em regra
nega. É negar por acidente (ver o aviso de `pertenceAEmpresa()`, acima). Verificado por mutação
à mão em 30/11/2026, junto com `>= 0` (pego por `recusa ordemNaRota 0`) e `<= 10000` (pego por
`recusa ordemNaRota 10000`).

Os testes `aceita remover ordemNaRota com deleteField` e `aceita editar o nome de cliente gravado
sem ordemNaRota` passam mesmo com a regra antiga, porque o documento sem o campo já era válido.
Eles existem para pegar quem um dia tornar o campo obrigatório.

**Sub-ordem e desempate — acrescentados em 01/12/2026.** O dono pediu números como 1.1, 1.2 e
1.3 para separar a rota por bairro: o 1 é o bairro, e o número depois do ponto é o cliente dentro
dele. Ele também quer números repetidos entre clientes e arrastar para reordenar os que têm o
mesmo número. Decisão do Victor: o número da rota é `ordemNaRota` mais uma sub-ordem opcional.
Dois campos entram em `camposConhecidos()` e `tiposValidos()`:

- `subOrdemNaRota` — o número depois do ponto. "1.1" é `{ ordemNaRota: 1, subOrdemNaRota: 1 }`;
  "1" continua `{ ordemNaRota: 1 }`, sem o campo.
- `desempateNaRota` — a posição do cliente entre os que têm o mesmo número completo, gravada
  quando o dono arrasta um deles. **É interno:** o dono não vê nem digita, e ele só ordena
  clientes com o mesmo número. Não é parte do número.

Os dois são inteiros de 1 a 999, opcionais, e **só existem junto com `ordemNaRota`**. `0`,
`1000`, `-1`, `1.5`, `'1'` e `null` são recusados, e qualquer um dos dois sem `ordemNaRota`
também. Tirar só a sub-ordem ou só o desempate é `deleteField()` neles, mantendo o
`ordemNaRota`.

**São dois inteiros, não um texto "1.1" nem um decimal.** Com decimal, 1.10 seria igual a 1.1.
Mudar o tipo de `ordemNaRota` para decimal ou texto quebraria os números já gravados e os
aparelhos com o app anterior. Com um campo novo ao lado, `ordemNaRota` continua inteiro, como
sempre foi.

**Número repetido é permitido** (pedido do dono em 01/12/2026). A regra não muda por isso, porque
nunca conferiu unicidade. Dois clientes com `{ ordemNaRota: 1, subOrdemNaRota: 1 }` passam, e o
mesmo vale para `desempateNaRota`. A ordem entre eles é o código que decide.

> **AVISO**
> **Tirar o número de um cliente é apagar os três campos na mesma escrita.** Um update que apaga
> só o `ordemNaRota` e deixa `subOrdemNaRota` ou `desempateNaRota` é recusado, e offline essa
> recusa chega horas depois. Desde a tarefa S2 (01/12/2026), `definirOrdensNaRota`
> (`src/data/ClientesProvider.tsx`) manda os três campos em todo update, e `ordemNaRota` `null`
> apaga os três. **O app anterior nos aparelhos ainda apaga só o `ordemNaRota`:** ele funciona
> enquanto o cliente não tem os campos novos, e é recusado no cliente que tiver um deles. Ele
> também não conhece o subnúmero: um arraste nele grava só o inteiro e deixa o subnúmero e o
> desempate que o cliente já tinha.

O teste `recusa <campo> fracionário (1.5), mesmo com ordemNaRota` é o único que guarda o
`is int` de cada campo. `'1'` e `null` continuam negados sem ele, por acidente, como acontece
com `ordemNaRota`. Verificado por mutação à mão em 01/12/2026, nos dois campos: tirar a
exigência de `ordemNaRota` derruba `recusa criar com <campo> sem ordemNaRota`, `recusa gravar
<campo> em cliente sem ordemNaRota` e `recusa remover só o ordemNaRota, deixando <campo>`;
`>= 0` é pego por `recusa <campo> 0`, `<= 1000` é pego por
`recusa <campo> 1000`, e `>= 2` e `<= 998` são pegos pelos testes de aceite de 1 e 999. Os testes
`aceita remover ordemNaRota e <campo> juntos`, `aceita remover só o <campo>` e `aceita editar o
nome de cliente com ordemNaRota gravado sem <campo>` passam mesmo com a regra antiga, pelo mesmo
motivo dos de `ordemNaRota`.

> **AVISO**
> A regra é publicada à mão, e **antes** de qualquer código gravar o campo, pelo mesmo motivo
> dos campos de rota. Vale para `subOrdemNaRota` e `desempateNaRota`.

— referente a firestore.rules, `match /clients/{clientId}`, e tests/regras/clients.test.ts,
`describe('clients — ordem na rota')` e `describe('clients — sub-ordem e desempate na rota')`

### Limite de 1.000 expressões — a edição valida só o que muda (09/12/2026)

> **AVISO**
> **O Firestore avalia no máximo 1.000 expressões por requisição de regra**
> (firebase.google.com/docs/firestore/quotas, tabela "Security rules"). Passar do limite não é
> negação, é **erro de avaliação** — o console mostra em "Erros", não em "Negações" —, e erro em
> regra recusa a escrita do mesmo jeito.

Incidente de 05 a 09/12/2026: marcar visitado na cliente DAIANA (`loja-principal`) era recusado
sempre, e marcar ausente nela passava. O documento era válido campo a campo. Até então,
`tiposValidos()` reavaliava **todos** os campos presentes a cada update, e um cliente que acumulou
opcionais (`diasDeVisita`, `ordemDoDia`, `encaixeNoDia`, `ordemNaRota`, endereço, CPF, telefone)
chegava perto do limite. A gravação de visitado soma a validação do `visitadoAnterior` e passava.
Quem grava como funcionário paga mais, porque `membroAtivo()` também conta.

**A correção:** `tiposValidos(mudaram)` recebe o conjunto de chaves a validar.

- Em `allow create`, `mudaram` é `dados().keys().toSet()`: **na criação, tudo é validado**, como
  antes.
- Em `allow update`, `mudaram` é `dados().diff(anterior()).affectedKeys()`: **na edição, só o que a
  escrita muda.** O que já está gravado passou por esta regra quando foi gravado. A escrita por
  `FieldPath` (`ordemPorDia.5`) aparece em `affectedKeys()` como a chave de cima, `ordemPorDia`, e
  a checagem das chaves do mapa continua valendo.
- Cada campo opcional começa por `!('campo' in mudaram) ||` e segue com a validação de sempre. As
  validações que **ligam campos** usam `!mudaram.hasAny([todos os campos envolvidos]) ||`, para
  valer quando só um dos lados muda: `ultimaMarca` com `ultimaMarcaEm`; `visitadoAnterior` com
  `ultimoVisitado`; `subOrdemNaRota` e `desempateNaRota` com `ordemNaRota`. Guardar a ligação só
  pelo próprio campo deixaria passar, por exemplo, apagar só o `ultimoVisitado` de quem tem
  `visitadoAnterior`.
- Continuam sempre avaliados: `camposConhecidos()`, `obrigatoriosPresentes()`, `autoriaValida()`,
  os carimbos e `imutaveisPreservados()`. `numero`, `nome`, `nomeBusca` e `cadastradoEm` também
  são guardados por `mudaram`.

**Consequência:** um valor inválido que tenha entrado por fora da regra (pelo console, que não
passa por ela) não trava mais as edições dos outros campos do cliente; ele só é recusado quando a
escrita mexe nele.

> **AVISO**
> **Toda validação nova de cliente segue esse padrão:** `!('campo' in mudaram) ||` na frente, ou
> `!mudaram.hasAny([...]) ||` com todos os campos envolvidos quando ela liga campos. Uma validação
> sem guarda volta a ser cobrada em toda edição, e o limite volta a chegar mais cedo.
>
> As outras coleções (`sales`, `installments`, `payments`, `membros`) continuam validando o
> documento inteiro: seus documentos são menores e não acumulam campos ao longo do uso.

**O emulador aplica o limite.** O cliente pesado de `describe('clients — a edição valida só os
campos que mudaram')` tem mais opcionais que o da DAIANA, e com a regra antiga até marcar ausente
nele estourava no emulador, com a mensagem *"Unable to evaluate the expression as the maximum of
1000 expressions to evaluate has been reached"*. Mesmo assim, a prova em produção é o Playground
do console (ou o script de teste do Cloud Shell) com o texto novo, antes de publicar: a contagem
do emulador não tem garantia de ser idêntica à do servidor.

Verificado por mutação à mão em 09/12/2026: guardar a ligação só pelo próprio campo derruba
`recusa tirar só o ultimoVisitado de quem tem visitadoAnterior`, `recusa tirar só o ordemNaRota
de quem tem subOrdemNaRota` / `desempateNaRota` e (guardando só por `ultimaMarcaEm`) `recusa
gravar só ultimaMarca em quem não tem ultimaMarcaEm`; voltar o update a validar
`dados().keys().toSet()` derruba os quatro testes de aceite do cliente pesado.

— referente a firestore.rules, `match /clients/{clientId}`, `tiposValidos(mudaram)`, e
tests/regras/clients.test.ts, `describe('clients — a edição valida só os campos que mudaram')`

## firestore.rules — sales, installments e payments

Nascidas em 21/09/2026, com regra e teste no mesmo commit. Os helpers `dados()`,
`anterior()`, `ehDataCivil()`, `carimboDeCriacao()` e `autoriaValida()` subiram para o nível
de `businesses`, onde as quatro coleções os herdam — regra do Firestore é herdada por match
aninhado, e duplicar isso quatro vezes era o caminho para as cópias divergirem.

> **AVISO**
> `installments` é coleção de **primeiro nível**, com `clientId` e `saleId` como campos —
> **não** é subcoleção de `sales`, apesar do esboço de 08/08/2026 desenhar assim. O esboço é
> anterior ao checkpoint da página do cliente (26/08), que mudou a necessidade: a página
> mostra todas as vendas de um cliente e precisa das parcelas de todas elas. Aninhada, isso
> seria um listener por venda ou uma consulta de grupo de coleção. De primeiro nível, é **um
> listener por cliente aberto**, filtrando por `clientId`.
>
> O teste `recusa parcela aninhada dentro da venda` existe para travar essa decisão: o
> caminho antigo continua negado, então ninguém volta atrás sem perceber.

**O pagamento é append-only de verdade, e a regra é quem garante.** `soCancelaNuncaReescreve`
exige que `clientId`, `saleId`, `data`, `valorCentavos`, `forma`, `encargoCentavos` e
`criadoEm` sejam idênticos ao que já estava, e que a transição de `cancelado` seja
exatamente `false → true`. Ou seja:

- nasce com `cancelado: false` — criar já cancelado é negado;
- cancelar exige `canceladoEm`, e `canceladoEm` sem cancelamento é negado;
- **descancelar é negado**, porque o estorno também é fato;
- `delete` é negado, como em toda coleção deste projeto.

Isso é a resposta C3 do dono virando regra: *"registra o cancelamento, com data, nada é
apagado"*.

**`encargoCentavos` é opcional e existe por causa da aritmética do saldo.** O dono disse que
não cobra juros — a simulação é pressão de cobrança, não cobrança. Mas ele disse *"geralmente
não cobro"*, e no dia em que cobrar, o dinheiro que entra é maior que a parcela. Sem separar
quanto daquilo foi encargo, `saldo = total − Σ pagamentos` abateria principal que não foi
pago. A regra exige `encargoCentavos <= valorCentavos`.

**O estado da parcela não é gravado em lugar nenhum.** Ele se deriva de vencimento mais
pagamentos, alocados do mais antigo para o mais novo. A exceção que existia até 07/08 —
`renegociada` como fato gravado — **deixou de existir em 21/09**, quando o dono respondeu que
renegociação não é funcionalidade. Não há mais nenhum estado de parcela que precise ser
persistido.

`versaoCalculo` é obrigatório na venda e imutável. É a regra de reversibilidade do
`CLAUDE.md` virando campo: mudar a fórmula de geração de parcelas no futuro passa a ser um
ramo na leitura, não uma migração de dado vivo.

**A venda pode ser cancelada, nunca excluída** (decisão do Victor em 24/09/2026, regra de
13/10/2026). Dois campos novos em `sales`, `cancelada` (bool) e `canceladaEm` (data civil). O
feminino é de propósito, porque é a venda; o pagamento usa `cancelado`/`canceladoEm`, e os
nomes não se unificam. O cancelamento só grava o fato na venda — não toca `installments` nem
`payments`.

- **Os dois são opcionais.** Já existe venda gravada sem eles, e campo obrigatório depois de
  haver dado é porta de mão única (ver `cadastradoEm`, acima). Ausente vale `false`.
- nasce não cancelada (`nasceNaoCancelada`); `cancelada: true` exige `canceladaEm`, e
  `canceladaEm` sem `cancelada: true` é negado;
- **o update é uma disjunção** (`cancelamentoValido`): ou a venda ainda não estava cancelada,
  ou continua cancelada com o mesmo `canceladaEm`. Descancelar, apagar os dois campos com
  `deleteField()` e trocar a data de um cancelamento já gravado caem fora dos dois ramos.

**Por que não é `soCancelaNuncaReescreve`.** No pagamento, a única edição legítima é cancelar,
então aquela função exige a transição `false → true` em todo update. Na venda existe outra
edição legítima — as taxas de simulação —, e copiar a função negaria tudo que não fosse o
próprio cancelamento, quebrando `aceita mudar só as taxas de simulação`. Quem trava os valores
combinados continua sendo `imutaveisPreservados()`, que também vale no update que cancela.

> **AVISO**
> Toda leitura dos campos novos passa por `.get(campo, padrão)` — `dados().get('cancelada',
> false)`, `anterior().get('cancelada', false)`. A venda gravada antes de 13/10/2026 não tem o
> campo, e `anterior().cancelada` lido direto faz a expressão **dar erro** em vez de devolver
> `false`. Erro em regra nega, então toda venda antiga ficaria inatualizável — nem cancelar,
> nem mudar taxa. Mesma família do AVISO sobre `pertenceAEmpresa()`, acima. O teste `cancela
> venda gravada antes do campo existir` semeia a venda sem o campo para pegar essa regressão.
>
> A regra é publicada à mão, e **antes** de qualquer código gravar o campo: a regra antiga
> recusa `cancelada` pela lista fechada, e offline essa recusa chega horas depois, longe de
> quem tocou no botão.

**Quem cancela** (24/11/2026). Desde a permissão `cancelar` em `membros`, cancelar exige
`podeCancelar(businessId)`: o dono, a conta de testes na `loja-treino`, a conta com o claim
`businessId` ou o membro ativo com `cancelar: true` (ver "Permissão de cancelar", na seção de
`membros`). Nas duas coleções, a cláusula nova entra no `allow update`, depois das que já
existiam:

- `payments` — `&& podeCancelar(businessId)` direto, porque o único update permitido já é o
  cancelamento (`soCancelaNuncaReescreve()`).
- `sales` — `&& (anterior().get('cancelada', false) == true || dados().get('cancelada', false)
  == false || podeCancelar(businessId))`. Os dois primeiros ramos são os updates que não
  cancelam: mudar as taxas de uma venda já cancelada e mudar as taxas de uma venda que continua
  não cancelada. Só sobra para `podeCancelar()` o update que leva `cancelada` de false para
  true. Sem o primeiro ramo, o membro sem a permissão deixaria de mudar as taxas de venda já
  cancelada (teste `membro sem a permissão ainda muda as taxas de venda já cancelada`).

**Itens da venda e venda semanal** (pedido do dono em 30/10/2026). Dois campos novos em
`sales`, opcionais e imutáveis depois de criados, como o resto do plano:

- `itens` — lista de 1 a 30 elementos, cada um `{ quantidade, descricao,
  valorUnitarioCentavos }`.
- `periodicidade` — `'mensal'` ou `'semanal'`. **Ausente vale `'mensal'`**, que é o que toda
  venda gravada até 30/10/2026 é. Por isso a regra lê sempre `dados().get('periodicidade',
  'mensal')`, pelo mesmo motivo do AVISO de `cancelada`, acima.

Os dois são opcionais pela mesma porta de mão única: já existe venda gravada sem eles, e um
aparelho com a versão anterior do app continua gravando venda mensal sem mandar nenhum dos
dois. Para a venda mensal nada muda — `diaVencimento` segue de 1 a 31 e `versaoCalculo`
segue livre, menos o 3, que exige `primeiroVencimento` (ver "Primeira parcela escolhida",
abaixo).

> **AVISO**
> **A regra valida o tipo e o tamanho de `itens`, não o conteúdo.** A linguagem de regras não
> percorre os elementos de uma lista, então não há como exigir que cada item tenha
> `quantidade`, `descricao` e `valorUnitarioCentavos`, nem que esses valores tenham o tipo
> certo, nem que a soma dos itens bata com `valorTotalCentavos`. Um `itens: ['panela']` passa
> pela regra. **O dono do conteúdo e da soma é o código do app** — mesma situação dos valores
> de `ordemPorDia`, na seção dos campos de rota.

> **AVISO**
> **Venda semanal exige `versaoCalculo == 2` (ou 3, com `primeiroVencimento` — ver abaixo) e
> `diaVencimento` de 1 a 7** — o dia da semana
> ISO do vencimento, 1 = segunda … 7 = domingo. O `versaoCalculo` é a trava de
> compatibilidade: um aparelho com a versão anterior do app não conhece `periodicidade` e
> calcularia as parcelas da venda semanal como mensais. Com `versaoCalculo` 2, o Financeiro
> antigo (`src/lib/financeiro.ts`) deixa a venda de fora e conta em `vendasNaoCalculadas`, em
> vez de mostrar número errado. O teste `recusa venda semanal com versaoCalculo 1` existe para
> que essa trava não caia sem ninguém perceber.

**Imutáveis com `.get()` dos dois lados.** `imutaveisPreservados()` compara
`get('itens', null)` e `get('periodicidade', 'mensal')` com o estado anterior. Consequências:
acrescentar `itens` a uma venda gravada sem eles é negado (`null` contra uma lista); trocar a
periodicidade é negado; gravar `periodicidade: 'mensal'` explícito numa venda antiga passa,
porque é igual ao padrão. Cancelar continua valendo para venda semanal com itens — o teste
`cancela uma venda semanal com itens` cobre isso, inclusive a comparação de lista de mapas.

`installments` não muda: as datas semanais chegam prontas em `vencimento`, que já é data
civil.

— referente a firestore.rules e tests/regras/vendas.test.ts

### Primeira parcela escolhida (versão 3) — acrescentada em 16/11/2026

Pedido do dono: escolher a data da primeira parcela ("cobrar a partir de"). Até aqui ela é
derivada da venda — a mensal vence no mês seguinte e a semanal 7 dias depois —, e essas vendas
continuam exatamente como estão, nas versões 1 e 2. Um campo novo entra em
`camposConhecidos()`, `tiposValidos()` e `imutaveisPreservados()`:

- `primeiroVencimento` — data civil, **estritamente depois** de `dataVenda`. Na mensal v3, as
  parcelas seguintes caem no mesmo dia dos meses seguintes; na semanal v3, de 7 em 7 dias a
  partir dessa data. O cálculo é do app, não da regra.

**O campo e a versão 3 andam juntos, nos dois sentidos:**
`('primeiroVencimento' in dados()) == (dados().versaoCalculo == 3)`. Venda com o campo tem de
ser v3, e venda v3 tem de ter o campo. É a mesma trava da venda semanal na v2: um aparelho com
a versão anterior do app não conhece `primeiroVencimento` e geraria as parcelas a partir da
`dataVenda`, como sempre fez. Com `versaoCalculo` 3, que ele não sabe recalcular, a venda vai
para `vendasNaoCalculadas` em vez de aparecer com vencimentos errados. Na prática:

| Venda                                      | Resultado |
| ------------------------------------------ | --------- |
| mensal v1, sem o campo (o app de hoje)     | aceita    |
| semanal v2, sem o campo (o app de hoje)    | aceita    |
| mensal ou semanal v3, com o campo          | aceita    |
| v3 sem o campo                             | negada    |
| v1, ou semanal v2, com o campo             | negada    |

A venda semanal passou a aceitar `versaoCalculo` 2 **ou** 3, e `diaVencimento` continua de 1 a
7 nas duas. Isso fecha o "`versaoCalculo` segue livre" da venda mensal para o valor 3. Nenhuma
venda existente fica presa por isso, porque o app só grava 1 (`VERSAO_CALCULO`) e 2
(`VERSAO_CALCULO_SEMANAL`) em `src/lib/parcelas.ts`.

> **AVISO**
> **A regra não confere se `diaVencimento` bate com `primeiroVencimento`.** Regra não tem
> calendário: ela não sabe que `2026-09-28` é uma segunda-feira (dia 1) nem que `2026-10-05` é
> dia 5. Uma semanal v3 com `primeiroVencimento: '2026-09-28'` e `diaVencimento: 4` passa. **O
> dono dessa coerência é o código do app**, como o conteúdo de `itens`, acima.

**A comparação de datas é entre strings**, e só funciona por causa de `ehDataCivil()`. O
formato `AAAA-MM-DD`, sempre com zeros à esquerda, faz a ordem alfabética coincidir com a do
calendário, porque os caracteres são comparados da esquerda para a direita e o ano vem
primeiro. Com `dataVenda: '2026-09-21'`:

- `'2026-10-05' > '2026-09-21'` → verdadeiro: na posição 6, `'1'` vem depois de `'0'`. Aceita.
- `'2026-09-21' > '2026-09-21'` → falso: são iguais. Primeira parcela no dia da venda é
  negada.
- `'2026-09-20' > '2026-09-21'` → falso. Negada.

Sem os zeros à esquerda, a comparação mentiria: `'2026-9-30' > '2026-10-01'` é verdadeiro,
porque na posição 6 `'9'` vem depois de `'1'`. Por isso `ehDataCivil()` vem **antes** do `>` no
mesmo `&&`, e o valor que não é data civil (`'2026-13-01'`, um número) é negado ali, sem chegar
à comparação.

**Imutável com `.get()` dos dois lados**, como `itens`:
`dados().get('primeiroVencimento', null) == anterior().get('primeiroVencimento', null)`. Trocar
a data de uma venda gravada é negado. Acrescentar a data a uma venda gravada sem ela também é
negado, e por duas travas ao mesmo tempo: a imutabilidade e a equivalência com a v3, já que
`versaoCalculo` também é imutável. O teste `recusa acrescentar primeiroVencimento a uma venda
gravada sem ele` só quebra se as duas caírem juntas. Cancelar uma venda v3 continua valendo —
teste `cancela uma venda com versaoCalculo 3`. Ler `anterior().primeiroVencimento` direto, sem
`.get()`, daria erro em toda venda antiga e a deixaria inatualizável (ver o AVISO de
`cancelada`, acima).

> **AVISO**
> **Ordem de publicação.** A regra é publicada à mão (`firebase deploy --only firestore:rules`)
> e **antes** de qualquer código gravar o campo. A regra antiga recusa `primeiroVencimento` pela
> lista fechada e a semanal v3 pela linha que exigia `versaoCalculo == 2`, e offline essa recusa
> chega horas depois, longe de quem tocou no botão. Pela regra do `CLAUDE.md`, o formulário que
> gravar o campo também precisa impedir uma data igual ou anterior à da venda.

— referente a firestore.rules, `match /sales/{saleId}`, e tests/regras/vendas.test.ts,
`describe('sales — primeira parcela escolhida (versão 3)')`

## firestore.rules — membros

Nascida em 19/11/2026, com regra e teste no mesmo commit. `businesses/{businessId}/membros/{uid}`
é a equipe da loja: o **id do documento é o uid da conta do Firebase Auth do funcionário**. É
o que permite à regra achar o documento sem consulta, com o caminho montado a partir de
`request.auth.uid`.

Campos, todos obrigatórios e numa lista fechada:

- `nome` — string de 1 a 80 caracteres.
- `email` — string de 3 a 254 caracteres que casa com `^[^@\s]+@[^@\s]+$`: um `@` só, sem
  espaço. Imutável depois de criado.
- `ativo` — bool. É o que abre ou fecha a loja para o funcionário.
- `permissoes` — mapa com `financeiro`, `caixaDoDia` e `exportar`, os três obrigatórios, e
  `cancelar`, opcional desde 24/11/2026 (ver "Permissão de cancelar", abaixo). Todos bool.
  Chave fora dessas quatro é negada, e faltar uma das três primeiras também.
- `criadoEm`, `atualizadoEm`, `atualizadoPor` — os mesmos carimbos e a mesma autoria das outras
  coleções. `criadoEm` é imutável.

**Quem faz o quê:**

| Quem                                  | Lê                         | Cria e altera | Apaga |
| ------------------------------------- | -------------------------- | ------------- | ----- |
| dono (`ehDono()`)                     | todos, em qualquer loja    | sim           | não   |
| conta de testes, na `loja-treino`     | todos                      | sim           | não   |
| conta de testes, em outra loja        | nada                       | não           | não   |
| funcionário                           | só o próprio documento     | não           | não   |
| intruso, sem autenticação             | nada                       | não           | não   |

O funcionário lê o próprio documento mesmo desativado: a leitura depende só do uid, não de
`ativo`. Ele não lista a equipe e não escreve em membro nenhum, nem no próprio: se pudesse, bastava um `update`
para se dar `financeiro: true` ou se reativar. Não há `delete`, pelo mesmo motivo do resto do
projeto: desligar um funcionário é `ativo: false`, e o documento continua lá como histórico.

> **AVISO**
> **Três das quatro permissões não são barreira de segurança.** `financeiro`, `caixaDoDia` e
> `exportar` só escondem telas no app. A regra das quatro coleções confere apenas se a conta é
> membro ativo, porque o funcionário precisa ler `sales` e `payments` para ver o carnê do
> cliente que está cobrando. Um funcionário com `financeiro: false` que chame a API direto lê as
> vendas e os pagamentos da loja toda. Se um dia for preciso barrar isso de verdade, a mudança é
> na regra de cada coleção, não no mapa. A exceção é `cancelar`, a única que a regra confere
> (ver "Permissão de cancelar", abaixo).

**Custo no plano Spark.** `membroAtivo()` faz `exists()` e `get()` do documento do membro, e
isso conta **1 leitura por requisição do funcionário**, somada às leituras dos documentos que
ele pediu. Para o dono não muda nada, pela ordem de `podeAcessar()` explicada em "ACESSO,
HOJE", acima. `ativo` é lido com `.get('ativo', false) == true`: documento sem o campo (que só
o console consegue gravar) ou com valor que não é bool não abre a porta.

> **AVISO**
> **Desativar barra as escritas na hora, mas não fecha um listener já aberto.** Cada escrita
> reavalia a regra, então a primeira depois do `ativo: false` volta `permission-denied`,
> inclusive as que estavam na fila offline e só sobem depois. Um listener aberto antes da
> desativação pode continuar recebendo atualizações até o app ser reaberto.

> **AVISO**
> **A regra não confere que `email` é o e-mail da conta `uid`.** Quem grava é o dono, e a regra
> só vê o token dele, não o do funcionário. O vínculo entre o uid e a conta certa é
> responsabilidade de quem cadastra.

> **AVISO**
> **Ordem de publicação.** A regra é publicada à mão (`firebase deploy --only firestore:rules`)
> e **antes** de qualquer código gravar ou ler `membros`. O `firestore.rules` é um arquivo só e
> o deploy publica o arquivo inteiro da branch em que se está: publicar de uma branch que não
> tem uma regra já no ar apaga essa regra.

Nos testes, `caminhoMembro(uid, empresa)` e `membroValido(extra)` estão em
`tests/regras/ambiente.ts`. `membroValido()` é o documento que passa (testes `cria um membro` e
`aceita nome com 80 caracteres`), e os testes de campo estragam um campo por vez a partir dele,
como `clienteValido()`. Os membros semeados com `withSecurityRulesDisabled` levam `criadoEm` em
data fixa, para o teste `recusa trocar criadoEm no update` comparar com um valor diferente de
`request.time`.

— referente a firestore.rules, `membroAtivo()` e `match /membros/{uid}`;
tests/regras/membros.test.ts; tests/regras/acesso.test.ts,
`describe('acesso — funcionário via membros')`

### Permissão de cancelar — acrescentada em 24/11/2026

Decisão do Victor em 19/11/2026: cancelar venda e cancelar pagamento vira uma permissão
editável, como as outras três, que o dono liga ou desliga na tela Equipe. **É a única das quatro
que a regra confere**, porque é a única que barra uma escrita: as outras escondem telas de
leitura, e a leitura o funcionário precisa ter de qualquer jeito (AVISO acima).

O que ela barra, e o que não:

| Operação do membro ativo                         | sem `cancelar` | `cancelar: true` |
| ------------------------------------------------ | -------------- | ---------------- |
| criar venda, registrar pagamento                 | aceita         | aceita           |
| mudar as taxas de simulação da venda             | aceita         | aceita           |
| cancelar venda (`cancelada` de false para true)  | negada         | aceita           |
| cancelar pagamento (o único update de `payments`) | negada         | aceita           |

O dono, a conta de testes na `loja-treino` e a conta com o claim `businessId` cancelam como
antes, sem documento em `membros`. Na regra, isso são dois helpers no topo do arquivo:

- `membroPodeCancelar(businessId)` — `membroAtivo(businessId)` e
  `get(caminho).data.get('permissoes', {}).get('cancelar', false) == true`, com o mesmo
  `caminho` de `membroAtivo()`.
- `podeCancelar(businessId)` — `ehDono() || ehTesteNoTreino() || pertenceAEmpresa() ||
  membroPodeCancelar()`, na mesma ordem de `podeAcessar()`, pelo mesmo motivo: o `||` para no
  primeiro verdadeiro, e o dono e a conta de testes não pagam leitura.

O uso em `sales` e `payments` está na seção
[firestore.rules — sales, installments e payments](#firestorerules--sales-installments-e-payments).

**Por que `cancelar` é opcional.** Os membros gravados até aqui não têm a chave, e um aparelho
com o app anterior continua gravando o mapa com três chaves. Se a chave fosse obrigatória, a
regra recusaria toda gravação do app anterior em `membros`, e offline essa recusa chega horas
depois, longe de quem tocou no botão. Por isso `hasAll` continua com as três, e **ausente vale
`false`**: a regra lê sempre `.get('cancelar', false)`, na validação
(`dados().permissoes.get('cancelar', false) is bool`) e em `membroPodeCancelar()`. Ler
`.cancelar` direto daria erro no membro sem a chave, pelo mesmo motivo do AVISO de `cancelada`
na seção de `sales`; na validação, esse erro recusaria todo mapa de três chaves.

> **AVISO**
> **O app anterior apaga o `cancelar` ao editar as permissões.** `alterarPermissoes`, em
> `src/data/useEquipe.ts`, grava `permissoes` inteiro com `updateDoc`, e um mapa gravado assim
> substitui o anterior, não se mistura com ele. Se o dono der `cancelar: true` num aparelho e
> depois mexer nas permissões do mesmo funcionário num aparelho com o app anterior, o mapa volta
> com três chaves e o funcionário perde a permissão de cancelar, sem aviso. A regra aceita isso
> de propósito, porque é o que torna a chave opcional (teste `aceita o app anterior regravando
> as três chaves num membro que já tem cancelar`).

> **AVISO**
> **Cancelamento na fila offline de quem perdeu a permissão é recusado em silêncio.** A regra
> confere a permissão quando a escrita chega ao servidor, não quando foi feita. Um funcionário
> com `cancelar: true` cancela um pagamento sem internet; antes de o aparelho sincronizar, o dono
> desliga a permissão. Quando a fila sobe, o update volta `permission-denied`, o SDK desfaz a
> escrita otimista e o pagamento reaparece como não cancelado. A falha só fica registrada no
> estado React do hook montado naquele momento e não sobrevive ao app fechado (ver o `CLAUDE.md`
> sobre escritas sem `await`). É o mesmo comportamento do AVISO de desativação, acima.

**Custo no plano Spark: nenhuma leitura a mais.** Num cancelamento do funcionário, a regra lê o
documento do membro em `podeAcessar()` e de novo em `podeCancelar()`: `exists()` e `get()` de
`membroAtivo()`, duas vezes, mais o `get()` de `membroPodeCancelar()`. É sempre o mesmo
documento, e a página de preços do Firestore diz: *"You are only charged one read per dependent
document even if your rules refer to that document more than once."* A requisição continua
custando 1 leitura do documento do membro, como qualquer outra do funcionário. Para o limite de
chamadas, o que vale é a página de condições das regras: 10 chamadas de acesso por requisição de
um documento só (20 num lote), e *"some document access calls may be cached, and cached calls do
not count towards the limits"*. Mesmo que nenhuma das chamadas repetidas viesse do cache, são
cinco, abaixo das 10. Conferido em 24/11/2026 em
<https://firebase.google.com/docs/firestore/pricing> (seção "Cloud Firestore Security Rules") e
<https://firebase.google.com/docs/firestore/security/rules-conditions> ("Access call limits").

> **AVISO**
> **Ordem de publicação.** Ainda não há funcionário em produção, então publicar esta regra não
> recusa nada de ninguém. Pelo AVISO de ordem de publicação acima, publicar de uma branch que
> tenha esta regra **e** todas as que já estão no ar.

— referente a firestore.rules, `membroPodeCancelar()`, `podeCancelar()` e `match /membros/{uid}`;
tests/regras/membros.test.ts, `describe('membros — campos e tipos')`; tests/regras/vendas.test.ts,
`describe('sales — permissão de cancelar')` e `describe('payments — permissão de cancelar')`

## tests/regras/ambiente.ts — `veredito`

Os testes de regra não usam `assertFails`/`assertSucceeds` do
`@firebase/rules-unit-testing`. Usam `veredito(operacao)`, que devolve `'permitido'` ou
`'negado'`, e o teste compara com `expect`.

Duas razões, e a segunda é a que importa mais:

1. **O SonarQube marcava todo teste de regra como "teste sem asserção"** (regra S2699). Ele
   só reconhece uma lista fixa de bibliotecas, e `assertFails` não está nela. Eram dezenas de
   alertas permanentes — e alerta que sempre aparece é alerta que ninguém lê, que é
   exatamente o problema que este projeto passa o tempo tentando evitar na interface.
2. **`veredito` é mais estrito que `assertFails`.** Ele só devolve `'negado'` quando o erro é
   de fato `permission-denied`; qualquer outra falha — caminho errado, campo com nome trocado,
   emulador fora do ar — é **relançada** em vez de contada como negação. O `assertFails`
   aceitava a falha sem perguntar o motivo, o que deixava passar teste que "passava" porque o
   código de teste estava quebrado.

> A migração dos 95 pontos de chamada em 21/09/2026 serviu de prova: se algum dos 99 testes
> estivesse passando por motivo errado, o `veredito` teria estourado. Nenhum estourou.

— referente a tests/regras/ambiente.ts

## tests/regras/ambiente.ts

Projeto com prefixo `demo-`: o SDK reconhece esse prefixo como projeto de emulador e recusa qualquer chamada de rede para produção. É a garantia de que um teste de regra nunca escreve na base real.

— referente a tests/regras/ambiente.ts, `PROJETO`

`UID_DONO` é o UID real do dono — a conta própria dele, desde 17/10/2026 —, o mesmo literal de `ehDono()` em `firestore.rules`. `UID_TESTE` é a conta de testes do Victor, o mesmo literal de `ehTesteNoTreino()`, e `EMPRESA_TREINO` é a única loja que ela abre. Os três valores existem também em `src/lib/acesso.ts`. Trocar qualquer uma das duas contas é trocar o literal nos três arquivos, no mesmo commit; ver a seção firestore.rules.

— referente a tests/regras/ambiente.ts, `UID_DONO`, `UID_TESTE` e `EMPRESA_TREINO`

`clienteValido()` é o documento que passa em todas as validações. Os testes de schema partem daqui e estragam **um campo por vez** — assim a causa da recusa é sempre o campo em questão, e não uma segunda coisa errada que ninguém percebeu.

— referente a tests/regras/ambiente.ts, `clienteValido()`

> **AVISO**
> `clienteComoOAppEscreve()` é o documento **literal** que o formulário de cadastro monta (`src/lib/cliente.ts`). É **cópia manual**, e de propósito: `vitest.rules.config.ts` não tem o alias `@` porque estes testes exercitam a fronteira, não o código da aplicação. O preço da cópia é que os dois lados podem divergir — e os testes que usam esse helper são o **único** lugar que percebe quando divergem. Ao mexer nos campos que o formulário grava, mexer aqui também.
>
> Repare no que **não** está lá: `rotaId`. O formulário usa `diasDeVisita` no próprio cliente;
> não há coleção de rotas em uso. `rotaId` continua aceito pela regra só por compatibilidade.

— referente a tests/regras/ambiente.ts, `clienteComoOAppEscreve()`

## tests/regras/clients.test.ts

`semear()` grava direto, com as regras desligadas, para montar o estado de partida dos testes de edição.

— referente a tests/regras/clients.test.ts, `semear()`

A lista fechada de campos é a única coisa entre um typo de campo e 700 documentos tortos — daí os dois testes de campo desconhecido, um deles com valor monetário em string, que é a forma mais provável de o erro aparecer.

— referente a tests/regras/clients.test.ts, `describe('clients — campos desconhecidos')`

Os dois testes `aceita o documento que o formulário monta` não checam um campo isolado: checam a **forma inteira** que o app grava de verdade, cheia e mínima. É o teste de deriva entre formulário e regra. Se alguém acrescentar um campo no formulário sem abrir o arquivo de regras, é ali que aparece — e não meses depois, num rollback silencioso em produção.

— referente a tests/regras/clients.test.ts, `describe('clients — criação válida')`

---

## src/components/clientes/ListaDeClientes.tsx e PainelDoCliente.tsx

Extraídos da `ClientesPage` em 21/09/2026, depois de o SonarQube apontar complexidade
cognitiva alta e ternários aninhados no mesmo container JSX.

O ternário aninhado era a escolha entre quatro estados da lista — carregando, nenhum
cadastrado, nada encontrado na busca, e a lista de fato. Em componente próprio isso vira
quatro `return` com saída antecipada, que se lê de cima para baixo. A exceção da regra do
Sonar para JSX não valia aqui: ela cobre ternários em containers **separados**, e esses
estavam todos no mesmo.

> Distinguir "nenhum cliente cadastrado" de "nada encontrado para esta busca" exige os dois
> números. Por isso `ListaDeClientes` recebe `encontrados` **e** `cadastrados`: sem o
> segundo, um filtro que não casa nada diria ao dono que ele não tem clientes.

## src/pages/ClientesPage.tsx

A lista usa os clientes reais do `ClientesProvider`, com busca em memória, cadastro,
arquivamento/desarquivamento e exportação. No desktop, o cliente selecionado (ou o primeiro
resultado) monta o painel com o resumo de vendas; no celular, o clique abre a página do
cliente. O diálogo de exportação só monta quando aberto, e é ali que entram os listeners
do backup completo.

Os KPIs da lista são **"Clientes", "Com vendas", "Em atraso", "Com vendas, sem visita",
"Alterações pendentes" e, quando há algum, "Arquivados"**. Os quatro primeiros são botões que
filtram a lista: "Clientes" é o filtro inicial, e os outros três são os cards financeiros. Os
dois últimos só informam. Os cards financeiros dependem de `sales` e `payments`, que só são
ouvidas depois do primeiro toque em um deles, para não gastar leituras do plano Spark ao abrir
a página. Enquanto a confiança é desconhecida eles mostram "—", e ficam desabilitados durante a
carga.

**"Com vendas, sem visita"** (pedido do dono em 15/12/2026) são os clientes de
`contagem.comVendas` — ativos com saldo em aberto ou venda nos últimos 4 meses — com
`diasDeVisita` ausente ou vazio. O formulário remove o campo em vez de gravar `[]`, mas a
lista vazia também conta como sem dias. **`proximaCobranca` não entra na conta** (decisão do
Victor em 22/12/2026): quem só tem a próxima cobrança marcada continua no filtro. A mensagem
"Todos os clientes com vendas têm dia de visita." só vale quando o filtro está vazio **antes**
da busca; com clientes no filtro e busca sem resultado, ela seria falsa, e a lista fala da busca.

`situacao` e `emAbertoCentavos` não são campos de `Cliente`: o carnê calcula saldos, e o
Financeiro calcula os totais da empresa. A lista não inventa um saldo zero nem uma situação
financeira para preencher um indicador.

A busca é em memória, sobre o que o listener já trouxe: nome e endereço normalizados,
`numero` por **prefixo** e `telefoneDigits`/`cpfDigits` por trecho. O filtro preserva a
ordem por número do snapshot; não há priorização dos resultados pelo campo que casou.

O botão de arquivar **não tem diálogo de confirmação**, de propósito: é alternância, desfaz
num clique, e confirmação para ação reversível é ruído. O contrário — botão só de ida —
esconderia o cliente sem caminho de volta.

> **AVISO**
> O painel de detalhe **não avisa sobre CPF com dígito inconsistente.** Desde 21/09 o
> formulário bloqueia, e a coleção nasceu vazia, então não existe caminho no app que grave um
> CPF inválido. Se um aparecer — edição pelo console, ou um caminho de escrita que
> esqueça de validar —, ele fica invisível aqui. É dívida consciente: a rede de segunda
> instância custaria cinco linhas e hoje não teria o que pegar.

— referente a src/pages/ClientesPage.tsx, arquivo inteiro

## src/pages/FinanceiroPage.tsx

Tela só de leitura, com os valores combinados, sem simulação de multa e juros. O
`useCarneDaEmpresa` pede apenas `sales` e `payments`, pela constante de módulo
`COLECOES_DO_FINANCEIRO`, e só fica montado enquanto a página está aberta. **Nunca
acrescentar `installments`**: as parcelas são regeneradas em memória pelo cálculo do
Financeiro. `useClientes()` reutiliza o provider já montado; não abre listener nem gera
leitura adicional de clientes.

**Custo no plano Spark:** as duas coleções da empresa são lidas inteiras ao montar online.
No exemplo de 300 vendas, 10 parcelas por venda e 1.500 pagamentos, são **1.800 leituras**
por abertura, em vez das 4.800 do carnê completo. Sair da página desmonta o hook e encerra
os dois listeners. A lista de coleções precisa manter a mesma referência entre renders
para não refazer as assinaturas em laço.

A conversão dos documentos crus fica nesta página e copia os campos explicitamente,
incluindo `cancelada`, `cancelado` e `encargoCentavos`. Campo novo relevante ao cálculo
precisa entrar nesse mapeamento; existir no cache não basta. Os cálculos e a ordenação
continuam em `src/lib/financeiro.ts`. Confiança desconhecida mostra carregamento, confiança
parcial avisa que os números podem estar incompletos ou desatualizados, e versão não
calculável tem seu próprio aviso. Cliente ausente do cache continua na lista de atrasados, sem link; arquivado
continua visível e identificado.

O seletor de mês de recebimento muda **só a lista e o KPI "A receber em {mês}"**.
"A receber" e "Vencido" continuam com os totais gerais, e "Recebido no mês" é sempre
o mês atual, independentemente da seleção. Os meses e as parcelas vêm de
`mesesDeRecebimento` e `aReceberNoMes`, usando os mesmos documentos convertidos, sem
novas leituras. Se o mês escolhido sair das opções, a tela usa o primeiro mês da lista.
A busca por nome ou número filtra as duas listas, sem alterar os KPIs.

— referente a src/pages/FinanceiroPage.tsx

## src/pages/RotasPage.tsx e src/components/rotas/

Segunda tela lendo e gravando dado real. Toda a regra de rota está em `src/lib/rotas.ts` (ver
a seção própria); a tela só liga: `rotaDeHojeFixa`/`rotaDaDataFixa`/`cobrancasDaDataFixa` montam
as listas, `numerosDoArraste` diz que números gravar, `marcarVisitado`/`marcarAusente`/`desmarcar`
dizem o que mudar na marca. As gravações são `marcarNaRota` e `definirOrdensNaRota`, em
`src/data/ClientesProvider.tsx`, sem `await` e com `.catch()` empilhando em `falhas` — e a
página **renderiza** `falhas`, como `ClientesPage` e o carnê: cada tela que escreve mostra as
suas, senão a recusa do servidor, que offline chega horas depois, não aparece para ninguém.

**Zero listener novo, e nenhum valor em reais.** Tudo vem de `useClientes()`. Valor a cobrar
na rota exigiria ler o carnê de cada cliente do dia (três listeners por cliente), o que fura o
plano Spark. Quem quiser pôr "Previsto" ou "Valor" de volta nesta tela precisa antes de uma
decisão sobre custo, não só de um campo.

**A marca não lança pagamento.** Visitado, Ausente e Desmarcar mexem só nos campos de visita do
cliente (decisão de 24/09). Quem recebe dinheiro abre o carnê pelo botão "Carnê", e lá registra
o pagamento contra a venda.

> **AVISO**
> **O arrasto nasce só na alça, e só a alça tem `touch-none`.** No toque, o mesmo gesto de
> arrastar o dedo é rolar a lista: se o item inteiro tivesse `touch-action: none`, a rota de um
> dia com dezenas de clientes não rolaria mais pelo corpo do item, e o dono ficaria preso. Por isso o
> `useSortable` só ativa pelo botão da alça (`setActivatorNodeRef`), com `touch-none` e 44 px
> de alvo; o resto do item mantém o `touch-action` padrão. **Desde 30/11/2026, `TouchSensor` e
> `MouseSensor` pedem 0,3 s segurando a alça** (`delay: 300`), com 8 px de folga
> (`tolerance: 8`), antes de começar a arrastar. Decisão do Victor, para evitar mudança sem
> querer: com a ordem fixa, um arraste acidental muda o número do cliente em todos os dias. No
> toque é o que separa "segurar a alça" de "passar o dedo"; no mouse, um clique ou um puxão
> rápido na alça não vira arrasto. Até então o toque pedia 200 ms e o mouse, 8 px de distância,
> sem espera. **`PointerSensor` ficou de fora de propósito:** o plano da tarefa
> manda usar sensores de mouse e de toque separados, por causa do iPhone, que é o aparelho que
> mais importa. **Isto ainda não foi testado num iPhone** — e o emulador do DevTools não é
> garantia do comportamento de rolagem do Safari.

**O item arrastado não sai da lista.** O `DndContext` usa `restrictToVerticalAxis` e
`restrictToParentElement`, de `@dnd-kit/modifiers`: só na vertical, e só dentro do elemento pai
do item arrastado. Esse pai é o `<ul>` da lista, porque o `setNodeRef` está no `<li>` de
`ParadaDaRota` e o `Fragment` em volta dele não vira elemento no DOM. Se alguém embrulhar o
`<li>` num `<div>`, o limite passa a ser esse `<div>` e o arraste fica preso dentro do próprio
item. O separador também é um `<li>` do mesmo `<ul>`, por isso fica dentro do limite. A rolagem
automática do `DndContext` continua valendo: numa rota maior que a tela, levar o item até a borda
da janela ainda rola a página.

**"Atrasado" na rota é visita atrasada, não parcela vencida.** Em `src/lib/rotas.ts`,
`estado.atrasado` quer dizer que a data agendada passou sem "Visitado". Não tem relação com
parcela vencida (`src/lib/parcelas.ts`), que esta tela não lê de propósito (ver "Zero listener
novo" acima). O Victor confundiu os dois ao testar, e o dono vai confundir também, por isso a
tela nunca diz "atrasado" sozinho: o KPI é "Visitas atrasadas", a pill é "Visita pendente desde
{data}" e o separador é "Visitas de dias anteriores". Só os textos mudaram; no código os nomes
continuam `atrasado` e `inicioDosAtrasados`.

> **AVISO**
> **Os números de um arraste vão num único `writeBatch`.** `definirOrdensNaRota` recebe o
> retorno de `numerosDoArraste` e grava, em cada cliente, `ordemNaRota`, `subOrdemNaRota`,
> `desempateNaRota`, `atualizadoEm` e `atualizadoPor` (os dois últimos exigidos pela regra do
> cliente), num lote só, mesmo quando é um cliente só. Um arraste sem buraco desloca vários
> clientes, inclusive de outros dias, e um arraste entre iguais renumera o desempate de todos os
> iguais: gravar só parte deixaria a ordem pela metade, com dois clientes no mesmo número sem
> querer ou um bairro misturado com o seguinte. `null` vira `deleteField()`, porque a regra
> recusa `0` e `null`, e `ordemNaRota` `null` apaga os três, porque a regra recusa subnúmero e
> desempate sem ele (ver "Ordem fixa na rota", na seção de `firestore.rules`). Sem `await`, com
> `.catch()` empilhando "Não foi possível salvar a nova ordem da rota." em `falhas`.
>
> `ordemPorDia` e `ordemDoDia` não são mais lidos para a ordem nem gravados por este app.
> Continuam no tipo `Cliente`, no backup e na regra, porque aparelhos com o app anterior ainda
> os gravam.

**O separador "Visitas de dias anteriores" marca o início do bloco de atrasados, e a posição
vem da lib.** `rotaDeHojeFixa` devolve os itens e `inicioDosAtrasados`, e a tela desenha o
separador antes desse índice. Os blocos são decididos por `estado.atrasado` e `estado.ausenteEm`,
não pelo número: um atrasado com número 1 continua abaixo do separador, a menos que tenha sido
marcado ausente em dia anterior; esse fica na seção do dia, sem seção própria (ver "Ausente de dia
anterior", na seção de `src/lib/rotas.ts`). **O arraste só vale dentro do próprio
bloco:** soltar um cliente do dia no bloco de atrasados, ou o contrário, não grava nada, e o
item volta ao lugar. Dentro do bloco, a tela passa a `numerosDoArraste` só os clientes daquele
bloco, com os índices contados a partir do início dele. Até 30/11/2026 o separador vinha de
`inicioDoBlocoDeAtrasados` e da faixa de chaves `BASE_ATRASADO`, e um cliente do dia solto no
bloco parava logo acima dele; isso deixou de valer.

**`hoje` é calculado a cada renderização, e a data escolhida nasce `null`.** `null` significa
"hoje", então um app deixado aberto na virada da meia-noite passa a mostrar a rota do dia novo
em vez de ficar parado no dia que já acabou. Escolher hoje no calendário volta a `null`;
escolher outra data grava a string `'YYYY-MM-DD'` dela. Só hoje mostra marcas e KPIs
(`rotaDeHojeFixa`, em dois blocos); qualquer outra data é planejamento (`rotaDaDataFixa`, um
bloco só). As duas gravam pelo mesmo `numerosDoArraste`, porque o número é um só por cliente.

**O calendário vai só do mês atual ao seguinte.** `mesVisivel` nasce no mês de hoje;
"Próximo mês" só funciona no mês atual e abre o dia 1 do seguinte, "Mês anterior" só no
seguinte e volta para `null` (hoje). A contagem de cada data vem de `contagemPorData` do
mês visível, que conta um cliente uma vez por data mesmo quando 30 e 31 caem juntos.

**A ordem é uma só por cliente, para todos os dias (desde 30/11/2026).** Arrastar em 20/10
muda o `ordemNaRota` do cliente, que vale em qualquer dia em que ele apareça, inclusive na rota
de hoje. Por isso a nota do planejamento diz "O número de cada cliente vale para todos os dias
da rota": sem ela, o dono acharia que ajustou só uma data. Até 30/11 a ordem era por dia do mês
(`ordemPorDia['5']` valia para 5/10 e 5/11) e a nota dizia "A ordem vale para este dia em todos
os meses"; isso deixou de valer.

**"Não cabe mais número nesta posição. Libere números em outros clientes."** aparece quando
`numerosDoArraste` devolve `null` (a conta passaria de 9999, de 999 no subnúmero ou de 999
iguais), e some no arraste seguinte. O `[]` de "nada muda" não avisa nada. **No dia do deploy
ninguém tem número**, então todos aparecem no grupo sem número, pelo número do cliente; é
esperado, e o dono numera aos poucos.

**Número repetido é permitido, e a tela não avisa (pedido do dono em 01/12/2026).** Isso revogou
a decisão de 30/11/2026 de número único: saíram o erro "O número X já é de Fulana" no balão, a
pill "Número repetido" do card (`numerosRepetidos` e a prop `repetido` de `ParadaDaRota`) e o
aviso de lista não sincronizada no balão, que só existia para a conferência de repetido. A
sugestão do balão continua só com a lista `confiavel`. O botão do card mostra
`formatarOrdemNaRota` ("1", "1.1"), e o `aria-label` usa o mesmo texto.

> **AVISO**
> **O balão grava só o que `lerOrdemNaRota` devolve, nunca `Number(texto)`.** "2.5" é
> `{ ordemNaRota: 2, subOrdemNaRota: 5 }`; `Number('2.5')` daria 2,5, que a regra recusa, e
> offline essa recusa chega horas depois, longe de quem digitou. A vírgula vale como ponto
> ("1,1"), porque o teclado do iPhone em português mostra vírgula. Texto que não é lido nunca
> tira o número: só o campo vazio e "Tirar o número" mandam `ordemNaRota` `null`. Quando o número
> completo muda, o desempate vai a `null`, e o cliente entra no fim dos iguais; sem mudança,
> nada é gravado, mesmo escrito de outro jeito (" 3,1 " para quem já tem 3.1).

**A grade de 7 colunas cabe em 375 px.** Cada célula tem `min-h-11` e nenhuma largura
mínima; com o recuo da página e `gap-1.5`, sobram cerca de 44 px por coluna, o bastante para
"30", a contagem e "HOJE" em 10 px. Pôr largura mínima ou texto maior na célula faz a página
rolar para o lado no celular.

**O botão Ausente some quando o cliente já está ausente hoje.** Reenviá-lo só regravaria os
mesmos valores (e trocaria `atualizadoEm`); o que resta a fazer é Visitado ou Desmarcar. O item
visitado fica esmaecido só no texto — alça e botões continuam com contraste pleno.

> **AVISO**
> Não há estado otimista local da ordem: ao soltar, a lista só se reordena quando o snapshot
> do cache local volta do Firestore (alguns milissegundos). Pode haver uma piscada, com o
> item voltando ao lugar antes de ir ao destino. **Não foi observado ainda.** Se aparecer,
> a correção é segurar a ordem na tela até o snapshot chegar — e não gravar duas vezes.

— referente a src/pages/RotasPage.tsx, src/components/rotas/ e, em src/data/ClientesProvider.tsx, `marcarNaRota` e `definirOrdensNaRota`

## src/pages/EquipePage.tsx

Nascido em 19/11/2026. O padrão visual da tela está em `docs/padrao-ui.md`, seção Equipe; aqui
fica o que não aparece olhando a tela.

> **AVISO**
> **Um `<dialog>` dentro do outro fecha os dois.** No React 19, fechar um `<dialog>` aninhado
> na árvore do React dispara também o `onClose` do `<dialog>` de fora: o evento `close` não
> borbulha no DOM, mas o React o propaga pelos componentes pais. Foi conferido num teste
> descartável em 19/11/2026. Por isso a `ConfirmarDesativacao` é renderizada **ao lado** do
> `ModalDeFormulario` do `GerenciarFuncionario`, num fragmento, e não como filha dele. Se ela
> ficasse dentro do card, tocar em "Voltar" na confirmação fecharia o card junto. O teste
> `Voltar fecha só a confirmação, sem desativar, e o card continua aberto`, em
> src/pages/EquipePage.test.tsx, garante isso. Vale para qualquer confirmação nova aberta de
> dentro de um modal.

— referente a src/pages/EquipePage.tsx, `GerenciarFuncionario` e `ConfirmarDesativacao`

## src/components/clientes/FormularioCliente.tsx

Usa `<dialog>` com `showModal()`, que entrega de graça o que daria um bom punhado de
código: armadilha de foco, `Esc` para fechar, fundo inerte e `::backdrop`. Não entra
biblioteca de modal no projeto por causa disto.

O componente **não tem prop `aberto`**: quem chama monta e desmonta. O estado do formulário
zera porque o componente morre, não por um efeito de reset — e efeito de reset seria
`setState` síncrono dentro de `useEffect`, que o `react-hooks/set-state-in-effect` recusa e
que custa um render a mais por abertura.

> **AVISO**
> O campo de número usa `inputMode="numeric"`, **nunca `type="number"`**. O `type="number"`
> aceita `e`, `+` e `-` como conteúdo válido, muda de valor com a roda do mouse por cima do
> campo, e ainda assim entrega uma string no `value`. Nada disso é o que se quer de um campo
> que é a identidade do cliente e é imutável depois de gravado.

Quando cada erro aparece não é detalhe de gosto:

- **Número** mostra erro assim que o campo tem conteúdo. É a única checagem cujo valor está
  em falhar cedo — descobrir a duplicata no primeiro campo poupa preencher o resto para
  levar o bloqueio no fim.
- **Os outros campos** só mostram erro depois do `blur` ou de uma tentativa de salvar.
- **O CPF depende disso.** `situacaoCpf` devolve `incompleto` com menos de 11 dígitos, então
  erro ao vivo gritaria "CPF incompleto" desde o primeiro número digitado — que é o
  comportamento que ensina qualquer usuário a ignorar aviso.

O `maxLength` de cada campo sai de `LIMITES_CLIENTE`, a mesma constante que a validação usa,
que por sua vez espelha `firestore.rules`. Estourar limite offline não dá erro na hora, dá
rollback silencioso dias depois.

Sem a prop `cliente`, o formulário continua no modo de cadastro. Com ela, nasce preenchido
por `entradaDoCliente` e usa `validarEdicaoCliente`: as mesmas validações dos dados do
cadastro, sem conferir número ou mostrar `avisoDeConferencia`. O número é fixo por decisão
do dono, então aparece só no subtítulo, nunca como campo de edição; o foco inicial vai para
Nome. O seletor de dias de visita aparece no cadastro e na edição, depois do endereço.

Salvar chama `criarCliente` ou `editarCliente` sem `await` — ver o AVISO do
`ClientesProvider` sobre Promise que não resolve offline. O formulário guarda o cliente da
abertura para comparar os dados: mudanças posteriores do listener não substituem essa
base. Salvar sem alteração fecha sem escrita e preserva carimbo e autoria. Com alteração,
o update leva só os campos modificados e seus derivados, preservando mudanças de outro
aparelho em campos que o dono não editou. Mudanças simultâneas no mesmo campo continuam
sujeitas a last-write-wins. A edição recompõe `nomeBusca` de `nome` e preserva `numero`,
`cadastradoEm`, `criadoEm` e `arquivado`.

A página monta o formulário com `key={cliente.id}`: trocar a rota com ele aberto remonta
o estado para o cliente novo. `editarCliente` devolve `false` se faltar `businessId`; nesse
caso o formulário fica aberto e mostra o motivo. `true` indica que pode fechar, por não
haver mudanças ou porque a escrita entrou na fila, nunca confirmação do servidor.

Apagar um opcional **remove o campo do documento**, nunca grava string vazia. Telefone e
CPF removem também seus pares de dígitos; texto sem dígitos preserva o texto e remove o
derivado antigo. `montarEdicaoCliente` devolve `definir` e a lista `remover` sem importar o
SDK: o provider converte a lista em `deleteField()`, acrescenta `serverTimestamp()` em
`atualizadoEm` e empilha a rejeição em `falhas` pelo `.catch()`.

— referente a src/components/clientes/FormularioCliente.tsx, arquivo inteiro

## src/data/useCarne.ts

Três listeners por cliente aberto — `sales`, `installments` e `payments` —, cada um filtrado
por `clientId`. O hook é consumido pela página do cliente e pelo painel desktop da lista;
cada instância monta e encerra suas assinaturas. O `ClientesProvider`, por sua vez, é
compartilhado via contexto, inclusive com o selo de sincronização do shell.

**A consulta filtra por `clientId` e nada mais; a ordenação é em memória.** Somar um
`orderBy` a um `where` exigiria índice composto declarado e publicado, e o
`firestore.indexes.json` está vazio de propósito. Com poucas vendas por cliente, ordenar em
memória custa nada e economiza um artefato de infraestrutura para manter.

> **AVISO**
> Carregamento **não** é contador regressivo. A primeira versão usava `faltam = 3` e
> decrementava a cada snapshot, o que quebra com `includeMetadataChanges: true`: os três
> listeners são independentes, e `sales` pode disparar três vezes antes de `payments` disparar
> uma. O contador chegaria a zero com uma coleção ainda vazia, e a tela diria "sem parcelas"
> para um carnê que existe. Agora marca **qual** coleção chegou, por cliente.

> **AVISO**
> Ao trocar de cliente, o estado anterior continua em memória até os novos snapshots
> chegarem — e mostrar o carnê do cliente errado é pior do que mostrar carnê nenhum. Por isso
> o memo **filtra tudo por `clientId`** antes de montar: dado do cliente anterior simplesmente
> não passa. A mesma chave por cliente vale para o carregamento, então trocar de cliente volta
> a "carregando" em vez de exibir o carnê de outra pessoa.

O `useMemo` recalcula `dataLocalISO(new Date())` a cada mudança das listas. A consequência é
que o atraso só é reavaliado quando algum dado muda — se o app ficar aberto atravessando a
meia-noite, os dias de atraso continuam os de ontem até a próxima escrita ou sincronização.
Aceitável hoje; quando incomodar, o conserto é um estado com o dia civil corrente.

`cancelarVenda` segue o molde de `cancelarPagamento`: `updateDoc` sem `await`, com `.catch`
empilhando em `falhas`. Os campos vêm de `montarCancelamentoVenda`, que já entrega
`atualizadoPor`; `atualizadoEm` vai como `serverTimestamp()` porque a regra exige
`atualizadoEm == request.time` em todo update. Só o documento da venda muda — parcelas e
pagamentos ficam como estão. A venda sai do saldo e das vencidas porque `montarCarne` zera o
resumo dela e `saldoDoCliente` a ignora, e **cancelar a venda não estorna pagamento**
(decisão de 24/09/2026): estornar continua sendo `cancelarPagamento`, lançamento por
lançamento. A regra só aceita `cancelada` indo de `false` para `true`, com `canceladaEm`
congelado depois disso; a tela esconde o botão numa venda já cancelada
(`podeCancelarVenda`) para não oferecer uma segunda escrita que seria recusada.

> **AVISO**
> `paraVenda` copia campo por campo, não espalha `dados`. Campo novo em `sales` que não
> entrar ali existe no cache e no servidor, mas a tela nunca o vê — foi o caso de `cancelada`
> e `canceladaEm`, que a regra já aceitava antes de `paraVenda` mapeá-los: uma venda
> cancelada continuaria cobrando.

### Carnê não baixado e carnê incompleto neste aparelho (T7)

Com dois aparelhos (notebook e iPhone, 24/09/2026), o cache de um não sabe o que o outro
lançou. Os três listeners só baixam o carnê de um cliente quando ele é aberto online, então
abrir offline um cliente nunca aberto antes devolve três listas vazias vindas do cache.

> **AVISO**
> Lista vazia do cache **não** é "nenhuma venda". A tela dizia "Nenhuma venda registrada"
> e oferecia "Nova venda" para um cliente que tinha carnê no outro aparelho — e o dono
> lançaria a mesma venda de novo. Agora `confianca` vem de `confiancaDaLista` (o mesmo de
> `src/lib/sync.ts`, sem mudança) e, com lista vazia e confiança `parcial`, a tela troca o
> vazio por um aviso. "Nova venda" continua disponível e o formulário repete o aviso:
> **avisa, não bloqueia**, porque bloquear impediria vender offline num aparelho que nunca
> sincronizou, que é justamente o caso de uso.

A memória de "já li este carnê do servidor neste aparelho" é **por cliente**, não por
coleção inteira como a do `ClientesProvider`: os listeners são por `clientId`, e ter baixado
o carnê da Maria não diz nada sobre o do João. Fica em
`localStorage['crediario:carnes-sincronizados:<businessId>']`, um JSON com a lista de
`clientId`. Um cliente entra na lista quando as **três** coleções dele estão ao mesmo tempo
com `fromCache: false` — `sales` do servidor com `installments` ainda do cache não é carnê
baixado. Grava uma vez por cliente e por assinatura, em `try/catch`; a cópia em estado
existe para o `useMemo` reagir, e a leitura inicial é no inicializador do `useState`, pelo
mesmo motivo do `ClientesProvider`. `fromCache` sozinho não serve de alarme pela mesma razão
de `src/lib/sync.ts`: offline é o caso comum, e um carnê já baixado não pode virar aviso.

> **AVISO**
> `doCache` é **por coleção**, na mesma chave por cliente do `prontos`. A versão anterior
> guardava um `doCache` só, sobrescrito pelo último listener que disparasse: `payments` do
> servidor apagava o `fromCache: true` de `installments`. Enquanto só o `estadoSync` do
> carnê o lia (nenhum selo consome esse), a mentira não aparecia; agora `confianca` depende
> dele, e um `doCache` falso daria `confiavel` e esconderia o aviso com parcelas ainda vindas
> do cache. O `doCache` do carnê é verdadeiro se qualquer uma das três coleções do cliente
> aberto estiver no cache ou ainda sem snapshot.

O outro lado é o cache **parcial**: a venda chegou, parte das parcelas não. `montarCarne`
somava só o que chegou e podia chamar de **quitada** uma venda com parcelas em aberto no
servidor. Por isso a contagem vem de `venda.numeroParcelas`, nunca de `parcelas.length`:
`completa` é `parcelas presentes >= numeroParcelas`, e venda não cancelada e incompleta
nunca é quitada — a situação vira "Incompleta neste aparelho" e a tela avisa, acima dos
indicadores, que o saldo pode estar menor do que o real. Venda cancelada fica fora desse
aviso: já não entra no saldo.

— referente a src/data/useCarne.ts

## src/data/ClientesProvider.tsx

O listener compartilhado de **clientes**, montado no `AppShell` autenticado, com
`businessId` resolvido e acesso `liberado`, para que lista, formulário, Rotas, Financeiro e selo reutilizem a
mesma assinatura. `orderBy('numero')` usa o índice automático de campo único;
`firestore.indexes.json` continua vazio de propósito. Há outros `onSnapshot`:
`AcessoProvider` monta um no próprio documento de `membros` de quem não é dono (ver a seção
[src/lib/acesso.ts e src/data/AcessoProvider.tsx](#srclibacessots-e-srcdataacessoprovidertsx)),
`useCarne` monta três por cliente aberto (página ou painel desktop), e
`useCarneDaEmpresa` monta os das coleções pedidas enquanto Financeiro ou exportação
estiverem abertos. Cada efeito devolve o encerramento de suas assinaturas.

> **AVISO**
> `{ includeMetadataChanges: true }` **não é opcional**. Sem ele o snapshot não dispara
> quando a única mudança é `hasPendingWrites` virando `false`, e o selo fica preso em
> "Alterações pendentes" para sempre depois de sincronizar. O bug não aparece online e
> rápido: aparece depois de uma escrita offline que sincroniza mais tarde.

> **AVISO**
> **Nunca `await` num `setDoc`/`updateDoc` deste projeto.** Offline a Promise fica pendente
> por tempo indeterminado — ela não rejeita, só não resolve —, e `await` trava o formulário
> sem mensagem nenhuma. O cache local já foi atualizado de forma síncrona antes disso, então
> a tela pode fechar na hora. Chamar sem `await`, com `.catch()`.

> **AVISO**
> A rejeição chega tarde e faz **rollback silencioso**: se o servidor recusar a escrita
> (regra), o SDK desfaz o documento no cache e o cliente some da lista dias depois, sem
> aviso. Por isso o `.catch()` empilha em `falhas`, que a tela renderiza.
>
> **`falhas` só vive na memória do provider/hook montado.** Fechar o app perde esse estado e
> os callbacks da sessão; reabrir não recupera a recusa de uma escrita daquela sessão.
> Não há registro persistente nem coleção `erros` no MVP. Uma futura coleta de erros só
> registraria o que conseguisse observar: sozinha, não detectaria recusas entre sessões.
> A recuperação dessa recusa invisível fica fora do MVP; não tratá-la como resolvida por
> uma "etapa 6" de coleta.

`serverTimestamp()` materializa como `null` no cache local até o servidor confirmar — por
isso `criadoEm` e `atualizadoEm` são `Timestamp | null` no tipo `Cliente`. Tratar como
`Timestamp` puro quebra na primeira escrita offline.

`id` e `pendente` no tipo `Cliente` são derivados do snapshot, não campos do documento:
`pendente` é `metadata.hasPendingWrites`, e é o que a lista usa para marcar o que ainda não
subiu.

A chave `crediario:sincronizou:<businessId>` no `localStorage` é a memória de já ter lido do
servidor neste aparelho, gravada na primeira vez que chega um snapshot com
`fromCache: false`. É o que alimenta `confiancaDaLista` — ver a armadilha do
`src/lib/sync.ts` para por que `fromCache` sozinho não basta.

O efeito não chama `setState` de forma síncrona: `carregando` já nasce `true` e
`jaSincronizou` é lido no inicializador do `useState`. Além de satisfazer o
`react-hooks/set-state-in-effect`, evita um passe de render extra a cada montagem.

— referente a src/data/ClientesProvider.tsx, arquivo inteiro

## src/lib/acesso.ts e src/data/AcessoProvider.tsx

Nascidos em 19/11/2026. O `AppShell` monta o `AcessoProvider` por fora de tudo e decide pelo
estado dele: `carregando` mostra "Carregando…", `sem-acesso` mostra a mensagem e o botão de
sair, e só `liberado` monta o `ClientesProvider` e o layout.

**O dono é reconhecido pelo UID literal, sem ler nada.** `ehDonoNoApp(uid, businessId)`
espelha `ehDono() || ehTesteNoTreino(businessId)` do `firestore.rules`: o dono em qualquer
loja, a conta de testes só na `loja-treino`. Para essas duas contas o provider entrega
`liberado` com `PERMISSOES_DO_DONO` no primeiro render, sem listener. É o que mantém o app do
dono igual ao de antes: abre offline na hora, sem depender de cache de documento nenhum, e não
gasta leitura. A contrapartida é o UID morar em três lugares — ver o AVISO de troca do dono na
seção [firestore.rules](#firestorerules).

> **AVISO**
> **Ausente no cache não é "sem cadastro".** `acessoDoMembro()` só devolve `sem-cadastro`
> quando o snapshot sem documento veio do **servidor**. Sem documento e `fromCache: true`
> continua `carregando`: o cache local pode simplesmente nunca ter recebido o documento —
> primeira abertura no aparelho, ou cache apagado. Tratar isso como `sem-cadastro` trancaria
> o funcionário para fora a cada abertura, até o servidor responder, e para sempre se estiver
> offline. O preço é o outro lado: funcionário que nunca abriu o app online neste aparelho, e
> abre offline, fica em "Carregando…" até a conexão voltar.

Quem já abriu online tem o documento no cache persistente, e o snapshot do cache já libera:
documento presente vale o que diz, venha de onde vier. `ativo` é lido com `=== true`, como a
regra lê `.get('ativo', false) == true`: campo ausente ou que não é bool é `desativado`. Cada
permissão vale `true` só se for exatamente `true`; o resto, inclusive mapa ausente, vale
`false`. As permissões só escondem telas — ver o AVISO "As permissões não são barreira de
segurança" em [firestore.rules — membros](#firestorerules--membros).

Erro do listener vira `sem-acesso` com motivo `erro`, e a tela mostra a mesma mensagem de
`sem-cadastro`: "Esta conta não tem acesso a esta loja." O Firestore encerra o listener depois
do erro; quem tenta de novo é a próxima abertura do app.

O funcionário lê o próprio documento mesmo desativado (a leitura depende só do uid), então o
`ativo: false` gravado pelo dono chega como snapshot ao app aberto e a tela fecha, desmontando
o `ClientesProvider`. Offline, isso só acontece quando a conexão voltar.

Sem `usuario` ou sem `businessId`, o provider não assina nada e fica em `carregando`. Dentro do
`RequireAuth` isso não acontece; é só para o tipo.

O estado lido fica marcado com a chave `businessId/uid`, e o que pertence a outra chave é
ignorado na leitura, como no `useCarneDaEmpresa`: trocar de conta ou de empresa volta a
`carregando` em vez de mostrar o acesso anterior, e o efeito não chama `setState` de forma
síncrona (`react-hooks/set-state-in-effect`). `{ includeMetadataChanges: true }` pelo mesmo
motivo do `ClientesProvider`.

**Custo no plano Spark.** Um listener num documento só, para quem não é dono: 1 leitura ao
abrir online, mais 1 a cada atualização desse documento. A regra de leitura de `membros` não
chama `membroAtivo()`, então esse listener não paga a leitura extra da regra; ela continua
sendo cobrada nas requisições do funcionário às quatro coleções. O dono não paga nada.

— referente a src/lib/acesso.ts, `ehDonoNoApp()` e `acessoDoMembro()`;
src/data/AcessoProvider.tsx; src/components/layout/AppShell.tsx

## src/data/criarContaDeFuncionario.ts

Nascido em 19/11/2026. Cria a conta do funcionário no Firebase Auth e devolve o uid, que é o
id do documento em `membros`.

**Por que existe uma segunda instância.** `createUserWithEmailAndPassword` não só cria a
conta: ele entra nela. Na instância principal (o `auth` de `src/lib/firebase.ts`), o dono
sairia da própria conta no meio do cadastro e o app passaria a rodar como o funcionário. Por
isso a criação usa outra instância do app, `initializeApp(configuracaoFirebase,
'cadastro-de-funcionario')`, com Auth próprio criado por `initializeAuth(app, { persistence:
inMemoryPersistence })`, e termina com `signOut` nela, num `finally`. Com a persistência em
memória, a sessão do funcionário nunca é gravada no aparelho do dono. A instância nasce no
primeiro cadastro, não ao abrir o app.

> **AVISO**
> **`initializeAuth` lança se for chamado de novo no mesmo app**, a mesma armadilha de
> [src/lib/firebase.ts](#srclibfirebasets-1). O Auth secundário fica num cache do módulo.
> Se o módulo recarregar (HMR) com o app ainda em `getApps()`, o `initializeAuth` lança e o
> código usa `getAuth(app)`, que devolve a instância existente em vez de criar outra.

**Um `signOut` que falha só avisa.** A falha vai para o console com `console.warn`, e o uid
volta mesmo assim. Se a falha ao sair fizesse a função rejeitar, o hook concluiria que a conta
não foi criada, e ela ficaria órfã sem ninguém saber. A sessão que sobra fica em memória, numa
instância que só serve para cadastrar.

> **AVISO**
> **Conta órfã.** Criar a conta e gravar o membro são duas operações em serviços diferentes,
> sem transação entre elas. A conta vem primeiro, porque o uid é o id do documento, e o
> `setDoc` em `membros/{uid}` vai depois, sem `await`. Se a regra recusar esse documento, a
> conta existe e não tem acesso: o funcionário entra e vê "Esta conta não tem acesso a esta
> loja.", e um novo cadastro com o mesmo e-mail falha com "Este e-mail já tem conta.". Para
> resolver, apague a conta desse e-mail no console do Firebase (Authentication → Usuários) e
> cadastre o funcionário de novo pelo app. A mensagem de erro do `useEquipe` já diz isso.

> **AVISO**
> **A criação de contas precisa estar ligada no console.** Em Authentication → Configurações →
> Ações do usuário, a opção "Ativar criação (inscrição)" tem de estar marcada. Desmarcada, o
> login continua funcionando, mas `createUserWithEmailAndPassword` falha com
> `auth/admin-restricted-operation` e nenhuma conta nasce pelo app, só pelo console. A
> configuração fica no projeto do Firebase, não no repositório: estava desligada até
> 19/11/2026, e o primeiro cadastro pela tela Equipe falhou por isso. Ligada, qualquer pessoa
> com a chave web pública pode criar uma conta no Auth, mas essa conta não tem acesso a dado
> nenhum: a regra só libera o dono, a conta de testes na `loja-treino` e quem tem documento
> ativo em `membros`, que só o dono grava. `mensagemDoErroDeCadastro()` traduz esse código
> para a tela dizer onde ligar.

**Emuladores.** Com `VITE_USE_FIREBASE_EMULATORS=true`, o Auth secundário é ligado ao
emulador (`connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })`)
logo depois de criado, com a mesma condição e o mesmo endereço do Auth principal em
`src/lib/firebase.ts`. Sem isso, com `npm run emu`, a conta iria para o Auth de verdade do
projeto e o membro só para o emulador. Quando a instância é reaproveitada por `getAuth(app)`,
ela não é conectada de novo, porque já foi conectada quando nasceu. No SDK 12, repetir a
chamada com o mesmo endereço não faz nada, mas ligar ao emulador um Auth que já fez
requisições, ou trocar o endereço, lança `auth/emulator-config-failed`.

— referente a src/data/criarContaDeFuncionario.ts, `obterAuthDoCadastro()` e
`criarContaDeFuncionario()`; `configuracaoFirebase` em src/lib/firebase.ts

## src/data/useEquipe.ts

Nascido em 19/11/2026. É um hook, não um contexto, porque só a tela de equipe o consome. Monta
um listener em `businesses/{businessId}/membros`, com `orderBy('nome')` e
`{ includeMetadataChanges: true }`, só enquanto quem o consome estiver montado. Trocar de
empresa volta a `carregando`, como no `useCarneDaEmpresa`. Cada membro chega com o uid (o id
do documento) e com `pendente` (`hasPendingWrites`). `ativo` e as permissões são lidos com
`=== true`, como em `acessoDoMembro()`. A ordenação por um campo só usa o índice automático, e
`firestore.indexes.json` continua vazio.

**`cadastrar(entrada)` devolve a mensagem de erro ou `null`.** É a única ação do app que
espera o servidor (`await`), e espera só a criação da conta, porque sem o uid não há onde
gravar o membro. Com `navigator.onLine === false`, a ação recusa antes de tentar ("Sem
internet. Criar a conta precisa de conexão."). Um erro do Auth vira a mensagem de
`mensagemDoErroDeCadastro()`. Nos dois casos nada é gravado e a mensagem volta para o
formulário, que pode continuar aberto. `null` quer dizer que a conta foi criada e que o
documento do membro entrou na fila do Firestore, ainda sem confirmação do servidor: o `setDoc`
segue o padrão do projeto, sem `await` e com `.catch()`. A conta é criada com o e-mail já
normalizado por `montarCamposMembro`, o mesmo que vai para o documento.

`alterarPermissoes(uid, permissoes)` e `definirAtivo(uid, ativo)` fazem `updateDoc` com
`atualizadoEm: serverTimestamp()` e `atualizadoPor: identificarDispositivo()`, sem `await`. As
permissões passam por `copiarPermissoes()`, que grava só as três chaves.

> **AVISO**
> **`erro` junta duas coisas:** a falha de leitura do listener ("Não foi possível carregar a
> equipe.") e a última gravação recusada pelo servidor (cadastro, permissões, ativar ou
> desativar). Quando há as duas, a recusa da gravação aparece no lugar da falha de leitura. Ela
> não some quando chega outro snapshot, não há ação para descartá-la e ela não é separada por
> empresa: só some quando o hook desmonta, ou seja, quando se sai da tela. Como as `falhas` dos
> outros hooks, vive só na memória, e fechar o app perde a recusa.

**Custo no plano Spark.** Um listener na coleção `membros` inteira, só com a tela aberta: 1
leitura por membro ao abrir online, mais 1 a cada documento alterado. A regra de leitura de
`membros` não chama `membroAtivo()` (o dono passa por `ehDono()`), então não há leitura extra
da regra.

— referente a src/data/useEquipe.ts

## src/lib/equipe.ts

Nascido em 19/11/2026. A validação espelha `match /membros/{uid}` do `firestore.rules`, porque
toda restrição da regra precisa existir também no formulário — ver
[src/lib/venda.ts — a regra recusa, mas offline ninguém fica sabendo](#srclibvendats--a-regra-recusa-mas-offline-ninguém-fica-sabendo).
Os números ficam em `LIMITES_MEMBRO`.

- `nome`: de 1 a 80 caracteres depois do `trim`, e é o valor sem os espaços das pontas que vai
  para o documento. A regra mede o que chega.
- `email`: validado já normalizado, sem espaços nas pontas e em minúsculas, como
  `montarCamposMembro` grava. Aceita até 254 caracteres, no padrão da regra,
  `^[^@\s]+@[^@\s]+$`. O `\s` do JavaScript recusa mais espaços que o do RE2 da regra, que só
  conhece os espaços ASCII; por isso o que passa aqui também passa lá. O mínimo de 3
  caracteres da regra já vem do próprio padrão.
- `permissoes`: exatamente `financeiro`, `caixaDoDia` e `exportar`, os três bool, que é o que
  `hasOnly` e `hasAll` exigem na regra. `montarCamposMembro` e o `alterarPermissoes` do hook
  gravam por `copiarPermissoes()`, que monta um objeto novo só com as três chaves. Um objeto
  com mais chaves que o tipo `Permissoes` passaria pelo TypeScript e seria negado pela regra.
- `senha`: 6 caracteres ou mais, o mínimo do Firebase Auth. Não passa por `trim` e nunca vai
  para o Firestore: `montarCamposMembro` não a copia, e há teste para isso.

`mensagemDoErroDeCadastro(codigo)` traduz os códigos do Auth com um `switch`, e não com um
objeto indexado, para que um código como `constructor` não devolva algo do protótipo. Há teste
para isso. Traduz cinco códigos: e-mail já usado, e-mail inválido, senha fraca, sem internet e
`auth/admin-restricted-operation`, a criação de contas desligada no console (ver
[src/data/criarContaDeFuncionario.ts](#srcdatacriarcontadefuncionariots)). Qualquer outro
código vira "Não foi possível criar a conta.", e o código real fica no console do navegador,
na linha `[equipe] A conta não foi criada.`.

— referente a src/lib/equipe.ts, `validarNovoMembro()`, `montarCamposMembro()`,
`copiarPermissoes()` e `mensagemDoErroDeCadastro()`

## src/lib/exportacao.ts

A exportação **não é conveniência: é o único backup que os dados vão ter.** Não há
importação de planilha, não há credencial administrativa, e os ~700 clientes do caderno vão
existir só no Firestore. Tratar este arquivo como acessório é o caminho para descobrir, no
pior dia possível, que não havia backup nenhum.

> **AVISO**
> `situacaoExportacao` **bloqueia** quando a confiança da lista é `desconhecida` e **grita**
> quando é `parcial`. É a mesma `ConfiancaDaLista` do formulário, e aqui ela pesa mais:
> exportar de um aparelho que nunca sincronizou produz um arquivo com 3 dos 700 clientes,
> com cara de backup completo. **Backup silenciosamente incompleto é pior que backup
> nenhum**, porque a pessoa para de procurar.

Dois detalhes do CSV que parecem frescura e não são:

- **BOM UTF-8 (`﻿`) no início.** Sem ele o Excel em pt-BR abre o arquivo em ANSI e
  "João" vira "JoÃ£o" em toda a planilha.
- **Separador `;`, não vírgula.** O Excel configurado em pt-BR usa ponto e vírgula como
  separador de lista; com vírgula ele joga a linha inteira numa coluna só.

`arquivado` sai como `sim`/`não` no CSV porque quem lê é o dono. Isso torna o CSV um
documento de leitura, não fonte de restauração — para restaurar é o JSON, e a tela diz isso.

O JSON monta o objeto **campo a campo em vez de espalhar o cliente**. O tipo `Cliente` carrega
`pendente`, que é estado de tela derivado de `metadata.hasPendingWrites` e não tem o que
fazer dentro de um backup. O `id` entra de propósito: é o identificador do documento, e uma
restauração futura precisa dele. O envelope tem `versao` para que um formato novo seja um
ramo na leitura, não uma adivinhação.

Os oito campos de rota do cliente entram explicitamente no JSON: `diasDeVisita`,
`rotaDesde`, `ordemPorDia`, `ordemDoDia`, `ultimaMarca`, `ultimaMarcaEm`, `ultimoVisitado`
e `visitadoAnterior`. `ausenteAnterior` também entra, ao lado de `visitadoAnterior`, e fica fora do
CSV. Como o objeto é montado campo a campo, campo novo de cliente precisa
ser acrescentado aqui também; caso contrário, fica fora do único backup.

`criadoEm` e `atualizadoEm` viram `null` quando a escrita ainda não subiu — é o mesmo
`serverTimestamp()` que só materializa no servidor. O arquivo registra `null` em vez de
inventar data, e a tela avisa quantos cadastros estão nessa situação.

**Desde a versão 2 do envelope (13/10/2026) o JSON leva o carnê.** O formato passou de
`crediario-clientes` para `crediario-backup`, `quantidade` virou `quantidades`
(`clientes`, `vendas`, `parcelas`, `pagamentos`) e o arquivo passou a se chamar
`crediario-backup-AAAA-MM-DD.json`. Um backup só de clientes devolveria os nomes e perderia
quem deve quanto — justamente o que não existe em lugar nenhum fora do Firestore. O CSV
continua só de clientes: é documento de leitura, não de restauração.

Vendas, parcelas e pagamentos entram **crus**, ao contrário dos clientes: `{ id, ...campos }`
com tudo o que o documento tiver, passado por `serializar`, que só troca o que tem
`toDate()` (Timestamp) por ISO. Campo desconhecido entra sem ninguém mexer aqui — `cancelada`,
dias de visita, o que vier. Montar campo a campo, como nos clientes, faria o backup perder em
silêncio todo campo novo até alguém lembrar deste arquivo.

> **AVISO**
> A confiança do carnê pesa sobre o JSON do mesmo jeito que a dos clientes:
> `situacaoDoBackup` **bloqueia** com `desconhecida` e **grita** com `parcial`. Bloqueia
> também quando a leitura do carnê deu erro — sem isso, um `permission-denied` em `sales`
> produziria um backup de clientes com zero vendas e cara de completo, e o aparelho que já
> sincronizou alguma vez ainda diria `confiavel`. `conferenciaDoCarne` soma o
> `numeroParcelas` das vendas e compara com as parcelas presentes: diferença em qualquer
> direção vira alerta, porque falta parcela (carnê incompleto) ou falta venda (parcela
> órfã). O CSV não depende de nada disso.

— referente a src/lib/exportacao.ts e src/components/clientes/ExportarClientes.tsx

> **AVISO**
> No Safari do iOS, principalmente no app instalado na Tela de Início, o `<a download>`
> com URL de blob pode navegar para o arquivo ou deixar o download pendurado. Sem barra
> do navegador e botão de voltar, o dono fica preso numa página carregando sem fim.
> Por isso, CSV e JSON usam a folha de compartilhamento **somente no iOS**, quando
> `navigator.canShare({ files: [arquivo] })` permite: ela oferece Salvar em Arquivos,
> WhatsApp e e-mail, inclusive para guardar o backup fora do celular. A identificação
> inclui iPad em modo desktop (`MacIntel` com mais de um ponto de toque). Desktop e
> Android continuam com download, mesmo quando suportam compartilhar arquivos.
>
> O `File` é montado de forma síncrona e `navigator.share` é chamado na mesma volta do
> clique, sem `await` antes: a API exige o gesto do usuário. O diálogo de exportação só
> fecha quando a Promise resolve ou rejeita. Durante a entrega, os dois botões ficam
> desabilitados, e uma trava síncrona impede outro disparo mesmo antes de renderizar.
> `AbortError` (cancelamento) e `InvalidStateError` (compartilhamento já em curso) não
> disparam download; outro erro cai no `<a download>`, assim como a falta de suporte.
> A conclusão só fecha a instância ainda montada: uma Promise antiga não pode fechar
> um diálogo reaberto depois de o dono fechar o anterior.
>
> O `URL.revokeObjectURL` do download roda com atraso de **60 s** de propósito. Revogar
> na mesma volta do `click()` cancela o download antes de começar em alguns navegadores,
> e o atraso anterior de 1 s é pouco no iOS.

## src/data/useCarneDaEmpresa.ts

O carnê da **empresa inteira**, usado pelo backup e pelo Financeiro. Um listener por
coleção pedida, sobre a coleção **inteira** de `businesses/{businessId}`: sem `where`, sem
`orderBy`. Coleção sem filtro usa o índice automático, e o `firestore.indexes.json` continua
vazio de propósito.

> **AVISO — custo no plano Spark**
> Cada vez que o hook monta online, ele lê as coleções pedidas **inteiras**. Exemplo: 300
> vendas de 10 parcelas e 1.500 pagamentos são 300 + 3.000 + 1.500 = **4.800 leituras** por
> abertura do diálogo de exportação — perto de 10% da cota diária grátis de 50 mil. Para um
> backup ocasional é aceitável; numa tela quente, aberta dezenas de vezes por dia, não é.
> Por isso: (1) o hook só fica montado enquanto o componente que o usa está montado, e o
> `ExportarClientes` só é montado aberto; (2) o hook recebe **quais** coleções ouvir, e o
> Financeiro pede só `sales` e `payments` — `installments` é de longe a maior das
> três, e o Financeiro não precisa dela.

`colecoes` precisa ser **constante de módulo** (`CARNE_COMPLETO`, ou outra no mesmo
molde). Ela é dependência do efeito: uma lista literal escrita no JSX nasce nova a cada
render, e o efeito derrubaria e refaria os listeners em laço — cada volta, uma leitura nova.

Pelo mesmo motivo do `useCarne` (ver o primeiro AVISO daquela seção), carregamento **não** é
contador regressivo nem estado único: com `includeMetadataChanges: true` os listeners são
independentes, e `sales` pode disparar três vezes antes de `payments` disparar uma. O estado
guarda, **por coleção**, se ela já chegou e o `fromCache` do último snapshot dela.
`carregando` é "alguma ainda não chegou"; `doCache` é "alguma veio do cache".

A memória de já ter lido do servidor fica em
`crediario:carne-sincronizou:<businessId>:<coleções>` no `localStorage`, gravada uma vez
por assinatura, quando **todas** as coleções pedidas já entregaram ao menos um snapshot
com `fromCache: false`. Isso não exige que os últimos snapshots de todas sejam do servidor
ao mesmo tempo; o `Set` guarda quais já chegaram do servidor naquela assinatura. A
chave leva a lista de coleções porque provar `sales` e `payments` (Financeiro) não prova
`installments` (backup). O valor inicial é lido no inicializador do `useState`, e todo
acesso ao `localStorage` vai em `try/catch` — aba anônima e armazenamento bloqueado lançam.

Erro de leitura grava a mensagem em `erro` e marca **todas** as coleções pedidas como
chegadas, como o `useCarne` faz: sem isso a tela ficaria em "carregando" para sempre. Quem
consome decide o que fazer com o erro — o backup bloqueia (ver a seção do
`src/lib/exportacao.ts`).

Os documentos saem **crus** (`{ id, dados: d.data() }`), sem os conversores do `useCarne`.
É de propósito: o backup precisa de todo campo que existir, inclusive os que ainda não têm
tipo. `pendente` não entra no documento; `pendentes` é a contagem de
`metadata.hasPendingWrites` somada entre as coleções.

O efeito não chama `setState` de forma síncrona (`react-hooks/set-state-in-effect`): o
estado é marcado com a chave `businessId + coleções`, e o que pertence a outra chave é
ignorado na leitura — trocar de empresa volta a "carregando" em vez de mostrar o carnê
anterior.

— referente a src/data/useCarneDaEmpresa.ts

## src/lib/rotas.ts

Os dias da rota são configurados por **dia do mês**, e a ordem é um número fixo por cliente
(`ordemNaRota`, desde 30/11/2026, com `subOrdemNaRota` e `desempateNaRota` desde 01/12/2026). Os
fatos pertencem ao cliente: `diasDeVisita`, `rotaDesde`, os três campos da ordem e as marcas de
visita. Este módulo usa o tipo
estrutural `ClienteNaRota`, sem Firestore ou tela, e devolve alterações para quem grava.
`montarDiasDeVisita` aceita apenas inteiros de 1 a 31 sem repetição e ordena uma cópia.

**O planejamento mensal é por data civil, inclusive no mês seguinte.** `diaNaData` escolhe
o menor dia configurado cuja `dataDaVisita` coincide com a data pedida; `rotaDaDataFixa` usa
esse dia. Se 30 e 31 caem juntos, o cliente entra uma vez, com dia 30; um cliente só do dia 31
continua com dia 31. `contagemPorData` também conta cada cliente uma única vez em cada data.

- **Ordem inválida:** a defesa contra `ordemPorDia` e `ordemDoDia` inválidos saiu com eles, em 30/11/2026. `ordemNaRota`, `subOrdemNaRota` e `desempateNaRota` não têm defesa equivalente: a regra só aceita inteiro de 1 a 9999 no primeiro e de 1 a 999 nos outros dois, só junto com `ordemNaRota`, e o app só grava o que `numerosDoArraste` e `lerOrdemNaRota` devolvem.
- **Índice inválido:** `de` e `para` precisam ser inteiros de 0 a `bloco.length - 1`; fora disso, `numerosDoArraste` devolve `[]`, evitando escrita indevida por erro do handler.
- **Visita futura:** `visitadoAte` ignora `ultimoVisitado > hoje` em `estadoNaRota`, `marcarVisitado` e `desmarcar`, para o relógio adiantado não esconder o cliente nem levar a data futura para `visitadoAnterior`.
- **Limitação aceita:** Ausente → Visitado → Desmarcar, tudo no mesmo dia, perde só a marca de Ausente daquele dia; a ausência de dia anterior volta, por `ausenteAnterior`. Quem não tinha ausência anterior fica sem marca e, se não for marcado de novo, amanhã continua em "Visitas de dias anteriores" em vez de ir para a seção do dia. O modelo de desfazer de um nível permanece.

**Pendente é derivado, nunca gravado.** `agendaRecente` escolhe a maior data até hoje
entre os dias de visita no mês atual e no anterior e a `proximaCobranca` (seção abaixo). Sem Visitado cobrindo essa agenda,
o cliente segue pendente no dia seguinte, inclusive na virada do mês. Ausente registra
só a tentativa e não encerra a pendência; `ausenteHoje` vale apenas na data da marca, e nos dias
seguintes ela vira `ausenteEm` (abaixo).
Visitado hoje continua na lista, na mesma posição. Desfazer volta `ultimoVisitado` para
`visitadoAnterior` (um nível); marcar duas vezes no mesmo dia preserva esse retorno.

**Ausente de dia anterior fica na seção do dia (pedido do dono em 22/12/2026, tarefa AU2).** O
atrasado marcado ausente em dia anterior sai de "Visitas de dias anteriores" e fica entre os
clientes do dia, pela ordem na rota. `estado.ausenteEm` é a data dessa ausência, ou `null`.

- **De onde vem a data** (`ausenciaDeAntes`): com marca de hoje, de `ausenteAnterior`; sem marca de
  hoje, de `ultimaMarcaEm`, se `ultimaMarca` for `'ausente'`. Só vale antes de hoje. Por isso
  `ausenteAnterior` sem marca de hoje é ignorado: é o que sobra quando o app anterior desmarca.
- **`ausenteEm` exige que a ausência seja da visita atual**, a partir de `agendadoPara`. Uma ausência
  de antes da data agendada é de outra visita, e o cliente fica nos pendentes. Quem é do dia tem
  `ausenteEm: null`.
- **`estado.atrasado` não mudou de significado:** continua `true` para esses clientes. O KPI "Visitas
  atrasadas" os exclui por `ausenteEm`, e "Ausentes" os conta (ver `docs/padrao-ui.md`, "Card cinza").
  Quem precisa saber a seção olha os índices de `rotaDeHojeFixa`, não
  `atrasado`.
- **Marcar hoje não troca o cliente de seção.** A primeira marca do dia guarda a ausência em
  `ausenteAnterior`, e as seguintes não mexem nele. `desmarcar` devolve `ultimaMarca: 'ausente'` e a
  data, e apaga `ausenteAnterior`. A primeira marca do dia também apaga um `ausenteAnterior` velho,
  quando não há ausência a guardar.
- **Pendente marcado Ausente hoje continua nos pendentes hoje** (ou no encaixe, se estiver
  encaixado) e passa para a seção do dia amanhã.
- **No arraste ele é cliente do dia:** ganha número, e solto nos pendentes não grava nada.
  `encaixeNoDia` de hoje nele é ignorado; só um aparelho com o app anterior o gravaria.

**Ausente depois de Visitado no mesmo dia não faz nada (C1).** `marcarAusente` devolve
uma alteração vazia quando `ultimoVisitado === hoje`. Isso impede a combinação
"visitado e ausente hoje" e preserva a visita, que `desmarcar` desfaz em um nível.

**`rotaDesde` só corta agendas da pendência de hoje (`estadoNaRota`), não o planejamento.**
`rotaDaDataFixa` e `contagemPorData` mostram a rota configurada mesmo antes de `rotaDesde`.
Colocar um cliente no dia 5 em 10 de
outubro não cria uma pendência de 5 de outubro. A data igual a `rotaDesde` conta.
Datas são strings civis `'YYYY-MM-DD'`, comparadas como strings; não há hora na rota.
`dataDaVisita` recebe mês de 1 a 12 e converte para o mês de 0 a 11 de `diasNoMes`.
Dia 31 em mês curto cai no último dia do mês, como no vencimento. Se 30 e 31 caem
juntos em 30 de novembro, a agenda usa o dia 30. **Quando vários dias caem na mesma
data (C2), ganha o dia da data se estiver configurado; senão, ganha o menor dia
configurado entre os candidatos.** O dia da data é também o menor dos candidatos
quando está configurado, porque os demais foram limitados para baixo. Assim, em
28/02/2027, `[29, 31]` e `[31, 29]` usam 29; `[28, 31]` usa 28. Um dia 31 sozinho
continua usando 31. O desempate nunca inventa um dia fora de `diasDeVisita` e não
depende da ordem dos dias ou dos meses percorridos.

**A próxima cobrança põe o cliente na rota daquela data (E7, pedido do dono em 30/10).**
`proximaCobranca` é uma data civil opcional. Em `agendaRecente` ela é candidata **sem dia**
(`dia: null`) quando é `<= hoje` e maior que a agenda dos dias de visita; no empate de datas
vence o dia de visita, com `dia` preenchido, e o cliente aparece uma vez. `rotaDesde` não a
corta, porque é marcada à mão. Como no dia de visita, só Visitado encerra: Ausente mantém o
cliente, e a data passada vira atraso. Exemplo, hoje 12/10: dias `[5]` visitado em 05/10 e
cobrança em 12/10 dá pendente sem dia; dias `[5]` sem visita e cobrança em 05/10 dá atrasado
desde 05/10 com dia 5; um cliente só com cobrança em 13/10 fica fora até amanhã.

- **Ordem na rota de hoje:** o cliente de cobrança entra no bloco do dia, ou no dos atrasados
  se a cobrança já passou, e é ordenado como os outros, por `compararPorOrdemNaRota`. A chave
  pela `ordemDoDia`, com o teto em `BASE_ATRASADO`, saiu em 30/11/2026.
- **Arraste:** como os outros, ele ganha `ordemNaRota` por `numerosDoArraste`, que vale em todos
  os dias. A `ordemDoDia` temporária, que só valia hoje, deixou de ser gravada.
- **Calendário de outra data:** `rotaDaDataFixa` traz só dias de visita.
  `cobrancasDaDataFixa(clientes, data)` lista à parte os não arquivados com
  `proximaCobranca === data` e sem dia de visita nessa data, na ordem de
  `compararPorOrdemNaRota`; a tela mostra essa lista sem alça. `contagemPorData` conta a cobrança
  na data dela, com o cliente uma vez só por data.
- **Para a tela:** `estado.diaAgendado === null` é o que identifica o cliente de cobrança na
  rota de hoje. Compare com `=== null`: no calendário `estado` é `undefined`, e `== null`
  poria a etiqueta de cobrança em todo item.

**A ordem é fixa por número (decisão do Victor em 30/11/2026).** `compararPorOrdemNaRota` põe
primeiro os clientes sem `ordemNaRota`, pelo `numero`, e depois os numerados, pelo número na
rota. No mesmo `ordemNaRota`, o sem subnúmero vem antes dos com subnúmero, e estes vão pelo
subnúmero como inteiro: 1, 1.1, 1.2, …, 1.9, 1.10, 2. No mesmo número completo (inteiro e
subnúmero), vale o `desempateNaRota` crescente, quem não tem por último, e depois o `numero`. A
ordem não é recalculada por endereço ou nome. `rotaDeHojeFixa` separa dois blocos: os
do dia, que são os não atrasados e os ausentes de dia anterior (`estado.ausenteEm`), e depois os
outros atrasados. Ordena cada um assim e põe no bloco do dia os atrasados encaixados hoje (abaixo). `inicioDosAtrasados` conta o bloco do dia com os encaixados, e
é -1 quando não sobra atrasado fora do bloco do dia. `rotaDaDataFixa` e `cobrancasDaDataFixa` usam
a mesma ordem e ignoram o encaixe. As funções não modificam as listas nem os clientes recebidos.

**Encaixe no dia (pedido do dono em 01/12/2026, tarefas S4b e S4c).** O pendente arrastado para o
bloco do dia fica ali só hoje, com o número fixo, e volta aos pendentes amanhã sem visita marcada.
O campo `encaixeNoDia` está descrito na regra de `clients`, acima.

- O encaixe vale quando `encaixeNoDia.data === hoje` e o cliente está entre os atrasados sem
  ausência de dia anterior. Em outro dia, ou num cliente do dia, o campo é ignorado. `estadoNaRota` não muda: o encaixado
  continua `atrasado: true`, o card mostra "Visita pendente desde…", e o KPI "Visitas atrasadas" o
  conta. `ItemDaRotaFixa.encaixado` diz quem está encaixado.
- Cada encaixado vai logo depois do cliente `depoisDe`, que pode ser outro encaixado, ou para o
  topo do bloco do dia sem `depoisDe`. Dois presos ao mesmo cliente seguem
  `compararPorOrdemNaRota` entre si, cada um com os seus presos logo depois. Quem não chega a um
  cliente do dia pela corrente de `depoisDe` (cliente arquivado, encaixe vencido, ciclo, ou preso a
  quem está nessa situação) vai para o fim do bloco do dia, entre si por `compararPorOrdemNaRota`.
- `arrasteNaRotaDeHoje(itens, inicioDosAtrasados, de, para, todos, hoje, soltoNoFimDoDia)` decide o
  que o arraste grava: `{ numeros, encaixes }`. Pendente ou encaixado solto no bloco do dia ganha
  `depoisDe` = o item logo acima; se logo abaixo há um encaixado com esse mesmo `depoisDe`, ele
  passa a ficar depois do arrastado, para os dois ficarem na ordem em que foram soltos. Encaixado
  solto nos pendentes ganha `encaixeNoDia: null` (o provider grava `deleteField()`). Quando um
  encaixado sai do lugar, quem estava preso a ele herda o `depoisDe` antigo dele. Cliente do dia
  solto nos pendentes não grava nada. Cliente do dia solto no bloco do dia ganha número por
  `numerosDoArraste`, num bloco **sem os encaixados**, e os encaixados presos a ele vão junto.
- **O separador "Visitas de dias anteriores" é alvo de soltura** (id `'fim-do-dia'`), porque pelos
  índices do dnd-kit não há como chegar ao fim do bloco do dia: sobre o último cliente do dia o
  arrastado fica antes dele, e sobre o primeiro pendente conta como pendentes. Com
  `soltoNoFimDoDia`, `para` é ignorado: pendente e encaixado vão para depois do último item do
  bloco do dia (nada muda se o encaixado já é o último), e cliente do dia é tratado como solto na
  última posição entre os não encaixados. O primeiro pendente também muda de bloco, sem mudar de
  índice na lista.
- **O separador precisa estar no `SortableContext`, ou a prévia mente** (visto na `treino` em
  02/12/2026). `verticalListSortingStrategy` desloca cada card pela altura do arrastado mais a
  distância até o vizinho, e na fronteira essa distância inclui o separador. Fora da lista
  ordenável, o separador ficava parado: com um encaixado descendo para os pendentes, o primeiro
  pendente subia para cima do separador, como se fosse do bloco do dia, e voltava ao soltar; no
  sentido contrário, o último do dia descia para os pendentes. Dentro dela, com
  `disabled: { draggable: true }`, ele se desloca como um card. Como item da lista, sobre ele vindo
  de cima a prévia padrão poria o card depois do separador, então `estrategiaComSeparador` troca
  esse caso pelo de soltar sobre o último do dia. `ids` continua só com os cards: o separador não
  conta nos índices de `arrasteNaRotaDeHoje` nem nos anúncios.
- **Card e separador usam `CSS.Translate`, nunca `CSS.Transform`** (visto na `treino` em
  02/12/2026). O `DndContext` põe no transform do arrastado a escala do item de baixo
  (`over.rect / activeNodeRect`, `adjustScale` no `@dnd-kit/core`). Com o separador na lista, o card
  sobre ele encolhia até os 24 px do separador. Itens de alturas diferentes (card com referência,
  com etiqueta, o separador) não podem levar escala.
- Só se grava o que `arrasteNaRotaDeHoje` devolve, num `writeBatch` por tipo
  (`definirOrdensNaRota`, `definirEncaixesNoDia`). Offline a recusa da regra é silenciosa e chega
  tarde: o formato dos encaixes é exatamente o que a regra aceita, sem `depoisDe: undefined`.

**Subnúmero e número repetido (pedido do dono em 01/12/2026, tarefa S2).** "1.1" é
`{ ordemNaRota: 1, subOrdemNaRota: 1 }`: o 1 é o bairro e o 1 depois do ponto é o cliente dentro
dele. Um **grupo** é um `ordemNaRota` com seus subnúmeros. Números podem se repetir entre
clientes, com ou sem subnúmero; isso revogou o número único de 30/11/2026. `desempateNaRota` é
interno: o dono não vê nem digita, e ele só ordena clientes com o mesmo número completo.

- `lerOrdemNaRota(texto)` aceita, depois de `trim`, `^\d{1,4}([.,][1-9]\d{0,2})?$`: vírgula vale
  como ponto (teclado do iPhone), e depois do ponto não há zero à esquerda, para "1.01" não ser
  um segundo jeito de escrever 1.1. `formatarOrdemNaRota` escreve "1", "1.1" ou "" sem número.
- `erroDaOrdemNaRota(texto)` não recebe mais a lista: vazio é "sem número" e não dá erro, e
  número de outro cliente não é erro. As mensagens, nesta ordem: "Use um número como 3 ou 3.1"
  (não tem a forma de número), "Entre 1 e 9999", "Depois do ponto, de 1 a 999", e de novo "Use um
  número como 3 ou 3.1" para o que tem forma de número mas não é lido ("1.01", "00012"). **O
  diagnóstico usa uma forma mais solta que a de `lerOrdemNaRota`** (decisão do Victor em
  01/12/2026): pela forma estrita, "10000", "1.0" e "1.1000" não casariam, e "Entre 1 e 9999" e
  "Depois do ponto" quase nunca apareceriam. O teste `o que não dá erro é sempre o que
  lerOrdemNaRota lê` amarra as duas formas.
- `sugestaoDeOrdemNaRota` continua: o maior `ordemNaRota` dos não arquivados + 1, sem subnúmero.

**O arraste muda o número: `numerosDoArraste(bloco, de, para, todos)`.** `bloco` é o bloco
visível, já ordenado; `todos` entra porque livre, ocupado e os iguais valem entre todos os não
arquivados, de qualquer bloco ou dia, e **precisa conter o bloco** (a tela passa `clientes`).
Arquivado não ocupa número. Cada item do retorno traz os três campos como devem ficar, e
`null` apaga o campo. Depois de mover, contam o vizinho numerado de cima (U) e o de baixo (L).

- Ninguém é solto no meio do grupo sem número: um numerado solto ali vai para a primeira
  posição numerada (sem nenhuma, o fim do bloco), e um sem número solto ali devolve `[]`. Se o
  encaixe devolve o item ao lugar de origem, também `[]`.
- **Empate, antes de tudo.** Se o arrastado já tem o número completo de U ou de L, ou se U e L
  têm o mesmo número completo, o arrastado fica com esse número N. Entre todos os não arquivados
  com N, na ordem atual, ele vai logo depois de U, se U tem N, senão logo antes de L, e todos
  ganham `desempateNaRota` 1, 2, 3… nessa ordem. Volta só quem mudou. Mais de 999 iguais: `null`.
  É o arraste entre iguais que o dono pediu: três clientes com 3 continuam com 3, na ordem nova.
- **U com subnúmero (grupo g):** o arrastado entra no grupo g, com o menor subnúmero livre maior
  que o de U e menor que o de L, quando L também é do grupo g. Sem buraco, fica com o de U + 1, e
  os subnúmeros seguintes do grupo sobem um, em sequência, até o primeiro buraco. O empurrão
  nunca passa para outro grupo.
- **U sem subnúmero e L com subnúmero (grupo g):** se houver um inteiro livre estritamente entre U
  (ou 0) e g, o arrastado fica com o menor deles, sem subnúmero (decisão do Victor em
  01/12/2026). Senão entra no grupo g antes de L, com o maior subnúmero livre menor que o de L; sem
  buraco, fica com o subnúmero de L, e L e os seguintes do grupo sobem um.
- **Vizinhos sem subnúmero:** com inteiro livre estritamente entre U (ou 0) e L (ou infinito), o
  arrastado fica com o menor. Sem inteiro livre, fica com o de U + 1, e quem ocupa os inteiros
  seguintes, em sequência e em todos os clientes, sobe um até o primeiro buraco, **com o grupo
  inteiro**: 3, 3.1 e 3.2 viram 4, 4.1 e 4.2. Exemplo: 25, 26, 27, 28, 30, e o arrastado vai
  para depois do 25: ele vira 26, e os de 26, 27 e 28 viram 27, 28 e 29.
- **Um inteiro está ocupado quando qualquer cliente do grupo o usa, com ou sem subnúmero**
  (decisão do Victor em 01/12/2026). Pela leitura literal, "número completo", o inteiro 4 de um
  grupo só com 4.1 e 4.2 estaria livre: o arrastado viraria o "4" desse bairro, e o empurrão
  levaria 3.1 e 3.2 para cima do 4.1 e do 4.2 que já existiam, juntando dois bairros.
- "Livre" e "ocupado" contam todos os clientes com aquele número, repetidos inclusive: quem sobe
  no empurrão sobe com todos os que dividem o número. O número atual do próprio arrastado conta
  como livre.
- Quando o número completo do arrastado muda, ele perde o `desempateNaRota`; quem sobe no
  empurrão leva o seu junto. O arrastado com subnúmero que cai entre inteiros perde o subnúmero.
- Se a conta passaria de 9999, ou de 999 no subnúmero, devolve `null`, e a tela avisa. `[]` quer
  dizer "nada muda".
- **Num bloco só de sem número, quem vai para o fim ganha número.** O fim do bloco conta como a
  primeira posição numerada: no dia do deploy, arrastar alguém para o fim da rota dá a ele o menor
  número livre (1, se ninguém tiver). É o que deixa o cliente onde ele foi solto.

Duas mutações sobrevivem aos testes de propósito, porque não mudam o resultado com `todos`
contendo o bloco: `livre < limite` virar `<=` no grupo, e `inteiro < grupo` virar `<=` antes do
grupo. Nos dois casos o valor do limite é sempre ocupado pelo próprio L. Verificado à mão em
01/12/2026, com outras 36 mutações mortas.

**O que deixou de valer em 01/12/2026:** o número único (tarefa O4), `numerosRepetidos`, a
conferência de número usado em `erroDaOrdemNaRota` ("O número X já é de Fulana"), a mensagem
"Só número inteiro" e a limitação de soltar entre dois vizinhos repetidos, que dava U + 1 e
deixava o arrastado depois dos dois.

**O que deixou de valer em 30/11/2026:** `ordemPorDia` (ordem por dia do mês), `ordemDoDia`
(ordem temporária de hoje), as chaves com `PASSO`, `BASE_SEM_ORDEM`, `BASE_ATRASADO` e
`ESPACO_POR_DIA`, o teto que impedia um cliente do dia de cair na faixa dos atrasados, a média
entre chaves vizinhas, os rebalanceamentos de hoje (C3) e por data e a limitação do fim de mês
curto. `rotaDeHoje`, `rotaDaData`, `cobrancasDaData`, `rotaDoDia`, `chaveEntre`,
`inicioDoBlocoDeAtrasados`, `arrasteNaRotaDeHoje`, `arrasteNaRotaDaData` e `Reordenacao` foram
apagados. O histórico dessas decisões (B1, B5.1, C1 a C3) está no git.

**Quem grava deve aplicar o retorno inteiro.** `AlteracaoDeVisita` vira um único
`updateDoc` no cliente: os campos de `definir` e os de `remover` convertidos em
`deleteField()` vão juntos. Separar os updates pode deixar `ultimaMarca` sem
`ultimaMarcaEm` ou `visitadoAnterior` sem `ultimoVisitado`, estados recusados pela regra;
offline, essa recusa só chega horas depois.

O `NumeroNaRota[]` de um arraste deve ir em um único `writeBatch` (`definirOrdensNaRota`), com
os três campos de cada item no mesmo update. Aplicar só parte do retorno deixa a ordem trocada:
dois clientes no mesmo número sem querer, desempates repetidos ou um bairro misturado.

— referente a src/lib/rotas.ts e src/lib/rotas.test.ts

## src/lib/parcelas.ts

Onde a resposta do dono sobre pagamento parcial vira código. Todo o carnê é derivado daqui;
nada de situação de parcela é gravado no Firestore.

A venda cancelada continua listada, mas fica fora do saldo, das parcelas vencidas e da
determinação de "quitado" do cliente: `saldoDoCliente` considera apenas as vendas não
canceladas. O resumo da venda cancelada zera saldo e encargos e não a marca como quitada;
suas parcelas continuam derivadas para exibição, com a cobertura dos pagamentos preservada.
Cancelar a venda não estorna pagamentos: eles continuam no livro de pagamentos.

> **AVISO**
> `alocarPagamentos` **soma os pagamentos num bolo e cobre da parcela mais antiga para a mais
> nova** — não existe "este pagamento é da parcela 4". É a única forma de representar o que o
> dono descreveu: *"pagou 50, vai ficar 250, pagou mais 50, vai ficar 200, e sempre contando o
> atraso"*. Uma parcela coberta pela metade continua **vencida**, contando do vencimento
> original, e é `situacaoDaParcela` que garante isso.
>
> A ordem é por **vencimento**, não pela ordem em que os documentos chegaram do Firestore, e
> há teste com a lista embaralhada para travar isso.

`alocarPagamentos` abate **só o principal**: `valorCentavos - encargoCentavos`. Sem isso, um
pagamento que inclui juros abateria dívida que não foi paga, e o saldo desceria mais rápido
que a realidade.

**Duas suposições que o dono ainda não confirmou.** As duas estão registradas em
`versaoCalculo: 1`, gravado e imutável na venda — é o que permite mudar a fórmula depois sem
migrar carnê nenhum, porque a versão diz qual regra gerou cada venda.

1. **A primeira parcela cai no mês seguinte ao da venda**, no dia combinado. Venda em 19/04
   com vencimento dia 19 gera a primeira em 19/05.
2. **A sobra da divisão vai para a última parcela.** R$ 100,00 em 3 vira 33,33 / 33,33 /
   33,34, e a soma bate exatamente com o total — há teste para isso.

Dia 31 encolhe para o último dia do mês curto (`vencimentoDaParcela` em `src/lib/data.ts`).
Sem isso, `new Date(2026, 1, 31)` viraria 3 de março em silêncio, e o carnê nasceria com
vencimento fora do mês.

### Duas versões de cálculo: mensal na 1, semanal na 2 (31/10/2026)

O dono pediu em 30/10/2026 *"vencimento semanal, porque tem cliente que paga por semana"*.
Decisão do mesmo dia: a parcela N da semanal vence na **data da venda + 7 × N dias**
(`vencimentoSemanal` em `src/lib/data.ts`). Venda numa sexta, 30/10, vence às sextas: 06/11,
13/11, 20/11… A sobra da divisão vai para a última, como na mensal.

| | `periodicidade` | `versaoCalculo` | `diaVencimento` |
|---|---|---|---|
| Mensal | **ausente** | `1` (`VERSAO_CALCULO`) | 1 a 31, digitado |
| Semanal | `'semanal'` | `2` (`VERSAO_CALCULO_SEMANAL`) | 1 a 7, o dia da semana ISO da venda (`diaDaSemanaISO`) |
| Primeira parcela escolhida, com `primeiroVencimento` (16/11/2026) | ausente (mensal) ou `'semanal'` | `3` (`VERSAO_CALCULO_PRIMEIRO_VENCIMENTO`) | como na mensal ou na semanal; parcela N em `vencimentoDaParcela(primeiroVencimento, N - 1, diaVencimento)` ou `vencimentoSemanal(primeiroVencimento, N - 1)` |

**A mensal não muda em nada**: `montarCamposVenda` grava o mesmo documento de antes da
semanal — nem `periodicidade: 'mensal'` explícito —, e `gerarParcelas` sem `periodicidade`
devolve as mesmas parcelas. Há teste com o documento inteiro (`toStrictEqual`) para travar
isso. Na semanal, `diaVencimento` não se digita (o formulário esconde o campo e
`validarVenda` não o confere); ele é gravado porque a regra o exige e porque diz o dia da
semana de todo vencimento, mas `gerarParcelas` não o usa.

> **AVISO — por que a semanal não podia ficar na versão 1**
> Um aparelho do dono com o app de antes da semanal não conhece `periodicidade`. Se a
> semanal fosse gravada com `versaoCalculo: 1`, o `parcelasRegeneradas` antigo a
> regeneraria **como mensal**, com o `diaVencimento` de 1 a 7 como dia do mês, e o
> Financeiro daquele aparelho mostraria a receber, vencido e atrasados errados, sem aviso.
> Com a versão 2, o app antigo devolve `null` e a venda entra em `vendasNaoCalculadas`, que a
> tela já avisa. O carnê do cliente não tem esse problema: ele lê `installments`, gravadas
> com as datas certas no mesmo lote da venda. É a regra *reversible by construction* do
> `CLAUDE.md` funcionando: a versão diz qual cálculo gerou a venda.
>
> No app novo, quem decide se sabe recalcular é `versaoConhecida(venda)`: com
> `primeiroVencimento`, só na 3, mensal ou semanal; sem ele, mensal (campo ausente ou
> `'mensal'`) só na 1 e semanal só na 2. Qualquer outra combinação — semanal na 1, mensal na
> 2, versão 3 sem o campo, o campo na 1 ou na 2 — é desconhecida e **não é adivinhada**. A regra do Firestore recusa semanal sem `versaoCalculo == 2` (seção de
> `firestore.rules`, acima), então a combinação perigosa nem chega ao servidor.

O teto do ano 9999 (`erroDaDataVenda` em `src/lib/venda.ts`) conta pela periodicidade
escolhida: na semanal, de 7 em 7 dias, sem depender do dia do vencimento escondido.

Multa e juros não mudam: contam dias desde o vencimento da parcela, qualquer que seja a
periodicidade.

> ⚠️ **Terceira suposição, e é a mais discutível:** multa e juros incidem sobre o que **falta**
> da parcela, não sobre o valor cheio. Quem pagou metade de uma parcela vencida simula
> encargo sobre a metade. É a leitura mais defensável — *"você ainda me deve 50, e é sobre
> isso que corre"* —, mas o dono não foi perguntado. Trocar para o valor cheio é uma linha.

Encargo é **simulação, nunca cobrança**: sem taxa configurada, `simularEncargos` devolve
zero, e `resumoDaVenda` separa `abertoCentavos` de `encargosCentavos` para a tela poder
mostrar só o principal por padrão. Ver as regras financeiras no `CLAUDE.md`.

— referente a src/lib/parcelas.ts

## src/lib/financeiro.ts

Os números da empresa (a receber, vencido, recebido no mês) e a lista de atrasados, a partir
**só de vendas e pagamentos**. Nenhum documento de `installments` é lido aqui: as parcelas são
recalculadas em memória por `parcelasRegeneradas`, que chama o mesmo `gerarParcelas` que gerou
o carnê no dia da venda.

**Por que recalcular em vez de ler: custo no plano Spark.** O Financeiro é só leitura (decisão
de 13/10/2026) e ouve apenas `sales` e `payments` pelo `useCarneDaEmpresa`. `installments` é,
de longe, a maior das três coleções. Com o exemplo da seção daquele hook — 300 vendas de 10
parcelas e 1.500 pagamentos —, ouvir o carnê inteiro custa 300 + 3.000 + 1.500 = **4.800
leituras** por abertura; sem as parcelas, 300 + 1.500 = **1.800**. Numa tela aberta várias
vezes por dia, a diferença é a cota.

Recalcular só é seguro porque a venda guarda **todas** as entradas do cálculo (`dataVenda`,
`valorTotalCentavos`, `numeroParcelas`, `diaVencimento`, `periodicidade` na semanal,
`primeiroVencimento` na versão 3) e o
`versaoCalculo` — é a regra de
reversibilidade do `CLAUDE.md` sendo usada para o que ela existe. `montarCamposVenda` grava a
venda e as parcelas do mesmo `gerarParcelas`, num lote só, e a regra torna imutáveis tanto as
entradas da venda quanto o `vencimento` e o `valorCentavos` de cada parcela. Por isso a parcela
recalculada é a gravada. A regra **não** confere que as parcelas batem com a venda (invariante
5, "Coerência entre documentos"): o único escritor é o app.

O `id` da parcela recalculada é `venda.id + '#' + numero`. Ele existe só para a chave do mapa
de `alocarPagamentos` e **não é** o id do documento em `installments` — nunca use para gravar
nem para apontar uma parcela.

> **AVISO — versão de cálculo desconhecida**
> Venda cuja versão `versaoConhecida` não reconhece (mensal fora da 1, semanal fora da 2,
> `primeiroVencimento` fora da 3) **não é recalculada**:
> `parcelasRegeneradas` devolve `null`, a venda fica fora do a receber, do vencido e dos
> atrasados, e entra em `vendasNaoCalculadas`, para a tela avisar que os números estão abaixo
> do real. **Nunca adivinhar.** Gerar com a regra da versão 1 uma venda feita pela versão 2
> daria vencimentos e valores errados sem ninguém perceber. Isso acontece, por exemplo, quando
> um aparelho com o app antigo recebe uma venda gravada por um app mais novo. A versão 2 (a
> semanal, 31/10/2026) entrou assim: um ramo em `gerarParcelas` e `versaoConhecida`, sem
> migração — ver a seção de `src/lib/parcelas.ts`.
>
> Venda cancelada de versão desconhecida **não** entra na contagem: cancelada, ela ficaria fora
> das somas de qualquer jeito, então não falta nada na conta e não há o que avisar.

**Os números não têm encargos.** A receber e vencido são o valor combinado, do mesmo jeito que
o saldo da página do cliente aparece por padrão. A simulação de multa e juros é coisa daquela
página, atrás da chave que nasce desligada (regras financeiras do `CLAUDE.md`). A alocação é a
de `alocarPagamentos`, então o pagamento abate só o principal (`valorCentavos -
encargoCentavos`).

O recebido no mês é outra conta, a do **dinheiro que entrou**: soma o `valorCentavos` inteiro,
com encargo, de todo pagamento não cancelado com `data` no mês de `hoje`. Por isso entram também
os pagamentos de venda cancelada depois, de venda de versão desconhecida e de venda que não
chegou à lista; eles ficam fora apenas do saldo.

Venda cancelada fica fora do a receber, do vencido e dos atrasados, como em `saldoDoCliente`.
`porCliente` tem uma entrada para cada cliente com pelo menos uma venda contada, mesmo quitada.
`listaDeAtrasados` deixa só quem tem vencido e ordena por dias de atraso, vencido e número.
Cliente que não está na lista de clientes vem com `cliente: null`, no fim, em vez de sumir: a
dívida existe mesmo que o cadastro ainda não tenha chegado ao aparelho.

**A receber por mês.** `aReceberNoMes` devolve as parcelas que vencem no mês escolhido e ainda
têm restante depois da alocação, com o total. Usa as mesmas peças das somas acima:
`parcelasRegeneradas`, `alocarPagamentos` por venda e `situacaoDaParcela`. Por isso uma parcela
paga some, e uma parcela paga pela metade aparece só com o que falta: `'parcial'` até o
vencimento e `'vencida'` depois. Venda cancelada, versão desconhecida e pagamento cancelado
seguem as regras de antes, e os valores ficam sem encargos. A lista vem ordenada por vencimento,
número do cliente (cliente que não está na lista no fim, com `cliente: null`) e número da
parcela.

`mesesDeRecebimento` dá os meses do seletor: do mês de `hoje` até o mês do último vencimento entre
as vendas não canceladas e recalculáveis, sempre com pelo menos o mês de `hoje`. O mês é tirado
da string da data (`AAAA-MM`). Não se usa `Date` local: `new Date('2026-11-01')` é meia-noite
UTC, e `getMonth()` no fuso de Brasília devolve outubro, o que levaria a parcela de 01/11 para o
mês errado. O `mes` vai de 1 a 12, como em `src/lib/rotas.ts`.

**Meses passados ficam fora do seletor de propósito.** Parcela de mês anterior que ainda está
em aberto já está vencida e aparece em `listaDeAtrasados`. Se o seletor oferecesse meses
passados, a mesma dívida apareceria em duas listas. Isso não muda o custo: as duas funções
trabalham sobre as mesmas `vendas` e `pagamentos` que o `useCarneDaEmpresa` já ouve, sem
coleção, listener ou leitura nova.

— referente a src/lib/financeiro.ts e src/lib/financeiro.test.ts

## src/lib/cliente.ts

`LIMITES_CLIENTE` existe para que o `maxLength` do formulário e o limite da regra saiam do
mesmo lugar. Estourar um limite offline não dá erro na hora: a escrita entra no cache, a
tela diz que salvou, e a rejeição chega dias depois com rollback silencioso. Barrar na
digitação é a única defesa útil, e ela só funciona enquanto os dois números forem o mesmo
número — se `firestore.rules` mudar um limite, este arquivo muda junto.

`parseNumeroCadastro` recusa em vez de truncar. `parseInt('12abc')` devolve `12`, e um
cliente cadastrado com o número errado é irreversível: `numero` é imutável e `delete` é
proibido, então o conserto é arquivar e recadastrar.

> **AVISO**
> `validarCliente` **bloqueia** CPF com dígito verificador errado, com a mensagem *"Digite
> um CPF válido."* — decidido pelo Victor em 21/09/2026, revertendo a postura de 03/09 que
> só avisava.
>
> O caso que manda é o CPF digitado errado **sem ninguém perceber**: meses depois o dono
> precisa do CPF na hora e descobre que o que está gravado não serve, e aí tem que procurar
> o cliente de novo para pedir a mesma informação. Erro visível no instante da digitação,
> com o cliente ainda na frente dele, custa um segundo; erro silencioso custa uma visita.
>
> **Campo vazio continua aceito** — `cpf` é opcional. Essa é a saída para o caso em que o
> papel traz um CPF que de fato não fecha: deixar em branco de propósito é diferente de
> gravar errado sem saber. CPF incompleto tem mensagem própria, para não mandar o dono
> procurar um dígito trocado quando o que falta é dígito.

O guarda de `nomeBusca` vazio parece paranoia e não é: `normalizar()` aplica NFD e remove a
faixa de diacríticos, então um nome feito só de marcas de combinação vira string vazia, e a
regra exige `nomeBusca.size() > 0`. Sem o guarda, a rejeição acontece no servidor, offline,
dias depois.

`montarCamposCliente` estoura em vez de montar documento com entrada inválida. Não é
caminho de usuário — o formulário valida antes —, então falhar alto é melhor que gravar
torto.

`diasDeVisita` é copiado para a entrada do formulário e passa por `montarDiasDeVisita`
antes de gravar. No cadastro, uma lista preenchida grava os dias ordenados e `rotaDesde`
com a data local do aparelho; uma lista vazia omite os dois campos.

Na edição, a entrada original continua sendo a base da comparação campo a campo. Os dias
são comparados pelo conteúdo ordenado, fora dos grupos de campos de texto: **`rotaDesde`
só muda quando os dias mudam**, recomeçando a agenda na data local da alteração (suposição
registrada). Escolher os mesmos dias em outra ordem preserva os dois campos; esvaziar uma
lista que tinha dias remove `diasDeVisita` e `rotaDesde`. Sem entrada original, a edição
envia os dias e o início da rota, ou remove os dois se a lista estiver vazia.

Endereços legados podem ter até 200 caracteres. Na edição, validar contra a entrada da
abertura permite preservar esse texto ao alterar só nome ou telefone. Alterar qualquer
parte do endereço regrava o grupo completo e exige os limites novos (120/80/80).
Apagar todas as partes também remove `endereco`, senão o fallback ressuscita o texto antigo.
Lista, ficha, Rotas, busca e exportação usam `enderecoDoCliente` para exibir ambos os formatos.

— referente a src/lib/cliente.ts, arquivo inteiro

## src/lib/sync.ts

`confiancaDaLista` é o que separa *"conferi e o número não existe"* de *"ainda não sei
nada"*. A checagem de número repetido vale exatamente o quanto a lista estiver completa, e
o Firestore não tem como dizer se o cache local está completo ou vazio.

> **AVISO**
> O caso perigoso é o aparelho que **nunca sincronizou** esta coleção: celular novo,
> armazenamento limpo, primeiro login. O listener emite um snapshot vindo do cache, com zero
> clientes, e toda checagem de duplicata passa no vácuo. O número repetido desce depois, e
> aí já existem dois clientes ativos com o mesmo número — irreversível, porque `numero` é
> imutável e `delete` é proibido.
>
> `fromCache: true` sozinho **não** serve de alarme: offline é o caso comum deste produto e
> o aviso viraria ruído permanente, ignorado no dia em que importasse. O que distingue os
> dois é a memória de já ter sincronizado alguma vez neste aparelho, que o provider grava em
> `localStorage` na primeira vez que recebe um snapshot confirmado pelo servidor — mesmo
> padrão que o `AuthProvider` já usa para o `businessId`.

Por isso a confiança tem três estados e não dois: `desconhecida` bloqueia o salvamento,
`parcial` deixa salvar com aviso, `confiavel` não diz nada. Bloquear em `parcial` impediria
cadastrar offline num aparelho novo, que é pior do que o risco que evita.

— referente a src/lib/sync.ts, arquivo inteiro

## src/lib/data.ts

> **AVISO**
> `dataLocalISO` usa `getFullYear`/`getMonth`/`getDate` e **nunca `toISOString()`**. Em
> UTC-3, às 21h de uma terça o `toISOString()` já devolve a quarta-feira — o cadastro feito
> à noite na casa do cliente ficaria com a data do dia seguinte, que é exatamente o desvio
> que o campo `cadastradoEm` existe para corrigir.
>
> O teste que prova isso só falha em fuso negativo. Por isso o `vitest.config.ts` fixa
> `TZ: 'America/Sao_Paulo'`: o runner do CI roda em UTC e o teste passaria por acidente.

— referente a src/lib/data.ts e vitest.config.ts

## src/lib/cpf.ts

`situacaoCpf` separa `incompleto` de `invalido` porque menos de 11 dígitos é digitação em
andamento, não erro: avisar enquanto a pessoa digita treina todo mundo a ignorar o aviso.

A sequência de dígitos repetidos (`11111111111`) **passa na conta do dígito verificador** e
precisa de teste próprio. É a única família de CPF inválido que o algoritmo aceita.

— referente a src/lib/cpf.ts

## src/lib/dispositivo.ts

`atualizadoPor` é diagnóstico de dispositivo, nunca autorização — ver a armadilha do
`atualizadoPor` mais abaixo. Oito caracteres hexadecimais cabem folgado no limite de 64 da
regra.

O id vem de `crypto.getRandomValues`, sem alternativa. Existia um caminho com
`Math.random()` para o caso de a API faltar; ele saiu em 21/09/2026, depois de o SonarQube
marcá-lo como ponto a revisar (S2245). Não era risco — o id nunca autoriza nada —, mas era
**código morto**: `getRandomValues` está em todo navegador desde 2011 e, ao contrário de
`crypto.subtle`, não exige contexto seguro. Alternativa para um caso impossível é alternativa
que nunca foi testada.

O `localStorage` pode estourar (aba anônima, armazenamento bloqueado), então há fallback em
memória: o id deixa de sobreviver ao recarregamento, mas o cadastro não para. Perder a
continuidade do diagnóstico é aceitável; travar o cadastro do dono, não.

— referente a src/lib/dispositivo.ts

## src/lib/dispositivo.ts — nota antiga

`atualizadoPor` é diagnóstico de dispositivo, nunca autorização — ver a armadilha do
`atualizadoPor` mais abaixo. Oito caracteres hexadecimais cabem folgado no limite de 64 da
regra.

O `localStorage` pode estourar (aba anônima, armazenamento bloqueado), então há fallback em
memória: o id deixa de sobreviver ao recarregamento, mas o cadastro não para. Perder a
continuidade do diagnóstico é aceitável; travar o cadastro do dono, não.

— referente a src/lib/dispositivo.ts

## Apontamentos do SonarQube recusados de propósito

O projeto passa por varreduras do SonarQube. A maioria dos apontamentos foi aplicada — os
quatro abaixo **não**, e cada um tem motivo. Sem este registro, a próxima varredura encontra
os mesmos alertas e alguém os "conserta", piorando o código.

**`S7718` — parâmetro de `catch` deveria se chamar `error_`.** Este projeto é escrito em
português por convenção: `dados`, `anterior`, `carregando`, `falhas`, `erro`, `causa`.
Renomear só os parâmetros de `catch` para inglês com underscore deixaria um punhado de
identificadores fora do padrão do resto. É regra configurável — **desligar, não obedecer**.

**`S6772` — espaçamento ambíguo entre elementos inline.** Casos como um ícone e um texto
separados por quebra de linha. O raciocínio da regra está certo em geral, mas nesses pontos
**o pai é um flex com `gap`**: o espaçamento é explícito no layout, não no texto. Pior,
inserir `{' '}` criaria um item flex a mais e o `gap` passaria a ser aplicado dos dois lados
dele — a "correção" quebraria o alinhamento. Se for preciso silenciar, o certo é `{/* */}`,
nunca `{' '}`.

**`S6747` — "Unknown property" em arquivos `.tsx`.** São dezenas, e todas são bug do
analisador. Os nomes de propriedade que ele reporta — `'g-white"'`, `'-h-[90dvh'`, `'}
   '`
— são **fatias de strings de `className` cortadas em posições deslocadas**, e não batem com
as próprias coordenadas reportadas. Não há o que consertar.

**`S2245` em `src/lib/data.ts`.** Esse arquivo não tem gerador aleatório nenhum; as
coordenadas apontam para `src/lib/dispositivo.ts`. Atribuição errada do relatório.

> **Antes de agir sobre uma varredura, confira contra qual commit ela rodou.** Em 21/09 uma
> lista inteira reapareceu porque o scan tinha rodado na `main`, que ainda não tinha os PRs
> abertos. Metade do trabalho seria refazer o que já estava feito.

## scripts/firebase-com-jdk.mjs

Os scripts `test:rules` e `emu` não chamam o `firebase` direto: passam por este wrapper, que
põe o `bin` do `JAVA_HOME` na frente do `PATH` antes de invocar o `firebase-tools`.

> **AVISO**
> O emulador do Firestore roda em Java e o `firebase-tools` 15 recusa qualquer versão
> anterior à 21. **O `firebase-tools` resolve `java` pelo `PATH`, não pelo `JAVA_HOME`** —
> então ter o `JAVA_HOME` apontando para um JDK 21 não basta, e foi exatamente isso que
> aconteceu em 21/09/2026: um instalador automático pôs um Java 8 da Oracle em
> `C:\Program Files (x86)\Common Files\Oracle\Java\java8path`, à frente do JDK 21 no PATH da
> máquina. `JAVA_HOME` continuava correto; `npm run test:rules` morria mesmo assim, com uma
> mensagem que não sugere a causa. Consertar o PATH da máquina exige privilégio de
> administrador e vale só para aquela máquina; o wrapper vale para todas, inclusive o runner
> do CI.

Quando nem o `JAVA_HOME` nem o `PATH` oferecem um JDK 21+, o wrapper falha com as duas
versões impressas em vez de deixar o `firebase-tools` falhar sozinho — a mensagem original
não diz qual `java` ele encontrou nem de onde.

> **AVISO**
> **No Windows, a variável costuma se chamar `Path`, não `PATH`.** `process.env` aceita os dois
> nomes, mas a cópia `{ ...process.env }` é um objeto comum, que diferencia maiúsculas. Até
> 01/12/2026 o wrapper gravava `env.PATH = bin + delimiter + env.PATH`. Rodado no PowerShell,
> isso criava uma segunda variável com `...\jdk-21\bin;undefined`, e o processo filho ficava sem
> o `node_modules\.bin` que o `npm run` tinha posto no `Path`. O resultado era o emulador subir e
> o script morrer com `'vitest' não é reconhecido como um comando interno`. No Git Bash a
> variável se chama `PATH`, e por isso o erro não aparecia lá nem no CI. O wrapper agora procura
> a chave sem diferenciar maiúsculas e escreve nela.

— referente a scripts/firebase-com-jdk.mjs, arquivo inteiro

## pwa-assets.config.ts

Geração dos ícones do PWA a partir de UM único arquivo: `public/favicon.svg`. Rode `npm run generate-pwa-assets` depois de alterar o SVG da marca.

O `vite.config.ts` lê este arquivo (`pwaAssets: { config: true }`) e injeta sozinho os ícones no manifest e os `<link>` no index.html — por isso os ícones NÃO são listados à mão em lugar nenhum.

— referente a pwa-assets.config.ts, linhas 3–10

Mesmo azul da logo (brand-600 no tailwind.config.js).

— referente a pwa-assets.config.ts, linha 12

Sem respiro: o SVG já é um quadrado azul arredondado, então ele deve ocupar o ícone inteiro em vez de flutuar com margem transparente.

— referente a pwa-assets.config.ts, linhas 20–21

> **AVISO**
> O padrão do gerador preenche o fundo de BRANCO. Num ícone maskable o Android recorta um círculo sobre a arte, o que deixaria uma borda branca em volta do azul. Preenchendo com a cor da marca, o recorte cai sempre sobre o azul e o desenho fica dentro da zona segura dos 30% de padding.

— referente a pwa-assets.config.ts, linhas 26–29

> **AVISO**
> iOS não aceita transparência no apple-touch-icon (vira preto) e aplica o arredondamento por conta própria — daí fundo azul e padding pequeno.

— referente a pwa-assets.config.ts, linhas 34–35

## src/App.tsx

> **AVISO**
> Tudo abaixo exige sessão. A guarda é conveniência de navegação; a autorização de verdade está nas regras do Firestore.

— referente a src/App.tsx, linhas 17–18

## src/auth/AuthProvider.tsx

Traduz os códigos de erro do Firebase Auth para algo que o dono da loja entenda. Sem isso a tela mostraria "auth/invalid-credential".

— referente a src/auth/AuthProvider.tsx, linhas 9–12

Caso importante: entrar exige internet, ao contrário do resto do app.

— referente a src/auth/AuthProvider.tsx, linha 26

Resolve offline também: a sessão fica salva em IndexedDB (ver firebase.ts).

— referente a src/auth/AuthProvider.tsx, linha 39

Sem `forceRefresh`: usa o token em cache, então funciona offline. O preço é que uma mudança de claim só chega no próximo refresh (até 1h, ou ao sair e entrar de novo).

— referente a src/auth/AuthProvider.tsx, linhas 46–48

`cause` preserva o erro original do SDK para depuração, sem vazar o código cru para a tela.

— referente a src/auth/AuthProvider.tsx, linhas 77–78

## src/auth/RequireAuth.tsx

> **AVISO**
> Guarda de rota. Enquanto o SDK ainda não resolveu se existe sessão salva, não decide nada — redirecionar aqui jogaria o usuário para o login a cada recarga, inclusive offline.
>
> Isto é conveniência de navegação, NÃO segurança: quem autoriza de verdade são as regras do Firestore. Nunca confiar na interface para autorização.

— referente a src/auth/RequireAuth.tsx, linhas 4–11

`state` guarda para onde o usuário queria ir, para voltar após entrar.

— referente a src/auth/RequireAuth.tsx, linha 29

Autenticado, mas sem empresa resolvida pelo `AuthProvider`: nem claim nem alternativa
disponível. A guarda usa `businessId` do contexto, não exige claim no token. A leitura
normal prefere claim e depois `VITE_BUSINESS_ID`; se ler o token falhar, tenta o claim
salvo por usuário e depois a variável. Todo caminho de dados vive sob `businesses/{businessId}/`.

— referente a src/auth/RequireAuth.tsx, linhas 33–36

## src/auth/auth-context.ts

Empresa resolvida pelo `AuthProvider`: claim `businessId` ou as alternativas descritas
acima. Todo caminho de dados vive sob `businesses/{businessId}/...`.

`null` com `usuario` preenchido significa conta autenticada mas sem empresa vinculada — ver AuthProvider.

— referente a src/auth/auth-context.ts, linhas 6–12

`true` enquanto o SDK ainda não disse se há sessão salva.

— referente a src/auth/auth-context.ts, linha 14

Em arquivo separado do AuthProvider de propósito: o `react-refresh/only-export-components` do ESLint quebra se um mesmo arquivo exporta componente e não-componente.

— referente a src/auth/auth-context.ts, linhas 20–24

## src/components/BrandMark.tsx

Marca da loja: silhueta de casa com um "H" formado pelas paredes internas. Desenhada em código (stroke = currentColor) para não depender de assets.

— referente a src/components/BrandMark.tsx, linhas 5–8

## src/components/SetupError.tsx

Tela mostrada quando o app não consegue nem inicializar — na prática, quando falta configuração do Firebase.

Existe porque o erro acontece no carregamento do módulo, antes do React montar qualquer coisa: sem isto o desenvolvedor vê uma tela branca e precisa abrir o console para descobrir o motivo.

— referente a src/components/SetupError.tsx, linhas 1–8

## src/components/layout/SignOutButton.tsx

Sair da conta. Usado pela Sidebar (desktop) e pela TopBar (celular).

**Sair exige confirmação**, porque entrar de novo exige internet. O `<dialog>` mora no
próprio componente, para que celular e desktop tenham a mesma proteção. Ao abrir, lê
`navigator.onLine`: se for `false`, mostra também o aviso de que só será possível entrar
quando a conexão voltar. É uma leitura no momento da abertura, não um acompanhamento da
rede enquanto o diálogo está aberto.

"Continuar conectado" recebe o foco inicial; fechar ou apertar `Esc` mantém a sessão.
Só confirmar "Sair" chama `sair()`, sem `await` e com o `.catch()` de falha preservado.

— referente a src/components/layout/SignOutButton.tsx, arquivo inteiro

## src/components/layout/TopBar.tsx

Cabeçalho para telas pequenas. Já renderiza `SyncBadge` com `estadoSync` de `useClientes()`;
a `Sidebar` usa o mesmo estado nas telas maiores.

— referente a src/components/layout/TopBar.tsx, linhas 4–7

## src/components/layout/SyncBadge.tsx

O selo recebe `estado` por prop, vindo de `useClientes()` na `TopBar` e na `Sidebar`.
O provider deriva esse valor com `estadoDeSync`: carregamento, erro de leitura,
`fromCache` e documentos de clientes com `hasPendingWrites`. **Não é um agregado de
clientes, vendas, parcelas e pagamentos**; o `estadoSync` do carnê não alimenta esse selo.

`nao-configurado` continua legítimo no tipo de `src/lib/sync.ts` e na aparência do
componente. Ele não está fixo nesse estado: `estadoDeSync` devolve `sincronizando`,
`erro`, `offline`, `pendente` ou `sincronizado`, conforme os sinais do provider.

— referente a src/components/layout/SyncBadge.tsx, `TopBar`, `Sidebar` e src/lib/sync.ts

## src/components/layout/navItems.ts

Fonte única de navegação — consumida pela Sidebar e pela BottomNav.

— referente a src/components/layout/navItems.ts, linha 10

## src/components/pwa/PwaPrompt.tsx

Avisos do service worker: nova versão disponível e app pronto para uso offline.

Este componente só acompanha o service worker (código do app), sem dados pendentes de
gravação. O indicador de dados já existe: `SyncBadge`, ligado aos metadados dos snapshots
de clientes. `PwaPrompt` monta em `App`, fora da guarda de autenticação, inclusive no login.

— referente a src/components/pwa/PwaPrompt.tsx, linhas 49–57

Uma atualização pendente é mais importante que o aviso de "pronto offline".

— referente a src/components/pwa/PwaPrompt.tsx, linha 80

Acima da BottomNav no celular (mesmo 4.5rem usado pelo AppShell).

— referente a src/components/pwa/PwaPrompt.tsx, linha 76

### O aviso de versão nova não chegava (03/11/2026)

**Achado de 03/11/2026: o dono não recebia "Nova versão disponível".** O `useRegisterSW()`
era chamado sem opções, e assim quem decide quando conferir o `sw.js` é o navegador, que só
faz isso numa navegação (abrir o app do zero, recarregar). O app instalado no celular volta
do segundo plano sem navegar, e a troca de tela é do react-router, não do navegador: o
aparelho podia passar dias na versão velha sem o aviso aparecer.

Agora o `onRegisteredSW` liga três gatilhos, todos chamando a mesma `checar()`:

- **`visibilitychange` com a tela visível** — o caso do dono, que tira o app do segundo
  plano;
- **`online` na `window`** — a internet voltou, e a checagem que o offline barrou pode
  acontecer;
- **`setInterval` de `INTERVALO_DE_CHECAGEM_MS` (1 h)** — para o app que fica aberto na
  tela o dia inteiro, como no computador.

`checar()` passa por `deveChecarAtualizacao` (`src/lib/atualizacao.ts`): não checa offline,
nem com um worker novo já instalando, nem a menos de `INTERVALO_MINIMO_MS` (**5 min**) da
última checagem. Os 5 minutos existem porque, na rua, a pessoa alterna de app o tempo todo:
sem eles, cada volta à tela seria uma busca do `sw.js`. Exemplo: checou às 10:00; voltou à
tela às 10:01 e às 10:04, nada; voltou às 10:05, checa. A tentativa barrada por estar
offline **não** conta como checagem: a próxima volta à tela, já com internet, checa na hora.

Quando passa, `checar()` busca o `sw.js` com `cache: 'no-store'` e só chama
`registration.update()` se ele voltar com status 200. O `update()` que acha um worker novo
leva ao evento `waiting` do workbox-window, que é o que acende o aviso. O `sw.js` já sai com
`no-cache` da Vercel (ver `vercel.json` abaixo), então a busca chega ao servidor. Erro de
rede e erro do `update()` são engolidos com `.catch(() => {})`: offline é o estado normal do
app, não falha, e não pode virar mensagem na tela nem rejeição solta no console.

**Os gatilhos ligam uma vez só.** Eles ficam ligados enquanto a página vive, e a guarda
`checagensLigadas` é variável de módulo, não estado do componente: o React em modo estrito
chama o inicializador do `useState` duas vezes no desenvolvimento, e o `useRegisterSW` cria
o registro ali — sem a guarda, seriam dois ouvintes de cada e duas buscas a cada volta à
tela. Por ser estado de módulo, o teste usa `vi.resetModules()` e `import()` dinâmico (ver
`src/test/` abaixo) e tira os ouvintes no `afterEach`, porque o jsdom é o mesmo para o
arquivo inteiro.

**Nada recarrega sem o toque.** `registerType: 'prompt'` continua (ver `vite.config.ts`
abaixo): a checagem só faz o aviso aparecer mais cedo, e o worker novo fica esperando até a
pessoa tocar em "Atualizar".

**O relógio de 5 s no "Atualizar".** Ao tocar, o botão fica desabilitado com
"Atualizando…", `updateServiceWorker()` manda o worker novo assumir e um `setTimeout`
agenda `window.location.reload()` para 5 s depois. O caminho normal recarrega antes: o
vite-plugin-pwa recarrega sozinho no evento `controlling`, quando o worker novo assume. Mas
se a mensagem de `skipWaiting` se perde ou o worker novo não assume, a pessoa ficaria
olhando um botão que não faz nada. O relógio garante que, tocado "Atualizar", a página
recarrega de qualquer jeito — inclusive quando `updateServiceWorker()` rejeita, caso em que
a falha continua indo para o console.

— referente a src/components/pwa/PwaPrompt.tsx e src/lib/atualizacao.ts

## src/index.css

Aplicação somente em tema claro. Impede o navegador de escurecer campos de formulário, barras de rolagem e autofill em dispositivos configurados no modo escuro.

— referente a src/index.css, linhas 7–9

## src/lib/firebase.ts

Inicialização única do Firebase.

As chaves vêm de `.env.local` (veja `.env.example`). Elas NÃO são segredo — a config web do Firebase vai no bundle e é pública por design. Quem protege os dados são as regras de segurança do Firestore, nunca o fato de a chave estar escondida.

— referente a src/lib/firebase.ts, linhas 17–24

> **AVISO**
> `initializeAuth` em vez de `getAuth` para escolher a persistência explicitamente. A ordem importa: o SDK usa a primeira que funcionar.
>
> IndexedDB primeiro porque sobrevive a fechar e reabrir o navegador — é o que permite o app continuar autenticado offline. Sem isso, reabrir sem internet jogaria o usuário para a tela de login e ele não conseguiria entrar (login exige rede).

— referente a src/lib/firebase.ts, linhas 50–58

> **AVISO**
> Persistência local do Firestore.
>
> `persistentMultipleTabManager` mantém o cache coerente se o usuário abrir o app em mais de uma aba — requisito explícito do projeto.
>
> Se o navegador não suportar (IndexedDB bloqueado, aba anônima em alguns navegadores), cair para cache em memória é melhor que quebrar o app: ele continua funcionando online, só perde o offline. O aviso fica no console porque é uma degradação silenciosa e importante.
>
> ATENÇÃO: este é o ÚNICO cache de dados do app. Não criar uma camada paralela (nem no Workbox, nem "na mão") — ela competiria com esta e serviria dado velho por cima do que o Firestore considera correto.

— referente a src/lib/firebase.ts, linhas 63–77

Emuladores locais, para desenvolver e testar regras sem tocar em produção.

— referente a src/lib/firebase.ts, linha 97

## src/main.tsx

`App` é importado dinamicamente para que uma falha na inicialização do Firebase (config ausente) vire uma tela explicativa em vez de tela branca. O erro acontece ao avaliar o módulo, antes de o React montar — por isso um error boundary não pegaria.

Desde 21/09/2026 isso é `await import('./App')` no topo do módulo, dentro de `try/catch`, e não mais cadeia de `.then().catch()`. O comportamento é o mesmo; o que muda é a leitura. Top-level await torna o módulo assíncrono, o que aqui não custa nada porque `main.tsx` é o ponto de entrada e ninguém o importa.

— referente a src/main.tsx, arquivo inteiro

## src/vite-env.d.ts

Tipagem das variáveis de ambiente do projeto. Serve para o TypeScript reclamar de um nome errado em vez de entregar `undefined` em runtime.

— referente a src/vite-env.d.ts, linhas 3–6

'true' liga os emuladores locais em vez do Firebase de verdade.

— referente a src/vite-env.d.ts, linha 12

## vite.config.ts

https://vite.dev/config/

— referente a vite.config.ts, linha 6

'prompt' e não 'autoUpdate': o requisito pede que a atualização seja COMUNICADA ao usuário ("aviso de atualização disponível"). Com autoUpdate a troca acontece calada. Quem mostra o aviso e aplica a atualização é o src/components/pwa/PwaPrompt.tsx.

— referente a vite.config.ts, linhas 11–14

Ícones e <link> do head vêm do pwa-assets.config.ts. Não listar à mão.

— referente a vite.config.ts, linha 16

Sem travar orientação: o app precisa servir celular E desktop.

— referente a vite.config.ts, linha 29

> **AVISO**
> Só o shell do app é pré-cacheado. Os dados ficam por conta da persistência do Firestore.
>
> NÃO incluir `webmanifest` aqui: o plugin já injeta o manifest.webmanifest na lista de precache por conta própria. Incluir no glob faz a mesma URL entrar duas vezes com revisões diferentes, o Workbox aborta com `add-to-cache-list-conflicting-entries`, e o service worker ativa sem cachear NADA — o app deixa de abrir offline sem nenhum erro visível no build.

— referente a vite.config.ts, linhas 34–42

SPA: qualquer rota (/clientes, /rotas, ...) cai no index.html.

— referente a vite.config.ts, linha 44

> **AVISO**
> ATENÇÃO — não adicionar `runtimeCaching` para o Firestore. O SDK já tem persistência local própria (IndexedDB); cachear as chamadas dele no Workbox criaria uma segunda camada de cache competindo com a primeira e serviria dado velho por cima do que o Firestore considera correto. É proibido pelo requisito offline-first.

— referente a vite.config.ts, linhas 48–52

> **AVISO**
> O service worker fica fora do `npm run dev` DE PROPÓSITO.
>
> Não adianta ligar isto para "testar offline em dev": em dev o Vite serve o app sem bundle, como ~24 módulos separados gerados sob demanda (/src/main.tsx, /src/App.tsx, /node_modules/.vite/deps/...). Esses módulos não entram no precache — o service worker de dev pré-cacheia só `registerSW.js` e `/index.html`. Offline, o HTML abriria e todo o JavaScript falharia: tela branca.
>
> Testar PWA e offline SEMPRE pela build de produção:
>   npm run preview:treino

— referente a vite.config.ts, linhas 54–64

O bloco `build` separa o que vem de `node_modules` em dois chunks próprios, por
`build.rolldownOptions.output.codeSplitting.groups`: `firebase` (`@firebase/*` e
`firebase`, prioridade 2) e `vendor` (todo o resto de `node_modules`, prioridade 1). A
prioridade maior faz o Firebase ganhar do `vendor` — sem ela, os módulos do Firebase
cairiam no grupo genérico. O regex usa `[\\/]` e não `/` porque no Windows o caminho do
módulo vem com `\`, e a doc do rolldown pede os dois separadores. `manualChunks` está
depreciado no Vite 8 (o rolldown o ignora quando `codeSplitting` existe), por isso não é
usado. O código do app, inclusive `src/lib/firebase.ts`, continua no chunk do `App` — é o
que mantém o `import('./App')` do `src/main.tsx` rejeitando quando a config falta, e com
isso a `SetupError`.

O ganho, medido em 24/09/2026: antes, `App-*.js` tinha 777 kB (Firebase, react-router,
lucide e o app juntos) e `index-*.js` 184 kB (React), e qualquer mudança no app trocava o
hash do `App` inteiro. Depois: `App` 89 kB, `vendor` 243 kB, `firebase` 642 kB, `index`
2,7 kB. Com uma troca de texto em `ClientesPage.tsx`, `firebase-*.js` e `vendor-*.js`
mantiveram o mesmo nome e só `App-*.js` e `index-*.js` mudaram (o `index` porque guarda o
nome com hash do `App`) — numa atualização comum, o aparelho baixa ~92 kB em vez de
~960 kB. O aviso de chunk acima de 500 kB continua, agora só no `firebase-*.js`; o limite
(`chunkSizeWarningLimit`) não foi aumentado de propósito.

---

# Invariantes acrescentadas na varredura de defeitos (08/08/2026)

Estas NÃO vieram de comentários extraídos. São regras descobertas ao corrigir defeitos
depois que o código já estava sem comentários. Como não há mais comentários no código,
elas só existem aqui.

## src/lib/firebase.ts

> **AVISO**
> `initializeFirestore()` e `initializeAuth()` LANÇAM se chamados uma segunda vez
> ("initializeFirestore() has already been called with different options").
>
> Havia um `try/catch` cujo `catch` chamava `initializeFirestore()` de novo. Esse
> "fallback" derrubaria o app em vez de salvá-lo — a rede de segurança tinha um buraco
> exatamente no ponto em que seria acionada. Nos `catch` use `getFirestore(app)` e
> `getAuth(app)`, que devolvem a instância existente e nunca lançam.
>
> Pior: aquele `catch` também NÃO capturava o caso que dizia tratar. Falha de
> persistência (IndexedDB indisponível) não é lançada de forma síncrona por
> `initializeFirestore` — ela aparece depois, de forma assíncrona. Por isso a checagem
> de suporte agora é feita ANTES, com `suportaPersistencia()`, que testa `indexedDB`
> diretamente e é determinística.

`initializeApp` é protegido por `getApps().length > 0` para sobreviver a re-execução do
módulo (HMR).

## src/auth/AuthProvider.tsx

> **AVISO**
> `getIdTokenResult()` renova o token pela rede quando ele está expirado ou perto de
> expirar (~5 min). Offline isso REJEITA.
>
> A versão anterior concluía `businessId = null` nesse caso, e o usuário caía na tela
> "Conta sem empresa vinculada" — justamente no cenário de aceite principal do projeto
> (reabrir o app offline). Hoje só o `businessId` vindo do claim é salvo em `localStorage`,
> por uid; quando o token não traz claim, essa entrada é removida e o app usa
> `VITE_BUSINESS_ID`. Se ler o token falhar, tenta o claim salvo antes da variável.
>
> Isso NÃO é brecha de segurança: o valor só escolhe o caminho dos dados
> (`businesses/{businessId}/...`). Quem autoriza são as regras do Firestore — se o valor
> estiver errado, a regra recusa.

O callback do `onAuthStateChanged` é assíncrono, então duas mudanças de sessão em
sequência podem resolver fora de ordem. Antes de gravar o estado, o código confere
`ativo` (o efeito não foi desmontado) e `auth.currentUser?.uid === u.uid` (a resposta
ainda corresponde à sessão atual).

O código de erro `auth/api-key-not-valid...` (com o sufixo variável) tem mensagem
própria. Sem isso, uma chave errada em produção mostraria "Não foi possível entrar.
Tente novamente." para sempre, sem nenhuma pista de que o problema é configuração.

## src/App.tsx

> **AVISO**
> `<PwaPrompt />` fica FORA de `<RequireAuth>`, no nível do `App`.
>
> Ele estava dentro do `AppShell`, que está atrás da guarda de autenticação — ou seja,
> só aparecia para quem já tinha sessão E `businessId`. Como `registerType` é `prompt`
> (a atualização exige confirmação do usuário), alguém parado na tela de login ou na
> tela "Conta sem empresa vinculada" nunca veria o aviso e ficaria presa numa versão
> antiga do app, sem caminho para atualizar.

## Rejeições de Promise não tratadas

Handlers de clique que chamam função assíncrona (`sair()`, `updateServiceWorker()`)
usam `.catch()` com log. Antes usavam `void`, que descarta a Promise e transforma
qualquer falha em `unhandledrejection` silencioso.

## Dados reais nas páginas

As rotas de `src/App.tsx` montam Clientes, Cliente, Rotas e Financeiro com os hooks de
dados reais. Clientes e Rotas usam `useClientes()`, Cliente e o painel desktop usam
também `useCarne`, e Financeiro usa `useCarneDaEmpresa`. Nenhuma dessas páginas é demo.

---

# Invariantes sem dono — o que as Security Rules não expressam (28/08/2026)

Escrito na etapa 1, junto com a primeira regra por-coleção (`clients`).

Este projeto não tem Cloud Functions e não vai ter — o plano Spark não as inclui.
Isso faz do `firestore.rules` a **única** validação de schema que os dados vão ter.
As regras cobrem bastante: tipo de campo, obrigatoriedade, tamanho, lista fechada de
campos, imutabilidade e carimbo de tempo do servidor. O que segue é o que elas **não**
alcançam. Cada item aqui é um invariante que, se ninguém assumir explicitamente, não
tem dono nenhum.

## 1. Unicidade de `numero` — 🟢 com dono desde 21/09/2026

Uma regra enxerga o documento sendo escrito e nada mais. Para saber se já existe outro
cliente com `numero: 7` seria preciso varrer a coleção, e regra não varre. `get()` lê um
documento de caminho conhecido, custa uma leitura faturada, e não resolve o caso real:
**dois dispositivos offline podem criar o número 7 ao mesmo tempo e ambos passam**, cada
um contra um cache que não conhece o outro.

**Implementado em 21/09/2026** em `clienteComNumero` (`src/lib/cliente.ts`), consumido por
`validarCliente` e exibido ao vivo no campo de número do formulário. Verificado no roteiro
de aceite do mesmo dia: número repetido recusa, número de arquivado aceita.

Consequência prática: **a checagem local não garante unicidade entre aparelhos offline**.
Ela recusa a duplicata que o cache já conhece; não aloca nem reserva números.

**Dono decidido em 01/09/2026, confirmado pelo dono do negócio em 03/09/2026:** o caminho
de escrita do app. **Atualização do dono e do Victor em 30/10/2026:** no cadastro novo,
o app sugere `max(numero) + 1` entre todos os clientes, arquivados inclusive; lista vazia
sugere 1. O dono pode trocar a sugestão para manter **o mesmo número que já tem no papel**.
Depois de salvo, `numero` é fixo. A lista de papel e a sugestão convivem: não retire a
sugestão por causa da decisão anterior.

A sugestão só aparece com a lista `confiavel`. Com `desconhecida` ou `parcial`, o campo
fica vazio e o aviso existente continua aparecendo; o cache parcial pode não conhecer o
maior número. Ao passar a `confiavel`, preenche uma vez, usando a lista daquele momento,
e nunca sobrescreve o que o dono digitou, mesmo que tenha apagado. Na edição não há
sugestão. Isso não reserva números nem garante unicidade entre aparelhos offline;
contador transacionado e reserva de bloco continuam descartados.

Sendo assim, o formulário de cadastro consulta os clientes que o listener já mantém em
cache e **recusa um número que já exista**, com mensagem explícita. É verificação local,
não garantia distribuída; mas com um usuário num dispositivo é o que dá para ter, e num
cadastro manual de centenas de registros o erro de digitação é o caso comum, não a borda.
Essa checagem já está em `validarCliente`, usando `clienteComNumero` sobre a lista local.

> ⚠️ **A checagem tem que ignorar `arquivado: true`.** Corrigir número digitado errado é
> arquivar e recadastrar (ver o comentário do `allow delete: if false`). Se o registro
> arquivado continuar ocupando o número, um erro de digitação **queima aquele número para
> sempre** — e o cliente real que o tem nunca mais consegue ser cadastrado.

## 2. `nomeBusca` ser de fato `normalizar(nome)` — 🟡 dono frágil

A regra verifica que `nomeBusca` existe, é string e tem tamanho plausível. Ela **não tem
como** verificar que é a normalização de `nome`: a linguagem das regras não faz
decomposição NFD nem remoção de diacríticos. `lower()` existe; tirar acento, não.

Dono: o caminho de escrita da aplicação, que deve derivar `nomeBusca` de `nome` num
lugar só. **Todo caminho de escrita alternativo quebra isso em silêncio** — edição pelo
console do Firebase, correção manual, qualquer ferramenta administrativa futura. O sintoma não é erro: é o cliente
sumir da busca.

## 3. `criadoEm` significa "quando sincronizou", não "quando cadastrei" — 🟢 resolvida em 03/09/2026

A regra exige `dados().criadoEm == request.time`, e `request.time` é o relógio do
**servidor** no instante em que a escrita é processada. Isso é deliberado: impede um
aparelho com relógio errado — ou mexido de propósito — de antedatar um registro.

O preço aparece na fila offline. O carimbo nasce quando a fila sobe, não quando foi
enfileirada:

> O dono cadastra a Dona Maria numa **terça**, na casa dela, sem sinal. O celular só volta
> a ter internet no **sábado**. `criadoEm` fica sábado. Não há aviso, e a diferença não é
> recuperável depois.

Como o cadastro das ~700 linhas do caderno vai acontecer durante visitas, possivelmente
sem sinal, esse desvio não é borda: é o caso comum. Consequência: **`criadoEm` não
responde "quantos clientes entraram em setembro"**. Se essa pergunta importar, precisa de
um campo separado escrito pelo dispositivo — e aí volta o problema do relógio, porque
regra nenhuma consegue validá-lo (mesma natureza da armadilha #4).

~~Nada a fazer hoje. Fica registrado para ser decidido de olhos abertos na etapa 3, e não
descoberto meses depois num relatório.~~

**Decidido na etapa 3, em 03/09/2026: existe o campo separado.** `cadastradoEm` é uma
string `'YYYY-MM-DD'` escrita pelo relógio do aparelho, **obrigatória** e imutável — ver a
seção `firestore.rules` no topo deste arquivo para o porquê da obrigatoriedade e da forma.

`criadoEm` **continua sendo a data da sincronização** e não muda de significado. Os dois
campos convivem e respondem perguntas diferentes: `cadastradoEm` responde "em que dia eu
estava na casa do cliente", `criadoEm` responde "quando isso chegou ao servidor". Quem
quiser contar quantos clientes entraram em setembro usa `cadastradoEm`.

O problema do relógio, levantado acima, não foi resolvido e **não tem como ser**: regra
nenhuma valida o relógio de quem escreve (mesma natureza da armadilha #4). O que se ganhou
é que o dado agora é *autodeclarado e plausível* em vez de *sistematicamente errado*. O
regex barra lixo grosseiro; um aparelho com a data trocada continua podendo mentir, e isso
é aceito conscientemente — o campo é para relatório do dono, nunca para autorização.

## 4. `atualizadoPor` ser mesmo o dispositivo que escreveu — 🟢 aceito

É uma string autodeclarada. Regra nenhuma verifica a origem dela.

Isso é aceitável **porque o campo é diagnóstico, não autorização**: ele existe para
tornar diagnosticável a perda de campo sob last-write-wins. **Nunca usar `atualizadoPor`
numa condição de regra** — seria autorização baseada em algo que o próprio cliente
escreve.

## 5. Coerência entre documentos — geração testada e lote no app

As regras atuais validam cada documento, mas não conferem estas relações entre eles:

- a soma das parcelas ser igual ao valor da venda;
- o número de parcelas gravadas bater com `numeroParcelas`;
- uma parcela pertencer a uma venda que existe.

Dono: `gerarParcelas()` e seus testes em `src/lib/parcelas.test.ts`, com
`montarCamposVenda` montando os documentos. `registrarVenda` em `useCarne` já grava venda
e parcelas em um único `writeBatch`, evitando entrega parcial do lote. Na leitura,
`montarCarne` compara as parcelas presentes com `venda.numeroParcelas` e não considera
quitada uma venda não cancelada com carnê incompleto. Isso não faz a regra verificar
a soma ou a relação entre os documentos.

## 6. O Admin SDK ignora as regras por completo — 🟢 sem objeto hoje

Registrado como princípio, não como risco corrente. Service account **bypassa as Security
Rules**: nenhuma validação deste arquivo se aplica a ela.

Isto valia para o script de importação em Python, **que deixou de existir em 01/09/2026** —
o dono preferiu não mexer na planilha e cadastrar à mão pelo app. Hoje não há nenhum caminho
de escrita com service account, e por isso `firestore.rules` é a validação única e completa
do projeto.

Volta a valer no instante em que qualquer ferramenta administrativa for escrita. Se isso
acontecer, toda validação que importa passa a precisar existir **duas vezes**.

## 7. Dígito verificador de CPF — 🟢 com dono desde 21/09/2026

Regras não têm laço nem aritmética suficiente para calcular dígito verificador. A regra
limita tamanho de `cpfDigits` e nada mais.

Dono: `situacaoCpf` em `src/lib/cpf.ts`, consumida por `validarCliente`, que **bloqueia o
salvamento** quando o dígito não fecha. Sem importação, todo CPF entra digitado pelo dono,
um a um — o que faz da validação no formulário a única que vai existir. Ver o AVISO na
seção do `src/lib/cliente.ts` para o porquê de bloquear em vez de avisar.

## 8. O que É exprimível e ainda não foi feito

Para não confundir "impossível" com "ainda não":

- **Formato por regex.** `string.matches()` existe. `telefoneDigits` só com dígitos e
  `cpfDigits` com exatamente 11 dígitos são perfeitamente exprimíveis. Ficaram de fora
  de propósito: sem importação, os formatos reais aparecem aos poucos, conforme o dono
  cadastra. Apertar a regra antes de ver dado verdadeiro é recusar dado verdadeiro.
- **Faixa de `numero`.** Hoje só `> 0`. Um teto (`<= 10000`) é trivial e vale a partir do
  momento em que o dono disser até que número a lista dele vai.

## 9. O curinga `{documento=**}` anulava tudo isto

Até 28/08/2026 o `firestore.rules` terminava com:

```
match /{documento=**} {
  allow read, write: if podeAcessar(businessId);
}
```

> **AVISO**
> No Firestore, basta **uma** regra casada permitir para o acesso ser concedido. As
> regras são combinadas por OU, não por E. Uma regra por-coleção estrita escrita ao lado
> desse curinga seria **inerte**: o curinga também casa com `clients/{clientId}` e
> autoriza a escrita que a regra estrita acabou de recusar.

Por isso o curinga foi removido inteiro, e não apenas complementado. O efeito colateral é
proposital e vale escrito: **uma coleção nova agora é ingravável até a regra dela existir
neste arquivo.** É o que dá dente à regra do `CLAUDE.md` de que toda coleção nasce com
sua regra e seu teste no mesmo commit. `tests/regras/acesso.test.ts` tem os testes que
impedem o curinga de voltar sem que alguém perceba.

## Bloqueador de anúncios × canal do Firestore

Encontrado no teste manual da etapa 5, em 22/09/2026, num Brave com os escudos ligados.
O console mostrava:

```
POST https://firestore.googleapis.com/google.firestore.v1.Firestore/Write/channel
  ?...&TYPE=terminate&...   net::ERR_BLOCKED_BY_CLIENT
```

**`ERR_BLOCKED_BY_CLIENT` não vem do servidor nem do nosso código** — é o navegador, ou
uma extensão dele, recusando a requisição antes de ela sair. Naquele caso era a chamada
`TYPE=terminate`, que o SDK faz ao fechar o canal de long-polling, e nada se perdeu: os
dados já tinham subido, conferidos no Console do Firebase.

Fica registrado porque a conclusão fácil é errada nos dois sentidos:

- **Não é bug do app, então não saia caçando no código.** Se o erro for só no `terminate`,
  é cosmético.
- **Mas também não é inofensivo por definição.** O Firestore web fala por um canal
  persistente com `googleapis.com`. Um bloqueador mais agressivo, ou uma rede corporativa
  com filtro, pode recusar o canal inteiro — e aí o sintoma é o app parecer offline para
  sempre, com o selo de sincronização preso, sem nenhum erro que aponte para a causa.

O que fazer quando aparecer: conferir **qual** requisição foi bloqueada. Só `terminate` é
ruído. `Listen/channel` ou `Write/channel` bloqueados significam que aquele aparelho não
sincroniza, e a saída é o usuário liberar o domínio — não há conserto possível no código,
porque a recusa acontece antes da rede.

## src/lib/venda.ts — a regra recusa, mas offline ninguém fica sabendo

Encontrado em 22/09/2026, conferindo à mão os documentos que o código monta contra o
`firestore.rules` já publicado. Não apareceu em teste nenhum e não apareceria: em teste
a escrita é síncrona e o erro volta na hora.

**R$ 0,03 em 12 parcelas.** `gerarParcelas` faz `floor(3/12) = 0`, então onze parcelas
nascem com `valorCentavos: 0`. A regra de `installments` exige `valorCentavos > 0`, então
o servidor recusa — **mas só quando a sincronização acontecer.**

Offline, o caminho é este: o lote entra no cache, a tela mostra o carnê completo, o dono
fecha o app e vai para a próxima visita. Horas depois, com a rede de volta, o Firestore
recusa e o carnê some. O `catch` do `commit()` registra a falha, mas ninguém está olhando,
e o dono já saiu da casa do cliente achando que lançou.

Corrigido com validação no formulário (`erroDasParcelas` recusa `numero > centavos`), e o
motivo vale mais do que o caso:

**Ano 9999 também tem esta armadilha.** `9999-06-01` é uma data civil válida, mas em 12
parcelas gera vencimentos no ano 10000, recusados pelo formato de quatro dígitos da regra
de `installments`. Como venda e parcelas vão num `writeBatch`, a recusa derruba **o lote
inteiro**, não apenas a parcela inválida.

`erroDaDataVenda`, usada por `validarVenda`, confere o último vencimento com
`vencimentoDaParcela` e recusa na data da venda se ele não passar em `ehDataCivil`.
Só faz essa checagem quando número de parcelas e dia de vencimento estão nas faixas
válidas, para não atribuir à data um erro de outro campo. Uma venda em novembro de 9999
com uma parcela ainda cabe; em dezembro, nem uma cabe. O conserto fica na validação do
formulário, sem mudar `gerarParcelas`, `data.ts` ou a regra.

> **Offline transforma erro de validação em erro silencioso e atrasado.** A recusa do
> servidor chega longe, no tempo e no espaço, de quem digitou. Por isso **toda restrição
> que a regra impõe precisa existir também no formulário** — não como duplicação
> defensiva, mas porque a regra sozinha só protege o banco, não o usuário.

Checagem prática ao mexer em `montarCamposVenda` ou `montarCamposPagamento`: abra o
`firestore.rules`, leia `tiposValidos()` da coleção, e confira campo a campo se o
formulário recusa antes o que a regra recusaria depois. As fixtures de
`tests/regras/ambiente.ts` (`vendaValida`, `parcelaValida`, `pagamentoValido`) são o
espelho do que o código deve produzir — mas **nada automatiza essa comparação**, porque
`vitest.rules.config.ts` deliberadamente não importa de `src/`. É conferência manual,
e está registrada aqui por isso.

### Itens da venda — aqui a validação do código é a única (30/10/2026)

Pedido do dono: cada venda registra a quantidade, a descrição e o valor de cada produto. O
formulário troca o campo "Valor" por uma lista de itens, e o total **não é mais digitado**:
`valorTotalCentavos` sai de `totalDosItens`, a soma de `quantidade × valorUnitarioCentavos`.
As parcelas continuam saindo do total, como antes, e "parcelas demais para este valor"
passa a conferir contra a soma dos itens.

**O resto desta seção é sobre o formulário espelhar a regra. Para `itens`, não há o que
espelhar.** A regra confere só que `itens` é uma lista de 1 a 30 elementos — a linguagem de
regras não percorre os elementos (AVISO na seção dos itens em `firestore.rules`). Então:

- cada item precisa ter `quantidade` inteira de 1 a 999, `descricao` de 1 a 120 caracteres
  depois do `trim` e `valorUnitarioCentavos` inteiro maior que zero — **só `validarItens`
  confere isso**;
- a soma precisa ser inteiro exato (`Number.isSafeInteger`) e bater com
  `valorTotalCentavos` — **só `totalDosItens` garante isso**;
- os tetos de 999 e de 120 caracteres não existem na regra. Se mudarem, mudam só em
  `LIMITES_VENDA`.

O risco aqui é o contrário do zero centavo acima. Lá, o erro do código vira **recusa**
silenciosa e atrasada. Aqui, vira **aceitação** silenciosa: o servidor grava o item errado
ou o total que não bate, e `imutaveisPreservados()` não deixa corrigir nem `itens` nem
`valorTotalCentavos` depois. Por isso `montarCamposVenda` não confia no formulário: monta
os itens por `lerItens` e **lança** se algum não passar, antes de qualquer coisa chegar ao
`writeBatch`. A mensagem do erro está nos testes, para o guarda não sumir.

Soma grande demais não é teórica: 999 unidades de um valor de 13 dígitos cabem nos campos
(o valor unitário aceita 15 caracteres) e passam de 9 × 10^15. `validarItens` devolve
"Total grande demais" no erro geral, e o teste `total grande demais aparece ao lançar e não
grava` cobre isso pela tela.

**Venda antiga continua sem `itens`.** `paraVenda` deixa o campo `undefined`, e
`VendaExpansivel` só mostra a lista quando há itens. Não existe migração, nem pode existir:
a regra recusa acrescentar `itens` a uma venda já gravada.

**A leitura confia no formato.** `paraVenda` copia `itens` como veio, sem conferir cada
elemento. Uma venda gravada fora do app com `itens: ['panela']` passaria pela regra e
apareceria na lista como uma linha sem quantidade nem descrição, com traços no lugar dos
valores — sem quebrar a tela (`formatarCentavos` devolve "—" para o que não é número), mas
sem sentido. Só o app grava vendas hoje, então ficou assim.

## src/data/useCarne.ts — a venda e as parcelas vão num lote só

`registrarVenda` usa `writeBatch`, não vários `setDoc`. Não é preferência de estilo.

Meia venda gravada — o cabeçalho sem as parcelas, ou as parcelas sem o cabeçalho — deixa
um carnê que não fecha. `montarCarne` cruza os três listeners por `saleId`; hoje também
compara a quantidade presente com `venda.numeroParcelas`. Uma venda não cancelada sem
todas as parcelas fica incompleta, nunca quitada, e a tela avisa que o saldo pode estar
menor que o real. Esse aviso de leitura não substitui a gravação atômica.

Com o lote, offline a coisa toda fica na fila e sobe inteira ou não sobe. Verificado no
bloco 8 da bateria de 22/09: criado offline, navegador fechado e reaberto ainda offline,
sincronizado em 2 s ao religar, e as 2 de 2 parcelas chegaram.

## src/components/layout/useTelaLarga.ts — CSS não resolve, e o custo é leitura

O painel lateral só existe no desktop. A tentação é `hidden lg:block`.

**Isso esconde o componente mas o monta.** `PainelDoCliente` chama `useCarne`, que sobe
**três listeners** do Firestore. Com CSS, todo celular que abrisse a lista de clientes
pagaria a leitura do carnê de um cliente que ninguém abriu — e a lista auto-seleciona o
primeiro, então aconteceria sempre, em toda sessão.

Por isso a decisão é em JS (`useSyncExternalStore` sobre `matchMedia`), e o painel
simplesmente não é renderizado abaixo de 1024px. O mesmo gancho decide se o clique na
lista seleciona o painel ou navega para `/clientes/:id` — o que CSS também não faria.

Primeira versão usava `useEffect` + `setState` e o ESLint recusou
(`react-hooks/set-state-in-effect`), com razão: é exatamente o caso que
`useSyncExternalStore` existe para resolver.

## .env.development e .env.treino

O Vite carrega `.env.[modo]` por cima do `.env`. Os dois arquivos trocam só
`VITE_BUSINESS_ID`, para `loja-treino`; a config do Firebase continua vindo do `.env`.

- `.env.development` vale para `npm run dev`.
- `.env.treino` vale para `vite build --mode treino`, que é o que `npm run preview:treino`
  roda. É build de produção de verdade — `NODE_ENV=production`, service worker, precache —
  e só a empresa muda. Por isso é o único jeito local de testar PWA e offline.

Os dois gravam no **Firestore real**, com as mesmas regras e o mesmo usuário, só que sob
`businesses/loja-treino`. Não é emulador. O que eles evitam é sujar
`businesses/loja-principal`, a empresa que o dono precisa receber vazia — foi exatamente
assim que os testes de 21 e 22/09 deixaram dado lá: sem claim no token, o `AuthProvider`
usa `VITE_BUSINESS_ID`, e o `.env` diz `loja-principal`.

O script `preview` saiu de propósito. Depois de `npm run build` ele serviria um bundle que
grava em `loja-principal`.

A porta é 4174, não 4173. Em `localhost:4173` mora o service worker de builds antigos que
gravavam em `loja-principal`, com a fila offline deles. Outra porta é outra origem: sem
esse worker e sem aquela fila.

Os dois arquivos são versionados de propósito — não têm segredo. O `.gitignore` ignora
`.env` e `*.local`, não `.env.[modo]`.

> **AVISO**
> Um `.env.development.local` ou `.env.treino.local` com `loja-principal` desfaz o
> isolamento em silêncio: o `.local` do modo vence o arquivo do modo, e nada no build
> avisa. Para conferir, procure a empresa no bundle: depois de `npx vite build --mode
> treino`, `loja-treino` tem que aparecer em `dist/assets/*.js` e `loja-principal` não.

## src/lib/ambiente.ts e src/components/FaixaDeTreino.tsx

A faixa "Ambiente de treino — nada do que for lançado aqui é real." decide pela
**empresa**, não pelo `MODE`. Na Vercel o Preview é build de produção: `import.meta.env.MODE`
vale `'production'` tanto no Preview quanto na Production. O que difere entre os dois é só
`VITE_BUSINESS_ID`.

A regra é `ehProducao`: produção é `VITE_BUSINESS_ID === 'loja-principal'` **e** emuladores
desligados. Todo o resto mostra a faixa. A pergunta é "isto é produção?", e não "isto é
treino?", de propósito: configuração errada — empresa com erro de digitação, espaço sobrando,
maiúscula, variável ausente — faz a faixa **aparecer**, nunca sumir. A comparação é exata
pelo mesmo motivo.

Emulador conta como não-produção, mesmo com `loja-principal`: o dado vai para o emulador,
não para a empresa real.

A Production da Vercel **mostra a faixa até a entrega**, porque fica sem `VITE_BUSINESS_ID`
até o dono começar. É esperado, não é defeito.

A faixa fica em `App.tsx`, como primeiro filho do `BrowserRouter` e fora do `AppShell`, para
aparecer também no login.

> **AVISO**
> A faixa lê a variável do **build**. Hoje isso equivale a ler a empresa em uso, porque
> ninguém tem o claim `businessId` (só o Admin SDK grava claim, e o projeto não usa) e o
> `AuthProvider` cai no `VITE_BUSINESS_ID`. No dia em que existir claim, o `AuthProvider`
> passa a preferi-lo — e a faixa precisa passar a ler a empresa resolvida do contexto de
> auth, senão um usuário com claim `loja-principal` num build de treino veria a faixa
> gravando em produção, ou o contrário.

## vercel.json e a Vercel

**O rewrite só pega caminho sem ponto.** `"/((?!.*\\.).*)"` manda para `/index.html` o que
não tem `.` no caminho: as rotas do app (`/clientes`, `/clientes/:id`, `/rotas`,
`/financeiro`, `/login`) e os IDs do Firestore não têm ponto. Se o rewrite pegasse tudo, um
asset inexistente — um `/assets/App-antigo.js` pedido por um `index.html` velho — voltaria
como HTML com status 200, e com o cabeçalho `immutable` esse HTML ficaria um ano no
navegador no lugar do JavaScript: tela branca, sem erro que aponte a causa. Com o filtro,
dá 404.

**Os cabeçalhos.** `/assets/*` tem hash no nome, então recebe
`public, max-age=31536000, immutable`: o nome muda quando o conteúdo muda. Todo o resto
(`/`, `index.html`, `sw.js`, `manifest.webmanifest`, `workbox-*.js`, ícones) recebe
`no-cache`. Um `sw.js` ou `index.html` velho em cache prende o aparelho na versão antiga, e
o aviso de atualização do `PwaPrompt` depende de o navegador buscar o `sw.js` de novo.

**Preview é build de produção.** `NODE_ENV=production`, service worker e precache, igual à
Production. O que difere entre os dois ambientes vem só de variável — por isso a faixa de
treino decide pela empresa e não pelo `MODE` (ver `src/lib/ambiente.ts` acima).

**Cada deploy é uma origem.** Cada deploy tem URL própria, e cada URL tem cache, fila
offline, service worker e login próprios. Um teste offline feito numa URL de deploy some no
push seguinte. Testar offline só no branch `treino`, que tem endereço estável, ou em
`localhost:4174` (`npm run preview:treino`).

**Variável nova só vale no próximo deploy.** O Vite embute `VITE_*` no bundle em tempo de
build; mudar no painel não altera o que já foi publicado. É preciso *Redeploy*.

**Production fica sem `VITE_BUSINESS_ID` até a entrega.** Sem empresa, a URL de produção
não tem onde gravar, e `loja-principal` só recebe dado quando o dono começar. Cadastrar a
variável antes disso reabre exatamente o problema que o `.env.development` e o `.env.treino`
fecharam: teste gravando na empresa que o dono precisa receber vazia.

**A proteção de deploy (Vercel Authentication) fica desligada**, para o iPhone abrir o
treino sem conta da Vercel. Os previews ficam públicos, mas só mostram o login; quem
protege os dados são as regras do Firestore, não o sigilo da URL.

## src/test/ e os testes com jsdom

Acrescentados em 15/10/2026, quando a cobertura passou de 56% para 99% e ganhou o mínimo
de 70% no CI (`npm run test:coverage`). O ambiente padrão continua `node`; quem precisa de
DOM pede `// @vitest-environment jsdom` na primeira linha. Os dois estilos convivem:
`ClientesProvider.test.ts` simula o `useState` para inspecionar escritas sem montar nada,
e `ClientesProvider.montado.test.ts` monta o provider para exercitar o listener, que vive
num efeito.

> **AVISO — rejeição criada cedo demais**
> `mock.mockReturnValue(Promise.reject(erro))` cria a Promise rejeitada **na hora**, antes
> de o código testado chegar a ela. O teste passa, mas o Vitest conta "Unhandled Rejection"
> e o resumo sai com `Errors`. Use `mockRejectedValue(erro)`, que só rejeita quando o mock é
> chamado.

> **AVISO — dinheiro no `getByText`**
> `formatarCentavos` devolve `R$` seguido de espaço não separável (U+00A0), como o `Intl`
> manda. O `getByText` normaliza o espaço do texto da página, mas **não** o da string
> procurada, e `getByText(formatarCentavos(15000))` não encontra nada. Troque `\s` por
> espaço comum na string procurada, ou compare `textContent` com o valor cru.

- **O jsdom não tem `showModal()` nem `close()`.** Quatro telas abrem `<dialog>` pelo `ref`
  num efeito e lançariam na montagem. `instalarDialogo()` (em `src/test/dialogo.ts`) põe o
  mínimo: abrir, fechar e disparar `close`, que é por onde o React chama o `onClose`.
- **`virtual:pwa-register/react` só existe com o plugin do PWA**, que a config de teste não
  carrega. O `vitest.config.ts` aponta o nome para `src/test/pwa-register.ts`, e o teste
  substitui com `vi.mock`.
- **Módulo com estado próprio precisa de cópia nova por teste.** `useTelaLarga` guarda a
  `MediaQueryList` e `firebase.ts` inicializa no import: `vi.resetModules()` e `import()`
  dinâmico em cada teste, senão o primeiro teste decide pelos outros.
- **Fábrica de `vi.mock` que lança chega embrulhada** numa mensagem do próprio Vitest, e o
  resultado dela fica guardado entre testes. `main.test.tsx` usa `vi.doMock` dentro do teste
  e lança na leitura do `default`, que é onde o `main` recebe o erro de um import que falha.
- **`.env` existe nesta máquina e não existe no CI.** Teste que lê `import.meta.env`
  (`AuthProvider`, `firebase.ts`, `FaixaDeTreino`) fixa as variáveis com `vi.stubEnv`; sem
  isso ele passa aqui e quebra no CI, ou o contrário.

### Teste que passa sem testar

Cobertura alta não diz que o resultado foi conferido, só que a linha rodou. Em 15/10/2026 um
teste de mutação (Stryker: muda `>` para `>=`, inverte condição, apaga chamada e vê se algum
teste reprova) achou 582 mudanças que **nenhum** teste reprovava, com a suíte inteira verde e
cobertura de 88%. Os padrões que se repetiram, para não voltar a escrever:

- **`toThrow(TypeError)` sem a mensagem.** Sem o guarda de `montarCamposVenda`, outro
  `TypeError` estoura mais adiante e o teste continua verde. Confira a mensagem.
- **Só a borda de um lado.** Testar 121 parcelas recusadas não prova que 120 passam; o mesmo
  vale para dia 1 e 31, taxa de 100%, telefone de 40 caracteres. Teste o valor exato do teto.
- **Coincidência que esconde o defeito.** `arredondarCentavos(131.75)` dá 132 mesmo sem a
  regra "acima de meio sobe", porque o piso é ímpar e o empate também sobe; `130.75` não
  perdoa. Um comparador que devolve sempre `-1` acerta a ordem de **uma** entrada: repita
  com a entrada invertida. Regex `/1 pagamento/` aceita "1 pagamentos": ancore o fim.
- **O cenário que ativa o código nunca aparece.** O guarda do ano 9999 só importa perto do
  ano 9999; o filtro por cliente só importa quando o estado guarda outro cliente; o
  `useCallback` só importa quando o cliente ou a empresa trocam **e depois** alguém escreve.
  Se o teste não monta esse cenário, o código pode sumir sem ninguém notar.
- **Só o positivo.** "Com a simulação ligada aparece o encargo" não prova que, desligada,
  ele some — e esse é o lado que a regra do dono protege.

Nem todo mutante sobrevivente é lacuna: muitos são **equivalentes** (a checagem final de
`parseReaisParaCentavos` recusa a mesma entrada que o passo mutado deixaria passar; `key` de
lista; `catch { return }` virando `catch {}`). E o relatório tem falso positivo: o
`useState(false)` de `mostrarArquivados` aparecia vivo e morria na mão. Confira à mão o que
parecer estranho antes de escrever teste para ele.

O Stryker **não está no repositório**: roda por instalação avulsa, que não grava nada no
`package.json`. A versão 10 exige Node 22.18; com o 22.17 deste projeto, use a 9.6.1, e o
npm 10.9 só instala com `--legacy-peer-deps`:

```
npm install --no-save --legacy-peer-deps @stryker-mutator/core@9.6.1 @stryker-mutator/vitest-runner@9.6.1
npx stryker run <config.json>   # testRunner "vitest", coverageAnalysis "perTest"
npm ci                          # devolve o node_modules ao que o lock descreve
```

A rodada inteira leva cerca de 30 minutos; ela trabalha numa cópia em `.stryker-tmp/`, que o
`.gitignore` já ignora.

— referente a src/test/, vitest.config.ts e aos arquivos `*.test.tsx`
