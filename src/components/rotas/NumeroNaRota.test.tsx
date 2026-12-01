// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { instalarDialogo } from '@/test/dialogo'
import type { Cliente } from '@/types/cliente'
import { NumeroNaRota } from './NumeroNaRota'
import type { AncoraDoBalao } from './NumeroNaRota'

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
const LIA = cliente('lia', 16, 'Lia Prado', { ordemNaRota: 3, subOrdemNaRota: 1, desempateNaRota: 2 })
const TODOS = [ANA, MARIA, BETO, ZECA, LIA]
const NO_TOPO: AncoraDoBalao = { top: 100, bottom: 144, left: 20 }

function n(clienteId: string, ordemNaRota: number | null, subOrdemNaRota: number | null = null) {
  return { clienteId, ordemNaRota, subOrdemNaRota, desempateNaRota: null }
}

function montar(alvo: Cliente, { clientes = TODOS, confiavel = true, ancora = NO_TOPO } = {}) {
  const aoSalvar = vi.fn()
  const aoFechar = vi.fn()
  render(
    <NumeroNaRota
      cliente={alvo} clientes={clientes} confiavel={confiavel} ancora={ancora}
      aoSalvar={aoSalvar} aoFechar={aoFechar}
    />,
  )
  return { aoSalvar, aoFechar }
}

function balao(): HTMLDialogElement {
  return screen.getByRole('dialog') as HTMLDialogElement
}

function campo(): HTMLInputElement {
  return screen.getByLabelText('Número de ordem') as HTMLInputElement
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
  vi.restoreAllMocks()
})

describe('NumeroNaRota — abertura', () => {
  it('abre como modal, com o nome do cliente no rótulo, a tela escurecida e o campo de até 8 caracteres', () => {
    montar(ANA)

    expect(balao().open).toBe(true)
    expect(screen.getByRole('dialog', { name: 'Número na rota de Ana Lima' })).toBe(balao())
    expect(balao().className).toContain('backdrop:bg-slate-900/40')
    expect(campo().maxLength).toBe(8)
  })

  // No iPhone, o teclado "numeric" não tem ponto nem vírgula, e o dono não teria como digitar 1,1.
  it('o campo pede o teclado decimal, que tem a vírgula, e tem largura para "12.10"', () => {
    montar(LIA)

    expect(campo().getAttribute('inputmode')).toBe('decimal')
    expect(campo().className.split(' ')).toContain('w-20')
    expect(campo().className.split(' ')).not.toContain('w-16')
  })

  it('cliente sem número abre com a sugestão, selecionada e com foco, e sem "Tirar o número"', () => {
    montar(ANA)

    expect(campo().value).toBe('21')
    expect(document.activeElement).toBe(campo())
    expect([campo().selectionStart, campo().selectionEnd]).toEqual([0, 2])
    expect(erro()).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tirar o número' })).toBeNull()
  })

  it('cliente com número abre com o número dele e oferece tirar o número', () => {
    montar(MARIA)

    expect(campo().value).toBe('7')
    expect([campo().selectionStart, campo().selectionEnd]).toEqual([0, 1])
    expect(erro()).toBeNull()
    expect(screen.getByRole('button', { name: 'Tirar o número' })).toBeTruthy()
  })

  it('cliente com subnúmero abre com o número escrito com ponto, sem o desempate', () => {
    montar(LIA)

    expect(campo().value).toBe('3.1')
    expect([campo().selectionStart, campo().selectionEnd]).toEqual([0, 3])
  })

  it('sem número livre depois do maior, abre vazio', () => {
    montar(ANA, { clientes: [ANA, { ...BETO, ordemNaRota: 9999 }] })

    expect(campo().value).toBe('')
  })

  it('com a lista sem sincronizar, não sugere e não avisa nada; o número atual continua no campo', () => {
    montar(ANA, { confiavel: false })
    expect(campo().value).toBe('')
    expect(balao().querySelectorAll('p')).toHaveLength(0)

    cleanup()
    montar(MARIA, { confiavel: false })
    expect(campo().value).toBe('7')
    expect(balao().querySelectorAll('p')).toHaveLength(0)
  })
})

