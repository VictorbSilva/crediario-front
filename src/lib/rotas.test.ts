import { describe, expect, it } from 'vitest'
import * as rotas from './rotas'
import type { AlteracaoDeVisita, ClienteNaRota, ItemDaData, ItemDaRota, Reordenacao } from './rotas'

function cliente(campos: Partial<ClienteNaRota> = {}): ClienteNaRota {
  return { id: 'cliente', numero: 1, diasDeVisita: [5], ...campos }
}

function aplicar(c: ClienteNaRota, alteracao: AlteracaoDeVisita): ClienteNaRota {
  const alterado = Object.assign({}, c, alteracao.definir)
  for (const campo of alteracao.remover) Reflect.deleteProperty(alterado, campo)
  return alterado
}

function aplicarReordenacoes(clientes: readonly ClienteNaRota[], alteracoes: readonly Reordenacao[]): ClienteNaRota[] {
  return clientes.map((c) => {
    let alterado = { ...c }
    for (const alteracao of alteracoes.filter((a) => a.clienteId === c.id)) {
      if (alteracao.tipo === 'dia') {
        alterado = { ...alterado, ordemPorDia: { ...alterado.ordemPorDia, [String(alteracao.dia)]: alteracao.valor } }
      } else {
        alterado = { ...alterado, ordemDoDia: { data: alteracao.data, valor: alteracao.valor } }
      }
    }
    return alterado
  })
}

describe('dataDaVisita', () => {
  it.each([
    [2026, 11, 31, '2026-11-30'],
    [2026, 2, 30, '2026-02-28'],
    [2028, 2, 30, '2028-02-29'],
    [2026, 10, 5, '2026-10-05'],
  ])('limita %i/%i dia %i ao calendário', (ano, mes, dia, esperado) => {
    expect(rotas.dataDaVisita(ano, mes, dia)).toBe(esperado)
  })
})

describe('diaNaData', () => {
  it.each([
    { dias: [5, 20], data: '2026-11-20', dia: 20 },
    { dias: [30, 31], data: '2026-11-30', dia: 30 },
    { dias: [31, 30], data: '2026-11-30', dia: 30 },
    { dias: [31], data: '2026-11-30', dia: 31 },
    { dias: [29, 31], data: '2027-02-28', dia: 29 },
    { dias: [31, 29], data: '2027-02-28', dia: 29 },
    { dias: [5], data: '2026-11-06', dia: null },
    { dias: [], data: '2026-11-05', dia: null },
    { dias: undefined, data: '2026-11-05', dia: null },
  ])('escolhe o menor dia configurado que cai na data (%j)', ({ dias, data, dia }) => {
    const c = cliente({ diasDeVisita: dias })
    const antes = structuredClone(c)
    expect(rotas.diaNaData(c, data)).toBe(dia)
    expect(c).toEqual(antes)
  })
})

describe('agendaRecente', () => {
  it.each([
    ['2026-10-14', '2026-10-05', 5],
    ['2026-10-03', '2026-09-20', 20],
    ['2026-10-20', '2026-10-20', 20],
  ])('escolhe a última agenda até %s', (hoje, data, dia) => {
    expect(rotas.agendaRecente(cliente({ diasDeVisita: [5, 20] }), hoje)).toEqual({ data, dia })
  })

  it('consulta dezembro do ano anterior em janeiro', () => {
    expect(rotas.agendaRecente(cliente({ diasDeVisita: [25] }), '2026-01-02'))
      .toEqual({ data: '2025-12-25', dia: 25 })
  })

  it('ignora agendas anteriores a rotaDesde, mas aceita a própria data', () => {
    expect(rotas.agendaRecente(cliente({ rotaDesde: '2026-10-10' }), '2026-10-14')).toBeNull()
    expect(rotas.agendaRecente(cliente({ rotaDesde: '2026-10-05' }), '2026-10-14'))
      .toEqual({ data: '2026-10-05', dia: 5 })
  })

  it.each([{ diasDeVisita: undefined }, { diasDeVisita: [] }])('devolve null sem dias de visita (%j)', ({ diasDeVisita }) => {
    expect(rotas.agendaRecente(cliente({ diasDeVisita }), '2026-10-14')).toBeNull()
  })

  it.each([[30, 31], [31, 30]])('desempata dias que caem em 30 de novembro (%j)', (...diasDeVisita) => {
    expect(rotas.agendaRecente(cliente({ diasDeVisita }), '2026-11-30'))
      .toEqual({ data: '2026-11-30', dia: 30 })
  })

  it.each([
    { hoje: '2027-02-28', dias: [29, 31], dia: 29 },
    { hoje: '2027-02-28', dias: [31, 29], dia: 29 },
    { hoje: '2027-02-28', dias: [28, 31], dia: 28 },
    { hoje: '2027-02-28', dias: [31, 28], dia: 28 },
    { hoje: '2027-03-01', dias: [31, 30, 29], dia: 29 },
    { hoje: '2027-03-01', dias: [29, 30, 31], dia: 29 },
    { hoje: '2028-02-29', dias: [31, 30, 29], dia: 29 },
    { hoje: '2026-11-30', dias: [31, 30], dia: 30 },
    { hoje: '2026-11-30', dias: [31], dia: 31 },
  ])('desempata agendas limitadas usando apenas dias configurados (C2: %j)', ({ hoje, dias, dia }) => {
    const c = cliente({ diasDeVisita: dias })
    const data = hoje === '2027-03-01' ? '2027-02-28' : hoje
    expect(rotas.agendaRecente(c, hoje)).toEqual({ data, dia })
    expect(rotas.estadoNaRota(c, hoje).diaAgendado).toBe(dia)
  })
})

describe('estadoNaRota', () => {
  it('fica pendente sem atraso no dia agendado', () => {
    expect(rotas.estadoNaRota(cliente(), '2026-10-05')).toEqual({
      situacao: 'pendente', atrasado: false, agendadoPara: '2026-10-05', diaAgendado: 5, ausenteHoje: false,
    })
  })

  it('fica pendente e atrasado depois da agenda', () => {
    expect(rotas.estadoNaRota(cliente(), '2026-10-07')).toEqual({
      situacao: 'pendente', atrasado: true, agendadoPara: '2026-10-05', diaAgendado: 5, ausenteHoje: false,
    })
  })

  it.each([
    ['2026-10-06', false], ['2026-10-07', true],
  ])('ausente em %s não encerra a pendência', (ultimaMarcaEm, ausenteHoje) => {
    expect(rotas.estadoNaRota(cliente({ ultimaMarca: 'ausente', ultimaMarcaEm }), '2026-10-07'))
      .toEqual({ situacao: 'pendente', atrasado: true, agendadoPara: '2026-10-05', diaAgendado: 5, ausenteHoje })
  })

  it('mantém visitado hoje mesmo com a agenda anterior', () => {
    expect(rotas.estadoNaRota(cliente({ ultimoVisitado: '2026-10-07' }), '2026-10-07'))
      .toEqual({ situacao: 'visitado', atrasado: true, agendadoPara: '2026-10-05', diaAgendado: 5, ausenteHoje: false })
  })

  it.each(['2026-10-05', '2026-10-06'])('sai da rota se a visita %s já cobriu a agenda', (ultimoVisitado) => {
    expect(rotas.estadoNaRota(cliente({ ultimoVisitado }), '2026-10-07').situacao).toBe('fora')
  })

  it('carrega a pendência para o mês seguinte', () => {
    expect(rotas.estadoNaRota(cliente({ diasDeVisita: [30], ultimoVisitado: '2026-09-30' }), '2026-11-02'))
      .toEqual({ situacao: 'pendente', atrasado: true, agendadoPara: '2026-10-30', diaAgendado: 30, ausenteHoje: false })
  })

  it('arquivado fica fora mesmo visitado hoje', () => {
    expect(rotas.estadoNaRota(cliente({ arquivado: true, ultimoVisitado: '2026-10-07' }), '2026-10-07').situacao)
      .toBe('fora')
  })

  it('sem agenda fica fora mesmo visitado hoje', () => {
    expect(rotas.estadoNaRota(cliente({ diasDeVisita: [], ultimoVisitado: '2026-10-07' }), '2026-10-07'))
      .toEqual({ situacao: 'fora', atrasado: false, agendadoPara: null, diaAgendado: null, ausenteHoje: false })
  })
})

describe('rotaDeHoje', () => {
  const hoje = '2026-10-05'
  const doDia = (numero: number, campos: Partial<ClienteNaRota> = {}) =>
    cliente({ id: String(numero), numero, ...campos })
  const ids = (clientes: readonly ClienteNaRota[]) => rotas.rotaDeHoje(clientes, hoje).map((item) => item.cliente.id)

  it('coloca clientes ordenados antes dos sem ordem e desempata por número', () => {
    expect(ids([
      doDia(3), doDia(2, { ordemPorDia: { '5': 1000 } }), doDia(1, { ordemPorDia: { '5': 1000 } }),
    ])).toEqual(['1', '2', '3'])
  })

  it('ordena os sem ordem pelo número e preserva o cliente genérico', () => {
    const clientes = [doDia(9), doDia(2)].map((c) => ({ ...c, nome: `Cliente ${c.numero}` }))
    const antes = structuredClone(clientes)
    const itens = rotas.rotaDeHoje(clientes, hoje)
    expect(itens.map((item) => item.cliente.nome)).toEqual(['Cliente 2', 'Cliente 9'])
    expect(itens.map((item) => item.chave)).toEqual([rotas.BASE_SEM_ORDEM + 2, rotas.BASE_SEM_ORDEM + 9])
    expect(clientes).toEqual(antes)
    expect(itens[0].cliente).toBe(clientes[1])
  })

  it('coloca atrasados no fim, por data e depois número, sem usar a ordem do dia agendado', () => {
    const itens = rotas.rotaDeHoje([
      doDia(8, { diasDeVisita: [3], ordemPorDia: { '3': 1 } }),
      doDia(7, { diasDeVisita: [2] }), doDia(4, { diasDeVisita: [2] }), doDia(9),
    ], hoje)
    expect(itens.map((item) => item.cliente.id)).toEqual(['9', '4', '7', '8'])
    expect(itens.map((item) => item.chave)).toEqual([1_000_009, 1_977_100_004, 1_977_100_007, 1_977_200_008])
  })

  it('dá ao solto uma chave estável: mais antigo primeiro, depois número', () => {
    const itens = rotas.rotaDeHoje([doDia(5, { diasDeVisita: [4] }), doDia(9, { diasDeVisita: [3] }),
      doDia(3, { diasDeVisita: [3] })], hoje)
    expect(itens.map((item) => item.cliente.id)).toEqual(['3', '9', '5'])
    expect(itens.map((item) => item.chave)).toEqual([
      rotas.BASE_ATRASADO + 9772 * rotas.ESPACO_POR_DIA + 3,
      rotas.BASE_ATRASADO + 9772 * rotas.ESPACO_POR_DIA + 9,
      rotas.BASE_ATRASADO + 9773 * rotas.ESPACO_POR_DIA + 5,
    ])
  })

  it('usa a ordem temporária de hoje para colocar um atrasado no meio', () => {
    expect(ids([
      doDia(1, { ordemPorDia: { '5': 1000 } }), doDia(2, { ordemPorDia: { '5': 3000 } }),
      doDia(3, { diasDeVisita: [4], ordemDoDia: { data: hoje, valor: 2000 } }),
    ])).toEqual(['1', '3', '2'])
  })

  it('ignora ordem temporária de ontem', () => {
    expect(ids([
      doDia(1, { ordemPorDia: { '5': 1000 } }),
      doDia(2, { diasDeVisita: [4], ordemDoDia: { data: '2026-10-04', valor: 500 } }),
    ])).toEqual(['1', '2'])
  })

  it('não muda a chave de um solto quando outro atrasado ganha posição de hoje', () => {
    const chaveDo2 = (clientes: readonly ClienteNaRota[]) =>
      rotas.rotaDeHoje(clientes, hoje).find((item) => item.cliente.id === '2')!.chave
    const soltos = [doDia(1, { diasDeVisita: [4] }), doDia(2, { diasDeVisita: [3] })]
    const comPosicao = [{ ...soltos[0], ordemDoDia: { data: hoje, valor: 7000 } }, soltos[1]]
    expect(chaveDo2(soltos)).toBe(1_977_200_002)
    expect(chaveDo2(comPosicao)).toBe(1_977_200_002)
    expect(rotas.rotaDeHoje(comPosicao, hoje).map((item) => item.chave)).toEqual([7000, 1_977_200_002])
  })

  it('a chave do solto depende só da data agendada e do número', () => {
    expect(rotas.rotaDeHoje([doDia(1, { diasDeVisita: [4] })], hoje)[0].chave).toBe(1_977_300_001)
  })

  it('visitado hoje permanece na mesma posição, inclusive se era atrasado', () => {
    const clientes = [doDia(2, { diasDeVisita: [4] }), doDia(1, { ordemPorDia: { '5': 2000 } })]
    const antes = ids(clientes)
    expect(ids(clientes.map((c) => ({ ...c, ultimoVisitado: hoje })))).toEqual(antes)
    expect(rotas.rotaDeHoje(clientes.map((c) => ({ ...c, ultimoVisitado: hoje })), hoje)
      .map((item) => item.estado.situacao)).toEqual(['visitado', 'visitado'])
  })

  it('exclui clientes fora da rota', () => {
    expect(ids([doDia(1, { arquivado: true }), doDia(2, { diasDeVisita: [] }),
      doDia(3, { diasDeVisita: [4], ultimoVisitado: '2026-10-04' })])).toEqual([])
  })
})

