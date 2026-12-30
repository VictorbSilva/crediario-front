import { diasNoMes } from './data'

export type MarcaDeVisita = 'visitado' | 'ausente'

export type ClienteNaRota = {
  id: string
  numero: number
  arquivado?: boolean
  diasDeVisita?: number[]
  rotaDesde?: string
  ultimaMarca?: MarcaDeVisita
  ultimaMarcaEm?: string
  ultimoVisitado?: string
  visitadoAnterior?: string
  // A ausência de dia anterior que a marca de hoje sobrescreveu. Só vale com marca de hoje.
  ausenteAnterior?: string
  proximaCobranca?: string
  ordemNaRota?: number
  // "1.1" é `{ ordemNaRota: 1, subOrdemNaRota: 1 }`. O desempate é interno: ordena os clientes com
  // o mesmo número completo, e o dono não o vê.
  subOrdemNaRota?: number
  desempateNaRota?: number
  // Pendente posto no bloco do dia: vale só na `data`, logo depois do cliente `depoisDe` (sem ele,
  // no topo). Em outro dia é ignorado (ver armadilhas.md, `encaixeNoDia`).
  encaixeNoDia?: { data: string; depoisDe?: string }
}

export function dataDaVisita(ano: number, mes: number, dia: number): string {
  const limitado = Math.min(dia, diasNoMes(ano, mes - 1))
  return `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(limitado).padStart(2, '0')}`
}

export function diaNaData(cliente: ClienteNaRota, data: string): number | null {
  const [ano, mes] = data.split('-').map(Number)
  let menor: number | null = null
  for (const dia of cliente.diasDeVisita ?? []) {
    if (dataDaVisita(ano, mes, dia) === data && (menor === null || dia < menor)) menor = dia
  }
  return menor
}

export function agendaRecente(cliente: ClienteNaRota, hoje: string): { data: string; dia: number | null } | null {
  const [ano, mes] = hoje.split('-').map(Number)
  const anterior = mes === 1 ? { ano: ano - 1, mes: 12 } : { ano, mes: mes - 1 }
  let recente: { data: string; dia: number } | null = null

  for (const periodo of [{ ano, mes }, anterior]) {
    for (const dia of cliente.diasDeVisita ?? []) {
      const data = dataDaVisita(periodo.ano, periodo.mes, dia)
      if (data > hoje || (cliente.rotaDesde && data < cliente.rotaDesde)) continue
      if (!recente || data > recente.data || (data === recente.data && dia < recente.dia)) {
        recente = { data, dia }
      }
    }
  }
  // A próxima cobrança é marcada à mão, então `rotaDesde` não a corta. No empate com um
  // dia de visita, vale o dia.
  const cobranca = cliente.proximaCobranca
  if (cobranca && cobranca <= hoje && (!recente || cobranca > recente.data)) return { data: cobranca, dia: null }
  return recente
}

export type EstadoNaRota = {
  situacao: 'fora' | 'pendente' | 'visitado'
  atrasado: boolean
  agendadoPara: string | null
  diaAgendado: number | null
  ausenteHoje: boolean
  // A ausência de dia anterior desta visita, só em quem está atrasado: põe o cliente na seção do
  // dia. Marcar hoje não a muda.
  ausenteEm: string | null
}

function visitadoAte(cliente: ClienteNaRota, hoje: string): string | undefined {
  const visitado = cliente.ultimoVisitado
  return visitado && visitado <= hoje ? visitado : undefined
}

function ausenciaDeAntes(cliente: ClienteNaRota, hoje: string): string | undefined {
  const marcada = cliente.ultimaMarca === 'ausente' ? cliente.ultimaMarcaEm : undefined
  const ausencia = cliente.ultimaMarcaEm === hoje ? cliente.ausenteAnterior : marcada
  return ausencia && ausencia < hoje ? ausencia : undefined
}