describe('NumeroNaRota — posição', () => {
  const TELA = { largura: 375, altura: 800 }

  function abrirEm(ancora: AncoraDoBalao, tamanho = { width: 200, height: 60 }) {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(TELA.largura)
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(TELA.altura)
    vi.spyOn(HTMLDialogElement.prototype, 'getBoundingClientRect').mockReturnValue({ ...tamanho } as DOMRect)
    montar(ANA, { ancora })
    return { top: balao().style.top, left: balao().style.left }
  }

  it('botão na metade de cima: abre logo abaixo dele, alinhado à esquerda', () => {
    expect(abrirEm({ top: 100, bottom: 144, left: 20 })).toEqual({ top: '148px', left: '20px' })
  })

  it('botão na metade de baixo: abre acima, para o teclado não cobrir', () => {
    expect(abrirEm({ top: 600, bottom: 644, left: 20 })).toEqual({ top: '536px', left: '20px' })
  })

  it('o meio do botão decide: exatamente no meio da tela abre abaixo; um pixel depois, acima', () => {
    expect(abrirEm({ top: 378, bottom: 422, left: 20 }).top).toBe('426px')
    cleanup()
    vi.restoreAllMocks()
    expect(abrirEm({ top: 379, bottom: 423, left: 20 }).top).toBe('315px')
  })

  it('nunca a menos de 8 px da borda, na largura e na altura', () => {
    expect(abrirEm({ top: 100, bottom: 144, left: 300 }).left).toBe('167px')
    cleanup()
    vi.restoreAllMocks()
    expect(abrirEm({ top: 100, bottom: 144, left: 2 }).left).toBe('8px')
    cleanup()
    vi.restoreAllMocks()
    expect(abrirEm({ top: 600, bottom: 644, left: 20 }, { width: 200, height: 700 }).top).toBe('8px')
    cleanup()
    vi.restoreAllMocks()
    expect(abrirEm({ top: 100, bottom: 144, left: 20 }, { width: 200, height: 700 }).top).toBe('92px')
  })
})

