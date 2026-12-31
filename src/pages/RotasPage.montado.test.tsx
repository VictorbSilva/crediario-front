// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { KeyboardSensor, MouseSensor, TouchSensor } from '@dnd-kit/core'
import type { DndContext } from '@dnd-kit/core'
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers'
import { verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { SortableContext } from '@dnd-kit/sortable'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClientesContextValue } from '@/data/clientes-context'
import { instalarDialogo } from '@/test/dialogo'
import type { Cliente } from '@/types/cliente'
import { RotasPage } from './RotasPage'

// O `RotasPage.test.ts` cobre a virada do mês sem montar nada. Aqui a página monta,
// e o DndContext de verdade é embrulhado só para guardar as props que a página passa:
// o arraste em si é da biblioteca; o que se testa é o que a página grava ao soltar.

type PropsDoDnd = ComponentProps<typeof DndContext>

const simulado = vi.hoisted(() => ({
  clientes: {} as ClientesContextValue,
  dnd: null as unknown,
  ordenavel: null as unknown,
  // Liga o isOver do separador sem arrastar de verdade: no jsdom não há geometria para isso.
  sobreOFim: false,
  // O transform que o dnd-kit daria a cada item, por id: no jsdom ele é sempre nulo.
  deslocamentos: {} as Record<string, { x: number; y: number; scaleX: number; scaleY: number }>,
  ordenaveis: [] as { id: unknown; disabled: unknown }[],
}))

vi.mock('@/data/useClientes', () => ({ useClientes: () => simulado.clientes }))
vi.mock('@dnd-kit/core', async (importOriginal) => {
  const real = await importOriginal<typeof import('@dnd-kit/core')>()
  const { createElement } = await import('react')
  return {
    ...real,
    DndContext: (props: ComponentProps<typeof real.DndContext>) => {
      simulado.dnd = props
      return createElement(real.DndContext, props)
    },
  }
})
vi.mock('@dnd-kit/sortable', async (importOriginal) => {
  const real = await importOriginal<typeof import('@dnd-kit/sortable')>()
  const { createElement } = await import('react')
  return {
    ...real,
    SortableContext: (props: ComponentProps<typeof real.SortableContext>) => {
      simulado.ordenavel = props
      return createElement(real.SortableContext, props)
    },
    useSortable: (argumentos: Parameters<typeof real.useSortable>[0]) => {
      simulado.ordenaveis.push({ id: argumentos.id, disabled: argumentos.disabled })
      const ordenavel = real.useSortable(argumentos)
      return {
        ...ordenavel,
        isOver: (argumentos.id === 'fim-do-dia' && simulado.sobreOFim) || ordenavel.isOver,
        transform: simulado.deslocamentos[String(argumentos.id)] ?? ordenavel.transform,
      }
    },
  }
})

// `rotaDesde` é gravado pelo cadastro junto com os dias de visita. Sem ele, um dia do mês
// anterior que já passou contaria como visita perdida.
function cliente(id: string, numero: number, nome: string, extras: Partial<Cliente> = {}): Cliente {
  return {
    id, numero, nome, nomeBusca: nome.toLowerCase(), cadastradoEm: '2026-08-01', criadoEm: null,
    atualizadoEm: null, atualizadoPor: 'x', pendente: false, rotaDesde: '2026-10-01', ...extras,
  }
}

const HOJE = '2026-10-15'
const ANA = cliente('ana', 12, 'Ana Lima', { diasDeVisita: [15, 20], endereco: 'Rua A, 10' })
const BIA = cliente('bia', 13, 'Bia Souza', {
  diasDeVisita: [15], ordemPorDia: { '15': 500 }, ultimoVisitado: HOJE, ultimaMarca: 'visitado', ultimaMarcaEm: HOJE,
})
const CAIO = cliente('caio', 14, 'Caio Reis', { diasDeVisita: [15], ultimaMarca: 'ausente', ultimaMarcaEm: HOJE })
const DAVI = cliente('davi', 15, 'Davi Melo', { diasDeVisita: [10] })
const EVA = cliente('eva', 16, 'Eva Nunes', { diasDeVisita: [10], ultimoVisitado: '2026-10-10' })
const FABI = cliente('fabi', 17, 'Fabi Arquivada', { diasDeVisita: [15], arquivado: true })
const GIL = cliente('gil', 18, 'Gil Prado', { diasDeVisita: [20], pendente: true })
const TODOS = [ANA, BIA, CAIO, DAVI, EVA, FABI, GIL]

function n(clienteId: string, ordemNaRota: number | null, subOrdemNaRota: number | null = null, desempateNaRota: number | null = null) {
  return { clienteId, ordemNaRota, subOrdemNaRota, desempateNaRota }
}

function estado(clientes: Cliente[], extras: Partial<ClientesContextValue> = {}): ClientesContextValue {
  return {
    clientes, ativos: clientes, arquivados: [], carregando: false, erro: null, pendentes: 0,
    doCache: false, estadoSync: 'sincronizado', confianca: 'confiavel', falhas: [],
    descartarFalha: vi.fn(), criarCliente: vi.fn(), editarCliente: vi.fn(() => true),
    alternarArquivo: vi.fn(), marcarNaRota: vi.fn(), definirOrdensNaRota: vi.fn(), definirEncaixesNoDia: vi.fn(),
    definirProximaCobranca: vi.fn(), removerProximaCobranca: vi.fn(), ...extras,
  }
}

function montar() {
  return render(
    <MemoryRouter>
      <RotasPage />
    </MemoryRouter>,
  )
}

function dnd(): PropsDoDnd {
  if (!simulado.dnd) throw new Error('DndContext não montou')
  return simulado.dnd as PropsDoDnd
}

/** Os itens da rota na ordem da tela, com o separador onde ele estiver. */
function ordem(): string[] {
  return screen.getAllByRole('listitem').map((li) =>
    li.textContent?.startsWith('Visitas de dias anteriores')
      ? '— atrasados —'
      : (/· (\S+)/.exec(li.textContent ?? '')?.[1] ?? '?'),
  )
}

function item(nome: string): HTMLElement {
  const li = screen.getAllByRole('listitem').find((el) => el.textContent?.includes(nome))
  if (!li) throw new Error(`Sem ${nome} na rota`)
  return li
}

