import { createElement, useContext } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { doc, setDoc } from 'firebase/firestore'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { entradaDoCliente } from '@/lib/cliente'
import type { Cliente } from '@/types/cliente'
import { ClientesContext } from './clientes-context'
import type { ClientesContextValue, FalhaDeEscrita } from './clientes-context'
import { ClientesProvider } from './ClientesProvider'

type Instantaneo = {
  docs: {
    id: string
    data: () => Record<string, unknown>
    metadata: { hasPendingWrites: boolean }
  }[]
  metadata: { fromCache: boolean }
}

const simulado = vi.hoisted(() => ({
  businessId: 'loja-treino' as string | null,
  updateDoc: vi.fn(() => Promise.resolve()),
  lote: { update: vi.fn(), commit: vi.fn(() => Promise.resolve()) },
  writeBatch: vi.fn(),
  setters: [] as Mock[],
  efeitos: [] as (() => void | (() => void))[],
  onSnapshot: vi.fn<(
    consulta: unknown, opcoes: unknown, receber: (instantaneo: Instantaneo) => void,
  ) => void>(),
}))

// renderToStaticMarkup não monta nada, então um setState real seria descartado e `falhas`
// jamais seria observável. Cada setter vira um espião; `falhasEmpilhadas` reaplica as
// atualizações em função que o provider mandou para `setFalhas`.
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useEffect: (efeito: () => void | (() => void)) => {
    simulado.efeitos.push(efeito)
  },
  useState: (inicial: unknown) => {
    const setter = vi.fn()
    simulado.setters.push(setter)
    return [typeof inicial === 'function' ? inicial() : inicial, setter]
  },
}))

vi.mock('@/auth/useAuth', () => ({ useAuth: () => ({ businessId: simulado.businessId }) }))
vi.mock('@/lib/firebase', () => ({ db: {} }))
vi.mock('@/lib/dispositivo', () => ({ identificarDispositivo: () => 'aparelho' }))
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn(() => 'referencia'),
  onSnapshot: simulado.onSnapshot,
  orderBy: vi.fn(),
  query: vi.fn(),
  serverTimestamp: () => 'carimbo-do-servidor',
  deleteField: () => 'remover-campo',
  setDoc: vi.fn(() => Promise.resolve()),
  updateDoc: simulado.updateDoc,
  writeBatch: simulado.writeBatch,
}))

const cliente: Cliente = {
  id: 'ana', numero: 12, nome: 'Ana', nomeBusca: 'ana', telefone: '9999',
  telefoneDigits: '9999', cadastradoEm: '2026-09-03', criadoEm: null, atualizadoEm: null,
  atualizadoPor: 'antigo', pendente: false,
}

function contexto(): ClientesContextValue {
  let valor: ClientesContextValue | null = null
  function Capturar() {
    valor = useContext(ClientesContext)
    return null
  }
  renderToStaticMarkup(createElement(ClientesProvider, null, createElement(Capturar)))
  if (!valor) throw new Error('Provider não entregou contexto')
  return valor
}

function falhasEmpilhadas(): FalhaDeEscrita[] {
  type Atualizacao = (anteriores: FalhaDeEscrita[]) => FalhaDeEscrita[]
  return simulado.setters
    .flatMap((setter) => setter.mock.calls.map(([argumento]) => argumento as unknown))
    .filter((argumento): argumento is Atualizacao => typeof argumento === 'function')
    .reduce<FalhaDeEscrita[]>((lista, atualizar) => atualizar(lista), [])
}

beforeEach(() => {
  simulado.businessId = 'loja-treino'
  simulado.setters.length = 0
  simulado.efeitos.length = 0
  vi.clearAllMocks()
  simulado.writeBatch.mockReturnValue(simulado.lote)
})

