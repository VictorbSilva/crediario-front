import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { DndContext } from '@dnd-kit/core'
import { SortableContext } from '@dnd-kit/sortable'
import { describe, expect, it } from 'vitest'
import { DadosDoCliente } from '@/components/clientes/IdentidadeDoCliente'
import type { EstadoNaRota } from '@/lib/rotas'
import type { Cliente } from '@/types/cliente'
import { ParadaDaRota, ParadaFixa } from './ParadaDaRota'

const cliente: Cliente = {
  id: 'ana', numero: 12, nome: 'Ana', nomeBusca: 'ana', endereco: 'Rua A, 10',
  cadastradoEm: '2026-09-03', criadoEm: null, atualizadoEm: null, atualizadoPor: 'x', pendente: false,
}
const pendente: EstadoNaRota = {
  situacao: 'pendente', atrasado: false, agendadoPara: '2026-10-14', diaAgendado: 14, ausenteHoje: false, ausenteEm: null,
}

function html(c: Cliente, estado?: EstadoNaRota, cobrancaMarcada?: boolean): string {
  return renderToStaticMarkup(
    createElement(MemoryRouter, null,
      createElement(DndContext, null,
        createElement(SortableContext, {
          items: [c.id],
          children: createElement(ParadaDaRota, {
            cliente: c, estado, aoMarcar: estado ? () => undefined : undefined, cobrancaMarcada,
          }),
        }))),
  )
}

// Sem DndContext de propósito: a parada fixa não pode depender de `useSortable`.
function fixa(c: Cliente, cobrancaMarcada?: boolean): string {
  return renderToStaticMarkup(
    createElement(MemoryRouter, null, createElement(ParadaFixa, { cliente: c, cobrancaMarcada })),
  )
}