export function estadoNaRota(cliente: ClienteNaRota, hoje: string): EstadoNaRota {
  const agenda = agendaRecente(cliente, hoje)
  const ultimoVisitado = visitadoAte(cliente, hoje)
  const ausencia = ausenciaDeAntes(cliente, hoje)
  const estado: EstadoNaRota = {
    situacao: 'fora',
    atrasado: agenda !== null && agenda.data < hoje,
    agendadoPara: agenda?.data ?? null,
    diaAgendado: agenda?.dia ?? null,
    ausenteHoje: cliente.ultimaMarca === 'ausente' && cliente.ultimaMarcaEm === hoje,
    ausenteEm: agenda && ausencia && ausencia >= agenda.data ? ausencia : null,
  }
  if (cliente.arquivado || !agenda) return estado
  if (ultimoVisitado === hoje) return { ...estado, situacao: 'visitado' }
  if (ultimoVisitado && ultimoVisitado >= agenda.data) return estado
  return { ...estado, situacao: 'pendente' }
}

export function contagemPorData(clientes: readonly ClienteNaRota[], ano: number, mes: number): Map<string, number> {
  const contagem = new Map<string, number>()
  const doMes = dataDaVisita(ano, mes, 1).slice(0, 7)
  for (const cliente of clientes) {
    if (cliente.arquivado) continue
    const datas = new Set((cliente.diasDeVisita ?? []).map((dia) => dataDaVisita(ano, mes, dia)))
    if (cliente.proximaCobranca?.slice(0, 7) === doMes) datas.add(cliente.proximaCobranca)
    for (const data of datas) contagem.set(data, (contagem.get(data) ?? 0) + 1)
  }
  return contagem
}

export function gradeDoMes(ano: number, mes: number): (string | null)[] {
  const inicio = new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay()
  const grade: (string | null)[] = Array(inicio).fill(null)
  for (let dia = 1; dia <= diasNoMes(ano, mes - 1); dia++) grade.push(dataDaVisita(ano, mes, dia))
  return grade
}

export function nomeDoMes(ano: number, mes: number): string {
  const nomes = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
  return `${nomes[mes - 1]} de ${ano}`
}

export function mesSeguinte(ano: number, mes: number): { ano: number; mes: number } {
  return mes === 12 ? { ano: ano + 1, mes: 1 } : { ano, mes: mes + 1 }
}

function indiceDeArrasteValido(indice: number, tamanho: number): boolean {
  return Number.isInteger(indice) && indice >= 0 && indice < tamanho
}

const MAIOR_ORDEM_NA_ROTA = 9999
const MAIOR_SUB_ORDEM_NA_ROTA = 999
const MAIOR_DESEMPATE_NA_ROTA = 999

function compararDesempate(a: number | undefined, b: number | undefined): number {
  if (a === b) return 0
  if (a === undefined) return 1
  if (b === undefined) return -1
  return a - b
}

// Ordem fixa: primeiro quem não tem número, pelo `numero` do cliente; depois os numerados, pela
// ordem na rota e, no mesmo inteiro, sem subnúmero antes de com subnúmero, e o subnúmero como
// inteiro (1, 1.1, 1.2, …, 1.9, 1.10, 2). Número repetido é permitido (pedido do dono em
// 01/12/2026): no mesmo número completo vale o `desempateNaRota`, quem não tem por último, e
// depois o `numero`.
export function compararPorOrdemNaRota(a: ClienteNaRota, b: ClienteNaRota): number {
  if (a.ordemNaRota === undefined || b.ordemNaRota === undefined) {
    if (a.ordemNaRota !== undefined) return 1
    if (b.ordemNaRota !== undefined) return -1
    return a.numero - b.numero
  }
  return a.ordemNaRota - b.ordemNaRota
    || (a.subOrdemNaRota ?? 0) - (b.subOrdemNaRota ?? 0)
    || compararDesempate(a.desempateNaRota, b.desempateNaRota)
    || a.numero - b.numero
}

export type NumeroDigitado = { ordemNaRota: number; subOrdemNaRota: number | null }