describe('editarCliente', () => {
  it('remove a referência apagada com deleteField e preserva os outros campos', () => {
    const comReferencia = { ...cliente, referencia: 'Perto da padaria' }
    contexto().editarCliente(comReferencia, { ...entradaDoCliente(comReferencia), referencia: ' ' })
    expect(simulado.updateDoc).toHaveBeenCalledExactlyOnceWith('referencia', {
      referencia: 'remover-campo', atualizadoPor: 'aparelho', atualizadoEm: 'carimbo-do-servidor',
    })
  })

  it('editar somente o nome não envia nem remove a referência', () => {
    const comReferencia = { ...cliente, referencia: 'Perto da padaria' }
    contexto().editarCliente(comReferencia, { ...entradaDoCliente(comReferencia), nome: 'Ana Maria' })
    expect(simulado.updateDoc).toHaveBeenCalledExactlyOnceWith('referencia', {
      nome: 'Ana Maria', nomeBusca: 'ana maria', atualizadoPor: 'aparelho', atualizadoEm: 'carimbo-do-servidor',
    })
  })

  it('fecha uma edição sem mudanças sem escrever ou trocar carimbos e autoria', () => {
    expect(contexto().editarCliente(cliente, entradaDoCliente(cliente))).toBe(true)
    expect(simulado.updateDoc).not.toHaveBeenCalled()
  })

  it('grava somente o endereço alterado em relação à abertura, em três campos', () => {
    expect(contexto().editarCliente(cliente, {
      ...entradaDoCliente(cliente), rua: 'Rua A, 10', bairro: 'Centro', cidade: 'João Pessoa',
    })).toBe(true)
    expect(simulado.updateDoc).toHaveBeenCalledWith('referencia', {
      rua: 'Rua A, 10', bairro: 'Centro', cidade: 'João Pessoa', endereco: 'remover-campo',
      atualizadoPor: 'aparelho', atualizadoEm: 'carimbo-do-servidor',
    })
  })

  it('remove telefone e dígitos sem enviar campos que não mudaram', () => {
    contexto().editarCliente(cliente, { ...entradaDoCliente(cliente), telefone: '' })
    expect(simulado.updateDoc).toHaveBeenCalledWith('referencia', {
      telefone: 'remover-campo', telefoneDigits: 'remover-campo',
      atualizadoPor: 'aparelho', atualizadoEm: 'carimbo-do-servidor',
    })
  })

  it('informa que a edição não foi enfileirada quando falta empresa', () => {
    simulado.businessId = null
    expect(contexto().editarCliente(cliente, {
      ...entradaDoCliente(cliente), rua: 'Rua A, 10', bairro: 'Centro', cidade: 'João Pessoa',
    })).toBe(false)
    expect(simulado.updateDoc).not.toHaveBeenCalled()
  })
})

describe('criarCliente — endereço', () => {
  it('grava as três partes preenchidas e nenhum endereco no cliente novo', () => {
    contexto().criarCliente({
      ...entradaDoCliente(cliente), rua: ' Rua A, 10 ', bairro: ' Centro ', cidade: ' João Pessoa ',
    })
    expect(setDoc).toHaveBeenCalledExactlyOnceWith('referencia', {
      numero: 12, nome: 'Ana', nomeBusca: 'ana', telefone: '9999', telefoneDigits: '9999',
      rua: 'Rua A, 10', bairro: 'Centro', cidade: 'João Pessoa', arquivado: false,
      cadastradoEm: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), atualizadoPor: 'aparelho',
      criadoEm: 'carimbo-do-servidor', atualizadoEm: 'carimbo-do-servidor',
    })
    expect(vi.mocked(setDoc).mock.calls[0][1]).not.toHaveProperty('endereco')
  })
})