describe('ParadaDaRota', () => {
  it('mostra a referência em linha própria abaixo do endereço, pequena e truncada, nas duas paradas', () => {
    for (const renderizar of [html, fixa]) {
      const marcacao = renderizar({ ...cliente, referencia: 'Perto da padaria' })
      expect(marcacao).toMatch(/Rua A, 10<\/div><div class="[^"]*truncate text-xs text-slate-500">Ref\.: Perto da padaria<\/div>/)
      expect(renderizar(cliente)).not.toContain('Ref.:')
      expect(renderizar({ ...cliente, endereco: undefined, referencia: 'Perto da padaria' }))
        .toContain('Ref.: Perto da padaria')
    }
  })

  it('mostra endereço em três campos em vez do endereço antigo', () => {
    expect(html({ ...cliente, rua: 'Rua B', bairro: 'Centro', cidade: 'Recife' }))
      .toContain('Rua B · Centro · Recife')
  })

  it('só a alça tem touch-none; o resto do item deixa o dedo rolar a lista', () => {
    const marcacao = html(cliente, pendente)
    expect(marcacao.match(/touch-none/g)).toHaveLength(1)
    const alca = /<button[^>]*aria-label="Arrastar Ana"[^>]*>/.exec(marcacao)?.[0] ?? ''
    expect(alca).toContain('touch-none')
    expect(alca).toContain('min-h-11')
  })

  it('mostra número, nome, endereço e o atalho para o carnê', () => {
    const marcacao = html(cliente, pendente)
    expect(marcacao).toContain('#12')
    expect(marcacao).toContain('Ana')
    expect(marcacao).toContain('Rua A, 10')
    expect(marcacao).toMatch(/<a [^>]*href="\/clientes\/ana"[^>]*>Carnê<\/a>/)
  })

  it('pendente na rota de hoje oferece Visitado e Ausente, não Desmarcar', () => {
    const marcacao = html(cliente, pendente)
    expect(marcacao).toContain('>Visitado<')
    expect(marcacao).toContain('>Ausente<')
    expect(marcacao).not.toContain('>Desmarcar<')
  })

  it('visitado fica esmaecido, com a pill Visitado e só Desmarcar', () => {
    const marcacao = html(cliente, { ...pendente, situacao: 'visitado' })
    expect(marcacao).toContain('opacity-60')
    expect(marcacao).toMatch(/text-success[^>]*>Visitado</)
    expect(marcacao).toContain('>Desmarcar<')
    expect(marcacao).not.toContain('>Ausente<')
  })

  it('ausente hoje mantém o cliente pendente, com a pill Ausente e Desmarcar', () => {
    const marcacao = html(cliente, { ...pendente, ausenteHoje: true })
    expect(marcacao).toMatch(/text-warning[^>]*>Ausente</)
    expect(marcacao).toContain('>Visitado<')
    expect(marcacao).toContain('>Desmarcar<')
    expect(marcacao).not.toContain('opacity-60')
  })

  it('visita atrasada mostra desde quando; pendente de sincronização mostra a pill Pendente', () => {
    const marcacao = html(
      { ...cliente, pendente: true },
      { ...pendente, atrasado: true, agendadoPara: '2026-10-05' },
    )
    expect(marcacao).toContain('Visita pendente desde 05/10/2026')
    expect(marcacao).toMatch(/text-brand-700[^>]*>Pendente</)
  })

  describe('ausente de dia anterior', () => {
    const atrasado: EstadoNaRota = { ...pendente, atrasado: true, agendadoPara: '2026-10-05', diaAgendado: 5 }
    const cinza: EstadoNaRota = { ...atrasado, ausenteEm: '2026-10-13' }
    const visitadoHoje: EstadoNaRota = { ...cinza, situacao: 'visitado' }
    const desde = (tom: string, tipo = 'Visita') => new RegExp(`${tom}[^>]*>${tipo} pendente desde 05/10/2026<`)

    it('"pendente desde" sai neutra, e não em perigo, na visita e na cobrança', () => {
      expect(html(cliente, cinza)).toMatch(desde('text-slate-600'))
      expect(html(cliente, cinza)).not.toContain('text-danger')
      const cobranca = html(cliente, { ...cinza, diaAgendado: null })
      expect(cobranca).toMatch(desde('text-slate-600', 'Cobrança'))
      expect(cobranca).not.toContain('text-danger')
    })

    it('sem marca de hoje, diz em que dia esteve ausente, em neutro', () => {
      const marcacao = html(cliente, cinza)
      expect(marcacao).toMatch(/text-slate-600[^>]*>Ausente em 13\/10\/2026</)
      expect(marcacao).not.toContain('text-warning')
    })

    it('ausente de novo hoje mostra a pill Ausente de hoje no lugar da de antes', () => {
      const marcacao = html(cliente, { ...cinza, ausenteHoje: true })
      expect(marcacao).toMatch(/text-warning[^>]*>Ausente</)
      expect(marcacao).not.toContain('Ausente em')
      expect(marcacao).toMatch(desde('text-slate-600'))
    })

    it('visitado hoje mostra Visitado, sem "Ausente em", e "pendente desde" continua neutra', () => {
      const marcacao = html(cliente, visitadoHoje)
      expect(marcacao).toMatch(/text-success[^>]*>Visitado</)
      expect(marcacao).not.toContain('Ausente em')
      expect(marcacao).toMatch(desde('text-slate-600'))
      expect(marcacao).not.toContain('text-danger')
    })

    it('oferece Visitado e Ausente, como qualquer pendente', () => {
      const marcacao = html(cliente, cinza)
      expect(marcacao).toContain('>Visitado<')
      expect(marcacao).toContain('>Ausente<')
      expect(marcacao).not.toContain('>Desmarcar<')
    })

    it('atrasado sem ausência de dia anterior continua em perigo, também se marcado Ausente hoje', () => {
      for (const estado of [atrasado, { ...atrasado, ausenteHoje: true }]) {
        expect(html(cliente, estado)).toMatch(desde('text-danger'))
        expect(html(cliente, estado)).not.toContain('Ausente em')
      }
    })

    it('o card fica cinza, com endereço e referência mais escuros; o vermelho e o visitado ficam brancos', () => {
      const li = (estado: EstadoNaRota) => /<li[^>]*>/.exec(html(cliente, estado))?.[0]
      for (const estado of [cinza, { ...cinza, ausenteHoje: true }]) {
        expect(li(estado)).toContain('bg-slate-200')
        expect(li(estado)).toContain('border-slate-300')
        expect(li(estado)).not.toContain('bg-white')
      }
      for (const estado of [atrasado, { ...atrasado, ausenteHoje: true }, visitadoHoje, pendente]) {
        expect(li(estado)).toContain('bg-white')
        expect(li(estado)).toContain('border-slate-200')
        expect(li(estado)).not.toContain('bg-slate-200')
      }
      const comReferencia = { ...cliente, referencia: 'Perto da padaria' }
      expect(html(comReferencia, cinza)).toMatch(/text-slate-600">Rua A, 10<\/div><div class="[^"]*text-slate-600">Ref\.: Perto da padaria</)
      expect(html(comReferencia, cinza)).toMatch(/<div class="[^"]*border-t [^"]*border-slate-300"/)
      expect(html(cliente, cinza)).not.toContain('opacity-60')
      expect(html(cliente, visitadoHoje)).toContain('opacity-60')
    })
  })

  it('fora da rota de hoje não há marcas, só alça e carnê', () => {
    const marcacao = html(cliente)
    expect(marcacao).not.toContain('>Visitado<')
    expect(marcacao).not.toContain('>Ausente<')
    expect(marcacao).not.toContain('>Desmarcar<')
    expect(marcacao).toContain('>Carnê<')
  })

  it('cliente de dia do mês não ganha etiqueta de cobrança', () => {
    expect(html(cliente, pendente)).not.toContain('Cobrança')
    expect(html(cliente, { ...pendente, atrasado: true, agendadoPara: '2026-10-05' })).not.toContain('Cobrança')
  })

  it('cliente de cobrança na rota de hoje (sem dia agendado) mostra "Cobrança marcada", neutra', () => {
    const marcacao = html(cliente, { ...pendente, agendadoPara: '2026-10-12', diaAgendado: null })
    expect(marcacao).toMatch(/text-slate-600[^>]*>Cobrança marcada</)
    expect(marcacao).not.toContain('pendente desde')
  })

  it('cobrança atrasada mostra só "Cobrança pendente desde", em perigo', () => {
    const marcacao = html(cliente, { ...pendente, atrasado: true, agendadoPara: '2026-10-05', diaAgendado: null })
    expect(marcacao).toMatch(/text-danger[^>]*>Cobrança pendente desde 05\/10\/2026</)
    expect(marcacao).not.toContain('Visita pendente')
    expect(marcacao).not.toContain('Cobrança marcada')
  })

  it('no calendário (sem estado), só cobrancaMarcada liga a etiqueta', () => {
    expect(html(cliente)).not.toContain('Cobrança marcada')
    expect(html(cliente, undefined, true)).toContain('Cobrança marcada')
  })

  it('a parada fixa tem o mesmo corpo, sem alça e com o espaço dela, e mostra a etiqueta', () => {
    const marcacao = fixa(cliente, true)
    expect(marcacao).not.toContain('Arrastar')
    expect(marcacao).not.toContain('touch-none')
    expect(marcacao).toMatch(/<div aria-hidden="true" class="min-w-11 shrink-0"><\/div>/)
    expect(marcacao).toContain('#12')
    expect(marcacao).toContain('Rua A, 10')
    expect(marcacao).toMatch(/<a [^>]*href="\/clientes\/ana"[^>]*>Carnê<\/a>/)
    expect(marcacao).toContain('>Cobrança marcada<')
    expect(marcacao).not.toContain('>Visitado<')
    expect(fixa(cliente)).not.toContain('Cobrança marcada')
  })

  it('a parada fixa usa o mesmo <li> da parada arrastável', () => {
    const li = (marcacao: string) => /<li[^>]*>/.exec(marcacao)?.[0]
    expect(li(fixa(cliente))).toBe(li(html(cliente)))
  })
})

describe('DadosDoCliente — referência na ficha', () => {
  const ficha = (c: Cliente) => renderToStaticMarkup(createElement(DadosDoCliente, { cliente: c }))

  it('mostra a referência abaixo do endereço, em linha própria, e omite quando ausente', () => {
    const marcacao = ficha({ ...cliente, referencia: 'Perto da padaria' })
    expect(marcacao).toContain('Ref.: Perto da padaria')
    expect(marcacao.indexOf('Ref.: Perto da padaria')).toBeGreaterThan(marcacao.indexOf('Rua A, 10'))
    expect(ficha(cliente)).not.toContain('Ref.:')
    expect(ficha({ ...cliente, endereco: undefined, referencia: 'Perto da padaria' }))
      .toContain('Ref.: Perto da padaria')
  })
})