function kpi(rotulo: string): string | null | undefined {
  return screen.getByText(rotulo, { selector: 'div' }).nextElementSibling?.textContent
}

function soltar(ativo: string, sobre: string | null) {
  act(() => {
    dnd().onDragEnd?.({ active: { id: ativo }, over: sobre === null ? null : { id: sobre } } as never)
  })
}

function escolherDia(rotulo: RegExp) {
  fireEvent.click(screen.getByRole('button', { name: rotulo }))
}

beforeAll(() => {
  instalarDialogo()
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 15, 9))
  simulado.clientes = estado(TODOS)
  simulado.dnd = null
  simulado.ordenavel = null
  simulado.sobreOFim = false
  simulado.deslocamentos = {}
  simulado.ordenaveis = []
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('RotasPage — rota de hoje', () => {
  it('sem ninguém numerado, cada bloco vai pelo número do cliente, e ordemPorDia não vale mais', () => {
    montar()

    expect(screen.getByRole('heading', { name: 'Rota de hoje · 15/10/2026' })).toBeTruthy()
    // Eva visitou na data agendada (fora da rota); Fabi está arquivada. Bia tem ordemPorDia 500.
    expect(ordem()).toEqual(['Ana', 'Bia', 'Caio', '— atrasados —', 'Davi'])
  })

  it('em cada bloco, primeiro os sem número e depois os numerados; número baixo não tira ninguém do bloco', () => {
    const KAI = cliente('kai', 30, 'Kai Rocha', { diasDeVisita: [11] })
    simulado.clientes = estado([{ ...ANA, ordemNaRota: 50 }, { ...BIA, ordemNaRota: 7 }, CAIO, { ...DAVI, ordemNaRota: 1 }, KAI])
    montar()

    expect(ordem()).toEqual(['Caio', 'Bia', 'Ana', '— atrasados —', 'Kai', 'Davi'])
  })

  it('os KPIs contam a rota de hoje, e "atrasado" é visita, não parcela', () => {
    montar()

    expect(kpi('Na rota')).toBe('4')
    expect(kpi('Visitados')).toBe('1')
    expect(kpi('Ausentes')).toBe('1')
    expect(kpi('Visitas atrasadas')).toBe('1')
    expect(within(item('Davi')).getByText('Visita pendente desde 10/10/2026')).toBeTruthy()
  })

  describe('com um ausente de dia anterior', () => {
    // Agendado para 10/10, ausente ontem. Davi, também de 10/10, não teve marca nenhuma.
    const LIA = cliente('lia', 20, 'Lia Costa', { diasDeVisita: [10], ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-14' })
    const marcadaHoje = { ultimaMarcaEm: HOJE, ausenteAnterior: '2026-10-14' }

    it('ele fica na seção do dia, e o atrasado sem marca abaixo do separador', () => {
      simulado.clientes = estado([ANA, DAVI, LIA])
      montar()

      expect(ordem()).toEqual(['Ana', 'Lia', '— atrasados —', 'Davi'])
      expect(within(item('Lia')).getByText('Ausente em 14/10/2026')).toBeTruthy()
    })

    it('conta em Ausentes, e não em Visitas atrasadas', () => {
      simulado.clientes = estado([ANA, DAVI, LIA])
      montar()

      expect(kpi('Na rota')).toBe('3')
      expect(kpi('Ausentes')).toBe('1')
      expect(kpi('Visitas atrasadas')).toBe('1')
    })

    it('ausente de novo hoje conta uma vez só', () => {
      simulado.clientes = estado([DAVI, { ...LIA, ...marcadaHoje }])
      montar()

      expect(kpi('Ausentes')).toBe('1')
      expect(kpi('Visitas atrasadas')).toBe('1')
    })

    it('visitado hoje conta só em Visitados', () => {
      simulado.clientes = estado([DAVI, { ...LIA, ...marcadaHoje, ultimaMarca: 'visitado', ultimoVisitado: HOJE }])
      montar()

      expect(kpi('Visitados')).toBe('1')
      expect(kpi('Ausentes')).toBe('0')
      expect(kpi('Visitas atrasadas')).toBe('1')
    })

    it('o atrasado marcado Ausente só hoje conta nos dois', () => {
      simulado.clientes = estado([{ ...DAVI, ultimaMarca: 'ausente', ultimaMarcaEm: HOJE }, LIA])
      montar()

      expect(kpi('Ausentes')).toBe('2')
      expect(kpi('Visitas atrasadas')).toBe('1')
    })
  })

  it('cada situação oferece só as marcas que fazem sentido, e cada marca grava a ação certa', () => {
    montar()
    const botoes = (nome: string) => within(item(nome)).getAllByRole('button').map((b) => b.textContent).filter(Boolean)

    expect(botoes('Bia')).toEqual(['Desmarcar'])
    expect(botoes('Ana')).toEqual(['Visitado', 'Ausente'])
    expect(botoes('Caio')).toEqual(['Visitado', 'Desmarcar'])
    expect(botoes('Davi')).toEqual(['Visitado', 'Ausente'])

    fireEvent.click(within(item('Ana')).getByRole('button', { name: 'Visitado' }))
    fireEvent.click(within(item('Ana')).getByRole('button', { name: 'Ausente' }))
    fireEvent.click(within(item('Bia')).getByRole('button', { name: 'Desmarcar' }))
    expect(simulado.clientes.marcarNaRota).toHaveBeenNthCalledWith(1, ANA, 'visitado')
    expect(simulado.clientes.marcarNaRota).toHaveBeenNthCalledWith(2, ANA, 'ausente')
    expect(simulado.clientes.marcarNaRota).toHaveBeenNthCalledWith(3, BIA, 'desmarcar')
  })

  it('dia do mês anterior que ficou sem marca entra como atrasado, mas só depois do rotaDesde', () => {
    const desdeSetembro = { ...GIL, rotaDesde: '2026-09-01' }
    simulado.clientes = estado([ANA, desdeSetembro, { ...DAVI, id: 'davi2', rotaDesde: '2026-10-12' }])
    montar()

    // Gil: 20/09 passou sem visita. Davi: o dia 10 é antes de entrar na rota, então não deve nada.
    expect(ordem()).toEqual(['Ana', '— atrasados —', 'Gil'])
    expect(within(item('Gil')).getByText('Visita pendente desde 20/09/2026')).toBeTruthy()
  })

  it('snapshot novo dos clientes atualiza a rota e os nomes anunciados', () => {
    const { rerender } = montar()
    const novo = cliente('hugo', 19, 'Hugo Dias', { diasDeVisita: [15] })

    simulado.clientes = estado([...TODOS, novo])
    rerender(<MemoryRouter><RotasPage /></MemoryRouter>)

    expect(ordem()).toEqual(['Ana', 'Bia', 'Caio', 'Hugo', '— atrasados —', 'Davi'])
    expect(dnd().accessibility?.announcements?.onDragStart({ active: { id: 'hugo' } as never })).toBe(
      'Pegou Hugo Dias. Posição 4 de 5.',
    )
  })

  it('cliente sem endereço aparece como "Sem endereço"', () => {
    montar()

    expect(within(item('Bia')).getByText('Sem endereço')).toBeTruthy()
    expect(within(item('Ana')).getByText('Rua A, 10')).toBeTruthy()
  })

  it('sem atrasado nenhum, não há separador', () => {
    simulado.clientes = estado([ANA, BIA])
    montar()

    expect(ordem()).toEqual(['Ana', 'Bia'])
  })

  it('carregando, ou dia sem ninguém, dizem isso em vez de mostrar uma lista vazia', () => {
    simulado.clientes = estado([], { carregando: true })
    montar()
    expect(screen.getByText('Carregando os clientes deste aparelho…')).toBeTruthy()

    cleanup()
    simulado.clientes = estado([GIL])
    montar()
    expect(screen.getByText('Nenhum cliente neste dia. Escolha os dias de visita no cadastro do cliente.')).toBeTruthy()
  })

  it('erro e escritas recusadas aparecem, e a recusa pode ser dispensada', () => {
    simulado.clientes = estado(TODOS, {
      erro: 'Não foi possível carregar a lista de clientes.',
      falhas: [{ id: 'falha-3', mensagem: 'Não foi possível salvar a nova ordem da rota.', quando: new Date() }],
    })
    montar()

    expect(screen.getByText('Não foi possível carregar a lista de clientes.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Entendi' }))
    expect(simulado.clientes.descartarFalha).toHaveBeenCalledWith('falha-3')
  })
})

describe('RotasPage — calendário', () => {
  it('conta os clientes de cada data, sem os arquivados', () => {
    montar()

    expect(screen.getByRole('button', { name: '15 de outubro, hoje, 3 clientes' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '10 de outubro, 2 clientes' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '20 de outubro, 2 clientes' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '21 de outubro, nenhum cliente' })).toBeTruthy()
  })

  it('outra data vira planejamento: sem marcas nem KPIs, com o aviso de que o número vale todo dia', () => {
    montar()

    escolherDia(/^20 de outubro/)

    expect(screen.getByRole('heading', { name: 'Rota de 20/10/2026' })).toBeTruthy()
    expect(ordem()).toEqual(['Ana', 'Gil'])
    expect(screen.getByText(
      'Aqui você ajusta a ordem de visita. O número de cada cliente vale para todos os dias da rota. As marcas de visita ficam na rota de hoje.',
    )).toBeTruthy()
    expect(screen.queryByText('Na rota')).toBeNull()
    expect(within(item('Ana')).queryByRole('button', { name: 'Visitado' })).toBeNull()
    expect(within(item('Gil')).getByText('Pendente')).toBeTruthy()
  })

  it('escolher hoje de novo volta para a rota com marcas', () => {
    montar()
    escolherDia(/^20 de outubro/)

    escolherDia(/^15 de outubro/)

    expect(screen.getByRole('heading', { name: 'Rota de hoje · 15/10/2026' })).toBeTruthy()
    expect(kpi('Na rota')).toBe('4')
  })

  it('"hoje" escolhido no calendário acompanha a virada da meia-noite', () => {
    const { rerender } = montar()
    escolherDia(/^20 de outubro/)
    escolherDia(/^15 de outubro/)

    vi.setSystemTime(new Date(2026, 9, 16, 0, 5))
    rerender(<MemoryRouter><RotasPage /></MemoryRouter>)

    expect(screen.getByRole('heading', { name: 'Rota de hoje · 16/10/2026' })).toBeTruthy()
  })

  it('o calendário só mostra a contagem nos dias que têm cliente', () => {
    montar()

    expect(within(screen.getByRole('button', { name: '20 de outubro, 2 clientes' })).getByText('2')).toBeTruthy()
    expect(screen.getByRole('button', { name: '21 de outubro, nenhum cliente' }).textContent).toBe('21')
  })

  it('só dois meses: avançar abre o dia 1 do seguinte, voltar retorna à rota de hoje', () => {
    montar()
    const anterior = screen.getByRole('button', { name: 'Mês anterior' }) as HTMLButtonElement
    expect(anterior.disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Próximo mês' }))
    expect(screen.getByText('Novembro de 2026')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Rota de 01/11/2026' })).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Próximo mês' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('button', { name: '20 de novembro, 2 clientes' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(screen.getByText('Outubro de 2026')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Rota de hoje · 15/10/2026' })).toBeTruthy()
  })
})

describe('RotasPage — próxima cobrança (E7)', () => {
  const HUGO = cliente('hugo', 19, 'Hugo Dias', { proximaCobranca: HOJE })
  const IVO = cliente('ivo', 20, 'Ivo Lopes', { proximaCobranca: '2026-10-12' })
  const JOAO = cliente('joao', 21, 'João Reis', { proximaCobranca: '2026-10-20' })
  const LIA = cliente('lia', 22, 'Lia Paz', { proximaCobranca: '2026-10-22' })

  it('na rota de hoje, a cobrança mostra "Cobrança marcada" e a atrasada só "Cobrança pendente desde"', () => {
    simulado.clientes = estado([ANA, HUGO, IVO])
    montar()

    expect(ordem()).toEqual(['Ana', 'Hugo', '— atrasados —', 'Ivo'])
    expect(within(item('Hugo')).getByText('Cobrança marcada')).toBeTruthy()
    expect(within(item('Hugo')).getByRole('button', { name: 'Arrastar Hugo Dias' })).toBeTruthy()
    expect(within(item('Ivo')).getByText('Cobrança pendente desde 12/10/2026')).toBeTruthy()
    expect(within(item('Ivo')).queryByText('Cobrança marcada')).toBeNull()
    expect(within(item('Ivo')).queryByText(/Visita pendente/)).toBeNull()
  })

  it('cliente de dia do mês continua com a alça e sem etiqueta de cobrança', () => {
    simulado.clientes = estado([ANA, HUGO, DAVI])
    montar()

    expect(within(item('Ana')).getByRole('button', { name: 'Arrastar Ana Lima' })).toBeTruthy()
    expect(within(item('Ana')).queryByText(/Cobrança/)).toBeNull()
    expect(within(item('Davi')).getByText('Visita pendente desde 10/10/2026')).toBeTruthy()
    expect(within(item('Davi')).queryByText(/Cobrança/)).toBeNull()
  })

  it('no calendário, a cobrança aparece em "Cobranças marcadas", depois da lista arrastável e sem alça', () => {
    simulado.clientes = estado([...TODOS, JOAO, { ...BIA, id: 'bia2', nome: 'Bia Dupla', diasDeVisita: [20], proximaCobranca: '2026-10-20' }])
    montar()

    escolherDia(/^20 de outubro, 4 clientes/)

    expect(ordem()).toEqual(['Ana', 'Bia', 'Gil', 'João'])
    const cobrancas = screen.getByRole('list', { name: 'Cobranças marcadas' })
    expect(within(cobrancas).getAllByRole('listitem')).toHaveLength(1)
    expect(within(cobrancas).getByText('Cobrança marcada')).toBeTruthy()
    expect(within(cobrancas).queryByRole('button', { name: /^Arrastar/ })).toBeNull()
    expect(within(item('Bia')).queryByText('Cobrança marcada')).toBeNull()
    expect(within(item('Ana')).getByRole('button', { name: 'Arrastar Ana Lima' })).toBeTruthy()
    expect(within(item('Ana')).queryByText('Cobrança marcada')).toBeNull()
    expect(screen.queryByText(/Nenhum cliente neste dia/)).toBeNull()

    // A lista de cobranças fica fora do arraste: soltar o João não grava nada.
    soltar('joao', 'ana')
    expect(simulado.clientes.definirOrdensNaRota).not.toHaveBeenCalled()
  })

  it('data só com cobrança mostra a lista, não "Nenhum cliente neste dia"', () => {
    simulado.clientes = estado([...TODOS, LIA])
    montar()

    escolherDia(/^22 de outubro, 1 cliente/)

    expect(ordem()).toEqual(['Lia'])
    expect(screen.getByRole('list', { name: 'Cobranças marcadas' })).toBeTruthy()
    expect(screen.queryByText(/Nenhum cliente neste dia/)).toBeNull()

    escolherDia(/^21 de outubro/)
    expect(screen.getByText(/Nenhum cliente neste dia/)).toBeTruthy()
    expect(screen.queryByText('Cobranças marcadas')).toBeNull()
  })
})

describe('RotasPage — soltar um arraste', () => {
  const HUGO = cliente('hugo', 19, 'Hugo Dias', { diasDeVisita: [15] })
  const KAI = cliente('kai', 30, 'Kai Rocha', { diasDeVisita: [11] })
  const NAO_CABE = 'Não cabe mais número nesta posição. Libere números em outros clientes.'

  it('cliente solto entre dois numerados ganha o número entre eles, numa escrita só', () => {
    simulado.clientes = estado([
      { ...ANA, ordemNaRota: 10 }, BIA, { ...CAIO, ordemNaRota: 20 }, { ...HUGO, ordemNaRota: 30 }, DAVI,
    ])
    montar()
    expect(ordem()).toEqual(['Bia', 'Ana', 'Caio', 'Hugo', '— atrasados —', 'Davi'])

    soltar('hugo', 'caio')

    expect(simulado.clientes.definirOrdensNaRota).toHaveBeenCalledExactlyOnceWith([n('hugo', 11)])
  })

  it('sem buraco entre os vizinhos, empurra os seguintes, também os de outro dia, numa chamada só', () => {
    simulado.clientes = estado([
      { ...ANA, ordemNaRota: 25 }, BIA, { ...CAIO, ordemNaRota: 26 }, { ...HUGO, ordemNaRota: 40 },
      { ...GIL, ordemNaRota: 27 }, DAVI,
    ])
    montar()

    soltar('hugo', 'caio')

    expect(simulado.clientes.definirOrdensNaRota).toHaveBeenCalledExactlyOnceWith([n('hugo', 26), n('caio', 27), n('gil', 28)])
  })

  it('três com o 3: arrastar o último para cima do primeiro grava só o desempate, e os três continuam com 3', () => {
    simulado.clientes = estado([{ ...ANA, ordemNaRota: 3 }, { ...CAIO, ordemNaRota: 3 }, { ...HUGO, ordemNaRota: 3 }])
    montar()
    expect(ordem()).toEqual(['Ana', 'Caio', 'Hugo'])

    soltar('hugo', 'ana')

    expect(simulado.clientes.definirOrdensNaRota).toHaveBeenCalledExactlyOnceWith([
      n('hugo', 3, null, 1), n('ana', 3, null, 2), n('caio', 3, null, 3),
    ])
  })

  it('com o desempate gravado, a tela mostra os iguais nessa ordem, e não pelo número do cliente', () => {
    simulado.clientes = estado([
      { ...ANA, ordemNaRota: 3, desempateNaRota: 2 }, { ...CAIO, ordemNaRota: 3, desempateNaRota: 3 },
      { ...HUGO, ordemNaRota: 3, desempateNaRota: 1 },
    ])
    montar()

    expect(ordem()).toEqual(['Hugo', 'Ana', 'Caio'])
  })

  it('arrastar dentro do bairro 1 muda só o subnúmero', () => {
    simulado.clientes = estado([
      { ...ANA, ordemNaRota: 1, subOrdemNaRota: 1 }, { ...CAIO, ordemNaRota: 1, subOrdemNaRota: 2 },
      { ...HUGO, ordemNaRota: 1, subOrdemNaRota: 3 },
    ])
    montar()
    expect(ordem()).toEqual(['Ana', 'Caio', 'Hugo'])

    soltar('hugo', 'caio')

    expect(simulado.clientes.definirOrdensNaRota).toHaveBeenCalledExactlyOnceWith([n('hugo', 1, 2), n('caio', 1, 3)])
  })

  it('no dia do deploy ninguém tem número: levar alguém para o fim do bloco dá a ele o número 1', () => {
    montar()

    soltar('ana', 'caio')

    expect(simulado.clientes.definirOrdensNaRota).toHaveBeenCalledExactlyOnceWith([n('ana', 1)])
  })

  it('sem número solto no meio dos sem número não grava nada', () => {
    montar()

    soltar('ana', 'bia')
    soltar('caio', 'ana')

    expect(simulado.clientes.definirOrdensNaRota).not.toHaveBeenCalled()
  })

  it('atrasado ganha número dentro do bloco dos atrasados', () => {
    simulado.clientes = estado([ANA, { ...DAVI, ordemNaRota: 5 }, KAI])
    montar()
    expect(ordem()).toEqual(['Ana', '— atrasados —', 'Kai', 'Davi'])

    soltar('kai', 'davi')

    expect(simulado.clientes.definirOrdensNaRota).toHaveBeenCalledExactlyOnceWith([n('kai', 6)])
  })

  it('soltar no outro bloco não grava nada, nos dois sentidos', () => {
    simulado.clientes = estado([{ ...ANA, ordemNaRota: 10 }, BIA, { ...DAVI, ordemNaRota: 5 }, KAI])
    montar()
    expect(ordem()).toEqual(['Bia', 'Ana', '— atrasados —', 'Kai', 'Davi'])

    soltar('ana', 'kai')
    soltar('kai', 'ana')
    soltar('davi', 'bia')

    expect(simulado.clientes.definirOrdensNaRota).not.toHaveBeenCalled()
  })

  it('no planejamento, a lista da data é um bloco só e grava o número', () => {
    simulado.clientes = estado([{ ...ANA, ordemNaRota: 10 }, GIL])
    montar()
    escolherDia(/^20 de outubro/)
    expect(ordem()).toEqual(['Gil', 'Ana'])

    soltar('gil', 'ana')

    expect(simulado.clientes.definirOrdensNaRota).toHaveBeenCalledExactlyOnceWith([n('gil', 11)])
  })

  it('quando não cabe mais número, avisa e não grava; o arraste seguinte tira o aviso', () => {
    simulado.clientes = estado([{ ...ANA, ordemNaRota: 9999 }, BIA, CAIO])
    montar()
    expect(ordem()).toEqual(['Bia', 'Caio', 'Ana'])
    expect(screen.queryByText(NAO_CABE)).toBeNull()

    soltar('caio', 'ana')

    expect(screen.getByText(NAO_CABE)).toBeTruthy()
    expect(simulado.clientes.definirOrdensNaRota).not.toHaveBeenCalled()

    soltar('ana', 'bia')

    expect(screen.queryByText(NAO_CABE)).toBeNull()
    expect(simulado.clientes.definirOrdensNaRota).not.toHaveBeenCalled()
  })

  it('solto fora da lista, no mesmo lugar ou sobre quem não está na rota, não grava nada', () => {
    montar()

    soltar('ana', null)
    soltar('ana', 'ana')
    soltar('ana', 'gil')
    soltar('quem', 'ana')

    expect(simulado.clientes.definirOrdensNaRota).not.toHaveBeenCalled()
  })

  it('mouse e toque só arrastam depois de 0,3 s segurando, com 8 px de folga; nada de PointerSensor', () => {
    montar()
    const sensores = (dnd().sensors ?? []).map((s) => [s.sensor, s.options])

    expect(sensores).toEqual([
      [MouseSensor, { activationConstraint: { delay: 300, tolerance: 8 } }],
      [TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }],
      [KeyboardSensor, expect.objectContaining({ coordinateGetter: expect.any(Function) })],
    ])
    expect(dnd().modifiers).toEqual([restrictToVerticalAxis, restrictToParentElement])
  })

  it('anuncia ao leitor de tela quem foi pego e onde caiu', () => {
    montar()
    const anuncios = dnd().accessibility?.announcements
    if (!anuncios) throw new Error('Sem anúncios')
    const ana = { id: 'ana' } as never
    const davi = { id: 'davi' } as never

    expect(anuncios.onDragStart({ active: ana })).toBe('Pegou Ana Lima. Posição 1 de 4.')
    expect(anuncios.onDragOver({ active: ana, over: davi } as never)).toBe('Ana Lima está na posição 4 de 4.')
    expect(anuncios.onDragOver({ active: ana, over: null } as never)).toBeUndefined()
    expect(anuncios.onDragEnd({ active: ana, over: davi } as never)).toBe('Ana Lima foi solto na posição 4 de 4.')
    expect(anuncios.onDragEnd({ active: ana, over: null } as never)).toBe('Ana Lima foi solto no mesmo lugar.')
    expect(anuncios.onDragCancel({ active: ana } as never)).toBe('Arrasto cancelado. Ana Lima ficou onde estava.')
    expect(anuncios.onDragStart({ active: { id: 'sumiu' } as never })).toBe('Pegou Cliente. Posição 0 de 4.')
    expect(dnd().accessibility?.screenReaderInstructions?.draggable).toMatch(/^Para mover este cliente/)
  })
})

describe('RotasPage — número de ordem no card (O4)', () => {
  const JOAO = cliente('joao', 21, 'João Reis', { proximaCobranca: '2026-10-20' })

  function campoDoDialogo(): HTMLInputElement {
    return screen.getByRole('textbox', { name: /^Número de ordem/ }) as HTMLInputElement
  }

  it('o "+" abre o balão com a sugestão; salvar grava pelo provider e fecha', () => {
    simulado.clientes = estado([ANA, { ...BIA, ordemNaRota: 4 }, CAIO, DAVI])
    montar()
    expect(screen.queryByRole('dialog')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Dar número de ordem a Ana Lima' }))

    expect(screen.getByRole('dialog', { name: 'Número na rota de Ana Lima' })).toBeTruthy()
    expect(campoDoDialogo().value).toBe('5')
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(simulado.clientes.definirOrdensNaRota).toHaveBeenCalledExactlyOnceWith([n('ana', 5)])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('o número em destaque abre o diálogo do próprio cliente; "Tirar o número" grava null nos três campos', () => {
    simulado.clientes = estado([ANA, { ...BIA, ordemNaRota: 4, subOrdemNaRota: 2, desempateNaRota: 1 }, CAIO])
    montar()

    fireEvent.click(screen.getByRole('button', { name: 'Número de ordem 4.2 de Bia Souza. Trocar' }))

    expect(screen.getByRole('dialog', { name: 'Número na rota de Bia Souza' })).toBeTruthy()
    expect(campoDoDialogo().value).toBe('4.2')
    fireEvent.click(screen.getByRole('button', { name: 'Tirar o número' }))
    expect(simulado.clientes.definirOrdensNaRota).toHaveBeenCalledExactlyOnceWith([n('bia', null)])
  })

  it('o card mostra o subnúmero, e a rota vai 1, 1.1, 1.2, 1.10', () => {
    const hugo = cliente('hugo', 19, 'Hugo Dias', { diasDeVisita: [15], ordemNaRota: 1 })
    const lua = cliente('lua', 20, 'Lua Melo', { diasDeVisita: [15], ordemNaRota: 1, subOrdemNaRota: 1 })
    simulado.clientes = estado([
      { ...ANA, ordemNaRota: 1, subOrdemNaRota: 10 }, { ...CAIO, ordemNaRota: 1, subOrdemNaRota: 2 }, hugo, lua,
    ])
    montar()

    expect(ordem()).toEqual(['Hugo', 'Lua', 'Caio', 'Ana'])
    expect(within(item('Ana')).getByRole('button', { name: 'Número de ordem 1.10 de Ana Lima. Trocar' }).textContent).toBe('1.10')
  })

  it('o "x" fecha o balão sem gravar', () => {
    montar()

    fireEvent.click(screen.getByRole('button', { name: 'Dar número de ordem a Caio Reis' }))
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(simulado.clientes.definirOrdensNaRota).not.toHaveBeenCalled()
  })

  it('com a lista confiável o balão sugere; com a parcial, não sugere, e nenhum dos dois avisa nada', () => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Dar número de ordem a Ana Lima' }))
    expect(campoDoDialogo().value).toBe('1')
    expect(screen.getByRole('dialog').querySelectorAll('p')).toHaveLength(0)

    cleanup()
    simulado.clientes = estado(TODOS, { confianca: 'parcial' })
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Dar número de ordem a Ana Lima' }))
    expect(campoDoDialogo().value).toBe('')
    expect(screen.getByRole('dialog').querySelectorAll('p')).toHaveLength(0)
  })

  it('o balão abre ancorado no botão tocado', () => {
    montar()
    const mais = screen.getByRole('button', { name: 'Dar número de ordem a Caio Reis' })
    vi.spyOn(mais, 'getBoundingClientRect').mockReturnValue({ top: 100, bottom: 144, left: 56 } as DOMRect)

    fireEvent.click(mais)

    const balao = screen.getByRole('dialog', { name: 'Número na rota de Caio Reis' })
    expect([balao.style.top, balao.style.left]).toEqual(['148px', '56px'])
  })

  it('o número de outro cliente, mesmo de outro dia, salva sem erro: repetir é permitido', () => {
    simulado.clientes = estado([ANA, { ...GIL, ordemNaRota: 9 }])
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Dar número de ordem a Ana Lima' }))

    fireEvent.change(campoDoDialogo(), { target: { value: '9' } })

    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(simulado.clientes.definirOrdensNaRota).toHaveBeenCalledExactlyOnceWith([n('ana', 9)])
  })

  it('quem divide o número com outro não ganha aviso nenhum', () => {
    simulado.clientes = estado([
      { ...ANA, ordemNaRota: 5 }, { ...CAIO, ordemNaRota: 5 }, { ...BIA, ordemNaRota: 6 },
      { ...FABI, ordemNaRota: 6 }, DAVI,
    ])
    montar()

    expect(screen.queryByText('Número repetido')).toBeNull()
    expect(within(item('Ana')).getByRole('button', { name: 'Número de ordem 5 de Ana Lima. Trocar' })).toBeTruthy()
    expect(within(item('Caio')).getByRole('button', { name: 'Número de ordem 5 de Caio Reis. Trocar' })).toBeTruthy()
  })

  it('no planejamento de outra data, o card também tem o botão, sem aviso de repetido', () => {
    simulado.clientes = estado([{ ...ANA, ordemNaRota: 5 }, { ...GIL, ordemNaRota: 5 }, { ...CAIO, ordemNaRota: 6 }])
    montar()
    escolherDia(/^20 de outubro/)

    expect(ordem()).toEqual(['Ana', 'Gil'])
    expect(screen.queryByText('Número repetido')).toBeNull()
    expect(within(item('Gil')).getByRole('button', { name: 'Número de ordem 5 de Gil Prado. Trocar' })).toBeTruthy()
  })

  it('na lista de cobranças de outra data, o card também tem o botão, sem aviso de repetido', () => {
    simulado.clientes = estado([...TODOS, { ...JOAO, ordemNaRota: 3 }, { ...EVA, ordemNaRota: 3 }])
    montar()
    escolherDia(/^20 de outubro/)

    const cobrancas = screen.getByRole('list', { name: 'Cobranças marcadas' })
    expect(within(cobrancas).queryByText('Número repetido')).toBeNull()
    fireEvent.click(within(cobrancas).getByRole('button', { name: 'Número de ordem 3 de João Reis. Trocar' }))

    expect(screen.getByRole('dialog', { name: 'Número na rota de João Reis' })).toBeTruthy()
    expect(campoDoDialogo().value).toBe('3')
  })
})

describe('RotasPage — encaixe no dia (S4c)', () => {
  // Do dia: visita no dia 15. Pendentes: visita no dia 10, sem visita marcada.
  const LIA = cliente('lia', 21, 'Lia Cruz', { diasDeVisita: [15], ordemNaRota: 3 })
  const MIA = cliente('mia', 22, 'Mia Paz', { diasDeVisita: [15], ordemNaRota: 4 })
  const NINA = cliente('nina', 23, 'Nina Luz', { diasDeVisita: [15], ordemNaRota: 5 })
  const OTO = cliente('oto', 24, 'Oto Sá', { diasDeVisita: [10], ordemNaRota: 40 })
  const PIO = cliente('pio', 25, 'Pio Reis', { diasDeVisita: [10], ordemNaRota: 50 })
  const BASE = [LIA, MIA, NINA, OTO, PIO]
  const encaixe = (depoisDe?: string, data = HOJE) =>
    ({ encaixeNoDia: depoisDe === undefined ? { data } : { data, depoisDe } })
  const OTO_DEPOIS_DE_LIA = { ...OTO, ...encaixe('lia') }

  function gravouSoEncaixes(...esperado: unknown[]) {
    expect(simulado.clientes.definirEncaixesNoDia).toHaveBeenCalledExactlyOnceWith(esperado)
    expect(simulado.clientes.definirOrdensNaRota).not.toHaveBeenCalled()
  }

  function naoGravou() {
    expect(simulado.clientes.definirEncaixesNoDia).not.toHaveBeenCalled()
    expect(simulado.clientes.definirOrdensNaRota).not.toHaveBeenCalled()
  }

  it('pendente solto entre o 3 e o 4 do dia grava o encaixe de hoje, sem mexer no número', () => {
    simulado.clientes = estado(BASE)
    montar()
    expect(ordem()).toEqual(['Lia', 'Mia', 'Nina', '— atrasados —', 'Oto', 'Pio'])

    soltar('oto', 'mia')

    gravouSoEncaixes({ clienteId: 'oto', encaixeNoDia: { data: HOJE, depoisDe: 'lia' } })
  })

  it('o encaixado aparece onde foi solto, com "Visita pendente desde…" e o número dele', () => {
    simulado.clientes = estado([LIA, MIA, NINA, OTO_DEPOIS_DE_LIA, PIO])
    montar()

    expect(ordem()).toEqual(['Lia', 'Oto', 'Mia', 'Nina', '— atrasados —', 'Pio'])
    expect(within(item('Oto Sá')).getByText('Visita pendente desde 10/10/2026')).toBeTruthy()
    expect(within(item('Oto Sá')).getByRole('button', { name: 'Número de ordem 40 de Oto Sá. Trocar' })).toBeTruthy()
    expect(kpi('Visitas atrasadas')).toBe('2')
  })

  it('encaixe de outro dia não vale: o cliente fica nos pendentes', () => {
    simulado.clientes = estado([LIA, MIA, NINA, { ...OTO, ...encaixe('lia', '2026-10-14') }, PIO])
    montar()

    expect(ordem()).toEqual(['Lia', 'Mia', 'Nina', '— atrasados —', 'Oto', 'Pio'])
  })

  it('o segundo pendente solto logo abaixo do primeiro fica depois dele', () => {
    simulado.clientes = estado([LIA, MIA, NINA, OTO_DEPOIS_DE_LIA, PIO])
    montar()

    soltar('pio', 'mia')

    gravouSoEncaixes({ clienteId: 'pio', encaixeNoDia: { data: HOJE, depoisDe: 'oto' } })
  })

  it('encaixado arrastado de volta aos pendentes perde o encaixe', () => {
    simulado.clientes = estado([LIA, MIA, NINA, OTO_DEPOIS_DE_LIA, PIO])
    montar()

    soltar('oto', 'pio')

    gravouSoEncaixes({ clienteId: 'oto', encaixeNoDia: null })
  })

  it('cliente do dia solto nos pendentes não grava nada', () => {
    simulado.clientes = estado(BASE)
    montar()

    soltar('lia', 'oto')
    soltar('nina', 'pio')

    naoGravou()
  })

  it('cliente do dia arrastado leva junto o encaixado preso a ele, e só o número muda', () => {
    simulado.clientes = estado([LIA, MIA, NINA, OTO_DEPOIS_DE_LIA, PIO])
    montar()

    soltar('lia', 'nina')

    expect(simulado.clientes.definirOrdensNaRota).toHaveBeenCalledExactlyOnceWith([n('lia', 6)])
    expect(simulado.clientes.definirEncaixesNoDia).not.toHaveBeenCalled()
  })

  it('pendente solto no separador fica como último do bloco do dia', () => {
    simulado.clientes = estado(BASE)
    montar()

    soltar('pio', 'fim-do-dia')

    gravouSoEncaixes({ clienteId: 'pio', encaixeNoDia: { data: HOJE, depoisDe: 'nina' } })
  })

  it('o primeiro pendente solto no separador também muda de bloco', () => {
    simulado.clientes = estado(BASE)
    montar()

    soltar('oto', 'fim-do-dia')

    gravouSoEncaixes({ clienteId: 'oto', encaixeNoDia: { data: HOJE, depoisDe: 'nina' } })
  })

  it('cliente do dia solto no separador vai para o fim dos clientes do dia', () => {
    simulado.clientes = estado(BASE)
    montar()

    soltar('lia', 'fim-do-dia')

    expect(simulado.clientes.definirOrdensNaRota).toHaveBeenCalledExactlyOnceWith([n('lia', 6)])
    expect(simulado.clientes.definirEncaixesNoDia).not.toHaveBeenCalled()
  })

  it('quando não cabe mais número, avisa e não grava, também no separador', () => {
    simulado.clientes = estado([LIA, { ...MIA, ordemNaRota: 9998 }, { ...NINA, ordemNaRota: 9999 }, OTO])
    montar()

    soltar('lia', 'fim-do-dia')

    expect(screen.getByText('Não cabe mais número nesta posição. Libere números em outros clientes.')).toBeTruthy()
    naoGravou()
  })

  it('o separador é alvo de soltura e fica em destaque enquanto um card está sobre ele', () => {
    simulado.clientes = estado(BASE)
    const { unmount } = montar()
    // Alvo, mas não se arrasta: entra no SortableContext só para o dnd-kit deslocá-lo junto com os cards.
    expect(simulado.ordenaveis).toContainEqual({ id: 'fim-do-dia', disabled: { draggable: true } })
    expect(item('Visitas de dias anteriores').className).not.toContain('bg-danger-soft')
    unmount()

    simulado.sobreOFim = true
    montar()
    expect(item('Visitas de dias anteriores').className).toContain('bg-danger-soft')
  })

  describe('prévia do arraste entre blocos', () => {
    type PropsDoOrdenavel = ComponentProps<typeof SortableContext>
    type Retangulo = { top: number; left: number; width: number; height: number; right: number; bottom: number }
    const ordenavel = () => {
      if (!simulado.ordenavel) throw new Error('SortableContext não montou')
      return simulado.ordenavel as PropsDoOrdenavel
    }
    // Lia, Mia, Nina, separador, Oto, Pio: cards de 100 px, separador de 24 px, 10 px entre eles.
    const alturas = [100, 100, 100, 24, 100, 100]
    const rects = alturas.reduce<Retangulo[]>((lista, altura) => {
      const top = lista.length === 0 ? 0 : lista[lista.length - 1].bottom + 10
      return [...lista, { top, left: 0, width: 300, height: altura, right: 300, bottom: top + altura }]
    }, [])
    const indices = alturas.map((_, indice) => indice)
    const comEstrategia = (activeIndex: number, overIndex: number, index: number) => {
      const estrategia = ordenavel().strategy
      if (!estrategia) throw new Error('Sem estratégia')
      return estrategia({ activeIndex, overIndex, index, rects, activeNodeRect: rects[activeIndex] })
    }
    const padrao = (activeIndex: number, overIndex: number, index: number) =>
      verticalListSortingStrategy({ activeIndex, overIndex, index, rects, activeNodeRect: rects[activeIndex] })

    it('na rota de hoje o separador entra na lista ordenável, logo antes do primeiro pendente', () => {
      simulado.clientes = estado(BASE)
      montar()
      expect(ordenavel().items).toEqual(['lia', 'mia', 'nina', 'fim-do-dia', 'oto', 'pio'])
    })

    it('o separador se desloca como o dnd-kit manda, junto com os cards', () => {
      simulado.clientes = estado(BASE)
      simulado.deslocamentos = { 'fim-do-dia': { x: 0, y: -110, scaleX: 1, scaleY: 1 } }
      montar()
      expect(item('Visitas de dias anteriores').style.transform).toBe('translate3d(0px, -110px, 0)')
    })

    it('o card arrastado sobre o separador não encolhe para o tamanho dele: só se desloca', () => {
      // O DndContext põe no arrastado a escala do item de baixo (24 px do separador / 100 px do card).
      simulado.clientes = estado(BASE)
      simulado.deslocamentos = { lia: { x: 0, y: 330, scaleX: 1, scaleY: 0.24 } }
      montar()
      expect(item('Lia Cruz').style.transform).toBe('translate3d(0px, 330px, 0)')
    })

    it('sem pendente, ou em outra data, a lista ordenável é só dos cards', () => {
      simulado.clientes = estado([LIA, MIA, NINA])
      const { unmount } = montar()
      expect(ordenavel().items).toEqual(['lia', 'mia', 'nina'])
      unmount()

      simulado.clientes = estado([{ ...ANA, ordemNaRota: 10 }, GIL])
      montar()
      escolherDia(/^20 de outubro/)
      expect(ordenavel().items).toEqual(['gil', 'ana'])
    })

    it('o card que cruza o bloco leva o separador junto: o primeiro pendente não sobe para o bloco do dia', () => {
      simulado.clientes = estado(BASE)
      montar()

      // Lia descendo até Oto: Nina, o separador e Oto sobem a mesma distância.
      for (const indice of indices) expect(comEstrategia(0, 4, indice)).toEqual(padrao(0, 4, indice))
      expect(comEstrategia(0, 4, 3)?.y).toBe(-110)
      expect(comEstrategia(0, 4, 4)?.y).toBe(comEstrategia(0, 4, 3)?.y)
      expect(comEstrategia(0, 4, 2)?.y).toBe(comEstrategia(0, 4, 3)?.y)
      // Pio subindo até Nina: Nina, o separador e Oto descem a mesma distância.
      expect(comEstrategia(5, 2, 3)?.y).toBe(110)
      expect(comEstrategia(5, 2, 2)?.y).toBe(comEstrategia(5, 2, 3)?.y)
      expect(comEstrategia(5, 2, 4)?.y).toBe(comEstrategia(5, 2, 3)?.y)
    })

    it('vindo de cima e solto no separador, a prévia o põe antes do separador, no fim do bloco do dia', () => {
      simulado.clientes = estado(BASE)
      montar()

      for (const indice of indices) expect(comEstrategia(0, 3, indice)).toEqual(padrao(0, 2, indice))
      expect(comEstrategia(0, 3, 0)?.y).toBe(220)
      expect(comEstrategia(0, 3, 3)?.y).toBe(0)
      // Vindo de baixo, a prévia padrão já o põe antes do separador.
      for (const indice of indices) expect(comEstrategia(4, 3, indice)).toEqual(padrao(4, 3, indice))
    })
  })

  it('em outra data não há separador, e soltar nele não grava nada', () => {
    simulado.clientes = estado([{ ...ANA, ordemNaRota: 10 }, { ...GIL, ...encaixe('ana', '2026-10-20') }])
    montar()
    escolherDia(/^20 de outubro/)
    expect(ordem()).toEqual(['Gil', 'Ana'])

    soltar('gil', 'fim-do-dia')
    naoGravou()

    soltar('gil', 'ana')
    expect(simulado.clientes.definirOrdensNaRota).toHaveBeenCalledExactlyOnceWith([n('gil', 11)])
    expect(simulado.clientes.definirEncaixesNoDia).not.toHaveBeenCalled()
  })

  it('em outra data, arraste sem efeito não grava, e quando não cabe mais número avisa', () => {
    simulado.clientes = estado([{ ...ANA, ordemNaRota: 10 }, GIL])
    const { unmount } = montar()
    escolherDia(/^20 de outubro/)
    soltar('ana', 'gil')
    naoGravou()
    unmount()

    simulado.clientes = estado([{ ...ANA, ordemNaRota: 9999 }, { ...GIL, ordemNaRota: 9998 }])
    montar()
    escolherDia(/^20 de outubro/)
    soltar('gil', 'ana')
    expect(screen.getByText('Não cabe mais número nesta posição. Libere números em outros clientes.')).toBeTruthy()
    naoGravou()
  })

  it('sobre o separador, o anúncio diz "fim dos clientes do dia"', () => {
    simulado.clientes = estado(BASE)
    montar()
    const anuncios = dnd().accessibility?.announcements
    if (!anuncios) throw new Error('Sem anúncios')
    const lia = { id: 'lia' } as never
    const fim = { id: 'fim-do-dia' } as never

    expect(anuncios.onDragOver({ active: lia, over: fim } as never)).toBe('Lia Cruz está no fim dos clientes do dia.')
    expect(anuncios.onDragEnd({ active: lia, over: fim } as never)).toBe('Lia Cruz foi solto no fim dos clientes do dia.')
    expect(anuncios.onDragOver({ active: lia, over: { id: 'oto' } } as never)).toBe('Lia Cruz está na posição 4 de 5.')
  })
})