describe('rotaDoDia', () => {
  it('filtra dia e arquivados e usa a ordem daquele dia antes dos sem ordem', () => {
    const clientes = [
      cliente({ id: 'sem-9', numero: 9 }), cliente({ id: 'sem-2', numero: 2 }),
      cliente({ id: 'ordenado', numero: 20, diasDeVisita: [5, 20], ordemPorDia: { '5': 1000, '20': 9000 } }),
      cliente({ id: 'outro-dia', diasDeVisita: [20] }), cliente({ id: 'sem-dias', diasDeVisita: undefined }),
      cliente({ id: 'arquivado', arquivado: true }),
    ].map((c) => ({ ...c, nome: c.id }))
    const antes = structuredClone(clientes)
    const itens = rotas.rotaDoDia(clientes, 5)
    expect(itens.map((item) => item.cliente.nome)).toEqual(['ordenado', 'sem-2', 'sem-9'])
    expect(itens.map((item) => item.chave)).toEqual([1000, 1_000_002, 1_000_009])
    expect(clientes).toEqual(antes)
    expect(itens[0].cliente).toBe(clientes[2])
  })

  it('desempata chaves iguais por número, independentemente das marcas', () => {
    expect(rotas.rotaDoDia([
      cliente({ numero: 8, ordemPorDia: { '5': 1000 }, ultimoVisitado: '2026-10-05' }),
      cliente({ numero: 2, ordemPorDia: { '5': 1000 } }),
    ], 5).map((item) => item.cliente.numero)).toEqual([2, 8])
  })
})

describe('rotaDaData', () => {
  it('filtra data e arquivados e ordena pela chave do dia e pelo número', () => {
    const clientes = [
      cliente({ id: 'sem-9', numero: 9 }), cliente({ id: 'sem-2', numero: 2 }),
      cliente({ id: 'ordenado-8', numero: 8, diasDeVisita: [5, 20], ordemPorDia: { '5': 1000, '20': 9000 } }),
      cliente({ id: 'ordenado-3', numero: 3, ordemPorDia: { '5': 1000 } }),
      cliente({ id: 'outro-dia', diasDeVisita: [20] }),
      cliente({ id: 'sem-dias', diasDeVisita: undefined }), cliente({ id: 'vazio', diasDeVisita: [] }),
      cliente({ id: 'arquivado', arquivado: true }),
    ].map((c) => ({ ...c, nome: c.id }))
    const antes = structuredClone(clientes)
    const itens = rotas.rotaDaData(clientes, '2026-11-05')
    expect(itens.map((item) => item.cliente.nome)).toEqual(['ordenado-3', 'ordenado-8', 'sem-2', 'sem-9'])
    expect(itens.map((item) => item.chave)).toEqual([1000, 1000, 1_000_002, 1_000_009])
    expect(itens.map((item) => item.dia)).toEqual([5, 5, 5, 5])
    expect(itens[0].cliente).toBe(clientes[3])
    expect(clientes).toEqual(antes)
  })

  it('mostra a rota configurada mesmo com rotaDesde futura ou visita já registrada', () => {
    const c = cliente({ rotaDesde: '2026-12-01', ultimoVisitado: '2026-11-05' })
    expect(rotas.rotaDaData([c], '2026-11-05')).toEqual([
      { cliente: c, dia: 5, chave: rotas.BASE_SEM_ORDEM + c.numero },
    ])
  })

  it('junta dias 30 e 31 em novembro, preservando o dia e a chave de cada cliente', () => {
    const clientes = [
      cliente({ id: 'dia-31', diasDeVisita: [31], ordemPorDia: { '31': 1000 } }),
      cliente({ id: 'dia-30', diasDeVisita: [30], ordemPorDia: { '30': 3000 } }),
      cliente({ id: 'ambos', diasDeVisita: [31, 30], ordemPorDia: { '30': 2000, '31': 500 } }),
    ]
    expect(rotas.rotaDaData(clientes, '2026-11-30')).toEqual([
      { cliente: clientes[0], dia: 31, chave: 1000 },
      { cliente: clientes[2], dia: 30, chave: 2000 },
      { cliente: clientes[1], dia: 30, chave: 3000 },
    ])
  })

  it.each([NaN, Infinity, -Infinity, 'abc'])('usa o padrão quando a ordem é inválida (%s)', (valor) => {
    const c = cliente({ numero: 4, ordemPorDia: { '5': valor as unknown as number } })
    expect(rotas.rotaDaData([c], '2026-11-05')).toEqual([
      { cliente: c, dia: 5, chave: 1_000_004 },
    ])
  })
})

describe('valores de ordem inválidos — padrão sem erro (C1)', () => {
  const hoje = '2026-10-05'

  it.each([NaN, Infinity, -Infinity, 'abc'])('ignora ordemPorDia inválida (%s) nas duas rotas', (valor) => {
    const clientes = [
      cliente({ id: 'ruim', numero: 4, ordemPorDia: { '5': valor as unknown as number } }),
      cliente({ id: 'sem-ordem', numero: 3 }),
      cliente({ id: 'B', numero: 2, ordemPorDia: { '5': 2000 } }),
      cliente({ id: 'A', numero: 1, ordemPorDia: { '5': 1000 } }),
      cliente({ id: 'solto', numero: 5, diasDeVisita: [4] }),
    ]
    const doDia = rotas.rotaDoDia(clientes, 5)
    expect(doDia.map((item) => item.cliente.id)).toEqual(['A', 'B', 'sem-ordem', 'ruim'])
    expect(doDia.map((item) => item.chave)).toEqual([1000, 2000, 1_000_003, 1_000_004])
    const deHoje = rotas.rotaDeHoje(clientes, hoje)
    expect(deHoje.map((item) => item.cliente.id)).toEqual(['A', 'B', 'sem-ordem', 'ruim', 'solto'])
    expect(deHoje.map((item) => item.chave)).toEqual([1000, 2000, 1_000_003, 1_000_004, 1_977_300_005])
    expect(deHoje.every((item) => Number.isFinite(item.chave))).toBe(true)
  })

  it.each([NaN, Infinity, -Infinity, 'abc'])('ordemDoDia inválida (%s) volta ao bloco de soltos, inclusive no arraste', (valor) => {
    const clientes = [
      cliente({ id: 'A', numero: 1, ordemPorDia: { '5': 1000 } }),
      cliente({ id: 'B', numero: 2, ordemPorDia: { '5': 2000 } }),
      cliente({ id: 'ruim', numero: 3, diasDeVisita: [4], ordemDoDia: { data: hoje, valor: valor as unknown as number } }),
      cliente({ id: 'antigo', numero: 4, diasDeVisita: [3] }),
    ]
    const lista = rotas.rotaDeHoje(clientes, hoje)
    expect(lista.map((item) => item.cliente.id)).toEqual(['A', 'B', 'antigo', 'ruim'])
    expect(lista.map((item) => item.chave)).toEqual([1000, 2000, 1_977_200_004, 1_977_300_003])
    expect(rotas.arrasteNaRotaDeHoje(lista, 2, 3, hoje, clientes))
      .toEqual([{ clienteId: 'antigo', tipo: 'hoje', data: hoje, valor: 1_977_301_003 }])
  })

  it('preserva ordens finitas zero, negativas e fracionárias', () => {
    const clientes = [
      cliente({ id: 'fracao', numero: 1, ordemPorDia: { '5': 1.5 } }),
      cliente({ id: 'zero', numero: 2, ordemPorDia: { '5': 0 } }),
      cliente({ id: 'negativo', numero: 3, ordemPorDia: { '5': -1000 } }),
    ]
    expect(rotas.rotaDoDia(clientes, 5).map((item) => item.chave)).toEqual([-1000, 0, 1.5])
    expect(rotas.rotaDeHoje(clientes, hoje).map((item) => item.chave)).toEqual([-1000, 0, 1.5])
  })
})

describe('índices de arraste inválidos — sem escrita (C2)', () => {
  const hoje = '2026-10-05'
  const clientes = [1, 2, 3].map((numero) => cliente({
    id: String(numero), numero, ordemPorDia: { '5': numero * rotas.PASSO },
  }))

  it.each([
    [0, 9], [-1, 1], [0, 1.5], [9, 0], [1, -1], [1.5, 0],
    [NaN, 1], [1, NaN], [Infinity, 1], [1, Infinity],
  ])('não grava de %s para %s em nenhuma das rotas', (de, para) => {
    const deHoje = rotas.rotaDeHoje(clientes, hoje)
    const antes = structuredClone(clientes)
    expect(rotas.arrasteNaRotaDeHoje(deHoje, de, para, hoje, clientes)).toEqual([])
    expect(clientes).toEqual(antes)
    expect(deHoje).toEqual(rotas.rotaDeHoje(clientes, hoje))
  })

  it('não grava em listas vazias', () => {
    expect(rotas.arrasteNaRotaDeHoje([], 0, 1, hoje, [])).toEqual([])
  })
})

describe('contagemPorData', () => {
  it('conta uma vez o cliente cujos dias 30 e 31 caem juntos em fevereiro', () => {
    const clientes = [cliente({ diasDeVisita: [30, 31] })]
    const antes = structuredClone(clientes)
    expect(rotas.contagemPorData(clientes, 2027, 2)).toEqual(new Map([['2027-02-28', 1]]))
    expect(clientes).toEqual(antes)
  })

  it('conta clientes diferentes na mesma data, ignorando arquivados e clientes sem dias', () => {
    expect(rotas.contagemPorData([
      cliente({ id: 'A', diasDeVisita: [30, 31] }), cliente({ id: 'B', diasDeVisita: [31] }),
      cliente({ arquivado: true, diasDeVisita: [28] }),
      cliente({ diasDeVisita: undefined }), cliente({ diasDeVisita: [] }),
    ], 2027, 2)).toEqual(new Map([['2027-02-28', 2]]))
  })

  it('conta somente as datas do mês pedido, sem filtrar por rotaDesde ou visitas', () => {
    expect(rotas.contagemPorData([
      cliente({ diasDeVisita: [5], rotaDesde: '2026-12-01', ultimoVisitado: '2026-11-05' }),
    ], 2026, 11)).toEqual(new Map([['2026-11-05', 1]]))
  })

  it('devolve mapa vazio sem clientes', () => {
    expect(rotas.contagemPorData([], 2026, 11)).toEqual(new Map())
  })
})

describe('gradeDoMes', () => {
  it.each([
    { ano: 2026, mes: 10, prefixo: '2026-10-', vazios: 4, dias: 31 },
    { ano: 2027, mes: 2, prefixo: '2027-02-', vazios: 1, dias: 28 },
    { ano: 2028, mes: 2, prefixo: '2028-02-', vazios: 2, dias: 29 },
    { ano: 2026, mes: 11, prefixo: '2026-11-', vazios: 0, dias: 30 },
  ])('começa no dia da semana e contém todas as datas em ordem (%j)', ({ ano, mes, prefixo, vazios, dias }) => {
    const grade = rotas.gradeDoMes(ano, mes)
    expect(grade).toHaveLength(vazios + dias)
    expect(grade.slice(0, vazios)).toEqual(Array(vazios).fill(null))
    expect(grade.slice(vazios)).toEqual(Array.from({ length: dias }, (_, i) => `${prefixo}${String(i + 1).padStart(2, '0')}`))
  })
})

describe('nomeDoMes', () => {
  it.each([
    [1, 'Janeiro'], [2, 'Fevereiro'], [3, 'Março'], [4, 'Abril'],
    [5, 'Maio'], [6, 'Junho'], [7, 'Julho'], [8, 'Agosto'],
    [9, 'Setembro'], [10, 'Outubro'], [11, 'Novembro'], [12, 'Dezembro'],
  ])('nomeia o mês %i em português', (mes, nome) => {
    expect(rotas.nomeDoMes(2026, mes)).toBe(`${nome} de 2026`)
  })
})

describe('mesSeguinte', () => {
  it.each([
    { ano: 2026, mes: 10, seguinte: { ano: 2026, mes: 11 } },
    { ano: 2026, mes: 11, seguinte: { ano: 2026, mes: 12 } },
    { ano: 2026, mes: 12, seguinte: { ano: 2027, mes: 1 } },
  ])('avança um mês, incluindo a virada do ano (%j)', ({ ano, mes, seguinte }) => {
    expect(rotas.mesSeguinte(ano, mes)).toEqual(seguinte)
  })
})

describe('chaveEntre', () => {
  it.each([
    [null, null, 1000], [1000, null, 2000], [null, 1000, 0],
    [1000, 3000, 2000], [-1000, 0, -500], [0, 1000, 500],
    [1, 1 + Number.EPSILON, null], [1000, 1000, null],
  ])('entre %s e %s resulta em %s', (anterior, proxima, esperado) => {
    expect(rotas.chaveEntre(anterior, proxima)).toBe(esperado)
  })
})

