import { describe, expect, it } from 'vitest'
import * as rotas from './rotas'
import type { AlteracaoDeVisita, ClienteNaRota } from './rotas'

function cliente(campos: Partial<ClienteNaRota> = {}): ClienteNaRota {
  return { id: 'cliente', numero: 1, diasDeVisita: [5], ...campos }
}

function aplicar(c: ClienteNaRota, alteracao: AlteracaoDeVisita): ClienteNaRota {
  const alterado = Object.assign({}, c, alteracao.definir)
  for (const campo of alteracao.remover) Reflect.deleteProperty(alterado, campo)
  return alterado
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
      situacao: 'pendente', atrasado: false, agendadoPara: '2026-10-05', diaAgendado: 5, ausenteHoje: false, ausenteEm: null,
    })
  })

  it('fica pendente e atrasado depois da agenda', () => {
    expect(rotas.estadoNaRota(cliente(), '2026-10-07')).toEqual({
      situacao: 'pendente', atrasado: true, agendadoPara: '2026-10-05', diaAgendado: 5, ausenteHoje: false, ausenteEm: null,
    })
  })

  it.each([
    ['2026-10-06', false, '2026-10-06'], ['2026-10-07', true, null],
  ])('ausente em %s não encerra a pendência', (ultimaMarcaEm, ausenteHoje, ausenteEm) => {
    expect(rotas.estadoNaRota(cliente({ ultimaMarca: 'ausente', ultimaMarcaEm }), '2026-10-07'))
      .toEqual({ situacao: 'pendente', atrasado: true, agendadoPara: '2026-10-05', diaAgendado: 5, ausenteHoje, ausenteEm })
  })

  it('mantém visitado hoje mesmo com a agenda anterior', () => {
    expect(rotas.estadoNaRota(cliente({ ultimoVisitado: '2026-10-07' }), '2026-10-07'))
      .toEqual({ situacao: 'visitado', atrasado: true, agendadoPara: '2026-10-05', diaAgendado: 5, ausenteHoje: false, ausenteEm: null })
  })

  it.each(['2026-10-05', '2026-10-06'])('sai da rota se a visita %s já cobriu a agenda', (ultimoVisitado) => {
    expect(rotas.estadoNaRota(cliente({ ultimoVisitado }), '2026-10-07').situacao).toBe('fora')
  })

  it('carrega a pendência para o mês seguinte', () => {
    expect(rotas.estadoNaRota(cliente({ diasDeVisita: [30], ultimoVisitado: '2026-09-30' }), '2026-11-02'))
      .toEqual({ situacao: 'pendente', atrasado: true, agendadoPara: '2026-10-30', diaAgendado: 30, ausenteHoje: false, ausenteEm: null })
  })

  it('arquivado fica fora mesmo visitado hoje', () => {
    expect(rotas.estadoNaRota(cliente({ arquivado: true, ultimoVisitado: '2026-10-07' }), '2026-10-07').situacao)
      .toBe('fora')
  })

  it('sem agenda fica fora mesmo visitado hoje', () => {
    expect(rotas.estadoNaRota(cliente({ diasDeVisita: [], ultimoVisitado: '2026-10-07' }), '2026-10-07'))
      .toEqual({ situacao: 'fora', atrasado: false, agendadoPara: null, diaAgendado: null, ausenteHoje: false, ausenteEm: null })
  })

  // Agendado para 05/10; hoje é 07/10.
  describe('ausenteEm: a ausência de dia anterior', () => {
    const hoje = '2026-10-07'
    const ausenteEm = (campos: Partial<ClienteNaRota>, data = hoje) => rotas.estadoNaRota(cliente(campos), data).ausenteEm

    it.each(['2026-10-05', '2026-10-06'])('é %s quando a ausência foi nesse dia, da data agendada até ontem', (ultimaMarcaEm) => {
      expect(ausenteEm({ ultimaMarca: 'ausente', ultimaMarcaEm })).toBe(ultimaMarcaEm)
    })

    it('é null quando a ausência é anterior à data agendada: foi de outra visita', () => {
      expect(ausenteEm({ ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-04' })).toBeNull()
      expect(ausenteEm({ ultimaMarca: 'ausente', ultimaMarcaEm: hoje, ausenteAnterior: '2026-10-04' })).toBeNull()
    })

    it('é null quando o cliente não está atrasado ou não tem agenda', () => {
      expect(ausenteEm({ ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-04' }, '2026-10-05')).toBeNull()
      expect(ausenteEm({ diasDeVisita: [], ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-06' })).toBeNull()
    })

    it('é null quando a única ausência é a de hoje, ou de um dia que ainda não chegou', () => {
      expect(ausenteEm({ ultimaMarca: 'ausente', ultimaMarcaEm: hoje })).toBeNull()
      expect(ausenteEm({ ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-08' })).toBeNull()
      expect(ausenteEm({ ultimaMarca: 'ausente', ultimaMarcaEm: hoje, ausenteAnterior: hoje })).toBeNull()
    })

    it('é null quando a marca de dia anterior é Visitado', () => {
      expect(ausenteEm({ ultimaMarca: 'visitado', ultimaMarcaEm: '2026-10-06' })).toBeNull()
    })

    it.each([
      { ultimaMarca: 'visitado', ultimoVisitado: hoje }, { ultimaMarca: 'ausente' },
    ] satisfies Partial<ClienteNaRota>[])('com marca de hoje, é a data guardada em ausenteAnterior (%j)', (campos) => {
      expect(rotas.estadoNaRota(cliente({ ...campos, ultimaMarcaEm: hoje, ausenteAnterior: '2026-10-06' }), hoje)).toEqual({
        situacao: campos.ultimaMarca === 'visitado' ? 'visitado' : 'pendente', atrasado: true,
        agendadoPara: '2026-10-05', diaAgendado: 5,
        ausenteHoje: campos.ultimaMarca === 'ausente', ausenteEm: '2026-10-06',
      })
    })

    // O app anterior, ao desmarcar, apaga as duas marcas e deixa ausenteAnterior para trás.
    it('sem marca de hoje, ausenteAnterior não conta', () => {
      expect(ausenteEm({ ausenteAnterior: '2026-10-06' })).toBeNull()
      expect(ausenteEm({ ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-05', ausenteAnterior: '2026-10-06' })).toBe('2026-10-05')
    })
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

describe('marcar guarda a ausência de dia anterior', () => {
  const hoje = '2026-10-07'
  const ontem = '2026-10-06'
  const ausenteOntem = { ultimaMarca: 'ausente', ultimaMarcaEm: ontem } as const

  it('Visitado e Ausente guardam em ausenteAnterior a data que a marca de hoje sobrescreve, sem modificar o cliente', () => {
    const c = cliente(ausenteOntem)
    const antes = structuredClone(c)
    expect(rotas.marcarVisitado(c, hoje)).toEqual({
      definir: { ultimaMarca: 'visitado', ultimaMarcaEm: hoje, ultimoVisitado: hoje, ausenteAnterior: ontem },
      remover: ['visitadoAnterior'],
    })
    expect(rotas.marcarAusente(c, hoje)).toEqual({
      definir: { ultimaMarca: 'ausente', ultimaMarcaEm: hoje, ausenteAnterior: ontem }, remover: [],
    })
    expect(c).toEqual(antes)
  })

  it('Visitado guarda a visita e a ausência anteriores juntas', () => {
    expect(rotas.marcarVisitado(cliente({ ...ausenteOntem, ultimoVisitado: '2026-09-05' }), hoje)).toEqual({
      definir: {
        ultimaMarca: 'visitado', ultimaMarcaEm: hoje, ultimoVisitado: hoje,
        visitadoAnterior: '2026-09-05', ausenteAnterior: ontem,
      },
      remover: [],
    })
  })

  it('a ausência de ontem substitui um ausenteAnterior mais velho', () => {
    const c = cliente({ ...ausenteOntem, ausenteAnterior: '2026-09-06' })
    expect(rotas.marcarVisitado(c, hoje).definir.ausenteAnterior).toBe(ontem)
    expect(rotas.marcarAusente(c, hoje).definir.ausenteAnterior).toBe(ontem)
  })

  it('com marca de hoje, ausenteAnterior não é tocado', () => {
    const ausenteHoje = cliente({ ultimaMarca: 'ausente', ultimaMarcaEm: hoje, ausenteAnterior: ontem })
    expect(rotas.marcarAusente(ausenteHoje, hoje)).toEqual({
      definir: { ultimaMarca: 'ausente', ultimaMarcaEm: hoje }, remover: [],
    })
    expect(rotas.marcarVisitado(ausenteHoje, hoje)).toEqual({
      definir: { ultimaMarca: 'visitado', ultimaMarcaEm: hoje, ultimoVisitado: hoje }, remover: ['visitadoAnterior'],
    })
    const visitadoHoje = cliente({
      ultimaMarca: 'visitado', ultimaMarcaEm: hoje, ultimoVisitado: hoje, ausenteAnterior: ontem,
    })
    expect(rotas.marcarVisitado(visitadoHoje, hoje)).toEqual({
      definir: { ultimaMarca: 'visitado', ultimaMarcaEm: hoje, ultimoVisitado: hoje }, remover: [],
    })
  })

  it.each([
    {}, { ultimaMarca: 'visitado', ultimaMarcaEm: '2026-10-01' },
  ] satisfies Partial<ClienteNaRota>[])('ausenteAnterior velho, sem ausência de antes, é apagado (%j)', (campos) => {
    const c = cliente({ ...campos, ausenteAnterior: ontem })
    expect(rotas.marcarVisitado(c, hoje)).toEqual({
      definir: { ultimaMarca: 'visitado', ultimaMarcaEm: hoje, ultimoVisitado: hoje },
      remover: ['visitadoAnterior', 'ausenteAnterior'],
    })
    expect(rotas.marcarAusente(c, hoje)).toEqual({
      definir: { ultimaMarca: 'ausente', ultimaMarcaEm: hoje }, remover: ['ausenteAnterior'],
    })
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

  describe('com ausência de dia anterior', () => {
    const ausenteOntem = cliente({ ultimoVisitado: '2026-09-05', ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-06' })
    const marcar = (c: ClienteNaRota, ...marcas: ('marcarVisitado' | 'marcarAusente')[]) =>
      marcas.reduce((atual, marca) => aplicar(atual, rotas[marca](atual, hoje)), c)

    it('devolve a ausência no mesmo update, em vez de apagar as duas marcas', () => {
      expect(rotas.desmarcar(marcar(ausenteOntem, 'marcarVisitado'), hoje)).toEqual({
        definir: { ultimoVisitado: '2026-09-05', ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-06' },
        remover: ['visitadoAnterior', 'ausenteAnterior'],
      })
      expect(rotas.desmarcar(marcar(ausenteOntem, 'marcarAusente'), hoje)).toEqual({
        definir: { ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-06' }, remover: ['ausenteAnterior'],
      })
    })

    it.each([
      [['marcarVisitado']], [['marcarAusente']], [['marcarVisitado', 'marcarVisitado']],
      [['marcarAusente', 'marcarAusente']], [['marcarAusente', 'marcarVisitado']],
    ] satisfies [('marcarVisitado' | 'marcarAusente')[]][])('marcar (%j) e desmarcar devolve o cliente exatamente como era', (marcas) => {
      for (const c of [ausenteOntem, cliente({ ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-06' })]) {
        const marcado = marcar(c, ...marcas)
        expect(marcado).not.toEqual(c)
        expect(aplicar(marcado, rotas.desmarcar(marcado, hoje))).toStrictEqual(c)
      }
    })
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
      situacao: 'pendente', atrasado: false, agendadoPara: hoje, diaAgendado: 13, ausenteHoje: false, ausenteEm: null,
    })
    expect(rotas.rotaDeHojeFixa([c], hoje).itens.map((item) => item.cliente.id)).toEqual([c.id])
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

describe('bordas do calendário e dos dias de visita', () => {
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
  const pendenteSemDia = { situacao: 'pendente', atrasado: false, agendadoPara: hoje, diaAgendado: null, ausenteHoje: false, ausenteEm: null }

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
    expect(rotas.rotaDeHojeFixa([deCobranca(1, { diasDeVisita })], hoje).itens.map((item) => item.estado)).toEqual([pendenteSemDia])
  })

  it('cobrança de ontem sem Visitado fica atrasada, no bloco de atrasados', () => {
    const { itens, inicioDosAtrasados } = rotas.rotaDeHojeFixa([deCobranca(2, { proximaCobranca: ontem }), doDia(1)], hoje)
    expect(itens.map((item) => item.cliente.id)).toEqual(['1', 'cobranca-2'])
    expect(itens[1].estado).toEqual({
      situacao: 'pendente', atrasado: true, agendadoPara: ontem, diaAgendado: null, ausenteHoje: false, ausenteEm: null,
    })
    expect(inicioDosAtrasados).toBe(1)
  })

  it('cobrança de ontem com Visitado ontem fica fora', () => {
    expect(rotas.rotaDeHojeFixa([deCobranca(1, { proximaCobranca: ontem, ultimoVisitado: ontem })], hoje).itens).toEqual([])
  })

  it('cobrança de amanhã fica fora hoje', () => {
    expect(rotas.rotaDeHojeFixa([deCobranca(1, { proximaCobranca: amanha })], hoje).itens).toEqual([])
  })

  it('dia de visita 5 e cobrança no mesmo dia 5: aparece uma vez, com o dia 5', () => {
    const c = cliente({ diasDeVisita: [5], proximaCobranca: '2026-10-05' })
    expect(rotas.rotaDeHojeFixa([c], '2026-10-05').itens.map((item) => item.estado)).toEqual([{
      situacao: 'pendente', atrasado: false, agendadoPara: '2026-10-05', diaAgendado: 5, ausenteHoje: false, ausenteEm: null,
    }])
    expect(rotas.estadoNaRota(c, hoje)).toEqual({
      situacao: 'pendente', atrasado: true, agendadoPara: '2026-10-05', diaAgendado: 5, ausenteHoje: false, ausenteEm: null,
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
    expect(rotas.rotaDeHojeFixa([deCobranca(1, { arquivado: true })], hoje).itens).toEqual([])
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

// `ordemPorDia` e `ordemDoDia` saíram de ClienteNaRota, mas aparelhos com o app anterior ainda os
// gravam: os testes os põem no cliente para provar que a ordem fixa não os lê.
type CamposDeTeste = Partial<ClienteNaRota> & {
  ordemPorDia?: Record<string, number>
  ordemDoDia?: { data: string; valor: number }
}

function fixo(id: string, numero: number, ordemNaRota?: number, campos: CamposDeTeste = {}): ClienteNaRota {
  return cliente({ id, numero, ...(ordemNaRota === undefined ? {} : { ordemNaRota }), ...campos })
}

function sub(id: string, numero: number, ordemNaRota: number, subOrdemNaRota: number, campos: CamposDeTeste = {}): ClienteNaRota {
  return fixo(id, numero, ordemNaRota, { subOrdemNaRota, ...campos })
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

  it('no mesmo número, o sem subnúmero vem antes, e o subnúmero conta como inteiro: 1, 1.1, 1.2, 1.9, 1.10, 2', () => {
    const clientes = [
      sub('1.10', 1, 1, 10), fixo('2', 2, 2), sub('1.2', 3, 1, 2), fixo('1', 9, 1), sub('1.9', 4, 1, 9), sub('1.1', 5, 1, 1),
    ]
    const esperado = ['1', '1.1', '1.2', '1.9', '1.10', '2']
    expect(ids(clientes)).toEqual(esperado)
    expect(ids([...clientes].reverse())).toEqual(esperado)
    expect(rotas.compararPorOrdemNaRota(fixo('a', 9, 1), sub('b', 1, 1, 1))).toBeLessThan(0)
    expect(rotas.compararPorOrdemNaRota(sub('b', 1, 1, 1), fixo('a', 9, 1))).toBeGreaterThan(0)
  })

  it('no mesmo número completo, desempate crescente, quem não tem por último, e depois o numero', () => {
    const clientes = [
      fixo('d2', 1, 3, { desempateNaRota: 2 }), fixo('sem-n5', 5, 3), fixo('d1', 9, 3, { desempateNaRota: 1 }),
      fixo('sem-n2', 2, 3), sub('sub-d1', 7, 3, 1, { desempateNaRota: 1 }), sub('sub-sem', 3, 3, 1),
    ]
    const esperado = ['d1', 'd2', 'sem-n2', 'sem-n5', 'sub-d1', 'sub-sem']
    expect(ids(clientes)).toEqual(esperado)
    expect(ids([...clientes].reverse())).toEqual(esperado)
    expect(rotas.compararPorOrdemNaRota(fixo('a', 9, 3, { desempateNaRota: 1 }), fixo('b', 1, 3))).toBeLessThan(0)
    expect(rotas.compararPorOrdemNaRota(fixo('b', 1, 3), fixo('a', 9, 3, { desempateNaRota: 1 }))).toBeGreaterThan(0)
  })

  it('o desempate não passa na frente do número nem do subnúmero', () => {
    expect(rotas.compararPorOrdemNaRota(fixo('a', 2, 2, { desempateNaRota: 9 }), fixo('b', 1, 3, { desempateNaRota: 1 })))
      .toBeLessThan(0)
    expect(rotas.compararPorOrdemNaRota(sub('a', 2, 1, 1, { desempateNaRota: 9 }), sub('b', 1, 1, 2, { desempateNaRota: 1 })))
      .toBeLessThan(0)
  })
})

describe('lerOrdemNaRota', () => {
  it.each([
    ['1', 1, null],
    [' 12 ', 12, null],
    ['0012', 12, null],
    ['9999', 9999, null],
    ['1.1', 1, 1],
    ['1,1', 1, 1],
    ['3.10', 3, 10],
    ['9999.999', 9999, 999],
    ['0', 0, null],
  ])('lê %j como ordem %i e subnúmero %s', (texto, ordemNaRota, subOrdemNaRota) => {
    expect(rotas.lerOrdemNaRota(texto)).toEqual({ ordemNaRota, subOrdemNaRota })
  })

  it.each(['', '   ', 'abc', '1.01', '1.0', '1.1000', '10000', '2.', '.2', '1.2.3', '-1', '1 .1', '1.1a', '+3'])(
    'não lê %j',
    (texto) => {
      expect(rotas.lerOrdemNaRota(texto)).toBeNull()
    },
  )
})

describe('formatarOrdemNaRota', () => {
  it('sem número, vazio; com número, o inteiro; com subnúmero, com ponto; o desempate não aparece', () => {
    expect(rotas.formatarOrdemNaRota(fixo('a', 1))).toBe('')
    expect(rotas.formatarOrdemNaRota(fixo('a', 1, 7))).toBe('7')
    expect(rotas.formatarOrdemNaRota(sub('a', 1, 1, 1))).toBe('1.1')
    expect(rotas.formatarOrdemNaRota(sub('a', 1, 1, 10))).toBe('1.10')
    expect(rotas.formatarOrdemNaRota(fixo('a', 1, 3, { desempateNaRota: 2 }))).toBe('3')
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

  it('cada item traz o estado de estadoNaRota e o cliente original', () => {
    const { itens } = rotas.rotaDeHojeFixa(clientes, hoje)
    for (const item of itens) {
      expect(item).toEqual({ cliente: item.cliente, estado: rotas.estadoNaRota(item.cliente, hoje), encaixado: false })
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
})

describe('cobrancasDaDataFixa', () => {
  const data = '2026-11-30'
  const deCobranca = (id: string, numero: number, ordemNaRota?: number, campos: CamposDeTeste = {}) =>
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

  it('traz os não arquivados com cobrança na data e sem dia de visita nela, sem número primeiro e depois pela ordem na rota', () => {
    const antes = structuredClone(clientes)
    const lista = rotas.cobrancasDaDataFixa(clientes, data)
    expect(lista.map((c) => c.id)).toEqual(esperado)
    expect(lista[0]).toBe(clientes[3])
    expect(rotas.cobrancasDaDataFixa([...clientes].reverse(), data).map((c) => c.id)).toEqual(esperado)
    expect(clientes).toEqual(antes)
  })
})

describe('erroDaOrdemNaRota', () => {
  const FORMA = 'Use um número como 3 ou 3.1'
  const FAIXA = 'Entre 1 e 9999'
  const DEPOIS_DO_PONTO = 'Depois do ponto, de 1 a 999'

  it.each(['', '   '])('vazio é "sem número", sem erro (%j)', (texto) => {
    expect(rotas.erroDaOrdemNaRota(texto)).toBeNull()
  })

  it.each(['abc', '1e3', '0x10', '12a', '7 7', '-', '-1', '+3', '2.', '.5', '1..2', '1.2.3', '1, 2', '1.1a'])(
    'recusa %j: não tem a forma de um número',
    (texto) => {
      expect(rotas.erroDaOrdemNaRota(texto)).toBe(FORMA)
    },
  )

  it.each(['1.01', '3,05', '1.001', '00012'])('recusa %j: zero à esquerda que o número gravado não guarda', (texto) => {
    expect(rotas.erroDaOrdemNaRota(texto)).toBe(FORMA)
  })

  it.each(['0', '00', '0.5', '0.0', '10000', '10000.1', '99999999999999999999'])('recusa %j: fora de 1 a 9999', (texto) => {
    expect(rotas.erroDaOrdemNaRota(texto)).toBe(FAIXA)
  })

  it.each(['1.0', '1,0', '1.000', '1.1000', '3.99999'])('recusa %j: depois do ponto, fora de 1 a 999', (texto) => {
    expect(rotas.erroDaOrdemNaRota(texto)).toBe(DEPOIS_DO_PONTO)
  })

  it.each(['1', '9999', ' 12 ', '0012', '2.5', '1,1', '3.10', '3.999', '9999.999'])('aceita %j', (texto) => {
    expect(rotas.erroDaOrdemNaRota(texto)).toBeNull()
  })

  it('o que não dá erro é sempre o que lerOrdemNaRota lê', () => {
    for (const texto of ['1', ' 12 ', '0012', '2.5', '1,1', '3.10', '9999.999']) {
      expect(rotas.lerOrdemNaRota(texto)).not.toBeNull()
    }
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

describe('numerosDoArraste', () => {
  const arrastar = (bloco: readonly ClienteNaRota[], de: number, para: number, todos: readonly ClienteNaRota[] = bloco) =>
    rotas.numerosDoArraste(bloco, de, para, todos)
  const n = (
    clienteId: string, ordemNaRota: number, subOrdemNaRota: number | null = null, desempateNaRota: number | null = null,
  ): rotas.NumeroNaRota => ({ clienteId, ordemNaRota, subOrdemNaRota, desempateNaRota })
  const aplicarNumeros = (clientes: readonly ClienteNaRota[], numeros: readonly rotas.NumeroNaRota[] | null) =>
    clientes.map((c) => {
      if (!numeros) throw new Error('O arraste devolveu null')
      const novo = numeros.find((numero) => numero.clienteId === c.id)
      if (!novo) return c
      const semOsDois = { ...c }
      delete semOsDois.subOrdemNaRota
      delete semOsDois.desempateNaRota
      return {
        ...semOsDois,
        ordemNaRota: novo.ordemNaRota,
        ...(novo.subOrdemNaRota === null ? {} : { subOrdemNaRota: novo.subOrdemNaRota }),
        ...(novo.desempateNaRota === null ? {} : { desempateNaRota: novo.desempateNaRota }),
      }
    })
  const ordem = (clientes: readonly ClienteNaRota[]) => [...clientes].sort(rotas.compararPorOrdemNaRota).map((c) => c.id)
  const iguais = (quantos: number, ordemNaRota: number) =>
    Array.from({ length: quantos }, (_, i) => fixo(`I${i + 1}`, i + 1, ordemNaRota))
  const grupo = (quantos: number, ordemNaRota: number) =>
    Array.from({ length: quantos }, (_, i) => sub(`G${i + 1}`, 100 + i, ordemNaRota, i + 1))

  describe('com inteiro livre entre os vizinhos', () => {
    const bloco = [fixo('A', 1, 10), fixo('B', 2, 20), fixo('C', 3, 30)]

    it('usa o menor livre entre o de cima e o de baixo', () => {
      const numeros = arrastar(bloco, 2, 1)
      expect(numeros).toEqual([n('C', 11)])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['A', 'C', 'B'])
    })

    it('confere o livre em todos os clientes, não só no bloco', () => {
      expect(arrastar(bloco, 2, 1, [...bloco, fixo('X', 4, 11), fixo('Y', 5, 12)])).toEqual([n('C', 13)])
    })

    it('arquivado não ocupa número', () => {
      expect(arrastar(bloco, 2, 1, [...bloco, fixo('Z', 4, 11, { arquivado: true })])).toEqual([n('C', 11)])
    })

    it('no topo, o de cima vale 0', () => {
      expect(arrastar(bloco, 1, 0)).toEqual([n('B', 1)])
    })

    it('no fim, sem vizinho de baixo, vai para o primeiro livre depois do último', () => {
      expect(arrastar(bloco, 0, 2)).toEqual([n('A', 31)])
      expect(arrastar(bloco, 0, 2, [...bloco, fixo('X', 4, 31)])).toEqual([n('A', 32)])
    })

    it('um inteiro só com subnúmeros, sem ninguém nele sozinho, conta como ocupado', () => {
      expect(arrastar(bloco, 2, 1, [...bloco, sub('X', 4, 11, 1)])).toEqual([n('C', 12)])
    })

    it('o arrastado perde o desempate e o subnúmero que tinha', () => {
      const comSub = [fixo('A', 1, 10), fixo('B', 2, 20), sub('C', 3, 30, 4, { desempateNaRota: 2 })]
      expect(arrastar(comSub, 2, 1)).toEqual([n('C', 11)])
    })
  })

  describe('sem inteiro livre entre os vizinhos', () => {
    it('o exemplo do prompt: 25, 26, 27, 28, 30, e o arrastado vai para depois do 25', () => {
      const bloco = [fixo('A', 1, 25), fixo('B', 2, 26), fixo('C', 3, 27), fixo('D', 4, 28), fixo('E', 5, 30), fixo('M', 6, 40)]
      const numeros = arrastar(bloco, 5, 1)
      expect(numeros).toEqual([n('M', 26), n('B', 27), n('C', 28), n('D', 29)])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['A', 'M', 'B', 'C', 'D', 'E'])
    })

    it('desloca também quem está fora do bloco e para no primeiro buraco', () => {
      const bloco = [fixo('A', 1, 25), fixo('B', 2, 26), fixo('M', 6, 40)]
      const todos = [...bloco, fixo('C', 3, 27), fixo('D', 4, 28), fixo('E', 5, 30)]
      expect(arrastar(bloco, 2, 1, todos)).toEqual([n('M', 26), n('B', 27), n('C', 28), n('D', 29)])
    })

    it('o número atual do arrastado conta como buraco', () => {
      const bloco = [fixo('A', 1, 25), fixo('B', 2, 26), fixo('M', 3, 27), fixo('D', 4, 28)]
      const numeros = arrastar(bloco, 2, 1)
      expect(numeros).toEqual([n('M', 26), n('B', 27)])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['A', 'M', 'B', 'D'])
    })

    it('arquivado não ocupa o número nem é deslocado', () => {
      const bloco = [fixo('A', 1, 25), fixo('B', 2, 26), fixo('M', 6, 40)]
      const todos = [...bloco, fixo('Z', 3, 27, { arquivado: true }), fixo('D', 4, 28)]
      expect(arrastar(bloco, 2, 1, todos)).toEqual([n('M', 26), n('B', 27)])
    })

    it('no topo, com 1 e 2 ocupados fora do bloco, desloca todos até o buraco', () => {
      const bloco = [fixo('A', 1, 3), fixo('B', 2, 20)]
      const todos = [fixo('X1', 3, 1), fixo('X2', 4, 2), ...bloco]
      expect(arrastar(bloco, 1, 0, todos)).toEqual([n('B', 1), n('X1', 2), n('X2', 3), n('A', 4)])
    })

    it('os que dividem um número sobem juntos, cada um com o seu desempate; o arrastado perde o dele', () => {
      const bloco = [
        fixo('A', 1, 25), fixo('P', 2, 26, { desempateNaRota: 1 }), fixo('Q', 3, 26, { desempateNaRota: 2 }),
        fixo('M', 4, 40, { desempateNaRota: 3 }),
      ]
      expect(arrastar(bloco, 3, 1)).toEqual([n('M', 26), n('P', 27, null, 1), n('Q', 27, null, 2)])
    })

    it('o empurrão leva o grupo inteiro, e não mistura dois grupos: 3, 3.1 e 3.2 viram 4, 4.1 e 4.2, e o 4.1 vira 5.1', () => {
      const bloco = [fixo('A', 1, 2), fixo('B', 2, 3), fixo('M', 9, 9)]
      const todos = [
        ...bloco, sub('C', 3, 3, 1), sub('D', 4, 3, 2, { desempateNaRota: 1 }), sub('E', 5, 4, 1), fixo('F', 6, 5),
      ]
      const numeros = arrastar(bloco, 2, 1, todos)
      expect(numeros).toEqual([n('M', 3), n('B', 4), n('C', 4, 1), n('D', 4, 2, 1), n('E', 5, 1), n('F', 6)])
      expect(ordem(aplicarNumeros(todos, numeros))).toEqual(['A', 'M', 'B', 'C', 'D', 'E', 'F'])
    })
  })

  describe('limite de 9999', () => {
    it('9999 pode ser o número livre', () => {
      expect(arrastar([fixo('M', 1, 10), fixo('A', 2, 9998)], 0, 1)).toEqual([n('M', 9999)])
    })

    it('depois do 9999 não há número: null, para a tela avisar', () => {
      expect(arrastar([fixo('M', 1, 10), fixo('A', 2, 9999)], 0, 1)).toBeNull()
    })

    it('o deslocamento pode chegar a 9999', () => {
      const bloco = [fixo('S', 1), fixo('A', 2, 9997), fixo('B', 3, 9998)]
      expect(arrastar(bloco, 0, 1)).toEqual([n('S', 9998), n('B', 9999)])
    })

    it('deslocamento que passaria de 9999: null, para a tela avisar', () => {
      const bloco = [fixo('S', 1), fixo('A', 2, 9997), fixo('B', 3, 9998)]
      expect(arrastar(bloco, 0, 1, [...bloco, fixo('C', 4, 9999)])).toBeNull()
    })
  })

  describe('empate: o mesmo número completo', () => {
    it('três com o 3: o último solto acima do primeiro fica em primeiro, e os três continuam com 3', () => {
      const bloco = [fixo('A', 1, 3), fixo('B', 2, 3), fixo('C', 3, 3)]
      const numeros = arrastar(bloco, 2, 0)
      expect(numeros).toEqual([n('C', 3, null, 1), n('A', 3, null, 2), n('B', 3, null, 3)])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['C', 'A', 'B'])
    })

    it('devolve só quem mudou', () => {
      const bloco = [
        fixo('A', 1, 3, { desempateNaRota: 1 }), fixo('B', 2, 3, { desempateNaRota: 2 }), fixo('C', 3, 3, { desempateNaRota: 3 }),
      ]
      const numeros = arrastar(bloco, 2, 1)
      expect(numeros).toEqual([n('C', 3, null, 2), n('B', 3, null, 3)])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['A', 'C', 'B'])
    })

    it('com o de cima igual, entra logo depois dele, mesmo que o de baixo também seja igual', () => {
      const bloco = [
        fixo('A', 1, 3, { desempateNaRota: 1 }), fixo('B', 2, 3, { desempateNaRota: 2 }), fixo('C', 3, 3, { desempateNaRota: 3 }),
      ]
      expect(arrastar(bloco, 0, 1)).toEqual([n('B', 3, null, 1), n('A', 3, null, 2)])
    })

    it('os iguais de outros dias entram na conta, e quem não é do bloco também ganha desempate', () => {
      const bloco = [fixo('A', 1, 3, { desempateNaRota: 1 }), fixo('C', 3, 3, { desempateNaRota: 3 })]
      const todos = [...bloco, fixo('X', 2, 3, { desempateNaRota: 2 })]
      const numeros = arrastar(bloco, 1, 0, todos)
      expect(numeros).toEqual([n('C', 3, null, 1), n('A', 3, null, 2), n('X', 3, null, 3)])
      expect(ordem(aplicarNumeros(todos, numeros))).toEqual(['C', 'A', 'X'])
    })

    it('quem não é igual, solto entre dois iguais, ganha o número deles e entra entre os dois', () => {
      const bloco = [fixo('A', 1, 5), fixo('B', 2, 5), fixo('M', 3, 9, { desempateNaRota: 4 })]
      const numeros = arrastar(bloco, 2, 1)
      expect(numeros).toEqual([n('A', 5, null, 1), n('M', 5, null, 2), n('B', 5, null, 3)])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['A', 'M', 'B'])
    })

    it('com o de cima diferente e o de baixo igual, entra logo antes do de baixo', () => {
      const bloco = [fixo('U', 1, 2), fixo('A', 2, 5), fixo('M', 3, 5)]
      const numeros = arrastar(bloco, 2, 1)
      expect(numeros).toEqual([n('M', 5, null, 1), n('A', 5, null, 2)])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['U', 'M', 'A'])
    })

    it('o arrastado igual a um vizinho fica junto dele, mesmo que o outro vizinho tenha outro número', () => {
      expect(arrastar([fixo('A', 1, 5), fixo('M', 2, 5), fixo('B', 3, 6)], 1, 0)).toEqual([n('M', 5, null, 1), n('A', 5, null, 2)])
      expect(arrastar([fixo('M', 1, 5), fixo('A', 2, 5), fixo('B', 3, 6)], 0, 1)).toEqual([n('A', 5, null, 1), n('M', 5, null, 2)])
    })

    it('vale para o número com subnúmero: o número completo inteiro tem que ser igual', () => {
      expect(arrastar([sub('A', 1, 1, 2), sub('B', 2, 1, 2)], 1, 0)).toEqual([n('B', 1, 2, 1), n('A', 1, 2, 2)])
    })

    it('arquivado não entra entre os iguais', () => {
      const bloco = [fixo('A', 1, 3), fixo('B', 2, 3)]
      const todos = [...bloco, fixo('Z', 3, 3, { arquivado: true, desempateNaRota: 1 })]
      expect(arrastar(bloco, 1, 0, todos)).toEqual([n('B', 3, null, 1), n('A', 3, null, 2)])
    })

    it('até 999 iguais; com 1000, null', () => {
      const cheio = iguais(999, 3)
      const numeros = arrastar([cheio[0], cheio[1], cheio[998]], 2, 0, cheio)
      expect(numeros).toHaveLength(999)
      expect(numeros?.[0]).toEqual(n('I999', 3, null, 1))
      expect(numeros?.[998]).toEqual(n('I998', 3, null, 999))

      const demais = iguais(1000, 3)
      expect(arrastar([demais[0], demais[1], demais[999]], 2, 0, demais)).toBeNull()
    })
  })

  describe('de cima com subnúmero: entra no grupo dele', () => {
    it('ganha o menor subnúmero livre entre o de cima e o de baixo do mesmo grupo', () => {
      const bloco = [sub('A', 1, 1, 1), sub('B', 2, 1, 5), fixo('M', 3, 9)]
      const numeros = arrastar(bloco, 2, 1)
      expect(numeros).toEqual([n('M', 1, 2)])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['A', 'M', 'B'])
      expect(arrastar(bloco, 2, 1, [...bloco, sub('X', 4, 1, 2)])).toEqual([n('M', 1, 3)])
    })

    it('o de baixo de outro grupo não limita', () => {
      expect(arrastar([sub('A', 1, 1, 1), fixo('B', 2, 2), fixo('M', 3, 9)], 2, 1)).toEqual([n('M', 1, 2)])
    })

    it('sem buraco, fica com o do de cima + 1, e os seguintes do grupo sobem até o buraco, cada um com o seu desempate', () => {
      const bloco = [sub('A', 1, 1, 1), sub('B', 2, 1, 2), fixo('M', 3, 9, { desempateNaRota: 4 })]
      const todos = [...bloco, sub('C', 4, 1, 3, { desempateNaRota: 2 }), sub('D', 5, 1, 5)]
      const numeros = arrastar(bloco, 2, 1, todos)
      expect(numeros).toEqual([n('M', 1, 2), n('B', 1, 3), n('C', 1, 4, 2)])
      expect(ordem(aplicarNumeros(todos, numeros))).toEqual(['A', 'M', 'B', 'C', 'D'])
    })

    it('quem divide o subnúmero sobe junto', () => {
      const bloco = [sub('A', 1, 1, 1), sub('P', 2, 1, 2), fixo('M', 3, 9)]
      expect(arrastar(bloco, 2, 1, [...bloco, sub('Q', 4, 1, 2)])).toEqual([n('M', 1, 2), n('P', 1, 3), n('Q', 1, 3)])
    })

    it('o empurrão não passa para outro grupo', () => {
      const bloco = [sub('A', 1, 1, 1), sub('B', 2, 1, 2), fixo('M', 3, 9)]
      expect(arrastar(bloco, 2, 1, [...bloco, sub('X', 4, 2, 3)])).toEqual([n('M', 1, 2), n('B', 1, 3)])
    })

    it('999 pode ser o livre; depois do 999, null', () => {
      expect(arrastar([sub('A', 1, 1, 998), fixo('B', 2, 2), fixo('M', 3, 9)], 2, 1)).toEqual([n('M', 1, 999)])
      expect(arrastar([sub('A', 1, 1, 999), fixo('B', 2, 2), fixo('M', 3, 9)], 2, 1)).toBeNull()
    })

    it('o empurrão pode chegar a 999, e passar dele é null', () => {
      const bloco = [sub('A', 1, 1, 997), sub('B', 2, 1, 998), fixo('M', 3, 9)]
      expect(arrastar(bloco, 2, 1)).toEqual([n('M', 1, 998), n('B', 1, 999)])
      expect(arrastar(bloco, 2, 1, [...bloco, sub('C', 4, 1, 999)])).toBeNull()
    })
  })

  describe('de baixo com subnúmero e de cima sem: antes do grupo de baixo', () => {
    it('sem ninguém em cima, usa o menor inteiro livre antes do grupo', () => {
      const bloco = [sub('A', 1, 3, 1), sub('B', 2, 3, 2), fixo('M', 3, 9)]
      const numeros = arrastar(bloco, 2, 0)
      expect(numeros).toEqual([n('M', 1)])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['M', 'A', 'B'])
      expect(arrastar(bloco, 2, 0, [...bloco, fixo('X', 4, 1)])).toEqual([n('M', 2)])
    })

    it('um inteiro só com subnúmeros não está livre; sem inteiro nem subnúmero livre, empurra o grupo de baixo', () => {
      const bloco = [sub('A', 1, 3, 1), sub('B', 2, 3, 2), fixo('M', 3, 9)]
      const todos = [...bloco, fixo('X', 4, 1), sub('Y', 5, 2, 4)]
      const numeros = arrastar(bloco, 2, 0, todos)
      expect(numeros).toEqual([n('M', 3, 1), n('A', 3, 2), n('B', 3, 3)])
      expect(ordem(aplicarNumeros(todos, numeros))).toEqual(['X', 'Y', 'M', 'A', 'B'])
    })

    it('com o inteiro do grupo em cima, ganha o maior subnúmero livre abaixo do de baixo', () => {
      const bloco = [fixo('G', 1, 3), sub('A', 2, 3, 4), fixo('M', 3, 9)]
      const numeros = arrastar(bloco, 2, 1)
      expect(numeros).toEqual([n('M', 3, 3)])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['G', 'M', 'A'])
      expect(arrastar(bloco, 2, 1, [...bloco, sub('X', 4, 3, 3)])).toEqual([n('M', 3, 2)])
    })

    it('com um inteiro menor em cima, um inteiro livre no meio vale antes do grupo', () => {
      const bloco = [fixo('U', 1, 1), sub('A', 2, 4, 1), fixo('M', 3, 9)]
      expect(arrastar(bloco, 2, 1)).toEqual([n('M', 2)])
      expect(arrastar(bloco, 2, 1, [...bloco, fixo('X', 4, 2), fixo('Y', 5, 3)])).toEqual([n('M', 4, 1), n('A', 4, 2)])
    })

    it('sem buraco, fica com o subnúmero do de baixo, e ele e os seguintes sobem, cada um com o seu desempate', () => {
      const bloco = [fixo('G', 1, 3), sub('A', 2, 3, 1), fixo('M', 3, 9)]
      const todos = [...bloco, sub('C', 4, 3, 2, { desempateNaRota: 1 }), sub('D', 5, 3, 4)]
      const numeros = arrastar(bloco, 2, 1, todos)
      expect(numeros).toEqual([n('M', 3, 1), n('A', 3, 2), n('C', 3, 3, 1)])
      expect(ordem(aplicarNumeros(todos, numeros))).toEqual(['G', 'M', 'A', 'C', 'D'])
    })

    it('o empurrão pode chegar a 999, e passar dele é null', () => {
      const ocupados = [fixo('X', 1, 1), fixo('Y', 2, 2)]
      const quase = grupo(998, 3)
      const numeros = arrastar([quase[0], fixo('M', 3, 9)], 1, 0, [...ocupados, ...quase, fixo('M', 3, 9)])
      expect(numeros).toHaveLength(999)
      expect(numeros?.[0]).toEqual(n('M', 3, 1))
      expect(numeros?.[998]).toEqual(n('G998', 3, 999))

      const cheio = grupo(999, 3)
      expect(arrastar([cheio[0], fixo('M', 3, 9)], 1, 0, [...ocupados, ...cheio, fixo('M', 3, 9)])).toBeNull()
    })
  })

  describe('grupo sem número', () => {
    const bloco = [fixo('S1', 1), fixo('S2', 2), fixo('S3', 3), fixo('A', 4, 1), fixo('B', 5, 9)]

    it.each([[0, 1], [2, 0], [2, 1], [1, 0]])('sem número solto dentro do grupo sem número: nada muda (%i → %i)', (de, para) => {
      expect(arrastar(bloco, de, para)).toEqual([])
    })

    it('sem número solto logo acima do primeiro numerado ganha número e desloca', () => {
      const numeros = arrastar(bloco, 0, 2)
      expect(numeros).toEqual([n('S1', 1), n('A', 2)])
      expect(ordem(aplicarNumeros(bloco, numeros))).toEqual(['S2', 'S3', 'S1', 'A', 'B'])
    })

    it('sem número solto entre numerados ganha o número entre eles', () => {
      expect(arrastar(bloco, 0, 3)).toEqual([n('S1', 2)])
    })

    it('sem número solto no fim ganha o seguinte do último', () => {
      expect(arrastar(bloco, 0, 4)).toEqual([n('S1', 10)])
    })

    it('sem número solto entre dois iguais ganha o número deles e o desempate do meio', () => {
      const comIguais = [fixo('S1', 1), fixo('A', 2, 4), fixo('B', 3, 4)]
      expect(arrastar(comIguais, 0, 1)).toEqual([n('A', 4, null, 1), n('S1', 4, null, 2), n('B', 4, null, 3)])
    })

    it.each([0, 1, 2, 3])('numerado solto no grupo sem número vai para a primeira posição numerada (para %i)', (para) => {
      const numeros = arrastar(bloco, 4, para)
      expect(numeros).toEqual([n('B', 1), n('A', 2)])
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
      expect(numeros).toEqual([n('S1', 3)])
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

describe('encaixe no dia', () => {
  // Em 5/10, quem visita no dia 5 é do dia e quem visita no dia 3 está pendente desde 3/10.
  const HOJE = '2026-10-05'
  const ONTEM = '2026-10-04'
  const deHoje = (id: string, numero: number, ordemNaRota?: number, campos: CamposDeTeste = {}) =>
    fixo(id, numero, ordemNaRota, campos)
  const pendente = (id: string, numero: number, ordemNaRota?: number, campos: CamposDeTeste = {}) =>
    fixo(id, numero, ordemNaRota, { diasDeVisita: [3], ...campos })
  // "Cinza": o pendente marcado ausente em dia anterior, que fica na seção do dia.
  const cinza = (id: string, numero: number, ordemNaRota?: number, campos: CamposDeTeste = {}) =>
    pendente(id, numero, ordemNaRota, { ultimaMarca: 'ausente', ultimaMarcaEm: ONTEM, ...campos })
  const em = (depoisDe?: string, data = HOJE) => (depoisDe === undefined ? { data } : { data, depoisDe })
  const encaixe = (depoisDe?: string, data = HOJE): CamposDeTeste => ({ encaixeNoDia: em(depoisDe, data) })
  const rota = (clientes: readonly ClienteNaRota[]) => rotas.rotaDeHojeFixa(clientes, HOJE)
  const ids = (clientes: readonly ClienteNaRota[]) => rota(clientes).itens.map((item) => item.cliente.id)

  describe('rotaDeHojeFixa', () => {
    const base = [deHoje('A', 1, 10), deHoje('B', 2, 20), deHoje('C', 3, 30), pendente('Q', 5), pendente('R', 6, 60)]

    it('põe o encaixado logo depois do cliente do depoisDe e o conta no bloco do dia', () => {
      const p = pendente('P', 4, 40, encaixe('B'))
      const { itens, inicioDosAtrasados } = rota([...base, p])
      expect(itens.map((item) => [item.cliente.id, item.encaixado])).toEqual([
        ['A', false], ['B', false], ['P', true], ['C', false], ['Q', false], ['R', false],
      ])
      expect(inicioDosAtrasados).toBe(4)
      // O estado não muda: o card continua mostrando "Visita pendente desde…".
      expect(itens[2]).toEqual({ cliente: p, estado: rotas.estadoNaRota(p, HOJE), encaixado: true })
      expect(itens[2].estado).toMatchObject({ situacao: 'pendente', atrasado: true })
      expect(itens[2].cliente).toBe(p)
    })

    it('sem depoisDe vai para o topo do bloco do dia, antes dos sem número', () => {
      expect(ids([deHoje('S', 9), ...base, pendente('P', 4, 40, encaixe())])).toEqual(['P', 'S', 'A', 'B', 'C', 'Q', 'R'])
    })

    it('o depoisDe pode ser outro encaixado, com a entrada em qualquer ordem', () => {
      const clientes = [
        ...base, pendente('P', 4, 80, encaixe('A')), pendente('O', 7, 70, encaixe('P')), pendente('N', 8, 40, encaixe('O')),
      ]
      expect(ids(clientes)).toEqual(['A', 'P', 'O', 'N', 'B', 'C', 'Q', 'R'])
      expect(ids([...clientes].reverse())).toEqual(['A', 'P', 'O', 'N', 'B', 'C', 'Q', 'R'])
    })

    it('dois presos ao mesmo cliente seguem compararPorOrdemNaRota, cada um com os seus presos logo depois', () => {
      const clientes = [
        ...base, pendente('P', 4, 50, encaixe('A')), pendente('O', 7, 7, encaixe('A')), pendente('N', 8, 1, encaixe('O')),
      ]
      expect(ids(clientes)).toEqual(['A', 'O', 'N', 'P', 'B', 'C', 'Q', 'R'])
      expect(ids([...clientes].reverse())).toEqual(['A', 'O', 'N', 'P', 'B', 'C', 'Q', 'R'])
    })

    it('encaixe de ontem ou de amanhã é ignorado: o cliente fica nos pendentes', () => {
      const clientes = [...base, pendente('P', 4, 40, encaixe('A', ONTEM)), pendente('O', 7, 70, encaixe('A', '2026-10-06'))]
      const { itens, inicioDosAtrasados } = rota(clientes)
      expect(itens.map((item) => [item.cliente.id, item.encaixado])).toEqual([
        ['A', false], ['B', false], ['C', false], ['Q', false], ['P', false], ['R', false], ['O', false],
      ])
      expect(inicioDosAtrasados).toBe(3)
    })

    it('cliente do dia com encaixe de hoje fica no lugar do número dele', () => {
      const { itens, inicioDosAtrasados } = rota([deHoje('A', 1, 10, encaixe('C')), deHoje('B', 2, 20), deHoje('C', 3, 30)])
      expect(itens.map((item) => [item.cliente.id, item.encaixado])).toEqual([['A', false], ['B', false], ['C', false]])
      expect(inicioDosAtrasados).toBe(-1)
    })

    it('quem não acha o depoisDe no bloco do dia vai para o fim dele, entre si pela ordem na rota', () => {
      const clientes = [
        ...base,
        deHoje('ARQ', 20, 15, { arquivado: true }),
        pendente('VENCIDO', 21, 25, encaixe('A', ONTEM)),
        pendente('O1', 22, 90, encaixe('ARQ')),
        pendente('O2', 23, 12, encaixe('VENCIDO')),
        pendente('O3', 24, 35, encaixe('NAO-EXISTE')),
        pendente('W', 28, 20, encaixe('O3')),
        pendente('X', 25, 44, encaixe('Y')),
        pendente('Y', 26, 33, encaixe('X')),
        pendente('Z', 27, undefined, encaixe('Z')),
      ]
      const esperado = ['A', 'B', 'C', 'Z', 'O2', 'W', 'Y', 'O3', 'X', 'O1', 'Q', 'VENCIDO', 'R']
      const { itens, inicioDosAtrasados } = rota(clientes)
      expect(itens.map((item) => item.cliente.id)).toEqual(esperado)
      expect(itens.map((item) => item.encaixado)).toEqual([...Array(3).fill(false), ...Array(7).fill(true), ...Array(3).fill(false)])
      expect(inicioDosAtrasados).toBe(10)
      expect(ids([...clientes].reverse())).toEqual(esperado)
    })

    it('encaixado visitado hoje continua no lugar do encaixe', () => {
      const p = pendente('P', 4, 40, { ...encaixe('A'), ultimoVisitado: HOJE })
      const { itens, inicioDosAtrasados } = rota([...base, p])
      expect(itens.map((item) => item.cliente.id)).toEqual(['A', 'P', 'B', 'C', 'Q', 'R'])
      expect(itens[1]).toEqual({ cliente: p, estado: rotas.estadoNaRota(p, HOJE), encaixado: true })
      expect(itens[1].estado).toMatchObject({ situacao: 'visitado', atrasado: true })
      expect(inicioDosAtrasados).toBe(4)
    })

    it('com todos os atrasados encaixados o início é -1', () => {
      const { itens, inicioDosAtrasados } = rota([deHoje('A', 1, 10), pendente('P', 4, 40, encaixe('A'))])
      expect(itens.map((item) => item.cliente.id)).toEqual(['A', 'P'])
      expect(inicioDosAtrasados).toBe(-1)
    })

    it('não altera a lista nem os clientes', () => {
      const clientes = [...base, pendente('P', 4, 40, encaixe('B')), pendente('O', 7, 70, encaixe('SUMIDO'))]
      const antes = structuredClone(clientes)
      rota(clientes)
      expect(clientes).toEqual(antes)
    })
  })

  describe('rotaDeHojeFixa com ausente de dia anterior', () => {
    const base = [deHoje('A', 1, 10), deHoje('B', 2, 20), pendente('P', 4, 5), pendente('Q', 5)]

    it('fica na seção do dia, na ordem do número, e o pendente sem marca continua nos pendentes', () => {
      const clientes = [...base, cinza('C15', 6, 15), cinza('C-sem', 7), cinza('C30', 8, 30)]
      const esperado = ['C-sem', 'A', 'C15', 'B', 'C30', 'Q', 'P']
      const { itens, inicioDosAtrasados } = rota(clientes)
      expect(itens.map((item) => item.cliente.id)).toEqual(esperado)
      expect(inicioDosAtrasados).toBe(5)
      expect(itens[2]).toEqual({ cliente: clientes[4], estado: rotas.estadoNaRota(clientes[4], HOJE), encaixado: false })
      expect(itens[2].estado).toMatchObject({ situacao: 'pendente', atrasado: true, ausenteEm: ONTEM })
      expect(ids([...clientes].reverse())).toEqual(esperado)
    })

    it('ausente antes da data agendada continua nos pendentes: a ausência foi de outra visita', () => {
      const { itens, inicioDosAtrasados } = rota([...base, cinza('OUTRA', 6, 15, { ultimaMarcaEm: '2026-10-02' })])
      expect(itens.map((item) => item.cliente.id)).toEqual(['A', 'B', 'Q', 'P', 'OUTRA'])
      expect(inicioDosAtrasados).toBe(2)
    })

    it('com todos os atrasados em cinza o início é -1, com ou sem cliente do dia', () => {
      expect(rota([deHoje('A', 1, 10), cinza('C', 6, 5)]).inicioDosAtrasados).toBe(-1)
      expect(rota([cinza('C', 6, 5)]).inicioDosAtrasados).toBe(-1)
    })

    it('encaixe de hoje é ignorado: fica no lugar do número dele', () => {
      const { itens, inicioDosAtrasados } = rota([...base, cinza('C', 6, 15, encaixe('B'))])
      expect(itens.map((item) => [item.cliente.id, item.encaixado])).toEqual([
        ['A', false], ['C', false], ['B', false], ['Q', false], ['P', false],
      ])
      expect(inicioDosAtrasados).toBe(3)
    })

    it.each([
      [['marcarVisitado']], [['marcarAusente']], [['marcarAusente', 'marcarVisitado']],
    ] satisfies [('marcarVisitado' | 'marcarAusente')[]][])('marcado hoje (%j), continua no mesmo lugar da seção do dia', (marcas) => {
      const c = cinza('C', 6, 15)
      const marcado = marcas.reduce((atual, marca) => aplicar(atual, rotas[marca](atual, HOJE)), c)
      const { itens, inicioDosAtrasados } = rota([...base, marcado])
      expect(itens.map((item) => item.cliente.id)).toEqual(['A', 'C', 'B', 'Q', 'P'])
      expect(itens[1].estado).toMatchObject({ situacao: marcas.at(-1) === 'marcarVisitado' ? 'visitado' : 'pendente', ausenteEm: ONTEM })
      expect(inicioDosAtrasados).toBe(3)
    })

    it('pendente sem ausência, marcado Ausente hoje, fica nos pendentes hoje e na seção do dia amanhã', () => {
      const p = pendente('P', 4, 15)
      // Amanhã, dia 6: A e B visitam no dia 6.
      const clientes = [
        deHoje('A', 1, 10, { diasDeVisita: [5, 6] }), deHoje('B', 2, 20, { diasDeVisita: [5, 6] }), pendente('Q', 5),
        aplicar(p, rotas.marcarAusente(p, HOJE)),
      ]
      const deHojeFixa = rota(clientes)
      expect(deHojeFixa.itens.map((item) => item.cliente.id)).toEqual(['A', 'B', 'Q', 'P'])
      expect(deHojeFixa.inicioDosAtrasados).toBe(2)
      const deAmanha = rotas.rotaDeHojeFixa(clientes, '2026-10-06')
      expect(deAmanha.itens.map((item) => item.cliente.id)).toEqual(['A', 'P', 'B', 'Q'])
      expect(deAmanha.inicioDosAtrasados).toBe(3)
    })

    it('encaixado de hoje, marcado Ausente hoje, continua no encaixe', () => {
      const p = pendente('E', 4, 1, encaixe('B'))
      const { itens, inicioDosAtrasados } = rota([...base, aplicar(p, rotas.marcarAusente(p, HOJE))])
      expect(itens.map((item) => [item.cliente.id, item.encaixado])).toEqual([
        ['A', false], ['B', false], ['E', true], ['Q', false], ['P', false],
      ])
      expect(itens[2].estado).toMatchObject({ ausenteHoje: true, ausenteEm: null })
      expect(inicioDosAtrasados).toBe(3)
    })
  })

  describe('arrasteNaRotaDeHoje', () => {
    const n = (clienteId: string, ordemNaRota: number): rotas.NumeroNaRota =>
      ({ clienteId, ordemNaRota, subOrdemNaRota: null, desempateNaRota: null })
    const arrastar = (clientes: readonly ClienteNaRota[], de: number, para: number) => {
      const { itens, inicioDosAtrasados } = rota(clientes)
      return rotas.arrasteNaRotaDeHoje(itens, inicioDosAtrasados, de, para, clientes, HOJE)
    }
    type Resultado = ReturnType<typeof rotas.arrasteNaRotaDeHoje>
    // Os testes não usam subnúmero nem desempate: basta gravar o número inteiro.
    const gravar = (clientes: readonly ClienteNaRota[], resultado: Resultado) =>
      clientes.map((c) => {
        const novo = { ...c }
        const alteracao = resultado.encaixes.find((encaixe) => encaixe.clienteId === c.id)
        if (alteracao?.encaixeNoDia === null) delete novo.encaixeNoDia
        else if (alteracao) novo.encaixeNoDia = alteracao.encaixeNoDia
        const numero = resultado.numeros?.find((item) => item.clienteId === c.id)
        if (numero) novo.ordemNaRota = numero.ordemNaRota
        return novo
      })
    const mover = (lista: readonly string[], de: number, para: number) => {
      const nova = [...lista]
      const [movido] = nova.splice(de, 1)
      nova.splice(para, 0, movido)
      return nova
    }
    // Depois de gravar, a rota de hoje mostra o que o dono soltou.
    const ficaOndeSoltou = (clientes: readonly ClienteNaRota[], de: number, para: number) => {
      const resultado = arrastar(clientes, de, para)
      expect(ids(gravar(clientes, resultado))).toEqual(mover(ids(clientes), de, para))
      return resultado
    }
    const nada = { numeros: [], encaixes: [] }

    // A B C | P Q R, início 3.
    const base = [
      deHoje('A', 1, 10), deHoje('B', 2, 20), deHoje('C', 3, 30), pendente('P', 4, 40), pendente('Q', 5, 50), pendente('R', 6, 60),
    ]

    describe('pendente solto no bloco do dia', () => {
      it('encaixa com data de hoje e depoisDe do cliente de cima', () => {
        expect(ficaOndeSoltou(base, 3, 1)).toStrictEqual({ numeros: [], encaixes: [{ clienteId: 'P', encaixeNoDia: em('A') }] })
      })

      it('no topo, sem depoisDe', () => {
        const resultado = ficaOndeSoltou(base, 4, 0)
        expect(resultado).toStrictEqual({ numeros: [], encaixes: [{ clienteId: 'Q', encaixeNoDia: { data: HOJE } }] })
        expect(resultado.encaixes[0].encaixeNoDia).not.toHaveProperty('depoisDe')
      })

      it('em para = início − 1 ainda é o bloco do dia', () => {
        expect(ficaOndeSoltou(base, 5, 2)).toStrictEqual({ numeros: [], encaixes: [{ clienteId: 'R', encaixeNoDia: em('B') }] })
      })

      it('o encaixado logo abaixo com o mesmo depoisDe passa a ficar depois do arrastado', () => {
        // A P B C | Q R
        const clientes = [...base.filter((c) => c.id !== 'P'), pendente('P', 4, 40, encaixe('A'))]
        expect(ficaOndeSoltou(clientes, 4, 1)).toStrictEqual({
          numeros: [], encaixes: [{ clienteId: 'Q', encaixeNoDia: em('A') }, { clienteId: 'P', encaixeNoDia: em('Q') }],
        })
      })

      it('no topo, acima de um encaixado sem depoisDe, ele passa a ficar depois do arrastado', () => {
        // P A B C | Q R
        const clientes = [...base.filter((c) => c.id !== 'P'), pendente('P', 4, 40, encaixe())]
        expect(ficaOndeSoltou(clientes, 4, 0)).toStrictEqual({
          numeros: [], encaixes: [{ clienteId: 'Q', encaixeNoDia: { data: HOJE } }, { clienteId: 'P', encaixeNoDia: em('Q') }],
        })
      })

      it('o de baixo não muda quando é do dia, mesmo com um encaixe gravado que é ignorado', () => {
        const clientes = base.map((c) => (c.id === 'B' ? { ...c, ...encaixe('A') } : c))
        expect(ficaOndeSoltou(clientes, 3, 1)).toStrictEqual({ numeros: [], encaixes: [{ clienteId: 'P', encaixeNoDia: em('A') }] })
      })

      it('quem aponta para um pendente não encaixado não muda quando ele é encaixado', () => {
        // A B C O | P: O aponta para P, que está nos pendentes, e fica no fim do bloco do dia.
        const clientes = [deHoje('A', 1, 10), deHoje('B', 2, 20), deHoje('C', 3, 30), pendente('O', 7, 70, encaixe('P')), pendente('P', 4, 40)]
        expect(arrastar(clientes, 4, 1)).toStrictEqual({ numeros: [], encaixes: [{ clienteId: 'P', encaixeNoDia: em('A') }] })
      })

      it('o de baixo não muda quando é encaixado com outro depoisDe', () => {
        // A B C O | P Q R: O não acha o seu depoisDe e fica no fim do bloco do dia.
        const clientes = [...base, pendente('O', 7, 70, encaixe('SUMIDO'))]
        expect(ficaOndeSoltou(clientes, 4, 3)).toStrictEqual({ numeros: [], encaixes: [{ clienteId: 'P', encaixeNoDia: em('C') }] })
      })
    })

    describe('encaixado solto no bloco do dia', () => {
      // A X Y B C | P, com Y preso a X.
      const comPresos = [
        deHoje('A', 1, 10), deHoje('B', 2, 20), deHoje('C', 3, 30),
        pendente('X', 7, 70, encaixe('A')), pendente('Y', 8, 80, encaixe('X')), pendente('P', 4, 40),
      ]

      it('ganha o depoisDe do de cima, e quem estava preso a ele herda o depoisDe antigo dele', () => {
        expect(ficaOndeSoltou(comPresos, 1, 3)).toStrictEqual({
          numeros: [], encaixes: [{ clienteId: 'X', encaixeNoDia: em('B') }, { clienteId: 'Y', encaixeNoDia: em('A') }],
        })
      })

      it('no topo, sem depoisDe', () => {
        expect(ficaOndeSoltou(comPresos, 1, 0)).toStrictEqual({
          numeros: [], encaixes: [{ clienteId: 'X', encaixeNoDia: { data: HOJE } }, { clienteId: 'Y', encaixeNoDia: em('A') }],
        })
      })

      it('logo depois do que estava preso a ele', () => {
        expect(ficaOndeSoltou(comPresos, 1, 2)).toStrictEqual({
          numeros: [], encaixes: [{ clienteId: 'X', encaixeNoDia: em('Y') }, { clienteId: 'Y', encaixeNoDia: em('A') }],
        })
      })

      it('o preso a um encaixado do topo herda o topo, sem depoisDe', () => {
        // X Y A B C | P
        const clientes = comPresos.map((c) => (c.id === 'X' ? { ...c, ...encaixe() } : c))
        const resultado = ficaOndeSoltou(clientes, 0, 2)
        expect(resultado).toStrictEqual({
          numeros: [], encaixes: [{ clienteId: 'X', encaixeNoDia: em('A') }, { clienteId: 'Y', encaixeNoDia: { data: HOJE } }],
        })
        expect(resultado.encaixes[1].encaixeNoDia).not.toHaveProperty('depoisDe')
      })

      it('em para = início − 1 ainda é o bloco do dia', () => {
        expect(ficaOndeSoltou(comPresos, 1, 4)).toStrictEqual({
          numeros: [], encaixes: [{ clienteId: 'X', encaixeNoDia: em('C') }, { clienteId: 'Y', encaixeNoDia: em('A') }],
        })
      })

      it('acima de outro encaixado com o mesmo depoisDe, esse passa a ficar depois dele', () => {
        // A X Y B C | P; Y sobe para logo depois de A.
        expect(ficaOndeSoltou(comPresos, 2, 1)).toStrictEqual({
          numeros: [], encaixes: [{ clienteId: 'Y', encaixeNoDia: em('A') }, { clienteId: 'X', encaixeNoDia: em('Y') }],
        })
      })

      it('preso a ele mesmo, aparece uma vez só', () => {
        // A B C Z | P: Z não acha o depoisDe e fica no fim do bloco do dia.
        const clientes = [deHoje('A', 1, 10), deHoje('B', 2, 20), deHoje('C', 3, 30), pendente('Z', 9, 90, encaixe('Z')), pendente('P', 4, 40)]
        expect(ficaOndeSoltou(clientes, 3, 0)).toStrictEqual({ numeros: [], encaixes: [{ clienteId: 'Z', encaixeNoDia: { data: HOJE } }] })
      })
    })

    describe('encaixado solto no bloco de pendentes', () => {
      // A X Y B C | P Q, com Y preso a X.
      const comPresos = [
        deHoje('A', 1, 10), deHoje('B', 2, 20), deHoje('C', 3, 30),
        pendente('X', 7, 45, encaixe('A')), pendente('Y', 8, 80, encaixe('X')), pendente('P', 4, 40), pendente('Q', 5, 50),
      ]

      it.each([5, 6])('perde o encaixe, e quem estava preso a ele herda o depoisDe antigo dele (para %i)', (para) => {
        const resultado = arrastar(comPresos, 1, para)
        expect(resultado).toStrictEqual({
          numeros: [], encaixes: [{ clienteId: 'X', encaixeNoDia: null }, { clienteId: 'Y', encaixeNoDia: em('A') }],
        })
        // De volta aos pendentes, ele fica no lugar do número dele.
        expect(ids(gravar(comPresos, resultado))).toEqual(['A', 'Y', 'B', 'C', 'P', 'X', 'Q'])
      })

      it('só os encaixados de hoje herdam: um encaixe de ontem ou um ignorado apontando para ele fica como está', () => {
        // A X B C | Q
        const clientes = [
          deHoje('A', 1, 10), deHoje('B', 2, 20, encaixe('X')), deHoje('C', 3, 30),
          pendente('X', 7, 70, encaixe('A')), pendente('Q', 5, 50, encaixe('X', ONTEM)),
        ]
        expect(arrastar(clientes, 1, 4)).toStrictEqual({ numeros: [], encaixes: [{ clienteId: 'X', encaixeNoDia: null }] })
      })
    })

    describe('cliente do dia', () => {
      it.each([3, 5])('solto no bloco de pendentes, nada muda (para %i)', (para) => {
        expect(arrastar(base, 0, para)).toStrictEqual(nada)
      })

      // A X B C | P, com X preso a A.
      const comEncaixado = [deHoje('A', 1, 10), deHoje('B', 2, 20), deHoje('C', 3, 30), pendente('X', 7, 70, encaixe('A')), pendente('P', 4, 40)]

      it('no bloco do dia, o número sai do bloco sem os encaixados', () => {
        expect(ficaOndeSoltou(comEncaixado, 3, 2)).toStrictEqual({ numeros: [n('C', 11)], encaixes: [] })
      })

      it('solto entre um cliente e o encaixado preso a ele, fica depois do encaixado', () => {
        const resultado = arrastar(comEncaixado, 3, 1)
        expect(resultado).toStrictEqual({ numeros: [n('C', 11)], encaixes: [] })
        expect(ids(gravar(comEncaixado, resultado))).toEqual(['A', 'X', 'C', 'B', 'P'])
      })

      it('os encaixados presos a ele vão junto', () => {
        const resultado = arrastar(comEncaixado, 0, 2)
        expect(resultado).toStrictEqual({ numeros: [n('A', 21)], encaixes: [] })
        expect(ids(gravar(comEncaixado, resultado))).toEqual(['B', 'A', 'X', 'C', 'P'])
      })

      it('trocar de lado só com um encaixado não muda nada', () => {
        expect(arrastar(comEncaixado, 2, 1)).toStrictEqual(nada)
      })

      it('o número livre é conferido em todos os clientes', () => {
        const clientes = [...comEncaixado, deHoje('FORA', 9, 11, { diasDeVisita: [20] })]
        expect(arrastar(clientes, 3, 2)).toStrictEqual({ numeros: [n('C', 12)], encaixes: [] })
      })
    })

    describe('ausente de dia anterior, na seção do dia', () => {
      // A C B | P Q, com C ausente ontem.
      const comCinza = (campos: CamposDeTeste = {}) => [
        deHoje('A', 1, 10), cinza('C', 6, 15, campos), deHoje('B', 2, 20), pendente('P', 4, 40), pendente('Q', 5, 50),
      ]

      it('pendente solto logo abaixo dele ganha o depoisDe dele', () => {
        expect(ficaOndeSoltou(comCinza(), 3, 2)).toStrictEqual({ numeros: [], encaixes: [{ clienteId: 'P', encaixeNoDia: em('C') }] })
      })

      describe.each([
        ['sem encaixe', {}], ['com encaixe de hoje, que é ignorado', encaixe('A')],
      ])('%s', (_caso, campos) => {
        it('arrastado na seção do dia ganha número', () => {
          expect(ficaOndeSoltou(comCinza(campos), 1, 2)).toStrictEqual({ numeros: [n('C', 21)], encaixes: [] })
          expect(ficaOndeSoltou(comCinza(campos), 1, 0)).toStrictEqual({ numeros: [n('C', 1)], encaixes: [] })
        })

        it.each([3, 4])('solto nos pendentes não grava nada (para %i)', (para) => {
          expect(ids(comCinza(campos))[1]).toBe('C')
          expect(arrastar(comCinza(campos), 1, para)).toStrictEqual(nada)
        })
      })
    })

    describe('pendente no bloco de pendentes', () => {
      // A X B | P Q R, com X preso a A.
      const clientes = [
        deHoje('A', 1, 1), deHoje('B', 2, 20), pendente('X', 7, 70, encaixe('A')),
        pendente('P', 4, 40), pendente('Q', 5, 50), pendente('R', 6, 60),
      ]

      it('usa numerosDoArraste do bloco de pendentes, com os números de todos', () => {
        const resultado = ficaOndeSoltou(clientes, 5, 3)
        expect(resultado).toStrictEqual({ numeros: [n('R', 2)], encaixes: [] })
        const pendentes = clientes.filter((c) => ['P', 'Q', 'R'].includes(c.id))
        expect(resultado.numeros).toEqual(rotas.numerosDoArraste(pendentes, 2, 0, clientes))
      })

      it('em para = início fica no topo dos pendentes', () => {
        expect(ficaOndeSoltou(base, 5, 3)).toStrictEqual({ numeros: [n('R', 1)], encaixes: [] })
      })
    })

    it('sem bloco de pendentes, tudo é bloco do dia', () => {
      // A X B, com X preso a A e início -1.
      const clientes = [deHoje('A', 1, 10), deHoje('B', 2, 20), pendente('X', 7, 70, encaixe('A'))]
      expect(rota(clientes).inicioDosAtrasados).toBe(-1)
      expect(ficaOndeSoltou(clientes, 1, 2)).toStrictEqual({ numeros: [], encaixes: [{ clienteId: 'X', encaixeNoDia: em('B') }] })
      expect(arrastar(clientes, 0, 2)).toStrictEqual({ numeros: [n('A', 21)], encaixes: [] })
      expect(arrastar([deHoje('A', 1, 10), deHoje('B', 2, 20)], 1, 0)).toStrictEqual({ numeros: [n('B', 1)], encaixes: [] })
    })

    it('quando o número passaria de 9999, numeros é null nos dois blocos', () => {
      expect(arrastar([deHoje('A', 1, 9998), deHoje('B', 2, 9999)], 0, 1)).toStrictEqual({ numeros: null, encaixes: [] })
      expect(arrastar([pendente('P', 1, 9998), pendente('Q', 2, 9999)], 0, 1)).toStrictEqual({ numeros: null, encaixes: [] })
    })

    describe('solto no separador: soltoNoFimDoDia', () => {
      const noFim = (clientes: readonly ClienteNaRota[], de: number, para = -1) => {
        const { itens, inicioDosAtrasados } = rota(clientes)
        return rotas.arrasteNaRotaDeHoje(itens, inicioDosAtrasados, de, para, clientes, HOJE, true)
      }

      it.each([-1, 0, 5, 99])('pendente fica depois do último do bloco do dia, com qualquer para (%i)', (para) => {
        const resultado = noFim(base, 4, para)
        expect(resultado).toStrictEqual({ numeros: [], encaixes: [{ clienteId: 'Q', encaixeNoDia: em('C') }] })
        const depois = rota(gravar(base, resultado))
        expect(depois.itens.map((item) => item.cliente.id)).toEqual(['A', 'B', 'C', 'Q', 'P', 'R'])
        expect(depois.inicioDosAtrasados).toBe(4)
      })

      it('o primeiro pendente também: muda de bloco sem mudar de índice', () => {
        const resultado = noFim(base, 3)
        expect(resultado).toStrictEqual({ numeros: [], encaixes: [{ clienteId: 'P', encaixeNoDia: em('C') }] })
        expect(rota(gravar(base, resultado)).inicioDosAtrasados).toBe(4)
      })

      it('depois do último, mesmo que ele seja um encaixado', () => {
        // A B C X | P Q R, com X preso a C.
        const clientes = [...base, pendente('X', 7, 70, encaixe('C'))]
        expect(noFim(clientes, 5)).toStrictEqual({ numeros: [], encaixes: [{ clienteId: 'Q', encaixeNoDia: em('X') }] })
      })

      it('sem cliente do dia, o pendente vai para o topo, sem depoisDe', () => {
        const clientes = [pendente('P', 4, 40), pendente('Q', 5, 50)]
        expect(noFim(clientes, 1)).toStrictEqual({ numeros: [], encaixes: [{ clienteId: 'Q', encaixeNoDia: { data: HOJE } }] })
      })

      it('encaixado vai para o fim do bloco do dia, e quem estava preso a ele herda o depoisDe antigo dele', () => {
        // A X Y B C | P, com Y preso a X.
        const clientes = [
          deHoje('A', 1, 10), deHoje('B', 2, 20), deHoje('C', 3, 30),
          pendente('X', 7, 70, encaixe('A')), pendente('Y', 8, 80, encaixe('X')), pendente('P', 4, 40),
        ]
        const resultado = noFim(clientes, 1)
        expect(resultado).toStrictEqual({
          numeros: [], encaixes: [{ clienteId: 'X', encaixeNoDia: em('C') }, { clienteId: 'Y', encaixeNoDia: em('A') }],
        })
        expect(ids(gravar(clientes, resultado))).toEqual(['A', 'Y', 'B', 'C', 'X', 'P'])
      })

      it('encaixado que já é o último do bloco do dia: nada muda', () => {
        // A B X | P, com X preso a B.
        const clientes = [deHoje('A', 1, 10), deHoje('B', 2, 20), pendente('X', 7, 70, encaixe('B')), pendente('P', 4, 40)]
        expect(noFim(clientes, 2)).toStrictEqual(nada)
      })

      it('cliente do dia vai para a última posição entre os não encaixados, com os presos a ele', () => {
        // A X B C | P, com X preso a A.
        const clientes = [deHoje('A', 1, 10), deHoje('B', 2, 20), deHoje('C', 3, 30), pendente('X', 7, 70, encaixe('A')), pendente('P', 4, 40)]
        const resultado = noFim(clientes, 0)
        expect(resultado).toStrictEqual({ numeros: [n('A', 31)], encaixes: [] })
        expect(ids(gravar(clientes, resultado))).toEqual(['B', 'C', 'A', 'X', 'P'])
      })

      it('cliente do dia que já é o último entre os não encaixados: nada muda, mesmo com um encaixado depois dele', () => {
        // A B C X | P, com X preso a C.
        const clientes = [deHoje('A', 1, 10), deHoje('B', 2, 20), deHoje('C', 3, 30), pendente('X', 7, 70, encaixe('C')), pendente('P', 4, 40)]
        expect(noFim(clientes, 2)).toStrictEqual(nada)
        expect(noFim(base, 2)).toStrictEqual(nada)
      })

      it('quando o número passaria de 9999, numeros é null', () => {
        const clientes = [deHoje('A', 1, 9998), deHoje('B', 2, 9999), pendente('P', 4, 40)]
        expect(noFim(clientes, 0)).toStrictEqual({ numeros: null, encaixes: [] })
      })

      it.each([-1, 6, 1.5, NaN])('de inválido (%s): nada muda', (de) => {
        expect(noFim(base, de, 0)).toStrictEqual(nada)
      })

      it('sem o parâmetro, vale o para', () => {
        expect(arrastar(base, 4, 1)).toStrictEqual({ numeros: [], encaixes: [{ clienteId: 'Q', encaixeNoDia: em('A') }] })
      })
    })

    describe('arraste sem efeito', () => {
      // A B C O | P, com O no fim do bloco do dia sem achar o depoisDe.
      const clientes = [deHoje('A', 1, 10), deHoje('B', 2, 20), deHoje('C', 3, 30), pendente('O', 7, 70, encaixe('SUMIDO')), pendente('P', 4, 40)]

      it.each([0, 3, 4])('soltar no mesmo lugar: nada muda (%i)', (indice) => {
        expect(arrastar(clientes, indice, indice)).toStrictEqual(nada)
      })

      it.each([
        [0, 5], [-1, 1], [0, 1.5], [5, 0], [1, -1], [1.5, 0], [NaN, 1], [1, NaN], [Infinity, 1], [1, Infinity],
      ])('índices inválidos de %s para %s: nada muda', (de, para) => {
        expect(arrastar(clientes, de, para)).toStrictEqual(nada)
      })

      it('lista vazia: nada muda', () => {
        expect(rotas.arrasteNaRotaDeHoje([], -1, 0, 0, [], HOJE)).toStrictEqual(nada)
      })

      it('não altera os itens nem os clientes', () => {
        const { itens, inicioDosAtrasados } = rota(clientes)
        const antesDosItens = structuredClone(itens)
        const antesDosClientes = structuredClone(clientes)
        rotas.arrasteNaRotaDeHoje(itens, inicioDosAtrasados, 3, 0, clientes, HOJE)
        rotas.arrasteNaRotaDeHoje(itens, inicioDosAtrasados, 0, 2, clientes, HOJE)
        expect(itens).toEqual(antesDosItens)
        expect(clientes).toEqual(antesDosClientes)
      })
    })
  })
})