// Depois do ponto, sem zero à esquerda: "1.01" seria um segundo jeito de escrever 1.1. A vírgula
// vale como ponto, porque o teclado do iPhone em português mostra vírgula.
const FORMA_DO_NUMERO = /^(\d{1,4})(?:[.,]([1-9]\d{0,2}))?$/
// Só para escolher a mensagem: "10000" e "1.0" têm forma de número, mas estão fora da faixa.
const FORMA_SOLTA = /^(\d+)(?:[.,](\d+))?$/

export function lerOrdemNaRota(texto: string): NumeroDigitado | null {
  const partes = FORMA_DO_NUMERO.exec(texto.trim())
  if (!partes) return null
  return { ordemNaRota: Number(partes[1]), subOrdemNaRota: partes[2] === undefined ? null : Number(partes[2]) }
}

export function formatarOrdemNaRota(cliente: ClienteNaRota): string {
  if (cliente.ordemNaRota === undefined) return ''
  return cliente.subOrdemNaRota === undefined ? String(cliente.ordemNaRota) : `${cliente.ordemNaRota}.${cliente.subOrdemNaRota}`
}

export type ItemDaRotaFixa<C extends ClienteNaRota> = { cliente: C; estado: EstadoNaRota; encaixado: boolean }

// O ausente de dia anterior (`estado.ausenteEm`) também é do dia, com ou sem marca hoje, e o encaixe
// dele é ignorado como o de qualquer cliente do dia.
// O encaixado continua atrasado em `estado` (o card mostra "Visita pendente desde…"), mas fica no
// bloco do dia, e `inicioDosAtrasados` o conta ali.
export function rotaDeHojeFixa<C extends ClienteNaRota>(
  clientes: readonly C[], hoje: string,
): { itens: ItemDaRotaFixa<C>[]; inicioDosAtrasados: number } {
  const doDia: ItemDaRotaFixa<C>[] = []
  const encaixados: ItemDaRotaFixa<C>[] = []
  const atrasados: ItemDaRotaFixa<C>[] = []
  for (const cliente of clientes) {
    const estado = estadoNaRota(cliente, hoje)
    if (estado.situacao === 'fora') continue
    if (!estado.atrasado || estado.ausenteEm !== null) doDia.push({ cliente, estado, encaixado: false })
    else if (cliente.encaixeNoDia?.data === hoje) encaixados.push({ cliente, estado, encaixado: true })
    else atrasados.push({ cliente, estado, encaixado: false })
  }
  const porOrdem = (a: ItemDaRotaFixa<C>, b: ItemDaRotaFixa<C>) => compararPorOrdemNaRota(a.cliente, b.cliente)

  // Presos ao mesmo cliente seguem a ordem na rota entre si; a chave `undefined` é o topo.
  const presos = new Map<string | undefined, ItemDaRotaFixa<C>[]>()
  for (const item of encaixados.sort(porOrdem)) {
    const depoisDe = item.cliente.encaixeNoDia?.depoisDe
    presos.set(depoisDe, [...(presos.get(depoisDe) ?? []), item])
  }
  const blocoDoDia: ItemDaRotaFixa<C>[] = []
  const colocados = new Set<ItemDaRotaFixa<C>>()
  const colocarPresos = (depoisDe: string | undefined) => {
    for (const item of presos.get(depoisDe) ?? []) {
      blocoDoDia.push(item)
      colocados.add(item)
      colocarPresos(item.cliente.id)
    }
  }
  colocarPresos(undefined)
  for (const item of doDia.sort(porOrdem)) {
    blocoDoDia.push(item)
    colocarPresos(item.cliente.id)
  }
  // Quem não chega a um cliente do dia pela corrente de `depoisDe` (cliente arquivado, encaixe
  // vencido, ciclo) vai para o fim do bloco do dia, pela ordem na rota.
  blocoDoDia.push(...encaixados.filter((item) => !colocados.has(item)))

  return {
    itens: [...blocoDoDia, ...atrasados.sort(porOrdem)],
    inicioDosAtrasados: atrasados.length > 0 ? blocoDoDia.length : -1,
  }
}

export type ItemDaDataFixa<C extends ClienteNaRota> = { cliente: C; dia: number }

