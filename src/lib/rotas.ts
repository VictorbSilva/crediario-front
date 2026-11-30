import { diasNoMes, diferencaEmDias, ehDataCivil } from './data'

export type MarcaDeVisita = 'visitado' | 'ausente'

export type ClienteNaRota = {
  id: string
  numero: number
  arquivado?: boolean
  diasDeVisita?: number[]
  rotaDesde?: string
  ordemPorDia?: Record<string, number>
  ordemDoDia?: { data: string; valor: number }
  ultimaMarca?: MarcaDeVisita
  ultimaMarcaEm?: string
  ultimoVisitado?: string
  visitadoAnterior?: string
  proximaCobranca?: string
  ordemNaRota?: number
}

export const PASSO = 1000
export const BASE_SEM_ORDEM = 1_000_000
export const BASE_ATRASADO = 1_000_000_000
export const ESPACO_POR_DIA = 100_000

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
  // dia de visita, vale o dia, que tem ordem em `ordemPorDia`.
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
}

function visitadoAte(cliente: ClienteNaRota, hoje: string): string | undefined {
  const visitado = cliente.ultimoVisitado
  return visitado && visitado <= hoje ? visitado : undefined
}

export function estadoNaRota(cliente: ClienteNaRota, hoje: string): EstadoNaRota {
  const agenda = agendaRecente(cliente, hoje)
  const ultimoVisitado = visitadoAte(cliente, hoje)
  const estado: EstadoNaRota = {
    situacao: 'fora',
    atrasado: agenda !== null && agenda.data < hoje,
    agendadoPara: agenda?.data ?? null,
    diaAgendado: agenda?.dia ?? null,
    ausenteHoje: cliente.ultimaMarca === 'ausente' && cliente.ultimaMarcaEm === hoje,
  }
  if (cliente.arquivado || !agenda) return estado
  if (ultimoVisitado === hoje) return { ...estado, situacao: 'visitado' }
  if (ultimoVisitado && ultimoVisitado >= agenda.data) return estado
  return { ...estado, situacao: 'pendente' }
}

export type ItemDaRota<C extends ClienteNaRota> = { cliente: C; estado: EstadoNaRota; chave: number }

function compararChaves<C extends ClienteNaRota>(a: { cliente: C; chave: number }, b: { cliente: C; chave: number }): number {
  return a.chave - b.chave || a.cliente.numero - b.cliente.numero
}

function chaveDoDia(cliente: ClienteNaRota, dia: number): number {
  const valor = cliente.ordemPorDia?.[String(dia)]
  return typeof valor === 'number' && Number.isFinite(valor) ? valor : BASE_SEM_ORDEM + cliente.numero
}

function chaveDeHoje(cliente: ClienteNaRota, estado: EstadoNaRota, hoje: string): number {
  if (!estado.atrasado && estado.diaAgendado !== null) return chaveDoDia(cliente, estado.diaAgendado)
  const ordem = cliente.ordemDoDia
  // Cobrança de hoje: sem dia do mês, não há `ordemPorDia`; sem ordem de hoje, vale o número.
  // Uma ordem de hoje gravada quando ele ainda era atrasado o deixaria dentro do bloco.
  if (ordem?.data === hoje && Number.isFinite(ordem.valor) && (estado.atrasado || ordem.valor < BASE_ATRASADO)) {
    return ordem.valor
  }
  if (!estado.atrasado) return BASE_SEM_ORDEM + cliente.numero
  return BASE_ATRASADO + diferencaEmDias('2000-01-01', estado.agendadoPara!) * ESPACO_POR_DIA + cliente.numero
}

export function rotaDeHoje<C extends ClienteNaRota>(clientes: readonly C[], hoje: string): ItemDaRota<C>[] {
  const itens: ItemDaRota<C>[] = []
  for (const cliente of clientes) {
    const estado = estadoNaRota(cliente, hoje)
    if (estado.situacao !== 'fora') itens.push({ cliente, estado, chave: chaveDeHoje(cliente, estado, hoje) })
  }
  return itens.sort(compararChaves)
}

export function inicioDoBlocoDeAtrasados(itens: readonly { chave: number }[]): number {
  return itens.findIndex((item) => item.chave >= BASE_ATRASADO)
}

export type ItemDoDia<C extends ClienteNaRota> = { cliente: C; chave: number }