describe('mapeamento do documento para Cliente', () => {
  it('leva a referência do listener ao cliente e mantém a ausente undefined', () => {
    contexto()
    simulado.efeitos[0]()
    simulado.onSnapshot.mock.calls[0][2]({
      docs: [
        { id: 'novo', data: () => ({ ...cliente, referencia: 'Perto da padaria' }), metadata: { hasPendingWrites: false } },
        { id: 'antigo', data: () => cliente, metadata: { hasPendingWrites: false } },
      ],
      metadata: { fromCache: true },
    })
    const [clientes] = simulado.setters[0].mock.calls[0] as [Cliente[]]
    expect(clientes[0].referencia).toBe('Perto da padaria')
    expect(clientes[1].referencia).toBeUndefined()
  })

  it('preserva os quatro campos novos e o endereco dos clientes antigos sem inventar as três partes', () => {
    contexto()
    simulado.efeitos[0]()
    const receber = simulado.onSnapshot.mock.calls[0][2]
    const novos = {
      rua: 'Rua A, 10', bairro: 'Centro', cidade: 'João Pessoa', proximaCobranca: '2026-11-05',
    }
    receber({
      docs: [
        { id: 'novo', data: () => ({ ...cliente, ...novos }), metadata: { hasPendingWrites: false } },
        { id: 'antigo', data: () => ({ ...cliente, endereco: 'Rua antiga, 20' }), metadata: { hasPendingWrites: true } },
      ],
      metadata: { fromCache: true },
    })
    const [clientes] = simulado.setters[0].mock.calls[0] as [Cliente[]]
    expect(clientes).toHaveLength(2)
    expect(clientes[0]).toMatchObject({ id: 'novo', ...novos, pendente: false })
    expect(clientes[0].endereco).toBeUndefined()
    expect(clientes[1]).toMatchObject({ id: 'antigo', endereco: 'Rua antiga, 20', pendente: true })
    for (const campo of ['rua', 'bairro', 'cidade', 'proximaCobranca'] as const) {
      expect(clientes[1][campo]).toBeUndefined()
    }
  })

  it('lê o encaixe no dia de quem tem, com ou sem depoisDe, e quem não tem fica sem o campo', () => {
    contexto()
    simulado.efeitos[0]()
    simulado.onSnapshot.mock.calls[0][2]({
      docs: [
        { id: 'ana', data: () => ({ ...cliente, encaixeNoDia: { data: '2026-10-05', depoisDe: 'caio' } }), metadata: { hasPendingWrites: false } },
        { id: 'bia', data: () => ({ ...cliente, encaixeNoDia: { data: '2026-10-05' } }), metadata: { hasPendingWrites: false } },
        { id: 'caio', data: () => cliente, metadata: { hasPendingWrites: false } },
      ],
      metadata: { fromCache: true },
    })
    const [clientes] = simulado.setters[0].mock.calls[0] as [Cliente[]]
    expect(clientes.map((c) => c.encaixeNoDia)).toStrictEqual([
      { data: '2026-10-05', depoisDe: 'caio' }, { data: '2026-10-05' }, undefined,
    ])
  })

  it('lê ausenteAnterior de quem tem, e quem não tem fica sem o campo', () => {
    contexto()
    simulado.efeitos[0]()
    simulado.onSnapshot.mock.calls[0][2]({
      docs: [
        { id: 'ana', data: () => ({ ...cliente, ausenteAnterior: '2026-10-13' }), metadata: { hasPendingWrites: false } },
        { id: 'bia', data: () => cliente, metadata: { hasPendingWrites: false } },
      ],
      metadata: { fromCache: true },
    })
    const [clientes] = simulado.setters[0].mock.calls[0] as [Cliente[]]
    expect(clientes.map((c) => c.ausenteAnterior)).toStrictEqual(['2026-10-13', undefined])
  })
})

describe('próxima cobrança', () => {
  it('define a data no cliente com carimbo e autoria, sem esperar o servidor', () => {
    simulado.updateDoc.mockReturnValueOnce(new Promise(() => {}))
    expect(contexto().definirProximaCobranca(cliente, '2026-11-06')).toBeUndefined()
    expect(doc).toHaveBeenCalledWith({}, 'businesses', 'loja-treino', 'clients', 'ana')
    expect(simulado.updateDoc).toHaveBeenCalledExactlyOnceWith('referencia', {
      proximaCobranca: '2026-11-06', atualizadoPor: 'aparelho', atualizadoEm: 'carimbo-do-servidor',
    })
  })

  it('remove a data usando deleteField sem tocar nos outros campos', () => {
    contexto().removerProximaCobranca(cliente)
    expect(simulado.updateDoc).toHaveBeenCalledExactlyOnceWith('referencia', {
      proximaCobranca: 'remover-campo', atualizadoPor: 'aparelho', atualizadoEm: 'carimbo-do-servidor',
    })
  })

  it('não escreve sem empresa', () => {
    simulado.businessId = null
    contexto().definirProximaCobranca(cliente, '2026-11-06')
    contexto().removerProximaCobranca(cliente)
    expect(simulado.updateDoc).not.toHaveBeenCalled()
  })

  it.each(['definir', 'remover'])('empilha a falha de %s no provider de clientes', async (acao) => {
    const causa = new Error('permission-denied')
    simulado.updateDoc.mockRejectedValueOnce(causa)
    const erro = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const valor = contexto()
    if (acao === 'definir') valor.definirProximaCobranca(cliente, '2026-11-06')
    else valor.removerProximaCobranca(cliente)
    await Promise.resolve()
    expect(falhasEmpilhadas()).toEqual([{
      id: expect.any(String), quando: expect.any(Date),
      mensagem: `Não foi possível ${acao === 'definir' ? 'salvar' : 'remover'} a próxima cobrança de Ana.`,
    }])
    erro.mockRestore()
  })
})