describe('arrasteNaRotaDeHoje', () => {
  const hoje = '2026-10-05'
  function itens(chaves = [1000, 2000, 3000, 4000]): ItemDaRota<ClienteNaRota>[] {
    return chaves.map((chave, i) => {
      const c = cliente({ id: String(i + 1), numero: i + 1 })
      return { cliente: c, estado: rotas.estadoNaRota(c, hoje), chave }
    })
  }

  it('gera uma única alteração entre os novos vizinhos sem modificar a lista', () => {
    const lista = itens()
    const antes = structuredClone(lista)
    expect(rotas.arrasteNaRotaDeHoje(lista, 0, 2, hoje, lista.map((item) => item.cliente)))
      .toEqual([{ clienteId: '1', tipo: 'dia', dia: 5, valor: 3500 }])
    expect(lista).toEqual(antes)
  })

  it.each([
    [3, 0, '4', 0], [0, 3, '1', 5000], [2, 1, '3', 1500],
  ])('move de %i para %i', (de, para, clienteId, valor) => {
    const lista = itens()
    expect(rotas.arrasteNaRotaDeHoje(lista, de, para, hoje, lista.map((item) => item.cliente)))
      .toEqual([{ clienteId, tipo: 'dia', dia: 5, valor }])
  })

  it('não escreve quando a posição não muda', () => {
    const lista = itens()
    expect(rotas.arrasteNaRotaDeHoje(lista, 1, 1, hoje, lista.map((item) => item.cliente))).toEqual([])
  })

  it('gera tipo hoje ao arrastar um atrasado, mesmo visitado hoje', () => {
    const lista = itens()
    lista[3].cliente.diasDeVisita = [4]
    lista[3].cliente.ultimoVisitado = hoje
    lista[3].estado = rotas.estadoNaRota(lista[3].cliente, hoje)
    expect(rotas.arrasteNaRotaDeHoje(lista, 3, 1, hoje, lista.map((item) => item.cliente)))
      .toEqual([{ clienteId: '4', tipo: 'hoje', data: hoje, valor: 1500 }])
  })

  it('rebalanceia a lista inteira na ordem nova quando acaba a precisão', () => {
    const lista = itens([1, 1 + Number.EPSILON, 1000])
    lista[1].cliente.diasDeVisita = [4]
    lista[1].cliente.ordemDoDia = { data: hoje, valor: lista[1].chave }
    lista[1].estado = rotas.estadoNaRota(lista[1].cliente, hoje)
    const antes = structuredClone(lista)
    expect(rotas.arrasteNaRotaDeHoje(lista, 2, 1, hoje, lista.map((item) => item.cliente))).toEqual([
      { clienteId: '1', tipo: 'dia', dia: 5, valor: 1000 },
      { clienteId: '3', tipo: 'dia', dia: 5, valor: 2000 },
      { clienteId: '2', tipo: 'hoje', data: hoje, valor: 3000 },
    ])
    expect(lista).toEqual(antes)
  })
})

describe('arrasteNaRotaDeHoje — bloco de atrasados (B1, revisto em 15/10)', () => {
  const hoje = '2026-10-05'
  const clientes = [
    cliente({ id: 'A', numero: 1, ordemPorDia: { '5': 1000 } }),
    cliente({ id: 'B', numero: 2, ordemPorDia: { '5': 2000 } }),
    cliente({ id: 'X', numero: 3, diasDeVisita: [2] }),
    cliente({ id: 'Y', numero: 4, diasDeVisita: [3], ordemDoDia: { data: '2026-10-04', valor: 100 } }),
  ]

  it.each([1, 2, 3])('encaixa o cliente do dia antes do bloco ao mover para %i', (para) => {
    const lista = rotas.rotaDeHoje(clientes, hoje)
    const antes = structuredClone(lista)
    const alteracoes = rotas.arrasteNaRotaDeHoje(lista, 0, para, hoje, clientes)
    expect(alteracoes).toEqual([{ clienteId: 'A', tipo: 'dia', dia: 5, valor: 500_001_000 }])
    expect(rotas.rotaDeHoje(aplicarReordenacoes(clientes, alteracoes), hoje).map((item) => item.cliente.id))
      .toEqual(['B', 'A', 'X', 'Y'])
    expect(lista).toEqual(antes)
  })

  it('posiciona um solto acima do bloco entre vizinhos fixos', () => {
    const alteracoes = rotas.arrasteNaRotaDeHoje(rotas.rotaDeHoje(clientes, hoje), 3, 1, hoje, clientes)
    expect(alteracoes).toEqual([{ clienteId: 'Y', tipo: 'hoje', data: hoje, valor: 1500 }])
    expect(rotas.rotaDeHoje(aplicarReordenacoes(clientes, alteracoes), hoje).map((item) => item.cliente.id))
      .toEqual(['A', 'Y', 'B', 'X'])
  })

  it('leva um atrasado com posição de hoje para o fim, depois dos soltos', () => {
    const todos = [
      ...clientes,
      cliente({ id: 'P', numero: 5, diasDeVisita: [4], ordemDoDia: { data: hoje, valor: 2500 } }),
      cliente({ id: 'C', numero: 6, ordemPorDia: { '5': 5000 } }),
    ]
    const antes = rotas.rotaDeHoje(todos, hoje).map((item) => item.cliente.id)
    expect(antes).toEqual(['A', 'B', 'P', 'C', 'X', 'Y'])
    const alteracoes = rotas.arrasteNaRotaDeHoje(rotas.rotaDeHoje(todos, hoje), 2, 5, hoje, todos)
    expect(alteracoes).toEqual([{ clienteId: 'P', tipo: 'hoje', data: hoje, valor: 1_977_201_004 }])
    expect(rotas.rotaDeHoje(aplicarReordenacoes(todos, alteracoes), hoje).map((item) => item.cliente.id))
      .toEqual(['A', 'B', 'C', 'X', 'Y', 'P'])
  })

  it('não grava ao encaixar o único fixo na posição que ele já ocupava', () => {
    const todos = [{ ...clientes[0], ordemPorDia: { '5': 2500 } }, clientes[2], clientes[3]]
    const alteracoes = rotas.arrasteNaRotaDeHoje(rotas.rotaDeHoje(todos, hoje), 0, 2, hoje, todos)
    expect(alteracoes).toEqual([])
    expect(aplicarReordenacoes(todos, alteracoes)).toEqual(todos)
  })

  it('não grava ao devolver o último fixo à posição original, preservando o dia inteiro', () => {
    const data = '2026-10-13'
    const todos = [
      cliente({ id: 'A', numero: 1, diasDeVisita: [13], ordemPorDia: { '13': 1000 } }),
      cliente({ id: 'B', numero: 2, diasDeVisita: [13], ordemPorDia: { '13': 2500 } }),
      cliente({ id: 'S', numero: 3, diasDeVisita: [12] }),
      cliente({ id: 'fora', numero: 4, diasDeVisita: [13], rotaDesde: '2026-10-14', ordemPorDia: { '13': 2250 } }),
    ]
    const lista = rotas.rotaDeHoje(todos, data)
    const antes = structuredClone(todos)
    expect(lista.map((item) => item.cliente.id)).toEqual(['A', 'B', 'S'])
    const alteracoes = rotas.arrasteNaRotaDeHoje(lista, 1, 2, data, todos)
    expect(alteracoes).toEqual([])
    const depois = aplicarReordenacoes(todos, alteracoes)
    expect(rotas.rotaDeHoje(depois, data)).toEqual(lista)
    expect(rotas.rotaDoDia(depois, 13).map((item) => item.cliente.id)).toEqual(['A', 'fora', 'B'])
    expect(todos).toEqual(antes)
  })

  it('põe um atrasado com posição de hoje no meio do bloco, entre as chaves dos soltos', () => {
    const todos = [...clientes, cliente({ id: 'P', numero: 5, diasDeVisita: [4], ordemDoDia: { data: hoje, valor: 2500 } })]
    const lista = rotas.rotaDeHoje(todos, hoje)
    const alteracoes = rotas.arrasteNaRotaDeHoje(lista, 2, 3, hoje, todos)
    expect(alteracoes).toEqual([{ clienteId: 'P', tipo: 'hoje', data: hoje, valor: 1_977_150_003.5 }])
    expect(rotas.rotaDeHoje(aplicarReordenacoes(todos, alteracoes), hoje).map((item) => item.cliente.id))
      .toEqual(['A', 'B', 'X', 'P', 'Y'])
  })
})

describe('arrasteNaRotaDeHoje — atrasados arrastáveis entre si (B5.1)', () => {
  const hoje = '2026-10-05'
  const A = cliente({ id: 'A', numero: 1, diasDeVisita: [2] })
  const B = cliente({ id: 'B', numero: 2, diasDeVisita: [3] })
  const C = cliente({ id: 'C', numero: 3, diasDeVisita: [4] })
  const D1 = cliente({ id: 'D1', numero: 4, ordemPorDia: { '5': 1000 } })
  const D2 = cliente({ id: 'D2', numero: 5, ordemPorDia: { '5': 2000 } })
  const ids = (todos: readonly ClienteNaRota[], data = hoje) =>
    rotas.rotaDeHoje(todos, data).map((item) => item.cliente.id)
  const chaves = (todos: readonly ClienteNaRota[]) =>
    new Map(rotas.rotaDeHoje(todos, hoje).map((item) => [item.cliente.id, item.chave]))

  it('leva o último atrasado ao topo de uma lista só de atrasados', () => {
    const todos = [A, B, C]
    const lista = rotas.rotaDeHoje(todos, hoje)
    const alteracoes = rotas.arrasteNaRotaDeHoje(lista, 2, 0, hoje, todos)
    expect(alteracoes).toEqual([{ clienteId: 'C', tipo: 'hoje', data: hoje, valor: 1_977_099_001 }])
    expect(alteracoes[0].valor).toBeLessThan(lista[0].chave)
    expect(ids(aplicarReordenacoes(todos, alteracoes))).toEqual(['C', 'A', 'B'])
  })

  it('põe o primeiro atrasado entre os outros dois sem mudar a chave deles', () => {
    const todos = [A, B, C]
    const antes = chaves(todos)
    const alteracoes = rotas.arrasteNaRotaDeHoje(rotas.rotaDeHoje(todos, hoje), 0, 1, hoje, todos)
    expect(alteracoes).toEqual([{ clienteId: 'A', tipo: 'hoje', data: hoje, valor: 1_977_250_002.5 }])
    const depois = aplicarReordenacoes(todos, alteracoes)
    expect(ids(depois)).toEqual(['B', 'A', 'C'])
    expect(chaves(depois).get('B')).toBe(antes.get('B'))
    expect(chaves(depois).get('C')).toBe(antes.get('C'))
  })

  it('encaixa o cliente do dia logo antes do bloco quando é solto no meio dos atrasados', () => {
    const todos = [D1, D2, A, B, C]
    const lista = rotas.rotaDeHoje(todos, hoje)
    const alteracoes = rotas.arrasteNaRotaDeHoje(lista, 0, 3, hoje, todos)
    expect(alteracoes).toEqual([{ clienteId: 'D1', tipo: 'dia', dia: 5, valor: 500_001_000 }])
    expect(alteracoes[0].valor).toBeLessThan(lista[2].chave)
    const depois = rotas.rotaDeHoje(aplicarReordenacoes(todos, alteracoes), hoje)
    expect(depois.map((item) => item.cliente.id)).toEqual(['D2', 'D1', 'A', 'B', 'C'])
    expect(rotas.inicioDoBlocoDeAtrasados(depois)).toBe(2)
  })

  it('encaixes seguidos de clientes do dia nunca gravam na faixa dos atrasados', () => {
    let todos: ClienteNaRota[] = [D1, D2, A, B, C]
    const valores: number[] = []
    for (let vez = 0; vez < 3; vez++) {
      const alteracoes = rotas.arrasteNaRotaDeHoje(rotas.rotaDeHoje(todos, hoje), 0, 4, hoje, todos)
      expect(alteracoes).toHaveLength(1)
      expect(alteracoes[0].tipo).toBe('dia')
      valores.push(alteracoes[0].valor)
      todos = aplicarReordenacoes(todos, alteracoes)
    }
    expect(valores).toEqual([500_001_000, 750_000_500, 875_000_250])
    expect(ids(todos)).toEqual(['D2', 'D1', 'A', 'B', 'C'])
  })

  it('cliente do dia levado ao fim da lista não passa do teto quando a última chave encosta na faixa', () => {
    let todos: ClienteNaRota[] = [
      { ...D1, ordemPorDia: { '5': 999_999_500 } }, D2,
      { ...A, ordemDoDia: { data: hoje, valor: 500 } },
    ]
    expect(ids(todos)).toEqual(['A', 'D2', 'D1'])
    const valores: number[] = []
    for (let vez = 0; vez < 2; vez++) {
      const alteracoes = rotas.arrasteNaRotaDeHoje(rotas.rotaDeHoje(todos, hoje), 1, 2, hoje, todos)
      expect(alteracoes).toHaveLength(1)
      expect(alteracoes[0].tipo).toBe('dia')
      valores.push(alteracoes[0].valor)
      todos = aplicarReordenacoes(todos, alteracoes)
    }
    expect(valores).toEqual([999_999_750, 999_999_875])
    expect(ids(todos)).toEqual(['A', 'D2', 'D1'])
    expect(rotas.inicioDoBlocoDeAtrasados(rotas.rotaDeHoje(todos, hoje))).toBe(-1)
  })

  it('o encaixe fica abaixo da faixa mesmo quando o atrasado é de 2027', () => {
    const data = '2027-06-05'
    const todos = [D1, D2, A]
    const lista = rotas.rotaDeHoje(todos, data)
    expect(lista[2].chave).toBeGreaterThan(2 * rotas.BASE_ATRASADO)
    const alteracoes = rotas.arrasteNaRotaDeHoje(lista, 0, 2, data, todos)
    expect(alteracoes).toEqual([{ clienteId: 'D1', tipo: 'dia', dia: 5, valor: 500_001_000 }])
    expect(ids(aplicarReordenacoes(todos, alteracoes), data)).toEqual(['D2', 'D1', 'A'])
  })

  it('atrasado solto no meio dos clientes do dia grava hoje entre os vizinhos', () => {
    const todos = [D1, D2, A, B, C]
    const alteracoes = rotas.arrasteNaRotaDeHoje(rotas.rotaDeHoje(todos, hoje), 3, 1, hoje, todos)
    expect(alteracoes).toEqual([{ clienteId: 'B', tipo: 'hoje', data: hoje, valor: 1500 }])
    const depois = rotas.rotaDeHoje(aplicarReordenacoes(todos, alteracoes), hoje)
    expect(depois.map((item) => item.cliente.id)).toEqual(['D1', 'B', 'D2', 'A', 'C'])
    expect(rotas.inicioDoBlocoDeAtrasados(depois)).toBe(3)
  })
})