export function rotaDaDataFixa<C extends ClienteNaRota>(clientes: readonly C[], data: string): ItemDaDataFixa<C>[] {
  const itens: ItemDaDataFixa<C>[] = []
  for (const cliente of clientes) {
    if (cliente.arquivado) continue
    const dia = diaNaData(cliente, data)
    if (dia !== null) itens.push({ cliente, dia })
  }
  return itens.sort((a, b) => compararPorOrdemNaRota(a.cliente, b.cliente))
}

export function cobrancasDaDataFixa<C extends ClienteNaRota>(clientes: readonly C[], data: string): C[] {
  return clientes
    .filter((cliente) => !cliente.arquivado && cliente.proximaCobranca === data && diaNaData(cliente, data) === null)
    .sort(compararPorOrdemNaRota)
}

// Vazio é "sem número": quem grava manda `deleteField()`, nunca 0 nem null (ver armadilhas.md,
// "Ordem fixa na rota"). Número de outro cliente não é erro: repetir é permitido. Sem erro, o
// texto é sempre algo que `lerOrdemNaRota` lê.
export function erroDaOrdemNaRota(texto: string): string | null {
  const limpo = texto.trim()
  if (limpo === '') return null
  const partes = FORMA_SOLTA.exec(limpo)
  if (!partes) return 'Use um número como 3 ou 3.1'
  const ordem = Number(partes[1])
  if (ordem < 1 || ordem > MAIOR_ORDEM_NA_ROTA) return 'Entre 1 e 9999'
  const subOrdem = partes[2] === undefined ? null : Number(partes[2])
  if (subOrdem !== null && (subOrdem < 1 || subOrdem > MAIOR_SUB_ORDEM_NA_ROTA)) return 'Depois do ponto, de 1 a 999'
  return lerOrdemNaRota(limpo) ? null : 'Use um número como 3 ou 3.1'
}

// Arquivado não conta, como na unicidade de `numero` (armadilhas.md, "Invariantes sem dono",
// item 1).
export function sugestaoDeOrdemNaRota(todos: readonly ClienteNaRota[]): number | null {
  const maior = Math.max(0, ...todos.filter((cliente) => !cliente.arquivado).map((cliente) => cliente.ordemNaRota ?? 0))
  return maior < MAIOR_ORDEM_NA_ROTA ? maior + 1 : null
}

/** Cada item traz os três campos do cliente como devem ficar; `null` apaga o campo. */
export type NumeroNaRota = {
  clienteId: string
  ordemNaRota: number
  subOrdemNaRota: number | null
  desempateNaRota: number | null
}

type Numerado = ClienteNaRota & { ordemNaRota: number }

function temNumero(cliente: ClienteNaRota | undefined): cliente is Numerado {
  return cliente?.ordemNaRota !== undefined
}

function mesmoNumero(a: ClienteNaRota, b: ClienteNaRota): boolean {
  return a.ordemNaRota !== undefined && a.ordemNaRota === b.ordemNaRota
    && (a.subOrdemNaRota ?? null) === (b.subOrdemNaRota ?? null)
}

function comoEsta(cliente: Numerado): NumeroNaRota {
  return {
    clienteId: cliente.id,
    ordemNaRota: cliente.ordemNaRota,
    subOrdemNaRota: cliente.subOrdemNaRota ?? null,
    desempateNaRota: cliente.desempateNaRota ?? null,
  }
}

// O número que o arrastado recebe e quem sobe no empurrão para abrir espaço para ele.
type Destino = { ordemNaRota: number; subOrdemNaRota: number | null; empurrados: NumeroNaRota[] }

// Empate: o número que o arrastado já divide com um vizinho, ou o que os dois vizinhos dividem.
function vizinhoDoEmpate(movido: ClienteNaRota, cima?: Numerado, baixo?: Numerado): Numerado | undefined {
  if (cima && mesmoNumero(movido, cima)) return cima
  if (baixo && mesmoNumero(movido, baixo)) return baixo
  if (cima && baixo && mesmoNumero(cima, baixo)) return cima
  return undefined
}