describe('marcarNaRota', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 9, 14, 10))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('grava Visitado em um único update, com a data de hoje, o carimbo e a autoria', () => {
    contexto().marcarNaRota(cliente, 'visitado')
    expect(simulado.updateDoc).toHaveBeenCalledTimes(1)
    expect(simulado.updateDoc).toHaveBeenCalledWith('referencia', {
      ultimaMarca: 'visitado', ultimaMarcaEm: '2026-10-14', ultimoVisitado: '2026-10-14',
      visitadoAnterior: 'remover-campo',
      atualizadoPor: 'aparelho', atualizadoEm: 'carimbo-do-servidor',
    })
  })

  it('grava Ausente sem tocar na última visita', () => {
    contexto().marcarNaRota(cliente, 'ausente')
    expect(simulado.updateDoc).toHaveBeenCalledWith('referencia', {
      ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-14',
      atualizadoPor: 'aparelho', atualizadoEm: 'carimbo-do-servidor',
    })
  })

  it('Desmarcar apaga a marca de hoje e devolve a visita anterior no mesmo update', () => {
    contexto().marcarNaRota({
      ...cliente, ultimaMarca: 'visitado', ultimaMarcaEm: '2026-10-14',
      ultimoVisitado: '2026-10-14', visitadoAnterior: '2026-09-14',
    }, 'desmarcar')
    expect(simulado.updateDoc).toHaveBeenCalledWith('referencia', {
      ultimoVisitado: '2026-09-14',
      visitadoAnterior: 'remover-campo', ultimaMarca: 'remover-campo', ultimaMarcaEm: 'remover-campo',
      atualizadoPor: 'aparelho', atualizadoEm: 'carimbo-do-servidor',
    })
  })

  it.each([
    ['visitado', { ultimoVisitado: '2026-10-14', visitadoAnterior: 'remover-campo' }], ['ausente', {}],
  ] as const)('marcar %s quem foi ausente ontem guarda ausenteAnterior no mesmo update', (marca, visita) => {
    contexto().marcarNaRota({ ...cliente, ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-13' }, marca)
    expect(simulado.updateDoc).toHaveBeenCalledExactlyOnceWith('referencia', {
      ultimaMarca: marca, ultimaMarcaEm: '2026-10-14', ausenteAnterior: '2026-10-13', ...visita,
      atualizadoPor: 'aparelho', atualizadoEm: 'carimbo-do-servidor',
    })
  })

  it('Desmarcar devolve a ausência anterior e apaga ausenteAnterior no mesmo update', () => {
    contexto().marcarNaRota({
      ...cliente, ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-14', ausenteAnterior: '2026-10-13',
    }, 'desmarcar')
    expect(simulado.updateDoc).toHaveBeenCalledExactlyOnceWith('referencia', {
      ultimaMarca: 'ausente', ultimaMarcaEm: '2026-10-13', ausenteAnterior: 'remover-campo',
      atualizadoPor: 'aparelho', atualizadoEm: 'carimbo-do-servidor',
    })
  })

  it('não escreve quando a alteração é vazia', () => {
    contexto().marcarNaRota(cliente, 'desmarcar')
    contexto().marcarNaRota({ ...cliente, ultimoVisitado: '2026-10-14' }, 'ausente')
    expect(simulado.updateDoc).not.toHaveBeenCalled()
  })

  it('não escreve sem empresa', () => {
    simulado.businessId = null
    contexto().marcarNaRota(cliente, 'visitado')
    expect(simulado.updateDoc).not.toHaveBeenCalled()
  })

  it('empilha a falha com o nome do cliente quando o servidor recusa', async () => {
    const causa = new Error('permission-denied')
    simulado.updateDoc.mockReturnValueOnce(Promise.reject(causa))
    const erro = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    contexto().marcarNaRota(cliente, 'visitado')
    expect(falhasEmpilhadas()).toEqual([])
    await Promise.resolve()
    await Promise.resolve()
    expect(erro).toHaveBeenCalledWith('[clientes]', 'Não foi possível marcar a visita de Ana.', causa)
    expect(falhasEmpilhadas()).toEqual([{
      id: expect.any(String), mensagem: 'Não foi possível marcar a visita de Ana.',
      quando: expect.any(Date),
    }])
    erro.mockRestore()
  })
})