describe('inicioDoBlocoDeAtrasados', () => {
  it.each([
    [[], -1],
    [[1000, 2000], -1],
    [[1000, 1_000_000_000, 1_000_000_005], 1],
    [[999_999_999, 1_000_000_001], 1],
    [[1_000_000_000], 0],
  ])('em %j devolve %i', (chaves, esperado) => {
    expect(rotas.inicioDoBlocoDeAtrasados(chaves.map((chave) => ({ chave })))).toBe(esperado)
  })

  it('pula o atrasado que ganhou posição de hoje acima do bloco', () => {
    const hoje = '2026-10-05'
    const lista = rotas.rotaDeHoje([
      cliente({ id: 'D', numero: 1, ordemPorDia: { '5': 1000 } }),
      cliente({ id: 'P', numero: 2, diasDeVisita: [4], ordemDoDia: { data: hoje, valor: 1500 } }),
      cliente({ id: 'S', numero: 3, diasDeVisita: [3] }),
    ], hoje)
    expect(lista.map((item) => item.cliente.id)).toEqual(['D', 'P', 'S'])
    expect(rotas.inicioDoBlocoDeAtrasados(lista)).toBe(2)
  })
})

describe('arrasteNaRotaDeHoje — rebalanceamento do dia inteiro (C3)', () => {
  const hoje = '2026-10-05'
  const todos = [
    cliente({ id: 'A', numero: 1, ordemPorDia: { '5': 1 } }),
    cliente({ id: 'B', numero: 2, ordemPorDia: { '5': 1 + Number.EPSILON } }),
    cliente({ id: 'C', numero: 3, ordemPorDia: { '5': 1000 } }),
    cliente({ id: 'solto', numero: 4, diasDeVisita: [4] }),
    cliente({ id: 'fora-2', numero: 6, rotaDesde: '2026-10-06', ordemPorDia: { '5': 700 } }),
    cliente({ id: 'fora-1', numero: 5, rotaDesde: '2026-10-06', ordemPorDia: { '5': 500 } }),
    cliente({ id: 'arquivado', numero: 7, arquivado: true }),
    cliente({ id: 'outro-dia', numero: 8, diasDeVisita: [20], rotaDesde: '2026-10-06' }),
  ]

  it('anexa clientes fora de hoje na ordem atual do dia e posiciona os soltos', () => {
    const lista = rotas.rotaDeHoje(todos, hoje)
    const antes = structuredClone(todos)
    const alteracoes = rotas.arrasteNaRotaDeHoje(lista, 2, 1, hoje, todos)
    expect(alteracoes).toEqual([
      { clienteId: 'A', tipo: 'dia', dia: 5, valor: 1000 },
      { clienteId: 'C', tipo: 'dia', dia: 5, valor: 2000 },
      { clienteId: 'B', tipo: 'dia', dia: 5, valor: 3000 },
      { clienteId: 'solto', tipo: 'hoje', data: hoje, valor: 4000 },
      { clienteId: 'fora-1', tipo: 'dia', dia: 5, valor: 5000 },
      { clienteId: 'fora-2', tipo: 'dia', dia: 5, valor: 6000 },
    ])
    const depois = aplicarReordenacoes(todos, alteracoes)
    expect(rotas.rotaDeHoje(depois, hoje).map((item) => item.cliente.id)).toEqual(['A', 'C', 'B', 'solto'])
    expect(rotas.rotaDoDia(depois, 5).map((item) => item.cliente.id)).toEqual(['A', 'C', 'B', 'fora-1', 'fora-2'])
    expect(todos).toEqual(antes)
    expect(lista).toEqual(rotas.rotaDeHoje(todos, hoje))
  })

  it('arraste simples continua gerando uma alteração mesmo com clientes fora da lista', () => {
    expect(rotas.arrasteNaRotaDeHoje(rotas.rotaDeHoje(todos, hoje), 2, 0, hoje, todos))
      .toEqual([{ clienteId: 'C', tipo: 'dia', dia: 5, valor: -999 }])
  })

  it('completa cada dia agendado presente, usando o tamanho da lista de hoje em todos eles', () => {
    const data = '2026-11-30'
    const clientes = [
      cliente({ id: 'A', numero: 1, diasDeVisita: [30], ordemPorDia: { '30': 1 } }),
      cliente({ id: 'B', numero: 2, diasDeVisita: [31], ordemPorDia: { '31': 1 + Number.EPSILON } }),
      cliente({ id: 'C', numero: 3, diasDeVisita: [30], ordemPorDia: { '30': 1000 } }),
      cliente({ id: 'fora-30', numero: 4, diasDeVisita: [30], rotaDesde: '2026-12-01', ordemPorDia: { '30': 500 } }),
      cliente({ id: 'fora-31', numero: 5, diasDeVisita: [31], rotaDesde: '2026-12-01', ordemPorDia: { '31': 600 } }),
    ]
    const alteracoes = rotas.arrasteNaRotaDeHoje(rotas.rotaDeHoje(clientes, data), 2, 1, data, clientes)
    expect(alteracoes).toEqual([
      { clienteId: 'A', tipo: 'dia', dia: 30, valor: 1000 },
      { clienteId: 'C', tipo: 'dia', dia: 30, valor: 2000 },
      { clienteId: 'B', tipo: 'dia', dia: 31, valor: 3000 },
      { clienteId: 'fora-30', tipo: 'dia', dia: 30, valor: 4000 },
      { clienteId: 'fora-31', tipo: 'dia', dia: 31, valor: 4000 },
    ])
    const depois = aplicarReordenacoes(clientes, alteracoes)
    expect(rotas.rotaDoDia(depois, 30).map((item) => item.cliente.id)).toEqual(['A', 'C', 'fora-30'])
    expect(rotas.rotaDoDia(depois, 31).map((item) => item.cliente.id)).toEqual(['B', 'fora-31'])
  })

  it.each([
    { data: '2026-11-30', dia: 30, desde: '2026-12-01', seguinte: '2026-12-31' },
    { data: '2027-02-28', dia: 28, desde: '2027-03-01', seguinte: '2027-03-31' },
  ])('rebalanceia o outro dia de um cliente presente hoje em mês curto (%j)', ({ data, dia, desde, seguinte }) => {
    const clientes = [
      cliente({ id: 'A', numero: 1, diasDeVisita: [dia, 31], ordemPorDia: { [String(dia)]: 1, '31': 777 } }),
      cliente({ id: 'B', numero: 2, diasDeVisita: [31], ordemPorDia: { '31': 1 + Number.EPSILON } }),
      cliente({ id: 'C', numero: 3, diasDeVisita: [dia], ordemPorDia: { [String(dia)]: 1000 } }),
      cliente({ id: 'D', numero: 4, diasDeVisita: [31], rotaDesde: desde, ordemPorDia: { '31': 600 } }),
    ]
    const antes = structuredClone(clientes)
    expect(rotas.rotaDoDia(clientes, 31).map((item) => item.cliente.id)).toEqual(['B', 'D', 'A'])
    const alteracoes = rotas.arrasteNaRotaDeHoje(rotas.rotaDeHoje(clientes, data), 2, 1, data, clientes)
    expect(alteracoes).toEqual([
      { clienteId: 'A', tipo: 'dia', dia, valor: 1000 },
      { clienteId: 'C', tipo: 'dia', dia, valor: 2000 },
      { clienteId: 'B', tipo: 'dia', dia: 31, valor: 3000 },
      { clienteId: 'D', tipo: 'dia', dia: 31, valor: 4000 },
      { clienteId: 'A', tipo: 'dia', dia: 31, valor: 5000 },
    ])
    const depois = aplicarReordenacoes(clientes, alteracoes)
    expect(rotas.rotaDeHoje(depois, data).map((item) => item.cliente.id)).toEqual(['A', 'C', 'B'])
    expect(rotas.rotaDoDia(depois, 31).map((item) => item.cliente.id)).toEqual(['B', 'D', 'A'])
    expect(rotas.rotaDeHoje(depois, seguinte).filter((item) => item.estado.diaAgendado === 31)
      .map((item) => item.cliente.id)).toEqual(['B', 'D', 'A'])
    expect(clientes).toEqual(antes)
  })
})

