// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { DndContext } from '@dnd-kit/core'
import { SortableContext } from '@dnd-kit/sortable'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Cliente } from '@/types/cliente'
import { ParadaDaRota, ParadaFixa } from './ParadaDaRota'

// O `ParadaDaRota.test.ts` cobre o corpo do card sem montar. Aqui o card monta, para clicar
// no botão do número de ordem.

const ANA: Cliente = {
  id: 'ana', numero: 12, nome: 'Ana Lima', nomeBusca: 'ana lima', endereco: 'Rua A, 10',
  cadastradoEm: '2026-09-03', criadoEm: null, atualizadoEm: null, atualizadoPor: 'x', pendente: false,
}

// O retângulo do botão tocado é a âncora do balão. No jsdom ele sai zerado, então o teste o fixa.
function comRetangulo(botao: HTMLElement): DOMRect {
  const retangulo = { top: 300, bottom: 344, left: 56, right: 100, width: 44, height: 44 } as DOMRect
  vi.spyOn(botao, 'getBoundingClientRect').mockReturnValue(retangulo)
  return retangulo
}

function arrastavel(card: ReactElement) {
  return render(
    <MemoryRouter>
      <DndContext>
        <SortableContext items={['ana']}>
          <ul>{card}</ul>
        </SortableContext>
      </DndContext>
    </MemoryRouter>,
  )
}

function fixa(card: ReactElement) {
  return render(
    <MemoryRouter>
      <ul>{card}</ul>
    </MemoryRouter>,
  )
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('ParadaDaRota — número de ordem', () => {
  it('sem número, mostra o "+" de 44 px logo depois da alça, e ele pede para numerar com a posição dele', () => {
    const aoNumerar = vi.fn()
    arrastavel(<ParadaDaRota cliente={ANA} aoNumerar={aoNumerar} />)

    const botoes = within(screen.getByRole('listitem')).getAllByRole('button')
    expect(botoes.map((b) => b.getAttribute('aria-label'))).toEqual(['Arrastar Ana Lima', 'Dar número de ordem a Ana Lima'])
    const mais = botoes[1]
    expect(mais.className).toContain('min-h-11')
    expect(mais.className).toContain('min-w-11')
    expect(mais.className).not.toContain('touch-none')

    const retangulo = comRetangulo(mais)
    fireEvent.click(mais)

    expect(aoNumerar).toHaveBeenCalledExactlyOnceWith(ANA, retangulo)
  })

  it('com número, mostra o número em destaque no lugar do "+", e ele também pede para numerar', () => {
    const aoNumerar = vi.fn()
    const comNumero = { ...ANA, ordemNaRota: 7 }
    arrastavel(<ParadaDaRota cliente={comNumero} aoNumerar={aoNumerar} />)

    const botao = screen.getByRole('button', { name: 'Número de ordem 7 de Ana Lima. Trocar' })
    expect(botao.textContent).toBe('7')
    expect(botao.className).toContain('min-h-11')
    expect(screen.queryByRole('button', { name: /^Dar número de ordem/ })).toBeNull()

    const retangulo = comRetangulo(botao)
    fireEvent.click(botao)

    expect(aoNumerar).toHaveBeenCalledExactlyOnceWith(comNumero, retangulo)
  })

  it('na lista de cobranças, sem alça, o botão vem logo depois do espaço da alça', () => {
    const aoNumerar = vi.fn()
    fixa(<ParadaFixa cliente={ANA} cobrancaMarcada aoNumerar={aoNumerar} />)

    const li = screen.getByRole('listitem')
    expect(within(li).queryByRole('button', { name: /^Arrastar/ })).toBeNull()
    const mais = within(li).getByRole('button', { name: 'Dar número de ordem a Ana Lima' })
    expect(mais.previousElementSibling?.getAttribute('aria-hidden')).toBe('true')

    const retangulo = comRetangulo(mais)
    fireEvent.click(mais)

    expect(aoNumerar).toHaveBeenCalledExactlyOnceWith(ANA, retangulo)
  })

  it('sem quem numere, não há botão de número', () => {
    arrastavel(<ParadaDaRota cliente={{ ...ANA, ordemNaRota: 7 }} />)

    expect(screen.queryByRole('button', { name: /Número de ordem|Dar número/ })).toBeNull()
  })
})

describe('ParadaDaRota — subnúmero', () => {
  it('com subnúmero, o botão mostra o número com ponto, e o rótulo também; o desempate não aparece', () => {
    const comSubnumero = { ...ANA, ordemNaRota: 1, subOrdemNaRota: 10, desempateNaRota: 2 }
    arrastavel(<ParadaDaRota cliente={comSubnumero} aoNumerar={vi.fn()} />)

    const botao = screen.getByRole('button', { name: 'Número de ordem 1.10 de Ana Lima. Trocar' })
    expect(botao.textContent).toBe('1.10')
  })

  // Num flex, o botão só cresce com o número se não encolher e o texto não quebrar: "12.10" numa
  // linha só, nunca "12." em cima de "10".
  it('com "12.10", o botão cresce com o número em vez de quebrar a linha', () => {
    arrastavel(<ParadaDaRota cliente={{ ...ANA, ordemNaRota: 12, subOrdemNaRota: 10 }} aoNumerar={vi.fn()} />)

    const botao = screen.getByRole('button', { name: 'Número de ordem 12.10 de Ana Lima. Trocar' })
    expect(botao.textContent).toBe('12.10')
    const classes = botao.className.split(' ')
    expect(classes).toContain('whitespace-nowrap')
    expect(classes).toContain('shrink-0')
    expect(classes).toContain('min-w-11')
    expect(classes.some((classe) => /^(w|max-w)-/.test(classe))).toBe(false)
  })

  it('a parada fixa também mostra o número com ponto', () => {
    fixa(<ParadaFixa cliente={{ ...ANA, ordemNaRota: 3, subOrdemNaRota: 1 }} cobrancaMarcada aoNumerar={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Número de ordem 3.1 de Ana Lima. Trocar' }).textContent).toBe('3.1')
  })
})