describe('definirOrdensNaRota', () => {
  const carimbos = { atualizadoEm: 'carimbo-do-servidor', atualizadoPor: 'aparelho' }
  const apagado = 'remover-campo'
  const n = (
    clienteId: string, ordemNaRota: number | null, subOrdemNaRota: number | null = null, desempateNaRota: number | null = null,
  ) => ({ clienteId, ordemNaRota, subOrdemNaRota, desempateNaRota })

  it('grava os três campos de cada cliente de um arraste num lote só, no documento de cada um', () => {
    contexto().definirOrdensNaRota([n('ana', 26), n('bia', 27, 2, 1)])
    expect(doc).toHaveBeenNthCalledWith(1, {}, 'businesses', 'loja-treino', 'clients', 'ana')
    expect(doc).toHaveBeenNthCalledWith(2, {}, 'businesses', 'loja-treino', 'clients', 'bia')
    expect(simulado.writeBatch).toHaveBeenCalledTimes(1)
    expect(simulado.lote.update.mock.calls).toEqual([
      ['referencia', { ordemNaRota: 26, subOrdemNaRota: apagado, desempateNaRota: apagado, ...carimbos }],
      ['referencia', { ordemNaRota: 27, subOrdemNaRota: 2, desempateNaRota: 1, ...carimbos }],
    ])
    expect(simulado.lote.commit).toHaveBeenCalledTimes(1)
    expect(simulado.updateDoc).not.toHaveBeenCalled()
  })

  it('um número só também vai em lote, com os carimbos', () => {
    contexto().definirOrdensNaRota([n('ana', 11, 3)])
    expect(simulado.lote.update.mock.calls).toEqual([
      ['referencia', { ordemNaRota: 11, subOrdemNaRota: 3, desempateNaRota: apagado, ...carimbos }],
    ])
    expect(simulado.lote.commit).toHaveBeenCalledTimes(1)
    expect(simulado.updateDoc).not.toHaveBeenCalled()
  })

  it('null apaga o campo com deleteField, em vez de gravar 0 ou null', () => {
    contexto().definirOrdensNaRota([n('ana', null), n('bia', 1, null, 4)])
    expect(simulado.lote.update.mock.calls).toEqual([
      ['referencia', { ordemNaRota: apagado, subOrdemNaRota: apagado, desempateNaRota: apagado, ...carimbos }],
      ['referencia', { ordemNaRota: 1, subOrdemNaRota: apagado, desempateNaRota: 4, ...carimbos }],
    ])
  })

  it('sem ordemNaRota apaga os três, mesmo que venham subnúmero e desempate, porque a regra recusa os dois sozinhos', () => {
    contexto().definirOrdensNaRota([n('ana', null, 3, 2)])
    expect(simulado.lote.update.mock.calls).toEqual([
      ['referencia', { ordemNaRota: apagado, subOrdemNaRota: apagado, desempateNaRota: apagado, ...carimbos }],
    ])
  })

  it('não escreve com lista vazia nem sem empresa', () => {
    contexto().definirOrdensNaRota([])
    simulado.businessId = null
    contexto().definirOrdensNaRota([n('ana', 3)])
    expect(simulado.writeBatch).not.toHaveBeenCalled()
    expect(simulado.lote.commit).not.toHaveBeenCalled()
    expect(simulado.updateDoc).not.toHaveBeenCalled()
  })

  it('empilha a falha da nova ordem quando o servidor recusa o lote', async () => {
    const causa = new Error('permission-denied')
    const erro = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    simulado.lote.commit.mockReturnValueOnce(Promise.reject(causa))
    contexto().definirOrdensNaRota([n('ana', 3)])
    expect(falhasEmpilhadas()).toEqual([])
    await Promise.resolve()
    await Promise.resolve()
    expect(erro).toHaveBeenCalledExactlyOnceWith('[clientes]', 'Não foi possível salvar a nova ordem da rota.', causa)
    expect(falhasEmpilhadas().map((falha) => falha.mensagem)).toEqual(['Não foi possível salvar a nova ordem da rota.'])
    erro.mockRestore()
  })
})