describe('NumeroNaRota — erros', () => {
  it.each([
    ['abc', 'Use um número como 3 ou 3.1'],
    ['1.01', 'Use um número como 3 ou 3.1'],
    ['0', 'Entre 1 e 9999'],
    ['10000', 'Entre 1 e 9999'],
    ['1.0', 'Depois do ponto, de 1 a 999'],
    ['1.1000', 'Depois do ponto, de 1 a 999'],
  ])('%j mostra "%s" abaixo do campo e não salva', (texto, mensagem) => {
    const { aoSalvar, aoFechar } = montar(ANA)

    digitar(texto)
    expect(erro()).toBe(mensagem)
    const alerta = screen.getByRole('alert')
    expect(alerta.className).toContain('text-danger')
    expect(alerta.className).toContain('max-w-[15rem]')
    expect(campo().getAttribute('aria-describedby')).toBe(alerta.id)
    expect(campo().compareDocumentPosition(alerta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    salvar()

    expect(aoSalvar).not.toHaveBeenCalled()
    expect(aoFechar).not.toHaveBeenCalled()
  })

  it('o número de outro cliente não é erro: repetir é permitido, e salva', () => {
    const { aoSalvar } = montar(ANA)

    digitar('7')
    expect(erro()).toBeNull()
    expect(campo().getAttribute('aria-describedby')).toBeNull()
    digitar('3.1')
    expect(erro()).toBeNull()
    salvar()

    expect(aoSalvar).toHaveBeenCalledExactlyOnceWith([n('ana', 3, 1)])
  })

  it('com a lista sem sincronizar, o número de outro cliente também não é erro', () => {
    montar(ANA, { confiavel: false })

    digitar('20')

    expect(erro()).toBeNull()
  })
})

describe('NumeroNaRota — gravação', () => {
  it('salva o número digitado, sem espaços nem zeros à esquerda, e fecha', () => {
    const { aoSalvar, aoFechar } = montar(ANA)

    digitar(' 0012 ')
    salvar()

    expect(aoSalvar).toHaveBeenCalledExactlyOnceWith([n('ana', 12)])
    expect(aoFechar).toHaveBeenCalledTimes(1)
  })

  it('Enter, que envia o formulário, também salva', () => {
    const { aoSalvar, aoFechar } = montar(ANA)

    digitar('33')
    fireEvent.submit(campo().form!)

    expect(aoSalvar).toHaveBeenCalledExactlyOnceWith([n('ana', 33)])
    expect(aoFechar).toHaveBeenCalledTimes(1)
  })

  it('aceitar a sugestão grava a sugestão', () => {
    const { aoSalvar } = montar(ANA)

    salvar()

    expect(aoSalvar).toHaveBeenCalledExactlyOnceWith([n('ana', 21)])
  })

  it.each([
    ['3.1', 3, 1],
    ['3,1', 3, 1],
    ['2.5', 2, 5],
    ['3.10', 3, 10],
  ])('%j grava o inteiro e o subnúmero lidos, nunca o texto como número', (texto, ordemNaRota, subOrdemNaRota) => {
    const { aoSalvar } = montar(ANA)

    digitar(texto)
    salvar()

    expect(aoSalvar).toHaveBeenCalledExactlyOnceWith([n('ana', ordemNaRota, subOrdemNaRota)])
  })

  it('trocar o número de quem já tem grava o novo', () => {
    const { aoSalvar } = montar(MARIA)

    digitar('8')
    salvar()

    expect(aoSalvar).toHaveBeenCalledExactlyOnceWith([n('maria', 8)])
  })

  it.each([
    ['4', 4, null],
    ['3', 3, null],
    ['3.2', 3, 2],
  ])('mudar o número completo de quem tem desempate (%j) zera o desempate: ele entra no fim dos iguais', (texto, ordemNaRota, subOrdemNaRota) => {
    const { aoSalvar } = montar(LIA)

    digitar(texto)
    salvar()

    expect(aoSalvar).toHaveBeenCalledExactlyOnceWith([n('lia', ordemNaRota, subOrdemNaRota)])
  })

  it('"Tirar o número" grava null nos três campos e fecha', () => {
    const { aoSalvar, aoFechar } = montar(LIA)

    fireEvent.click(screen.getByRole('button', { name: 'Tirar o número' }))

    expect(aoSalvar).toHaveBeenCalledExactlyOnceWith([n('lia', null)])
    expect(aoFechar).toHaveBeenCalledTimes(1)
  })

  it('apagar o campo de quem tem número e salvar também tira o número', () => {
    const { aoSalvar } = montar(MARIA)

    digitar('  ')
    salvar()

    expect(aoSalvar).toHaveBeenCalledExactlyOnceWith([n('maria', null)])
  })

  it('salvar sem mudar nada fecha sem gravar, mesmo escrito de outro jeito', () => {
    const comNumero = montar(MARIA)
    salvar()
    expect(comNumero.aoSalvar).not.toHaveBeenCalled()
    expect(comNumero.aoFechar).toHaveBeenCalledTimes(1)

    cleanup()
    const comSubnumero = montar(LIA)
    digitar(' 3,1 ')
    salvar()
    expect(comSubnumero.aoSalvar).not.toHaveBeenCalled()
    expect(comSubnumero.aoFechar).toHaveBeenCalledTimes(1)

    cleanup()
    const semNumero = montar(ANA, { confiavel: false })
    salvar()
    expect(semNumero.aoSalvar).not.toHaveBeenCalled()
    expect(semNumero.aoFechar).toHaveBeenCalledTimes(1)
  })
})

describe('NumeroNaRota — fechar', () => {
  it('o "x" fecha sem gravar', () => {
    const { aoSalvar, aoFechar } = montar(MARIA)

    digitar('8')
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))

    expect(aoSalvar).not.toHaveBeenCalled()
    expect(aoFechar).toHaveBeenCalledTimes(1)
  })

  it('tocar fora do balão, no próprio <dialog>, fecha sem gravar', () => {
    const { aoSalvar, aoFechar } = montar(MARIA)

    digitar('8')
    fireEvent.click(balao())

    expect(aoSalvar).not.toHaveBeenCalled()
    expect(aoFechar).toHaveBeenCalledTimes(1)
  })

  it('tocar dentro do balão não fecha', () => {
    const { aoFechar } = montar(MARIA)

    fireEvent.click(campo())
    digitar('abc')
    fireEvent.click(screen.getByRole('alert'))
    fireEvent.click(balao().firstElementChild!)

    expect(aoFechar).not.toHaveBeenCalled()
  })

  it('Esc, que o navegador transforma no fechamento do <dialog>, fecha sem gravar', () => {
    const { aoSalvar, aoFechar } = montar(MARIA)

    act(() => {
      balao().close()
    })

    expect(aoSalvar).not.toHaveBeenCalled()
    expect(aoFechar).toHaveBeenCalledTimes(1)
  })
})