describe('arrasteNaRotaDaData', () => {
  const data = '2026-11-30'
  function itens(chaves = [1000, 2000, 3000, 4000]): ItemDaData<ClienteNaRota>[] {
    return rotas.rotaDaData(chaves.map((chave, i) => {
      const dia = i % 2 === 0 ? 30 : 31
      return cliente({ id: String(i + 1), numero: i + 1, diasDeVisita: [dia], ordemPorDia: { [String(dia)]: chave } })
    }), data)
  }

  it.each([
    [0, 2, '1', 30, 3500], [3, 0, '4', 31, 0], [0, 3, '1', 30, 5000], [2, 1, '3', 30, 1500],
  ])('gera uma alteração com o dia do item movido de %i para %i', (de, para, clienteId, dia, valor) => {
    const lista = itens()
    const antes = structuredClone(lista)
    expect(rotas.arrasteNaRotaDaData(lista, de, para, data, lista.map((item) => item.cliente)))
      .toEqual([{ clienteId, tipo: 'dia', dia, valor }])
    expect(lista).toEqual(antes)
  })

  it.each([
    [0, 9], [-1, 1], [0, 1.5], [9, 0], [1, -1], [1.5, 0],
    [NaN, 1], [1, NaN], [Infinity, 1], [1, Infinity],
  ])('não grava com índice inválido de %s para %s', (de, para) => {
    const lista = itens()
    expect(rotas.arrasteNaRotaDaData(lista, de, para, data, lista.map((item) => item.cliente))).toEqual([])
  })

  it('arrastar para o fim não passa do teto dos atrasados nem trava a rota de hoje', () => {
    const todos = [
      cliente({ id: 'A', numero: 1, ordemPorDia: { '5': 999_999_500 } }),
      cliente({ id: 'B', numero: 2, ordemPorDia: { '5': 999_999_800 } }),
    ]
    const alteracoes = rotas.arrasteNaRotaDaData(rotas.rotaDaData(todos, '2026-11-05'), 0, 1, '2026-11-05', todos)
    expect(alteracoes).toEqual([{ clienteId: 'A', tipo: 'dia', dia: 5, valor: 999_999_900 }])
    const depois = aplicarReordenacoes(todos, alteracoes)
    const deHoje = rotas.rotaDeHoje(depois, '2026-10-05')
    expect(deHoje.map((item) => item.cliente.id)).toEqual(['B', 'A'])
    expect(rotas.inicioDoBlocoDeAtrasados(deHoje)).toBe(-1)
    expect(rotas.arrasteNaRotaDeHoje(deHoje, 0, 1, '2026-10-05', depois)).toHaveLength(1)
  })

  it('não grava em lista vazia nem quando a posição não muda', () => {
    const lista = itens()
    expect(rotas.arrasteNaRotaDaData([], 0, 1, data, [])).toEqual([])
    expect(rotas.arrasteNaRotaDaData(lista, 1, 1, data, lista.map((item) => item.cliente))).toEqual([])
  })

  it('rebalanceia a lista inteira com o dia de cada item quando acaba a precisão', () => {
    const lista = itens([1, 1 + Number.EPSILON, 1000])
    const antes = structuredClone(lista)
    const alteracoes = rotas.arrasteNaRotaDaData(lista, 2, 1, data, lista.map((item) => item.cliente))
    expect(alteracoes).toEqual([
      { clienteId: '1', tipo: 'dia', dia: 30, valor: 1000 },
      { clienteId: '3', tipo: 'dia', dia: 30, valor: 2000 },
      { clienteId: '2', tipo: 'dia', dia: 31, valor: 3000 },
    ])
    const depois = aplicarReordenacoes(lista.map((item) => item.cliente), alteracoes)
    expect(rotas.rotaDaData(depois, data).map((item) => item.cliente.id)).toEqual(['1', '3', '2'])
    expect(lista).toEqual(antes)
  })

  it('rebalanceia também o dia 31 escondido em novembro e aceita movê-lo para o fim em dezembro', () => {
    const todos = [
      cliente({ id: 'A', numero: 1, diasDeVisita: [31], ordemPorDia: { '31': 1 } }),
      cliente({ id: 'B', numero: 2, diasDeVisita: [31], ordemPorDia: { '31': 1 + Number.EPSILON } }),
      cliente({ id: 'C', numero: 3, diasDeVisita: [31], ordemPorDia: { '31': 2 } }),
      cliente({ id: 'ambos', numero: 4, diasDeVisita: [30, 31], ordemPorDia: { '30': 3, '31': 1.5 } }),
    ]
    const antes = structuredClone(todos)
    const lista = rotas.rotaDaData(todos, data)
    expect(rotas.rotaDaData(todos, '2026-12-31').map((item) => item.cliente.id)).toEqual(['A', 'B', 'ambos', 'C'])
    const alteracoes = rotas.arrasteNaRotaDaData(lista, 3, 1, data, todos)
    expect(alteracoes).toEqual([
      { clienteId: 'A', tipo: 'dia', dia: 31, valor: 1000 },
      { clienteId: 'ambos', tipo: 'dia', dia: 30, valor: 2000 },
      { clienteId: 'B', tipo: 'dia', dia: 31, valor: 3000 },
      { clienteId: 'C', tipo: 'dia', dia: 31, valor: 4000 },
      { clienteId: 'ambos', tipo: 'dia', dia: 31, valor: 5000 },
    ])
    const depois = aplicarReordenacoes(todos, alteracoes)
    expect(rotas.rotaDaData(depois, data).map((item) => item.cliente.id)).toEqual(['A', 'ambos', 'B', 'C'])
    const dezembro = rotas.rotaDaData(depois, '2026-12-31')
    expect(dezembro.map((item) => item.cliente.id)).toEqual(['A', 'B', 'C', 'ambos'])
    expect(dezembro.map((item) => item.chave)).toEqual([1000, 3000, 4000, 5000])
    expect(todos).toEqual(antes)
    expect(lista).toEqual(rotas.rotaDaData(antes, data))
  })

  it.each([
    { dias: [29, 31], principal: 29, escondidos: [31] },
    { dias: [28, 29, 30, 31], principal: 28, escondidos: [29, 30, 31] },
  ])('rebalanceia todos os dias coincidentes em fevereiro, mesmo sem item próprio (%j)', ({ dias, principal, escondidos }) => {
    const data = '2027-02-28'
    const todos = [
      cliente({ id: 'ambos', numero: 1, diasDeVisita: dias, ordemPorDia: { [String(principal)]: 1, '31': 500 } }),
      cliente({ id: 'B', numero: 2, diasDeVisita: [31], ordemPorDia: { '31': 1 + Number.EPSILON } }),
      cliente({ id: 'C', numero: 3, diasDeVisita: [31], ordemPorDia: { '31': 1000 } }),
    ]
    const alteracoes = rotas.arrasteNaRotaDaData(rotas.rotaDaData(todos, data), 2, 1, data, todos)
    expect(alteracoes).toEqual([
      { clienteId: 'ambos', tipo: 'dia', dia: principal, valor: 1000 },
      { clienteId: 'C', tipo: 'dia', dia: 31, valor: 2000 },
      { clienteId: 'B', tipo: 'dia', dia: 31, valor: 3000 },
      ...escondidos.map((dia) => ({ clienteId: 'ambos', tipo: 'dia', dia, valor: 4000 })),
    ])
    const depois = aplicarReordenacoes(todos, alteracoes)
    expect(rotas.rotaDaData(depois, data).map((item) => item.cliente.id)).toEqual(['ambos', 'C', 'B'])
    for (const dia of dias) {
      expect(rotas.rotaDoDia(depois, dia).every((item) => item.chave >= 1000 && item.chave % rotas.PASSO === 0)).toBe(true)
    }
  })

  it.each([
    { data: '2026-10-30', toca31: false },
    { data: '2026-11-30', toca31: true },
  ])('só rebalanceia o dia 31 quando ele cai na data (%j)', ({ data, toca31 }) => {
    const todos = [
      cliente({ id: 'A', numero: 1, diasDeVisita: [30], ordemPorDia: { '30': 1 } }),
      cliente({ id: 'B', numero: 2, diasDeVisita: [30], ordemPorDia: { '30': 1 + Number.EPSILON } }),
      cliente({ id: 'ambos', numero: 3, diasDeVisita: [30, 31], ordemPorDia: { '30': 2, '31': 1.5 } }),
    ]
    const alteracoes = rotas.arrasteNaRotaDaData(rotas.rotaDaData(todos, data), 2, 1, data, todos)
    expect(alteracoes).toEqual([
      { clienteId: 'A', tipo: 'dia', dia: 30, valor: 1000 },
      { clienteId: 'ambos', tipo: 'dia', dia: 30, valor: 2000 },
      { clienteId: 'B', tipo: 'dia', dia: 30, valor: 3000 },
      ...(toca31 ? [{ clienteId: 'ambos', tipo: 'dia', dia: 31, valor: 4000 }] : []),
    ])
    expect(aplicarReordenacoes(todos, alteracoes)[2].ordemPorDia?.['31']).toBe(toca31 ? 4000 : 1.5)
  })

  it('com precisão grava só o dia movido e preserva a chave escondida', () => {
    const todos = [
      cliente({ id: 'A', numero: 1, diasDeVisita: [31], ordemPorDia: { '31': 1000 } }),
      cliente({ id: 'B', numero: 2, diasDeVisita: [31], ordemPorDia: { '31': 3000 } }),
      cliente({ id: 'ambos', numero: 3, diasDeVisita: [30, 31], ordemPorDia: { '30': 4000, '31': 2500 } }),
    ]
    const antes = structuredClone(todos)
    const alteracoes = rotas.arrasteNaRotaDaData(rotas.rotaDaData(todos, data), 2, 1, data, todos)
    expect(alteracoes).toEqual([{ clienteId: 'ambos', tipo: 'dia', dia: 30, valor: 2000 }])
    expect(aplicarReordenacoes(todos, alteracoes)[2].ordemPorDia?.['31']).toBe(2500)
    expect(todos).toEqual(antes)
  })

  it.each(['', '2026-11-31', '2026-13-30', '30/11/2026', '2026-1-01'])('não grava com data inválida (%s)', (invalida) => {
    const lista = itens()
    expect(rotas.arrasteNaRotaDaData(lista, 0, 2, invalida, lista.map((item) => item.cliente))).toEqual([])
  })
})

describe('marcarVisitado', () => {
  const hoje = '2026-10-07'

  it('registra a visita e guarda a anterior em um nível', () => {
    const c = cliente({ ultimoVisitado: '2026-09-05', visitadoAnterior: '2026-08-05' })
    const antes = structuredClone(c)
    expect(rotas.marcarVisitado(c, hoje)).toEqual({
      definir: { ultimaMarca: 'visitado', ultimaMarcaEm: hoje, ultimoVisitado: hoje, visitadoAnterior: '2026-09-05' },
      remover: [],
    })
    expect(c).toEqual(antes)
  })

  it('remove visitadoAnterior quando não havia visita anterior', () => {
    expect(rotas.marcarVisitado(cliente(), hoje)).toEqual({
      definir: { ultimaMarca: 'visitado', ultimaMarcaEm: hoje, ultimoVisitado: hoje }, remover: ['visitadoAnterior'],
    })
  })

  it('não altera visitadoAnterior ao marcar de novo no mesmo dia', () => {
    expect(rotas.marcarVisitado(cliente({ ultimoVisitado: hoje, visitadoAnterior: '2026-09-05' }), hoje)).toEqual({
      definir: { ultimaMarca: 'visitado', ultimaMarcaEm: hoje, ultimoVisitado: hoje }, remover: [],
    })
  })
})