// Entre os iguais, de qualquer bloco ou dia, o arrastado vai logo depois do de cima, se ele for
// igual, senão logo antes do de baixo, e todos ganham desempate 1, 2, 3… nessa ordem.
function desempatar(
  movido: ClienteNaRota, referencia: Numerado, cima: Numerado | undefined, baixo: Numerado | undefined,
  outros: readonly Numerado[],
): NumeroNaRota[] | null {
  const iguais: ClienteNaRota[] = outros.filter((c) => mesmoNumero(c, referencia)).sort(compararPorOrdemNaRota)
  const posicao = cima && mesmoNumero(cima, referencia)
    ? iguais.findIndex((c) => c.id === cima.id) + 1
    : iguais.findIndex((c) => c.id === baixo?.id)
  iguais.splice(posicao, 0, movido)
  if (iguais.length > MAIOR_DESEMPATE_NA_ROTA) return null
  return iguais.flatMap((cliente, indice) =>
    mesmoNumero(cliente, referencia) && cliente.desempateNaRota === indice + 1
      ? []
      : [{ ...comoEsta(referencia), clienteId: cliente.id, desempateNaRota: indice + 1 }],
  )
}

// Menor subnúmero livre depois de `depois`, no grupo. Sem buraco antes de `limite`, fica com
// `depois + 1`, e quem vem em sequência no grupo sobe um até o primeiro buraco, com o desempate.
function noGrupo(grupo: number, depois: number, limite: number, outros: readonly Numerado[]): Destino | null {
  const doGrupo = outros.filter((c) => c.ordemNaRota === grupo && c.subOrdemNaRota !== undefined)
  const ocupados = new Set(doGrupo.map((c) => c.subOrdemNaRota))
  let livre = depois + 1
  while (ocupados.has(livre)) livre++
  if (livre > MAIOR_SUB_ORDEM_NA_ROTA) return null
  if (livre < limite) return { ordemNaRota: grupo, subOrdemNaRota: livre, empurrados: [] }
  const empurrados = doGrupo
    .filter((c) => c.subOrdemNaRota! > depois && c.subOrdemNaRota! < livre)
    .sort(compararPorOrdemNaRota)
    .map((c) => ({ ...comoEsta(c), subOrdemNaRota: c.subOrdemNaRota! + 1 }))
  return { ordemNaRota: grupo, subOrdemNaRota: depois + 1, empurrados }
}

// De baixo com subnúmero e de cima sem: um inteiro livre antes do grupo de baixo, senão o maior
// subnúmero livre antes do de baixo, senão o subnúmero dele, empurrando o resto do grupo.
function antesDoGrupo(cima: Numerado | undefined, baixo: Numerado, subDeBaixo: number, outros: readonly Numerado[]): Destino | null {
  const grupo = baixo.ordemNaRota
  const inteiros = new Set(outros.map((c) => c.ordemNaRota))
  for (let inteiro = (cima?.ordemNaRota ?? 0) + 1; inteiro < grupo; inteiro++) {
    if (!inteiros.has(inteiro)) return { ordemNaRota: inteiro, subOrdemNaRota: null, empurrados: [] }
  }
  const ocupados = new Set(outros.filter((c) => c.ordemNaRota === grupo).map((c) => c.subOrdemNaRota))
  for (let subOrdem = subDeBaixo - 1; subOrdem >= 1; subOrdem--) {
    if (!ocupados.has(subOrdem)) return { ordemNaRota: grupo, subOrdemNaRota: subOrdem, empurrados: [] }
  }
  return noGrupo(grupo, subDeBaixo - 1, subDeBaixo, outros)
}