export function rotaDoDia<C extends ClienteNaRota>(clientes: readonly C[], dia: number): ItemDoDia<C>[] {
  return clientes.filter((cliente) => !cliente.arquivado && cliente.diasDeVisita?.includes(dia))
    .map((cliente) => ({ cliente, chave: chaveDoDia(cliente, dia) }))
    .sort(compararChaves)
}

export type ItemDaData<C extends ClienteNaRota> = { cliente: C; dia: number; chave: number }

export function rotaDaData<C extends ClienteNaRota>(clientes: readonly C[], data: string): ItemDaData<C>[] {
  const itens: ItemDaData<C>[] = []
  for (const cliente of clientes) {
    if (cliente.arquivado) continue
    const dia = diaNaData(cliente, data)
    if (dia !== null) itens.push({ cliente, dia, chave: chaveDoDia(cliente, dia) })
  }
  return itens.sort(compararChaves)
}

export function cobrancasDaData<C extends ClienteNaRota>(clientes: readonly C[], data: string): C[] {
  return clientes
    .filter((cliente) => !cliente.arquivado && cliente.proximaCobranca === data && diaNaData(cliente, data) === null)
    .sort((a, b) => a.numero - b.numero)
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

export function chaveEntre(anterior: number | null, proxima: number | null): number | null {
  if (anterior === null) return proxima === null ? PASSO : proxima - PASSO
  if (proxima === null) return anterior + PASSO
  const media = (anterior + proxima) / 2
  return media > anterior && media < proxima ? media : null
}

export type Reordenacao =
  | { clienteId: string; tipo: 'dia'; dia: number; valor: number }
  | { clienteId: string; tipo: 'hoje'; data: string; valor: number }

function indiceDeArrasteValido(indice: number, tamanho: number): boolean {
  return Number.isInteger(indice) && indice >= 0 && indice < tamanho
}

// O cliente do dia grava em `ordemPorDia`, que vale nos meses seguintes: a chave nova nunca
// pode cair na faixa dos atrasados, nem pela média com o primeiro do bloco nem pelo PASSO
// somado no fim da lista — na rota de hoje e no calendário.
function chaveDoDiaEntre(anterior: number | null, proxima: number | null): number | null {
  const chave = chaveEntre(anterior, proxima === null ? null : Math.min(proxima, BASE_ATRASADO))
  return chave !== null && chave >= BASE_ATRASADO ? chaveEntre(anterior, BASE_ATRASADO) : chave
}

function reordenar<T extends { chave: number }>(
  itens: readonly T[], de: number, para: number,
  alteracao: (item: T, valor: number) => Reordenacao,
): Reordenacao[] {
  if (!indiceDeArrasteValido(de, itens.length) || !indiceDeArrasteValido(para, itens.length)) return []
  if (de === para) return []
  const nova = [...itens]
  const [movido] = nova.splice(de, 1)
  nova.splice(para, 0, movido)
  const chave = chaveDoDiaEntre(nova[para - 1]?.chave ?? null, nova[para + 1]?.chave ?? null)
  if (chave !== null) return [alteracao(movido, chave)]
  return nova.map((item, i) => alteracao(item, PASSO * (i + 1)))
}

export function arrasteNaRotaDeHoje(
  itens: readonly ItemDaRota<ClienteNaRota>[], de: number, para: number, hoje: string,
  todos: readonly ClienteNaRota[],
): Reordenacao[] {
  if (!indiceDeArrasteValido(de, itens.length) || !indiceDeArrasteValido(para, itens.length)) return []
  if (de === para) return []
  const nova = [...itens]
  const [movido] = nova.splice(de, 1)
  const doDia = !movido.estado.atrasado
  const inicioDoBloco = doDia ? inicioDoBlocoDeAtrasados(nova) : -1
  if (inicioDoBloco !== -1 && para >= inicioDoBloco) para = inicioDoBloco
  if (para === de) return []
  nova.splice(para, 0, movido)
  const anterior = nova[para - 1]?.chave ?? null
  const proxima = nova[para + 1]?.chave ?? null
  const chave = doDia ? chaveDoDiaEntre(anterior, proxima) : chaveEntre(anterior, proxima)
  // Atrasado e cliente de cobrança (sem dia do mês) gravam a ordem de hoje.
  const alteracao = (item: ItemDaRota<ClienteNaRota>, valor: number): Reordenacao => {
    const dia = item.estado.diaAgendado
    if (item.estado.atrasado || dia === null) return { clienteId: item.cliente.id, tipo: 'hoje', data: hoje, valor }
    return { clienteId: item.cliente.id, tipo: 'dia', dia, valor }
  }
  if (chave !== null) return [alteracao(movido, chave)]
  const alteracoes = nova.map((item, i) => alteracao(item, PASSO * (i + 1)))
  const dias = new Set(nova.flatMap((item) =>
    !item.estado.atrasado && item.estado.diaAgendado !== null ? [item.estado.diaAgendado] : []))
  for (const dia of dias) {
    const reordenadosNesteDia = new Set(alteracoes.filter((a) => a.tipo === 'dia' && a.dia === dia).map((a) => a.clienteId))
    const restantesDoDia = rotaDoDia(todos, dia).filter((item) => !reordenadosNesteDia.has(item.cliente.id))
    restantesDoDia.forEach((item, j) => alteracoes.push({
      clienteId: item.cliente.id, tipo: 'dia', dia, valor: PASSO * (nova.length + j + 1),
    }))
  }
  return alteracoes
}

export function arrasteNaRotaDaData(
  itens: readonly ItemDaData<ClienteNaRota>[], de: number, para: number, data: string,
  todos: readonly ClienteNaRota[],
): Reordenacao[] {
  if (!ehDataCivil(data)) return []
  const alteracoes = reordenar(itens, de, para, (item, valor) => ({ clienteId: item.cliente.id, tipo: 'dia', dia: item.dia, valor }))
  if (alteracoes.length <= 1) return alteracoes
  const [ano, mes] = data.split('-').map(Number)
  const dias = new Set(todos.flatMap((cliente) => (cliente.diasDeVisita ?? [])
    .filter((dia) => dataDaVisita(ano, mes, dia) === data)))
  for (const dia of dias) {
    const reordenadosNesteDia = new Set(alteracoes.filter((a) => a.tipo === 'dia' && a.dia === dia).map((a) => a.clienteId))
    const restantesDoDia = rotaDoDia(todos, dia).filter((item) => !reordenadosNesteDia.has(item.cliente.id))
    restantesDoDia.forEach((item, j) => alteracoes.push({
      clienteId: item.cliente.id, tipo: 'dia', dia, valor: PASSO * (itens.length + j + 1),
    }))
  }
  return alteracoes
}

const MAIOR_ORDEM_NA_ROTA = 9999

// Ordem fixa: primeiro quem não tem número, pelo `numero` do cliente; depois os numerados, pela
// ordem na rota. A regra não garante número único, e dois aparelhos offline podem gravar o mesmo:
// no empate, vale o `numero`.
export function compararPorOrdemNaRota(a: ClienteNaRota, b: ClienteNaRota): number {
  if (a.ordemNaRota === undefined && b.ordemNaRota !== undefined) return -1
  if (a.ordemNaRota !== undefined && b.ordemNaRota === undefined) return 1
  return (a.ordemNaRota ?? 0) - (b.ordemNaRota ?? 0) || a.numero - b.numero
}

export type ItemDaRotaFixa<C extends ClienteNaRota> = { cliente: C; estado: EstadoNaRota }

export function rotaDeHojeFixa<C extends ClienteNaRota>(
  clientes: readonly C[], hoje: string,
): { itens: ItemDaRotaFixa<C>[]; inicioDosAtrasados: number } {
  const doDia: ItemDaRotaFixa<C>[] = []
  const atrasados: ItemDaRotaFixa<C>[] = []
  for (const cliente of clientes) {
    const estado = estadoNaRota(cliente, hoje)
    if (estado.situacao === 'fora') continue
    if (estado.atrasado) atrasados.push({ cliente, estado })
    else doDia.push({ cliente, estado })
  }
  const porOrdem = (a: ItemDaRotaFixa<C>, b: ItemDaRotaFixa<C>) => compararPorOrdemNaRota(a.cliente, b.cliente)
  return {
    itens: [...doDia.sort(porOrdem), ...atrasados.sort(porOrdem)],
    inicioDosAtrasados: atrasados.length > 0 ? doDia.length : -1,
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
// "Ordem fixa na rota").
export function erroDaOrdemNaRota(
  texto: string, clienteId: string, todos: readonly (ClienteNaRota & { nome: string })[],
): string | null {
  const limpo = texto.trim()
  if (limpo === '') return null
  if (!/^-?\d+$/.test(limpo)) return 'Só número inteiro'
  const numero = Number(limpo)
  if (numero < 1 || numero > MAIOR_ORDEM_NA_ROTA) return 'Entre 1 e 9999'
  const dono = todos.find((c) => c.id !== clienteId && !c.arquivado && c.ordemNaRota === numero)
  return dono ? `O número ${numero} já é de ${dono.nome}` : null
}

export function sugestaoDeOrdemNaRota(todos: readonly ClienteNaRota[]): number | null {
  const maior = Math.max(0, ...idsPorOrdemNaRota(todos).keys())
  return maior < MAIOR_ORDEM_NA_ROTA ? maior + 1 : null
}

// Arquivado não ocupa número, como na unicidade de `numero` (armadilhas.md, "Invariantes sem
// dono", item 1).
function idsPorOrdemNaRota(todos: readonly ClienteNaRota[], foraDe?: string): Map<number, string[]> {
  const ids = new Map<number, string[]>()
  for (const cliente of todos) {
    if (cliente.arquivado || cliente.ordemNaRota === undefined || cliente.id === foraDe) continue
    const doNumero = ids.get(cliente.ordemNaRota)
    if (doNumero) doNumero.push(cliente.id)
    else ids.set(cliente.ordemNaRota, [cliente.id])
  }
  return ids
}

export function numerosRepetidos(todos: readonly ClienteNaRota[]): Set<string> {
  return new Set([...idsPorOrdemNaRota(todos).values()].filter((ids) => ids.length > 1).flat())
}

export type NumeroNaRota = { clienteId: string; ordemNaRota: number }

// `bloco` é o bloco visível do arraste, já na ordem de `compararPorOrdemNaRota`. `todos` entra
// porque o número é único entre todos os não arquivados, não só entre os do bloco.
export function numerosDoArraste(
  bloco: readonly ClienteNaRota[], de: number, para: number, todos: readonly ClienteNaRota[],
): NumeroNaRota[] {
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
  const anterior = nova[para - 1]?.ordemNaRota ?? 0
  const proximo = nova[para + 1]?.ordemNaRota ?? Infinity
  const ocupados = idsPorOrdemNaRota(todos, movido.id)
  let livre = anterior + 1
  while (ocupados.has(livre)) livre++
  if (livre > MAIOR_ORDEM_NA_ROTA) return []
  if (livre < proximo) return [{ clienteId: movido.id, ordemNaRota: livre }]
  // Sem inteiro livre entre os vizinhos: o arrastado fica com anterior + 1, e quem vem em
  // sequência sobe um número até o primeiro buraco, em todos os clientes. Todo número antes de
  // `livre` está ocupado, por construção.
  const numeros: NumeroNaRota[] = []
  if (movido.ordemNaRota !== anterior + 1) numeros.push({ clienteId: movido.id, ordemNaRota: anterior + 1 })
  for (let numero = anterior + 1; numero < livre; numero++) {
    for (const clienteId of ocupados.get(numero)!) numeros.push({ clienteId, ordemNaRota: numero + 1 })
  }
  return numeros
}

export type AlteracaoDeVisita = { definir: Record<string, string>; remover: string[] }

export function marcarVisitado(cliente: ClienteNaRota, hoje: string): AlteracaoDeVisita {
  const definir: Record<string, string> = { ultimaMarca: 'visitado', ultimaMarcaEm: hoje, ultimoVisitado: hoje }
  const ultimoVisitado = visitadoAte(cliente, hoje)
  if (ultimoVisitado === hoje) return { definir, remover: [] }
  if (ultimoVisitado) {
    definir.visitadoAnterior = ultimoVisitado
    return { definir, remover: [] }
  }
  return { definir, remover: ['visitadoAnterior'] }
}

export function marcarAusente(cliente: ClienteNaRota, hoje: string): AlteracaoDeVisita {
  if (cliente.ultimoVisitado === hoje) return { definir: {}, remover: [] }
  return { definir: { ultimaMarca: 'ausente', ultimaMarcaEm: hoje }, remover: [] }
}

export function desmarcar(cliente: ClienteNaRota, hoje: string): AlteracaoDeVisita {
  if (visitadoAte(cliente, hoje) === hoje) {
    const definir: Record<string, string> = {}
    const remover = ['visitadoAnterior', 'ultimaMarca', 'ultimaMarcaEm']
    if (cliente.visitadoAnterior) definir.ultimoVisitado = cliente.visitadoAnterior
    else remover.push('ultimoVisitado')
    return { definir, remover }
  }
  if (cliente.ultimaMarca === 'ausente' && cliente.ultimaMarcaEm === hoje) {
    return { definir: {}, remover: ['ultimaMarca', 'ultimaMarcaEm'] }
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