describe('marcarAusente', () => {
  it('não altera a visita ao marcar Ausente depois de Visitado no mesmo dia (C1)', () => {
    const hoje = '2026-10-07'
    const visitado = aplicar(cliente(), rotas.marcarVisitado(cliente(), hoje))
    const antes = structuredClone(visitado)
    const alteracao = rotas.marcarAusente(visitado, hoje)
    expect(alteracao).toEqual({ definir: {}, remover: [] })
    const depois = aplicar(visitado, alteracao)
    expect(rotas.estadoNaRota(depois, hoje)).toEqual(rotas.estadoNaRota(visitado, hoje))
    expect(rotas.estadoNaRota(depois, hoje)).toMatchObject({ situacao: 'visitado', ausenteHoje: false })
    expect(visitado).toEqual(antes)
  })

  it('registra só a tentativa, sem modificar visitas anteriores nem o cliente', () => {
    const c = cliente({ ultimoVisitado: '2026-09-05', visitadoAnterior: '2026-08-05' })
    const antes = structuredClone(c)
    expect(rotas.marcarAusente(c, '2026-10-07')).toEqual({
      definir: { ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-07' }, remover: [],
    })
    expect(c).toEqual(antes)
  })
})

describe('desmarcar', () => {
  const hoje = '2026-10-07'

  it('restaura a visita anterior e remove as marcas de hoje', () => {
    const c = cliente({ ultimoVisitado: hoje, visitadoAnterior: '2026-09-05', ultimaMarca: 'visitado', ultimaMarcaEm: hoje })
    const antes = structuredClone(c)
    expect(rotas.desmarcar(c, hoje)).toEqual({
      definir: { ultimoVisitado: '2026-09-05' }, remover: ['visitadoAnterior', 'ultimaMarca', 'ultimaMarcaEm'],
    })
    expect(c).toEqual(antes)
  })

  it('remove ultimoVisitado se não havia visita anterior', () => {
    const c = cliente({ ultimoVisitado: hoje, ultimaMarca: 'visitado', ultimaMarcaEm: hoje })
    const alteracao = rotas.desmarcar(c, hoje)
    expect(alteracao.definir).toEqual({})
    expect(alteracao.remover).toEqual(expect.arrayContaining(['ultimoVisitado', 'visitadoAnterior', 'ultimaMarca', 'ultimaMarcaEm']))
    expect(alteracao.remover).toHaveLength(4)
    expect(aplicar(c, alteracao)).toEqual(cliente())
  })

  it('ausente hoje remove apenas a tentativa e preserva a visita anterior', () => {
    const c = cliente({ ultimoVisitado: '2026-09-05', visitadoAnterior: '2026-08-05', ultimaMarca: 'ausente', ultimaMarcaEm: hoje })
    expect(rotas.desmarcar(c, hoje)).toEqual({ definir: {}, remover: ['ultimaMarca', 'ultimaMarcaEm'] })
  })

  it.each([
    {}, { ultimoVisitado: '2026-10-06', ultimaMarca: 'visitado', ultimaMarcaEm: '2026-10-06' },
    { ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-06' },
  ] satisfies Partial<ClienteNaRota>[])('não altera marca de outro dia (%j)', (campos) => {
    expect(rotas.desmarcar(cliente(campos), hoje)).toEqual({ definir: {}, remover: [] })
  })

  it.each([
    {}, { ultimoVisitado: '2026-09-05', visitadoAnterior: '2026-08-05' },
  ])('marcar e desmarcar visitado devolve o estado da rota anterior (%j)', (campos) => {
      const c = cliente(campos)
      const marcado = aplicar(c, rotas.marcarVisitado(c, hoje))
      expect(rotas.estadoNaRota(marcado, hoje).situacao).toBe('visitado')
      const desmarcado = aplicar(marcado, rotas.desmarcar(marcado, hoje))
      expect(rotas.estadoNaRota(desmarcado, hoje)).toEqual(rotas.estadoNaRota(c, hoje))
    })

  it('marcar e desmarcar ausente devolve o estado da rota anterior', () => {
    const c = cliente()
    const marcado = aplicar(c, rotas.marcarAusente(c, hoje))
    expect(rotas.estadoNaRota(marcado, hoje).ausenteHoje).toBe(true)
    const desmarcado = aplicar(marcado, rotas.desmarcar(marcado, hoje))
    expect(rotas.estadoNaRota(desmarcado, hoje)).toEqual(rotas.estadoNaRota(c, hoje))
  })

  it('visitar duas vezes no mesmo dia preserva a visita anterior para desfazer', () => {
    const c = cliente({ ultimoVisitado: '2026-09-05' })
    const primeira = aplicar(c, rotas.marcarVisitado(c, hoje))
    const segunda = aplicar(primeira, rotas.marcarVisitado(primeira, hoje))
    expect(segunda.visitadoAnterior).toBe('2026-09-05')
    const desmarcado = aplicar(segunda, rotas.desmarcar(segunda, hoje))
    expect(desmarcado.ultimoVisitado).toBe(c.ultimoVisitado)
    expect(rotas.estadoNaRota(desmarcado, hoje)).toEqual(rotas.estadoNaRota(c, hoje))
  })
})

describe('visita no futuro é ignorada (C3)', () => {
  const hoje = '2026-10-13'
  const c = cliente({
    diasDeVisita: [13], ultimoVisitado: '2026-10-20', visitadoAnterior: '2026-09-13',
    ultimaMarca: 'visitado', ultimaMarcaEm: '2026-10-20',
  })

  it('mantém o cliente pendente e presente na rota de hoje', () => {
    expect(rotas.estadoNaRota(c, hoje)).toEqual({
      situacao: 'pendente', atrasado: false, agendadoPara: hoje, diaAgendado: 13, ausenteHoje: false,
    })
    expect(rotas.rotaDeHoje([c], hoje).map((item) => item.cliente.id)).toEqual([c.id])
  })

  it('marcar de novo substitui a visita futura e remove visitadoAnterior', () => {
    const antes = structuredClone(c)
    const alteracao = rotas.marcarVisitado(c, hoje)
    expect(alteracao).toEqual({
      definir: { ultimaMarca: 'visitado', ultimaMarcaEm: hoje, ultimoVisitado: hoje }, remover: ['visitadoAnterior'],
    })
    const marcado = aplicar(c, alteracao)
    expect(marcado.ultimoVisitado).toBe(hoje)
    expect(marcado.visitadoAnterior).toBeUndefined()
    expect(rotas.estadoNaRota(marcado, hoje).situacao).toBe('visitado')
    expect(c).toEqual(antes)
  })

  it('desmarcar a visita futura não altera o cliente', () => {
    const alteracao = rotas.desmarcar(c, hoje)
    expect(alteracao).toEqual({ definir: {}, remover: [] })
    expect(aplicar(c, alteracao)).toEqual(c)
  })
})

describe('montarDiasDeVisita', () => {
  it('ordena os dias sem modificar a entrada', () => {
    const dias = Object.freeze([31, 5, 1, 20])
    expect(rotas.montarDiasDeVisita(dias)).toEqual([1, 5, 20, 31])
    expect(dias).toEqual([31, 5, 1, 20])
  })

  it('aceita lista vazia', () => {
    expect(rotas.montarDiasDeVisita([])).toEqual([])
  })

  it.each([
    { dias: [0] }, { dias: [32] }, { dias: [-1] }, { dias: [1.5] },
    { dias: [NaN] }, { dias: [Infinity] }, { dias: [5, 5] },
  ])('recusa dias inválidos ou repetidos (%j)', ({ dias }) => {
    expect(() => rotas.montarDiasDeVisita(dias)).toThrow(TypeError)
  })
})

describe('textoDosDias', () => {
  it.each([
    { dias: [], texto: 'Sem dias de visita' },
    { dias: [5], texto: 'Dia 5' },
    { dias: [5, 20], texto: 'Dias 5 e 20' },
    { dias: [1, 10, 20], texto: 'Dias 1, 10 e 20' },
  ])('apresenta os dias em português (%j)', ({ dias, texto }) => {
    expect(rotas.textoDosDias(dias)).toBe(texto)
  })
})

describe('bordas do arraste e do calendário', () => {
  it('chaveEntre não devolve chave igual à vizinha quando a média arredonda para ela', () => {
    // Números vizinhos de ponto flutuante: a média exata arredonda para o de cima.
    expect(rotas.chaveEntre(1000.0000000000001, 1000.0000000000002)).toBeNull()
  })

  it('cliente do dia solto no fim, rente ao teto, nunca recebe chave igual a BASE_ATRASADO', () => {
    const data = '2026-10-05'
    const todos = [
      cliente({ id: 'A', numero: 1, ordemPorDia: { '5': 1000 } }),
      cliente({ id: 'B', numero: 2, ordemPorDia: { '5': rotas.BASE_ATRASADO - rotas.PASSO } }),
    ]

    expect(rotas.arrasteNaRotaDaData(rotas.rotaDaData(todos, data), 0, 1, data, todos)).toEqual([
      { clienteId: 'A', tipo: 'dia', dia: 5, valor: rotas.BASE_ATRASADO - 500 },
    ])
  })

  it('índice igual ao tamanho da lista é inválido nos dois arrastes', () => {
    const data = '2026-10-05'
    const todos = [cliente({ id: 'A', numero: 1 }), cliente({ id: 'B', numero: 2 })]

    expect(rotas.arrasteNaRotaDaData(rotas.rotaDaData(todos, data), 0, 2, data, todos)).toEqual([])
    expect(rotas.arrasteNaRotaDeHoje(rotas.rotaDeHoje(todos, data), 0, 2, data, todos)).toEqual([])
  })

  it('rebalancear em 30/11 dá chaves crescentes a todos os escondidos no dia 31, na ordem deles', () => {
    const data = '2026-11-30'
    const todos = [
      cliente({ id: 'A', numero: 1, diasDeVisita: [30], ordemPorDia: { '30': 1 } }),
      cliente({ id: 'B', numero: 2, diasDeVisita: [30], ordemPorDia: { '30': 1 + Number.EPSILON } }),
      cliente({ id: 'X', numero: 3, diasDeVisita: [30, 31], ordemPorDia: { '30': 1000, '31': 10 } }),
      cliente({ id: 'Y', numero: 4, diasDeVisita: [30, 31], ordemPorDia: { '30': 2000, '31': 20 } }),
    ]

    // Y vai para entre A e B, que não têm espaço entre si: a lista inteira é reescrita.
    expect(rotas.arrasteNaRotaDaData(rotas.rotaDaData(todos, data), 3, 1, data, todos)).toEqual([
      { clienteId: 'A', tipo: 'dia', dia: 30, valor: 1000 },
      { clienteId: 'Y', tipo: 'dia', dia: 30, valor: 2000 },
      { clienteId: 'B', tipo: 'dia', dia: 30, valor: 3000 },
      { clienteId: 'X', tipo: 'dia', dia: 30, valor: 4000 },
      { clienteId: 'X', tipo: 'dia', dia: 31, valor: 5000 },
      { clienteId: 'Y', tipo: 'dia', dia: 31, valor: 6000 },
    ])
  })

  it('o ano da data da visita sai com quatro dígitos', () => {
    expect(rotas.dataDaVisita(999, 1, 5)).toBe('0999-01-05')
  })

  it('dias de visita inválidos explicam o que está errado', () => {
    expect(() => rotas.montarDiasDeVisita([5, 5])).toThrow('Dias de visita devem ser inteiros de 1 a 31, sem repetição')
  })
})

describe('próxima cobrança na rota (E7)', () => {
  const hoje = '2026-10-12'
  const ontem = '2026-10-11'
  const amanha = '2026-10-13'
  const doDia = (numero: number, campos: Partial<ClienteNaRota> = {}) =>
    cliente({ id: String(numero), numero, diasDeVisita: [12], ...campos })
  const deCobranca = (numero: number, campos: Partial<ClienteNaRota> = {}) =>
    cliente({ id: `cobranca-${numero}`, numero, diasDeVisita: undefined, proximaCobranca: hoje, ...campos })
  const pendenteSemDia = { situacao: 'pendente', atrasado: false, agendadoPara: hoje, diaAgendado: null, ausenteHoje: false }

  it('agendaRecente: a cobrança até hoje é candidata sem dia, a futura não, e a antiga fica até a visita', () => {
    expect(rotas.agendaRecente(deCobranca(1), hoje)).toEqual({ data: hoje, dia: null })
    expect(rotas.agendaRecente(deCobranca(1, { diasDeVisita: [5] }), hoje)).toEqual({ data: hoje, dia: null })
    expect(rotas.agendaRecente(deCobranca(1, { diasDeVisita: [12], proximaCobranca: '2026-10-05' }), hoje))
      .toEqual({ data: hoje, dia: 12 })
    expect(rotas.agendaRecente(deCobranca(1, { proximaCobranca: amanha }), hoje)).toBeNull()
    expect(rotas.agendaRecente(deCobranca(1, { proximaCobranca: '2026-07-01' }), hoje))
      .toEqual({ data: '2026-07-01', dia: null })
  })

  it.each([{ diasDeVisita: undefined }, { diasDeVisita: [] }])('só com a cobrança de hoje, entra pendente, sem atraso e sem dia (%j)', ({ diasDeVisita }) => {
    expect(rotas.rotaDeHoje([deCobranca(1, { diasDeVisita })], hoje).map((item) => item.estado)).toEqual([pendenteSemDia])
  })

  it('cobrança de ontem sem Visitado fica atrasada, no bloco de atrasados', () => {
    const itens = rotas.rotaDeHoje([deCobranca(2, { proximaCobranca: ontem }), doDia(1)], hoje)
    expect(itens.map((item) => item.cliente.id)).toEqual(['1', 'cobranca-2'])
    expect(itens[1].estado).toEqual({
      situacao: 'pendente', atrasado: true, agendadoPara: ontem, diaAgendado: null, ausenteHoje: false,
    })
    expect(itens[1].chave).toBe(1_978_000_002)
    expect(rotas.inicioDoBlocoDeAtrasados(itens)).toBe(1)
  })

  it('cobrança de ontem com Visitado ontem fica fora', () => {
    expect(rotas.rotaDeHoje([deCobranca(1, { proximaCobranca: ontem, ultimoVisitado: ontem })], hoje)).toEqual([])
  })

  it('cobrança de amanhã fica fora hoje', () => {
    expect(rotas.rotaDeHoje([deCobranca(1, { proximaCobranca: amanha })], hoje)).toEqual([])
  })

  it('dia de visita 5 e cobrança no mesmo dia 5: aparece uma vez, com o dia 5', () => {
    const c = cliente({ diasDeVisita: [5], proximaCobranca: '2026-10-05' })
    expect(rotas.rotaDeHoje([c], '2026-10-05').map((item) => item.estado)).toEqual([{
      situacao: 'pendente', atrasado: false, agendadoPara: '2026-10-05', diaAgendado: 5, ausenteHoje: false,
    }])
    expect(rotas.estadoNaRota(c, hoje)).toEqual({
      situacao: 'pendente', atrasado: true, agendadoPara: '2026-10-05', diaAgendado: 5, ausenteHoje: false,
    })
  })

  it('dia 5 já visitado e cobrança no dia 12: no dia 12 fica pendente sem dia', () => {
    expect(rotas.estadoNaRota(cliente({ diasDeVisita: [5], ultimoVisitado: '2026-10-05', proximaCobranca: hoje }), hoje))
      .toEqual(pendenteSemDia)
  })

  it('rotaDesde posterior à cobrança não a esconde', () => {
    expect(rotas.estadoNaRota(cliente({ diasDeVisita: [5], rotaDesde: '2026-10-20', proximaCobranca: hoje }), hoje))
      .toEqual(pendenteSemDia)
  })

  it('arquivado com cobrança hoje fica fora', () => {
    expect(rotas.rotaDeHoje([deCobranca(1, { arquivado: true })], hoje)).toEqual([])
  })

  it('a chave do cliente de cobrança vem da ordem de hoje; sem ela válida, do número', () => {
    const chave = (campos: Partial<ClienteNaRota>) => rotas.rotaDeHoje([deCobranca(7, campos)], hoje)[0].chave
    expect(chave({ ordemDoDia: { data: hoje, valor: 1500 } })).toBe(1500)
    expect(chave({})).toBe(rotas.BASE_SEM_ORDEM + 7)
    expect(chave({ ordemDoDia: { data: ontem, valor: 1500 } })).toBe(rotas.BASE_SEM_ORDEM + 7)
    expect(chave({ ordemDoDia: { data: hoje, valor: Number.NaN } })).toBe(rotas.BASE_SEM_ORDEM + 7)
  })

  it('ordem de hoje gravada quando ainda era atrasado não põe o cliente de cobrança no bloco de atrasados', () => {
    const itens = rotas.rotaDeHoje([
      deCobranca(7, { ordemDoDia: { data: hoje, valor: rotas.BASE_ATRASADO + 5 } }),
      doDia(1, { diasDeVisita: [11] }),
    ], hoje)
    expect(itens.map((item) => [item.cliente.id, item.estado.atrasado])).toEqual([['cobranca-7', false], ['1', true]])
    expect(itens[0].chave).toBe(rotas.BASE_SEM_ORDEM + 7)
    expect(rotas.inicioDoBlocoDeAtrasados(itens)).toBe(1)
  })

  it('arrastar o cliente de cobrança grava a ordem de hoje, abaixo do bloco de atrasados', () => {
    const todos = [
      doDia(1, { ordemPorDia: { '12': 1000 } }),
      doDia(2, { ordemPorDia: { '12': 999_999_500 } }),
      deCobranca(3),
      doDia(4, { diasDeVisita: [11] }),
    ]
    const lista = rotas.rotaDeHoje(todos, hoje)
    expect(lista.map((item) => item.cliente.id)).toEqual(['1', 'cobranca-3', '2', '4'])

    // Solto sobre o atrasado: encaixa antes do bloco, com a chave abaixo de BASE_ATRASADO.
    const alteracoes = rotas.arrasteNaRotaDeHoje(lista, 1, 3, hoje, todos)
    expect(alteracoes).toEqual([{ clienteId: 'cobranca-3', tipo: 'hoje', data: hoje, valor: 999_999_750 }])
    const depois = rotas.rotaDeHoje(aplicarReordenacoes(todos, alteracoes), hoje)
    expect(depois.map((item) => item.cliente.id)).toEqual(['1', '2', 'cobranca-3', '4'])
    expect(rotas.inicioDoBlocoDeAtrasados(depois)).toBe(3)
  })

  it('no rebalanceamento o cliente de cobrança também grava a ordem de hoje, e nenhum dia sai nulo', () => {
    const todos = [
      doDia(1, { ordemPorDia: { '12': 1 } }),
      doDia(2, { ordemPorDia: { '12': 1 + Number.EPSILON } }),
      doDia(3, { ordemPorDia: { '12': 1000 } }),
      deCobranca(4),
      doDia(5, { rotaDesde: amanha, ordemPorDia: { '12': 500 } }),
    ]
    const alteracoes = rotas.arrasteNaRotaDeHoje(rotas.rotaDeHoje(todos, hoje), 2, 1, hoje, todos)
    expect(alteracoes).toEqual([
      { clienteId: '1', tipo: 'dia', dia: 12, valor: 1000 },
      { clienteId: '3', tipo: 'dia', dia: 12, valor: 2000 },
      { clienteId: '2', tipo: 'dia', dia: 12, valor: 3000 },
      { clienteId: 'cobranca-4', tipo: 'hoje', data: hoje, valor: 4000 },
      { clienteId: '5', tipo: 'dia', dia: 12, valor: 5000 },
    ])
    expect(rotas.rotaDeHoje(aplicarReordenacoes(todos, alteracoes), hoje).map((item) => item.cliente.id))
      .toEqual(['1', '3', '2', 'cobranca-4'])
  })

  it('cobrancasDaData traz os não arquivados com cobrança na data e sem dia de visita nela, por número', () => {
    const data = '2026-11-30'
    const clientes = [
      deCobranca(5, { proximaCobranca: data }),
      deCobranca(2, { proximaCobranca: data }),
      deCobranca(3, { proximaCobranca: data, arquivado: true }),
      deCobranca(4, { proximaCobranca: data, diasDeVisita: [31] }),
      deCobranca(6, { proximaCobranca: data, diasDeVisita: [5] }),
      deCobranca(1, { proximaCobranca: '2026-11-29' }),
      cliente({ id: 'sem-cobranca', numero: 0, diasDeVisita: [30] }),
    ]
    const antes = structuredClone(clientes)
    expect(rotas.cobrancasDaData(clientes, data).map((c) => c.id)).toEqual(['cobranca-2', 'cobranca-5', 'cobranca-6'])
    expect(clientes).toEqual(antes)
  })

  it('contagemPorData conta a cobrança na data dela, uma vez só com dia de visita na mesma data', () => {
    expect(rotas.contagemPorData([
      cliente({ id: 'A', diasDeVisita: [5], proximaCobranca: '2026-11-05' }),
      deCobranca(2, { proximaCobranca: '2026-11-12' }),
      deCobranca(3, { proximaCobranca: '2026-12-12' }),
      deCobranca(4, { proximaCobranca: '2026-11-12', arquivado: true }),
      cliente({ id: 'B', diasDeVisita: [31], proximaCobranca: '2026-11-30' }),
    ], 2026, 11)).toEqual(new Map([['2026-11-05', 1], ['2026-11-12', 1], ['2026-11-30', 1]]))
  })
})

function fixo(id: string, numero: number, ordemNaRota?: number, campos: Partial<ClienteNaRota> = {}): ClienteNaRota {
  return cliente({ id, numero, ...(ordemNaRota === undefined ? {} : { ordemNaRota }), ...campos })
}

describe('compararPorOrdemNaRota', () => {
  const ids = (clientes: readonly ClienteNaRota[]) => [...clientes].sort(rotas.compararPorOrdemNaRota).map((c) => c.id)

  it('põe quem não tem número antes de quem tem, mesmo com numero maior', () => {
    expect(rotas.compararPorOrdemNaRota(fixo('sem', 9), fixo('com', 1, 1))).toBeLessThan(0)
    expect(rotas.compararPorOrdemNaRota(fixo('com', 1, 1), fixo('sem', 9))).toBeGreaterThan(0)
  })

  it('entre os sem número, ordena pelo numero do cliente', () => {
    expect(rotas.compararPorOrdemNaRota(fixo('a', 2), fixo('b', 9))).toBeLessThan(0)
    expect(rotas.compararPorOrdemNaRota(fixo('b', 9), fixo('a', 2))).toBeGreaterThan(0)
  })

  it('entre os numerados, a ordem na rota vale mais que o numero', () => {
    expect(rotas.compararPorOrdemNaRota(fixo('a', 9, 3), fixo('b', 1, 7))).toBeLessThan(0)
    expect(rotas.compararPorOrdemNaRota(fixo('b', 1, 7), fixo('a', 9, 3))).toBeGreaterThan(0)
  })

  it('no empate da ordem na rota, desempata pelo numero', () => {
    expect(rotas.compararPorOrdemNaRota(fixo('a', 2, 5), fixo('b', 8, 5))).toBeLessThan(0)
    expect(rotas.compararPorOrdemNaRota(fixo('b', 8, 5), fixo('a', 2, 5))).toBeGreaterThan(0)
  })

  it('devolve 0 para o mesmo cliente, com ou sem número', () => {
    expect(rotas.compararPorOrdemNaRota(fixo('a', 2, 5), fixo('a', 2, 5))).toBe(0)
    expect(rotas.compararPorOrdemNaRota(fixo('a', 2), fixo('a', 2))).toBe(0)
  })

  it('dá a mesma ordem com a entrada em qualquer ordem', () => {
    const clientes = [
      fixo('com-7', 1, 7), fixo('sem-9', 9), fixo('com-3-n8', 8, 3),
      fixo('sem-2', 2), fixo('com-3-n4', 4, 3), fixo('com-1', 99, 1),
    ]
    const esperado = ['sem-2', 'sem-9', 'com-1', 'com-3-n4', 'com-3-n8', 'com-7']
    expect(ids(clientes)).toEqual(esperado)
    expect(ids([...clientes].reverse())).toEqual(esperado)
  })
})

describe('rotaDeHojeFixa', () => {
  const hoje = '2026-10-05'
  const clientes = [
    fixo('dia-sem-7', 7),
    fixo('dia-sem-2', 2, undefined, { ordemPorDia: { '5': 1 } }),
    fixo('dia-com-40', 1, 40),
    fixo('dia-com-12', 9, 12),
    fixo('cobranca-hoje', 5, 20, { diasDeVisita: undefined, proximaCobranca: hoje }),
    fixo('visitado-hoje', 3, undefined, { ultimoVisitado: hoje }),
    fixo('atrasado-com-1', 4, 1, { diasDeVisita: [3], ordemDoDia: { data: hoje, valor: 500 } }),
    fixo('atrasado-sem-8', 8, undefined, { diasDeVisita: [2] }),
    fixo('atrasado-sem-6', 6, undefined, { diasDeVisita: [4] }),
    fixo('atrasado-com-30', 10, 30, { diasDeVisita: [1] }),
    fixo('arquivado', 11, 2, { arquivado: true }),
    fixo('ja-visitado', 12, undefined, { diasDeVisita: [3], ultimoVisitado: '2026-10-04' }),
    fixo('sem-dias', 13, 3, { diasDeVisita: [] }),
  ]
  const esperado = [
    'dia-sem-2', 'visitado-hoje', 'dia-sem-7', 'dia-com-12', 'cobranca-hoje', 'dia-com-40',
    'atrasado-sem-6', 'atrasado-sem-8', 'atrasado-com-1', 'atrasado-com-30',
  ]

  it('separa os do dia e os atrasados, cada bloco sem número primeiro e depois pela ordem na rota', () => {
    const antes = structuredClone(clientes)
    const { itens, inicioDosAtrasados } = rotas.rotaDeHojeFixa(clientes, hoje)
    expect(itens.map((item) => item.cliente.id)).toEqual(esperado)
    expect(inicioDosAtrasados).toBe(6)
    expect(clientes).toEqual(antes)
  })

  it('dá a mesma ordem com a entrada invertida', () => {
    const { itens, inicioDosAtrasados } = rotas.rotaDeHojeFixa([...clientes].reverse(), hoje)
    expect(itens.map((item) => item.cliente.id)).toEqual(esperado)
    expect(inicioDosAtrasados).toBe(6)
  })

  it('traz os mesmos clientes e o mesmo estado de rotaDeHoje, com o cliente original', () => {
    const { itens } = rotas.rotaDeHojeFixa(clientes, hoje)
    expect(itens.map((item) => item.cliente.id).sort())
      .toEqual(rotas.rotaDeHoje(clientes, hoje).map((item) => item.cliente.id).sort())
    for (const item of itens) {
      expect(item).toEqual({ cliente: item.cliente, estado: rotas.estadoNaRota(item.cliente, hoje) })
      expect(clientes).toContain(item.cliente)
    }
  })

  it('sem atrasado o início é -1, só com atrasados é 0, e sem ninguém a lista é vazia', () => {
    const doDia = clientes.filter((c) => c.id.startsWith('dia-'))
    const atrasados = clientes.filter((c) => c.id.startsWith('atrasado-'))
    expect(rotas.rotaDeHojeFixa(doDia, hoje).inicioDosAtrasados).toBe(-1)
    expect(rotas.rotaDeHojeFixa(atrasados, hoje).inicioDosAtrasados).toBe(0)
    expect(rotas.rotaDeHojeFixa([], hoje)).toEqual({ itens: [], inicioDosAtrasados: -1 })
  })
})

describe('rotaDaDataFixa', () => {
  const data = '2026-11-30'
  const clientes = [
    fixo('dia-31-com-5', 1, 5, { diasDeVisita: [31] }),
    fixo('ambos-sem-4', 4, undefined, { diasDeVisita: [31, 30], ordemPorDia: { '30': 1 } }),
    fixo('dia-30-sem-2', 2, undefined, { diasDeVisita: [30] }),
    fixo('dia-30-com-3', 9, 3, { diasDeVisita: [30] }),
    fixo('arquivado', 3, 1, { diasDeVisita: [30], arquivado: true }),
    fixo('outro-dia', 5, 2, { diasDeVisita: [5] }),
    fixo('cobranca', 6, 4, { diasDeVisita: undefined, proximaCobranca: data }),
  ]

  it('traz os da data, sem número primeiro e depois pela ordem na rota, com o dia de cada um', () => {
    const antes = structuredClone(clientes)
    const porId = (id: string) => clientes.find((c) => c.id === id)!
    const esperado = [
      { cliente: porId('dia-30-sem-2'), dia: 30 },
      { cliente: porId('ambos-sem-4'), dia: 30 },
      { cliente: porId('dia-30-com-3'), dia: 30 },
      { cliente: porId('dia-31-com-5'), dia: 31 },
    ]
    const itens = rotas.rotaDaDataFixa(clientes, data)
    expect(itens).toEqual(esperado)
    expect(itens[0].cliente).toBe(porId('dia-30-sem-2'))
    expect(rotas.rotaDaDataFixa([...clientes].reverse(), data)).toEqual(esperado)
    expect(clientes).toEqual(antes)
  })

  it('traz os mesmos clientes e dias de rotaDaData', () => {
    const resumo = (itens: readonly { cliente: ClienteNaRota; dia: number }[]) =>
      itens.map((item) => `${item.cliente.id}@${item.dia}`).sort()
    expect(resumo(rotas.rotaDaDataFixa(clientes, data))).toEqual(resumo(rotas.rotaDaData(clientes, data)))
  })
})

describe('cobrancasDaDataFixa', () => {
  const data = '2026-11-30'
  const deCobranca = (id: string, numero: number, ordemNaRota?: number, campos: Partial<ClienteNaRota> = {}) =>
    fixo(id, numero, ordemNaRota, { diasDeVisita: undefined, proximaCobranca: data, ...campos })
  const clientes = [
    deCobranca('c-5-sem', 5),
    deCobranca('c-2-com-9', 2, 9),
    deCobranca('c-8-com-1', 8, 1),
    deCobranca('c-3-sem', 3, undefined, { diasDeVisita: [5] }),
    deCobranca('c-1-arquivado', 1, 2, { arquivado: true }),
    deCobranca('c-4-dia', 4, 3, { diasDeVisita: [31] }),
    deCobranca('c-6-outra-data', 6, 4, { proximaCobranca: '2026-11-29' }),
  ]
  const esperado = ['c-3-sem', 'c-5-sem', 'c-8-com-1', 'c-2-com-9']

  it('traz as mesmas cobranças de cobrancasDaData, sem número primeiro e depois pela ordem na rota', () => {
    const antes = structuredClone(clientes)
    const lista = rotas.cobrancasDaDataFixa(clientes, data)
    expect(lista.map((c) => c.id)).toEqual(esperado)
    expect(lista[0]).toBe(clientes[3])
    expect(lista.map((c) => c.id).sort()).toEqual(rotas.cobrancasDaData(clientes, data).map((c) => c.id).sort())
    expect(rotas.cobrancasDaDataFixa([...clientes].reverse(), data).map((c) => c.id)).toEqual(esperado)
    expect(clientes).toEqual(antes)
  })
})

describe('erroDaOrdemNaRota', () => {
  const todos = [
    { ...fixo('maria', 1, 7), nome: 'Maria' },
    { ...fixo('arquivado', 2, 8, { arquivado: true }), nome: 'Arquivado' },
    { ...fixo('eu', 3, 9), nome: 'Eu' },
    { ...fixo('sem-numero', 4), nome: 'Sem número' },
  ]

  it.each(['', '   '])('vazio é "sem número", sem erro (%j)', (texto) => {
    expect(rotas.erroDaOrdemNaRota(texto, 'eu', todos)).toBeNull()
  })

  it.each(['abc', '2.5', '2,5', '1e3', '0x10', '12a', '7 7', '-'])('recusa %j: só número inteiro', (texto) => {
    expect(rotas.erroDaOrdemNaRota(texto, 'eu', todos)).toBe('Só número inteiro')
  })

  it.each(['0', '-0', '-1', '10000', '99999999999999999999'])('recusa %j: fora de 1 a 9999', (texto) => {
    expect(rotas.erroDaOrdemNaRota(texto, 'eu', todos)).toBe('Entre 1 e 9999')
  })

  it.each(['1', '9999', ' 12 ', '0012'])('aceita %j livre', (texto) => {
    expect(rotas.erroDaOrdemNaRota(texto, 'eu', todos)).toBeNull()
  })

  it('recusa o número de outro cliente não arquivado, com o nome dele', () => {
    expect(rotas.erroDaOrdemNaRota('7', 'eu', todos)).toBe('O número 7 já é de Maria')
    expect(rotas.erroDaOrdemNaRota(' 007 ', 'eu', todos)).toBe('O número 7 já é de Maria')
    expect(rotas.erroDaOrdemNaRota('9', 'maria', todos)).toBe('O número 9 já é de Eu')
    expect(rotas.erroDaOrdemNaRota('7', 'cliente-novo', todos)).toBe('O número 7 já é de Maria')
  })

  it('aceita o número de um arquivado e o número que o próprio cliente já tem', () => {
    expect(rotas.erroDaOrdemNaRota('8', 'eu', todos)).toBeNull()
    expect(rotas.erroDaOrdemNaRota('9', 'eu', todos)).toBeNull()
  })
})

describe('sugestaoDeOrdemNaRota', () => {
  it('sem nenhum número, sugere 1', () => {
    expect(rotas.sugestaoDeOrdemNaRota([])).toBe(1)
    expect(rotas.sugestaoDeOrdemNaRota([fixo('a', 1), fixo('b', 2)])).toBe(1)
  })

  it('sugere o maior entre os não arquivados mais 1, em qualquer ordem', () => {
    const todos = [fixo('a', 1, 3), fixo('b', 2, 12), fixo('c', 3, 7), fixo('d', 4)]
    expect(rotas.sugestaoDeOrdemNaRota(todos)).toBe(13)
    expect(rotas.sugestaoDeOrdemNaRota([...todos].reverse())).toBe(13)
  })

  it('ignora os arquivados', () => {
    expect(rotas.sugestaoDeOrdemNaRota([fixo('a', 1, 12), fixo('z', 2, 50, { arquivado: true })])).toBe(13)
    expect(rotas.sugestaoDeOrdemNaRota([fixo('z', 2, 50, { arquivado: true })])).toBe(1)
  })

  it('9998 sugere 9999; 9999 não tem sugestão', () => {
    expect(rotas.sugestaoDeOrdemNaRota([fixo('a', 1, 9998)])).toBe(9999)
    expect(rotas.sugestaoDeOrdemNaRota([fixo('a', 1, 9999)])).toBeNull()
  })
})

describe('numerosRepetidos', () => {
  it('junta quem divide o número com outro; sem número não conta como repetido', () => {
    expect(rotas.numerosRepetidos([fixo('a', 1, 5), fixo('b', 2, 5), fixo('c', 3, 6), fixo('d', 4), fixo('e', 5)]))
      .toEqual(new Set(['a', 'b']))
  })

  it('arquivado não conta', () => {
    expect(rotas.numerosRepetidos([fixo('a', 1, 5), fixo('z', 2, 5, { arquivado: true })])).toEqual(new Set())
    expect(rotas.numerosRepetidos([fixo('a', 1, 5), fixo('z', 2, 5, { arquivado: true }), fixo('b', 3, 5)]))
      .toEqual(new Set(['a', 'b']))
  })

  it('pega três no mesmo número e dois pares ao mesmo tempo', () => {
    expect(rotas.numerosRepetidos([
      fixo('a', 1, 5), fixo('d', 4, 6), fixo('b', 2, 5), fixo('f', 6, 7), fixo('c', 3, 5), fixo('e', 5, 6),
    ])).toEqual(new Set(['a', 'b', 'c', 'd', 'e']))
  })

  it('lista vazia não tem repetido', () => {
    expect(rotas.numerosRepetidos([])).toEqual(new Set())
  })
})

describe('numerosDoArraste', () => {
  const arrastar = (bloco: readonly ClienteNaRota[], de: number, para: number, todos: readonly ClienteNaRota[] = bloco) =>
    rotas.numerosDoArraste(bloco, de, para, todos)
  const aplicarNumeros = (clientes: readonly ClienteNaRota[], numeros: readonly { clienteId: string; ordemNaRota: number }[]) =>
    clientes.map((c) => {
      const novo = numeros.find((n) => n.clienteId === c.id)
      return novo ? { ...c, ordemNaRota: novo.ordemNaRota } : c
    })
  const ordem = (clientes: readonly ClienteNaRota[]) => [...clientes].sort(rotas.compararPorOrdemNaRota).map((c) => c.id)

  describe('com inteiro livre entre os vizinhos', () => {
    const bloco = [fixo('A', 1, 10), fixo('B', 2, 20), fixo('C', 3, 30)]

    it('usa o menor livre entre o de cima e o de baixo', () => {
      const numeros = arrastar(bloco, 2, 1)
      expect(numeros).toEqual([{ clienteId: 'C', ordemNaRota: 11 }])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['A', 'C', 'B'])
    })

    it('confere o livre em todos os clientes, não só no bloco', () => {
      expect(arrastar(bloco, 2, 1, [...bloco, fixo('X', 4, 11), fixo('Y', 5, 12)]))
        .toEqual([{ clienteId: 'C', ordemNaRota: 13 }])
    })

    it('arquivado não ocupa número', () => {
      expect(arrastar(bloco, 2, 1, [...bloco, fixo('Z', 4, 11, { arquivado: true })]))
        .toEqual([{ clienteId: 'C', ordemNaRota: 11 }])
    })

    it('no topo, o de cima vale 0', () => {
      expect(arrastar(bloco, 1, 0)).toEqual([{ clienteId: 'B', ordemNaRota: 1 }])
    })

    it('no fim, sem vizinho de baixo, vai para o primeiro livre depois do último', () => {
      expect(arrastar(bloco, 0, 2)).toEqual([{ clienteId: 'A', ordemNaRota: 31 }])
      expect(arrastar(bloco, 0, 2, [...bloco, fixo('X', 4, 31)])).toEqual([{ clienteId: 'A', ordemNaRota: 32 }])
    })
  })

  describe('sem inteiro livre entre os vizinhos', () => {
    it('o exemplo do prompt: 25, 26, 27, 28, 30, e o arrastado vai para depois do 25', () => {
      const bloco = [fixo('A', 1, 25), fixo('B', 2, 26), fixo('C', 3, 27), fixo('D', 4, 28), fixo('E', 5, 30), fixo('M', 6, 40)]
      const numeros = arrastar(bloco, 5, 1)
      expect(numeros).toEqual([
        { clienteId: 'M', ordemNaRota: 26 }, { clienteId: 'B', ordemNaRota: 27 },
        { clienteId: 'C', ordemNaRota: 28 }, { clienteId: 'D', ordemNaRota: 29 },
      ])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['A', 'M', 'B', 'C', 'D', 'E'])
    })

    it('desloca também quem está fora do bloco e para no primeiro buraco', () => {
      const bloco = [fixo('A', 1, 25), fixo('B', 2, 26), fixo('M', 6, 40)]
      const todos = [...bloco, fixo('C', 3, 27), fixo('D', 4, 28), fixo('E', 5, 30)]
      expect(arrastar(bloco, 2, 1, todos)).toEqual([
        { clienteId: 'M', ordemNaRota: 26 }, { clienteId: 'B', ordemNaRota: 27 },
        { clienteId: 'C', ordemNaRota: 28 }, { clienteId: 'D', ordemNaRota: 29 },
      ])
    })

    it('o número atual do arrastado conta como buraco', () => {
      const bloco = [fixo('A', 1, 25), fixo('B', 2, 26), fixo('M', 3, 27), fixo('D', 4, 28)]
      const numeros = arrastar(bloco, 2, 1)
      expect(numeros).toEqual([{ clienteId: 'M', ordemNaRota: 26 }, { clienteId: 'B', ordemNaRota: 27 }])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['A', 'M', 'B', 'D'])
    })

    it('arquivado não ocupa o número nem é deslocado', () => {
      const bloco = [fixo('A', 1, 25), fixo('B', 2, 26), fixo('M', 6, 40)]
      const todos = [...bloco, fixo('Z', 3, 27, { arquivado: true }), fixo('D', 4, 28)]
      expect(arrastar(bloco, 2, 1, todos)).toEqual([
        { clienteId: 'M', ordemNaRota: 26 }, { clienteId: 'B', ordemNaRota: 27 },
      ])
    })

    it('no topo, com 1 e 2 ocupados fora do bloco, desloca todos até o buraco', () => {
      const bloco = [fixo('A', 1, 3), fixo('B', 2, 20)]
      const todos = [fixo('X1', 3, 1), fixo('X2', 4, 2), ...bloco]
      expect(arrastar(bloco, 1, 0, todos)).toEqual([
        { clienteId: 'B', ordemNaRota: 1 }, { clienteId: 'X1', ordemNaRota: 2 },
        { clienteId: 'X2', ordemNaRota: 3 }, { clienteId: 'A', ordemNaRota: 4 },
      ])
    })

    it('dois clientes no mesmo número sobem juntos', () => {
      const bloco = [fixo('A', 1, 25), fixo('P', 2, 26), fixo('Q', 3, 26), fixo('M', 4, 40)]
      expect(arrastar(bloco, 3, 1)).toEqual([
        { clienteId: 'M', ordemNaRota: 26 }, { clienteId: 'P', ordemNaRota: 27 }, { clienteId: 'Q', ordemNaRota: 27 },
      ])
    })

    it('não grava o arrastado que já tem o número que receberia', () => {
      const bloco = [fixo('W', 1, 4), fixo('X', 2, 5), fixo('M', 3, 5)]
      const numeros = arrastar(bloco, 2, 1)
      expect(numeros).toEqual([{ clienteId: 'X', ordemNaRota: 6 }])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['W', 'M', 'X'])
    })
  })

  describe('limite de 9999', () => {
    it('9999 pode ser o número livre', () => {
      expect(arrastar([fixo('M', 1, 10), fixo('A', 2, 9998)], 0, 1)).toEqual([{ clienteId: 'M', ordemNaRota: 9999 }])
    })

    it('depois do 9999 não há número: vazio', () => {
      expect(arrastar([fixo('M', 1, 10), fixo('A', 2, 9999)], 0, 1)).toEqual([])
    })

    it('o deslocamento pode chegar a 9999', () => {
      const bloco = [fixo('S', 1), fixo('A', 2, 9997), fixo('B', 3, 9998)]
      expect(arrastar(bloco, 0, 1)).toEqual([{ clienteId: 'S', ordemNaRota: 9998 }, { clienteId: 'B', ordemNaRota: 9999 }])
    })

    it('deslocamento que passaria de 9999: vazio', () => {
      const bloco = [fixo('S', 1), fixo('A', 2, 9997), fixo('B', 3, 9998)]
      expect(arrastar(bloco, 0, 1, [...bloco, fixo('C', 4, 9999)])).toEqual([])
    })
  })

  describe('grupo sem número', () => {
    const bloco = [fixo('S1', 1), fixo('S2', 2), fixo('S3', 3), fixo('A', 4, 1), fixo('B', 5, 9)]

    it.each([[0, 1], [2, 0], [2, 1], [1, 0]])('sem número solto dentro do grupo sem número: nada muda (%i → %i)', (de, para) => {
      expect(arrastar(bloco, de, para)).toEqual([])
    })

    it('sem número solto logo acima do primeiro numerado ganha número e desloca', () => {
      const numeros = arrastar(bloco, 0, 2)
      expect(numeros).toEqual([{ clienteId: 'S1', ordemNaRota: 1 }, { clienteId: 'A', ordemNaRota: 2 }])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['S2', 'S3', 'S1', 'A', 'B'])
    })

    it('sem número solto entre numerados ganha o número entre eles', () => {
      expect(arrastar(bloco, 0, 3)).toEqual([{ clienteId: 'S1', ordemNaRota: 2 }])
    })

    it('sem número solto no fim ganha o seguinte do último', () => {
      expect(arrastar(bloco, 0, 4)).toEqual([{ clienteId: 'S1', ordemNaRota: 10 }])
    })

    it.each([0, 1, 2, 3])('numerado solto no grupo sem número vai para a primeira posição numerada (para %i)', (para) => {
      const numeros = arrastar(bloco, 4, para)
      expect(numeros).toEqual([{ clienteId: 'B', ordemNaRota: 1 }, { clienteId: 'A', ordemNaRota: 2 }])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['S1', 'S2', 'S3', 'B', 'A'])
    })

    it.each([0, 1])('o primeiro numerado solto no grupo sem número fica onde está: vazio (para %i)', (para) => {
      expect(arrastar([fixo('S1', 1), fixo('S2', 2), fixo('A', 3, 5), fixo('B', 4, 9)], 2, para)).toEqual([])
    })

    it.each([0, 1])('único numerado solto no grupo sem número vai para o fim, onde já estava: vazio (para %i)', (para) => {
      expect(arrastar([fixo('S1', 1), fixo('S2', 2), fixo('A', 3, 40)], 2, para)).toEqual([])
    })

    it('bloco só de sem número: o arrastado para o fim ganha o menor livre de todos', () => {
      const lista = [fixo('S1', 1), fixo('S2', 2)]
      const numeros = arrastar(lista, 0, 1, [...lista, fixo('X', 3, 1), fixo('Y', 4, 2)])
      expect(numeros).toEqual([{ clienteId: 'S1', ordemNaRota: 3 }])
      expect(ordem(aplicarNumeros(lista, numeros))).toEqual(['S2', 'S1'])
    })
  })

  describe('arraste sem efeito', () => {
    const bloco = [fixo('S', 1), fixo('A', 2, 10), fixo('B', 3, 20)]

    it.each([0, 1, 2])('soltar no mesmo lugar: vazio (%i)', (indice) => {
      expect(arrastar(bloco, indice, indice)).toEqual([])
    })

    it.each([
      [0, 9], [-1, 1], [0, 1.5], [9, 0], [1, -1], [1.5, 0], [3, 0], [0, 3],
      [NaN, 1], [1, NaN], [Infinity, 1], [1, Infinity],
    ])('índices inválidos de %s para %s: vazio, sem alterar nada', (de, para) => {
      const todos = [...bloco, fixo('X', 4, 11)]
      const antes = structuredClone(todos)
      expect(arrastar(bloco, de, para, todos)).toEqual([])
      expect(todos).toEqual(antes)
    })

    it('bloco vazio: vazio', () => {
      expect(arrastar([], 0, 0)).toEqual([])
    })

    it('não altera o bloco nem a lista de todos', () => {
      const todos = [...bloco, fixo('X', 4, 1)]
      const antesDoBloco = structuredClone(bloco)
      const antesDeTodos = structuredClone(todos)
      arrastar(bloco, 2, 0, todos)
      expect(bloco).toEqual(antesDoBloco)
      expect(todos).toEqual(antesDeTodos)
    })
  })
})