// Vizinhos sem subnúmero: o menor inteiro livre entre eles; sem buraco, o de cima + 1, e quem vem
// em sequência sobe um até o primeiro buraco, com o grupo inteiro (3.1 e 3.2 viram 4.1 e 4.2).
// Um inteiro está ocupado quando qualquer cliente do grupo o usa, com ou sem subnúmero: assim o
// empurrão não junta dois bairros (decisão do Victor em 01/12/2026).
function entreInteiros(cima: Numerado | undefined, baixo: Numerado | undefined, outros: readonly Numerado[]): Destino | null {
  const anterior = cima?.ordemNaRota ?? 0
  const proximo = baixo?.ordemNaRota ?? Infinity
  const ocupados = new Set(outros.map((c) => c.ordemNaRota))
  let livre = anterior + 1
  while (ocupados.has(livre)) livre++
  if (livre > MAIOR_ORDEM_NA_ROTA) return null
  if (livre < proximo) return { ordemNaRota: livre, subOrdemNaRota: null, empurrados: [] }
  const empurrados = outros
    .filter((c) => c.ordemNaRota > anterior && c.ordemNaRota < livre)
    .sort(compararPorOrdemNaRota)
    .map((c) => ({ ...comoEsta(c), ordemNaRota: c.ordemNaRota + 1 }))
  return { ordemNaRota: anterior + 1, subOrdemNaRota: null, empurrados }
}

// `bloco` é o bloco visível do arraste, já na ordem de `compararPorOrdemNaRota`. `todos` entra
// porque livre, ocupado e os iguais valem entre todos os não arquivados, de qualquer bloco ou dia,
// e precisa conter o bloco. Devolve `[]` quando nada muda e `null` quando a conta passaria de
// 9999, de 999 no subnúmero ou de 999 iguais, para a tela avisar.
export function numerosDoArraste(
  bloco: readonly ClienteNaRota[], de: number, para: number, todos: readonly ClienteNaRota[],
): NumeroNaRota[] | null {
  if (!indiceDeArrasteValido(de, bloco.length) || !indiceDeArrasteValido(para, bloco.length)) return []
  if (de === para) return []
  const nova = [...bloco]
  const [movido] = nova.splice(de, 1)
  // Os sem número ficam no topo, pelo `numero`: ninguém pode ser solto no meio deles.
  const semNumero = nova.filter((cliente) => cliente.ordemNaRota === undefined).length
  if (para < semNumero) {
    if (movido.ordemNaRota === undefined) return []
    para = semNumero
    if (para === de) return []
  }
  nova.splice(para, 0, movido)
  const acima = nova[para - 1]
  const abaixo = nova[para + 1]
  const cima = temNumero(acima) ? acima : undefined
  const baixo = temNumero(abaixo) ? abaixo : undefined
  // O número atual do próprio arrastado conta como livre.
  const outros = todos.filter((cliente): cliente is Numerado => !cliente.arquivado && temNumero(cliente) && cliente.id !== movido.id)

  const referencia = vizinhoDoEmpate(movido, cima, baixo)
  if (referencia) return desempatar(movido, referencia, cima, baixo, outros)

  let destino: Destino | null
  if (cima?.subOrdemNaRota !== undefined) {
    const limite = baixo?.ordemNaRota === cima.ordemNaRota ? (baixo.subOrdemNaRota ?? Infinity) : Infinity
    destino = noGrupo(cima.ordemNaRota, cima.subOrdemNaRota, limite, outros)
  } else if (baixo?.subOrdemNaRota !== undefined) {
    destino = antesDoGrupo(cima, baixo, baixo.subOrdemNaRota, outros)
  } else {
    destino = entreInteiros(cima, baixo, outros)
  }
  if (!destino) return null
  // Quem muda de número completo perde o desempate: ele só vale entre iguais.
  const arrastado = { clienteId: movido.id, ordemNaRota: destino.ordemNaRota, subOrdemNaRota: destino.subOrdemNaRota, desempateNaRota: null }
  return [arrastado, ...destino.empurrados]
}

/** `null` apaga o campo. Sem `depoisDe`, o encaixe é no topo do bloco do dia. */
export type AlteracaoDeEncaixe = { clienteId: string; encaixeNoDia: { data: string; depoisDe?: string } | null }

// Sem a chave quando não há `depoisDe`: o Firestore recusa campo `undefined`.
function encaixeDeHoje(hoje: string, depoisDe: string | undefined): { data: string; depoisDe?: string } {
  return depoisDe === undefined ? { data: hoje } : { data: hoje, depoisDe }
}