describe('definirEncaixesNoDia', () => {
  const carimbos = { atualizadoEm: 'carimbo-do-servidor', atualizadoPor: 'aparelho' }

  it('grava o encaixe de cada cliente de um arraste num lote só, no documento de cada um', () => {
    contexto().definirEncaixesNoDia([
      { clienteId: 'ana', encaixeNoDia: { data: '2026-10-05', depoisDe: 'caio' } },
      { clienteId: 'bia', encaixeNoDia: { data: '2026-10-05' } },
    ])
    expect(doc).toHaveBeenNthCalledWith(1, {}, 'businesses', 'loja-treino', 'clients', 'ana')
    expect(doc).toHaveBeenNthCalledWith(2, {}, 'businesses', 'loja-treino', 'clients', 'bia')
    expect(simulado.writeBatch).toHaveBeenCalledTimes(1)
    expect(simulado.lote.update.mock.calls).toStrictEqual([
      ['referencia', { encaixeNoDia: { data: '2026-10-05', depoisDe: 'caio' }, ...carimbos }],
      ['referencia', { encaixeNoDia: { data: '2026-10-05' }, ...carimbos }],
    ])
    expect(simulado.lote.commit).toHaveBeenCalledTimes(1)
    expect(simulado.updateDoc).not.toHaveBeenCalled()
  })

  it('null apaga o campo com deleteField, porque a regra recusa null', () => {
    contexto().definirEncaixesNoDia([
      { clienteId: 'ana', encaixeNoDia: null },
      { clienteId: 'bia', encaixeNoDia: { data: '2026-10-05', depoisDe: 'caio' } },
    ])
    expect(simulado.lote.update.mock.calls).toStrictEqual([
      ['referencia', { encaixeNoDia: 'remover-campo', ...carimbos }],
      ['referencia', { encaixeNoDia: { data: '2026-10-05', depoisDe: 'caio' }, ...carimbos }],
    ])
  })

  it('não toca nos números da rota', () => {
    contexto().definirEncaixesNoDia([{ clienteId: 'ana', encaixeNoDia: { data: '2026-10-05' } }])
    const [, campos] = simulado.lote.update.mock.calls[0] as unknown as [unknown, Record<string, unknown>]
    expect(Object.keys(campos).sort()).toEqual(['atualizadoEm', 'atualizadoPor', 'encaixeNoDia'])
  })

  it('não escreve com lista vazia nem sem empresa', () => {
    contexto().definirEncaixesNoDia([])
    simulado.businessId = null
    contexto().definirEncaixesNoDia([{ clienteId: 'ana', encaixeNoDia: null }])
    expect(simulado.writeBatch).not.toHaveBeenCalled()
    expect(simulado.lote.commit).not.toHaveBeenCalled()
    expect(simulado.updateDoc).not.toHaveBeenCalled()
  })

  it('empilha a falha da nova ordem quando o servidor recusa o lote', async () => {
    const causa = new Error('permission-denied')
    const erro = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    simulado.lote.commit.mockReturnValueOnce(Promise.reject(causa))
    contexto().definirEncaixesNoDia([{ clienteId: 'ana', encaixeNoDia: { data: '2026-10-05' } }])
    expect(falhasEmpilhadas()).toEqual([])
    await Promise.resolve()
    await Promise.resolve()
    expect(erro).toHaveBeenCalledExactlyOnceWith('[clientes]', 'Não foi possível salvar a nova ordem da rota.', causa)
    expect(falhasEmpilhadas().map((falha) => falha.mensagem)).toEqual(['Não foi possível salvar a nova ordem da rota.'])
    erro.mockRestore()
  })
})
