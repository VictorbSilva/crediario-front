// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { instalarDialogo } from '@/test/dialogo'
import type { Cliente } from '@/types/cliente'
import { NumeroNaRota } from './NumeroNaRota'

function cliente(id: string, numero: number, nome: string, extras: Partial<Cliente> = {}): Cliente {
  return {
    id, numero, nome, nomeBusca: nome.toLowerCase(), cadastradoEm: '2026-08-01', criadoEm: null,
    atualizadoEm: null, atualizadoPor: 'x', pendente: false, ...extras,
  }
}

const ANA = cliente('ana', 12, 'Ana Lima')
const MARIA = cliente('maria', 13, 'Maria Souza', { ordemNaRota: 7 })
const BETO = cliente('beto', 14, 'Beto Reis', { ordemNaRota: 20 })
const ZECA = cliente('zeca', 15, 'Zeca Arquivado', { ordemNaRota: 50, arquivado: true })
const TODOS = [ANA, MARIA, BETO, ZECA]

const AVISO = 'Este aparelho ainda não sincronizou a lista de clientes: não dá para conferir se outro cliente já tem este número.'

function montar(alvo: Cliente, { clientes = TODOS, confiavel = true } = {}) {
  const aoSalvar = vi.fn()
  const aoFechar = vi.fn()
  render(<NumeroNaRota cliente={alvo} clientes={clientes} confiavel={confiavel} aoSalvar={aoSalvar} aoFechar={aoFechar} />)
  return { aoSalvar, aoFechar }
}

function campo(): HTMLInputElement {
  return screen.getByLabelText(/Número de ordem/) as HTMLInputElement
}

function digitar(valor: string) {
  fireEvent.change(campo(), { target: { value: valor } })
}

function erro(): string | null {
  return screen.queryByRole('alert')?.textContent ?? null
}

function salvar() {
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
}

beforeAll(() => {
  instalarDialogo()
})

afterEach(() => {
  cleanup()
})

describe('NumeroNaRota — abertura', () => {
  it('cliente sem número abre com a sugestão: o maior dos não arquivados mais 1', () => {
    montar(ANA)

    expect(screen.getByRole('heading', { name: 'Número na rota' })).toBeTruthy()
    expect(screen.getByText('Ana Lima')).toBeTruthy()
    expect(campo().value).toBe('21')
    expect(campo().getAttribute('inputmode')).toBe('numeric')
    expect(erro()).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tirar o número' })).toBeNull()
    expect(screen.queryByText(AVISO)).toBeNull()
  })

  it('cliente com número abre com o número dele e oferece tirar o número', () => {
    montar(MARIA)

    expect(campo().value).toBe('7')
    expect(erro()).toBeNull()
    expect(screen.getByRole('button', { name: 'Tirar o número' })).toBeTruthy()
  })

  it('sem número livre depois do maior, abre vazio', () => {
    montar(ANA, { clientes: [ANA, { ...BETO, ordemNaRota: 9999 }] })

    expect(campo().value).toBe('')
  })

  it('com a lista sem sincronizar, avisa e não sugere; o número atual continua no campo', () => {
    montar(ANA, { confiavel: false })
    expect(screen.getByText(AVISO)).toBeTruthy()
    expect(campo().value).toBe('')

    cleanup()
    montar(MARIA, { confiavel: false })
    expect(screen.getByText(AVISO)).toBeTruthy()
    expect(campo().value).toBe('7')
  })
})

describe('NumeroNaRota — erros', () => {
  it.each([
    ['abc', 'Só número inteiro'],
    ['2.5', 'Só número inteiro'],
    ['0', 'Entre 1 e 9999'],
    ['10000', 'Entre 1 e 9999'],
    ['7', 'O número 7 já é de Maria Souza'],
  ])('%j mostra "%s" e não salva', (texto, mensagem) => {
    const { aoSalvar, aoFechar } = montar(ANA)

    digitar(texto)
    expect(erro()).toBe(mensagem)
    salvar()

    expect(aoSalvar).not.toHaveBeenCalled()
    expect(aoFechar).not.toHaveBeenCalled()
  })

  it('o número de um arquivado e o próprio número do cliente não são erro', () => {
    montar(MARIA)

    digitar('50')
    expect(erro()).toBeNull()
    digitar('7')
    expect(erro()).toBeNull()
  })

  it('com a lista sem sincronizar, ainda recusa o número que este aparelho já conhece', () => {
    montar(ANA, { confiavel: false })

    digitar('20')

    expect(erro()).toBe('O número 20 já é de Beto Reis')
  })
})

describe('NumeroNaRota — gravação', () => {
  it('salva o número digitado, sem espaços nem zeros à esquerda, e fecha', () => {
    const { aoSalvar, aoFechar } = montar(ANA)

    digitar(' 0012 ')
    salvar()

    expect(aoSalvar).toHaveBeenCalledExactlyOnceWith([{ clienteId: 'ana', ordemNaRota: 12 }])
    expect(aoFechar).toHaveBeenCalledTimes(1)
  })

  it('aceitar a sugestão grava a sugestão', () => {
    const { aoSalvar } = montar(ANA)

    salvar()

    expect(aoSalvar).toHaveBeenCalledExactlyOnceWith([{ clienteId: 'ana', ordemNaRota: 21 }])
  })

  it('trocar o número de quem já tem grava o novo', () => {
    const { aoSalvar } = montar(MARIA)

    digitar('8')
    salvar()

    expect(aoSalvar).toHaveBeenCalledExactlyOnceWith([{ clienteId: 'maria', ordemNaRota: 8 }])
  })

  it('"Tirar o número" grava null e fecha', () => {
    const { aoSalvar, aoFechar } = montar(MARIA)

    fireEvent.click(screen.getByRole('button', { name: 'Tirar o número' }))

    expect(aoSalvar).toHaveBeenCalledExactlyOnceWith([{ clienteId: 'maria', ordemNaRota: null }])
    expect(aoFechar).toHaveBeenCalledTimes(1)
  })

  it('apagar o campo de quem tem número e salvar também tira o número', () => {
    const { aoSalvar } = montar(MARIA)

    digitar('  ')
    salvar()

    expect(aoSalvar).toHaveBeenCalledExactlyOnceWith([{ clienteId: 'maria', ordemNaRota: null }])
  })

  it('salvar sem mudar nada fecha sem gravar', () => {
    const comNumero = montar(MARIA)
    salvar()
    expect(comNumero.aoSalvar).not.toHaveBeenCalled()
    expect(comNumero.aoFechar).toHaveBeenCalledTimes(1)

    cleanup()
    const semNumero = montar(ANA, { confiavel: false })
    salvar()
    expect(semNumero.aoSalvar).not.toHaveBeenCalled()
    expect(semNumero.aoFechar).toHaveBeenCalledTimes(1)
  })

  it('Cancelar fecha sem gravar', () => {
    const { aoSalvar, aoFechar } = montar(MARIA)

    digitar('8')
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(aoSalvar).not.toHaveBeenCalled()
    expect(aoFechar).toHaveBeenCalledTimes(1)
  })
})