// `itens` e `inicioDosAtrasados` são o retorno de `rotaDeHojeFixa`; `de` e `para` são índices
// nessa lista, como o dnd-kit dá: o item sai de `de` e fica em `para`. O lado de destino é o
// bloco do dia quando `para < inicioDosAtrasados` (ou não há pendentes), senão o de pendentes.
// O encaixe nunca muda número, e o número fixo do encaixado não conta no arraste dos clientes do
// dia. `numeros` é `null` quando `numerosDoArraste` o devolve, para a tela avisar.
// `soltoNoFimDoDia` é o solto no separador: `para` é ignorado, e o arrastado vai para depois do
// último item do bloco do dia, lugar que nenhum card dá (sobre o último do dia ele fica antes dele;
// sobre o primeiro pendente, nos pendentes).
export function arrasteNaRotaDeHoje(
  itens: readonly ItemDaRotaFixa<ClienteNaRota>[], inicioDosAtrasados: number, de: number, para: number,
  todos: readonly ClienteNaRota[], hoje: string, soltoNoFimDoDia = false,
): { numeros: NumeroNaRota[] | null; encaixes: AlteracaoDeEncaixe[] } {
  if (!indiceDeArrasteValido(de, itens.length)) return { numeros: [], encaixes: [] }
  const corte = inicioDosAtrasados === -1 ? itens.length : inicioDosAtrasados
  const saiuDoDia = de < corte
  if (soltoNoFimDoDia) para = saiuDoDia ? corte - 1 : corte
  // O primeiro pendente solto no separador muda de bloco sem mudar de índice.
  const mudaDeBloco = soltoNoFimDoDia && !saiuDoDia
  if (!indiceDeArrasteValido(para, itens.length) || (de === para && !mudaDeBloco)) {
    return { numeros: [], encaixes: [] }
  }
  const paraODia = soltoNoFimDoDia || para < corte
  const movido = itens[de]
  const nova = [...itens]
  nova.splice(de, 1)
  nova.splice(para, 0, movido)

  // Quem estava preso ao arrastado fica onde está: passa ao `depoisDe` antigo dele.
  const depoisDeAntigo = movido.cliente.encaixeNoDia?.depoisDe
  const presosAoMovido: AlteracaoDeEncaixe[] = itens
    .filter((item) => item.encaixado && item.cliente.id !== movido.cliente.id
      && item.cliente.encaixeNoDia?.depoisDe === movido.cliente.id)
    .map((item) => ({ clienteId: item.cliente.id, encaixeNoDia: encaixeDeHoje(hoje, depoisDeAntigo) }))

  if (paraODia && (movido.encaixado || de >= corte)) {
    const depoisDe = nova[para - 1]?.cliente.id
    const encaixes: AlteracaoDeEncaixe[] = [{ clienteId: movido.cliente.id, encaixeNoDia: encaixeDeHoje(hoje, depoisDe) }]
    // Dois presos ao mesmo cliente ficariam na ordem da rota, não na em que foram soltos.
    const abaixo = nova[para + 1]
    if (abaixo?.encaixado && abaixo.cliente.encaixeNoDia?.depoisDe === depoisDe) {
      encaixes.push({ clienteId: abaixo.cliente.id, encaixeNoDia: encaixeDeHoje(hoje, movido.cliente.id) })
    }
    return { numeros: [], encaixes: movido.encaixado ? [...encaixes, ...presosAoMovido] : encaixes }
  }
  if (movido.encaixado) {
    return { numeros: [], encaixes: [{ clienteId: movido.cliente.id, encaixeNoDia: null }, ...presosAoMovido] }
  }
  if (de >= corte) {
    const pendentes = itens.slice(corte).map((item) => item.cliente)
    return { numeros: numerosDoArraste(pendentes, de - corte, para - corte, todos), encaixes: [] }
  }
  // Do dia para os pendentes não tem efeito: o cliente continua sendo do dia.
  if (!paraODia) return { numeros: [], encaixes: [] }
  // Os encaixados saem do bloco, e os presos ao arrastado vão junto com ele pelo `depoisDe`.
  const semEncaixados = (lista: readonly ItemDaRotaFixa<ClienteNaRota>[]) => lista.filter((item) => !item.encaixado)
  const blocoDoDia = semEncaixados(itens.slice(0, corte)).map((item) => item.cliente)
  const deSem = semEncaixados(itens.slice(0, de)).length
  const paraSem = semEncaixados(nova.slice(0, para)).length
  return { numeros: numerosDoArraste(blocoDoDia, deSem, paraSem, todos), encaixes: [] }
}

export type AlteracaoDeVisita = { definir: Record<string, string>; remover: string[] }

// A primeira marca do dia guarda a ausência que sobrescreve, para o cliente não trocar de seção e
// `desmarcar` devolvê-la. Com marca de hoje, a ausência já está guardada. O valor velho sai: o app
// anterior, ao desmarcar, deixa `ausenteAnterior` para trás.
function guardarAusencia(cliente: ClienteNaRota, hoje: string, { definir, remover }: AlteracaoDeVisita): AlteracaoDeVisita {
  if (cliente.ultimaMarcaEm === hoje) return { definir, remover }
  const ausenteAnterior = ausenciaDeAntes(cliente, hoje)
  if (ausenteAnterior) return { definir: { ...definir, ausenteAnterior }, remover }
  return { definir, remover: cliente.ausenteAnterior ? [...remover, 'ausenteAnterior'] : remover }
}

export function marcarVisitado(cliente: ClienteNaRota, hoje: string): AlteracaoDeVisita {
  const definir: Record<string, string> = { ultimaMarca: 'visitado', ultimaMarcaEm: hoje, ultimoVisitado: hoje }
  const ultimoVisitado = visitadoAte(cliente, hoje)
  if (ultimoVisitado && ultimoVisitado !== hoje) definir.visitadoAnterior = ultimoVisitado
  return guardarAusencia(cliente, hoje, { definir, remover: ultimoVisitado ? [] : ['visitadoAnterior'] })
}

export function marcarAusente(cliente: ClienteNaRota, hoje: string): AlteracaoDeVisita {
  if (cliente.ultimoVisitado === hoje) return { definir: {}, remover: [] }
  return guardarAusencia(cliente, hoje, { definir: { ultimaMarca: 'ausente', ultimaMarcaEm: hoje }, remover: [] })
}

export function desmarcar(cliente: ClienteNaRota, hoje: string): AlteracaoDeVisita {
  const ausencia = ausenciaDeAntes(cliente, hoje)
  const definir: Record<string, string> = ausencia ? { ultimaMarca: 'ausente', ultimaMarcaEm: ausencia } : {}
  const marcas = ausencia ? ['ausenteAnterior'] : ['ultimaMarca', 'ultimaMarcaEm']
  if (visitadoAte(cliente, hoje) === hoje) {
    const remover = ['visitadoAnterior', ...marcas]
    if (cliente.visitadoAnterior) definir.ultimoVisitado = cliente.visitadoAnterior
    else remover.push('ultimoVisitado')
    return { definir, remover }
  }
  if (cliente.ultimaMarca === 'ausente' && cliente.ultimaMarcaEm === hoje) {
    return { definir, remover: marcas }
  }
  return { definir: {}, remover: [] }
}

export function montarDiasDeVisita(dias: readonly number[]): number[] {
  if (dias.some((dia) => !Number.isInteger(dia) || dia < 1 || dia > 31) || new Set(dias).size !== dias.length) {
    throw new TypeError('Dias de visita devem ser inteiros de 1 a 31, sem repetição')
  }
  return [...dias].sort((a, b) => a - b)
}

export function textoDosDias(dias: readonly number[]): string {
  if (dias.length === 0) return 'Sem dias de visita'
  if (dias.length === 1) return `Dia ${dias[0]}`
  return `Dias ${dias.slice(0, -1).join(', ')} e ${dias[dias.length - 1]}`
}
