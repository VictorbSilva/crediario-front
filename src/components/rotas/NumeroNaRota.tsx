import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import { Check, Trash2, X } from 'lucide-react'
import type { AlteracaoDeOrdemNaRota } from '@/data/clientes-context'
import { erroDaOrdemNaRota, formatarOrdemNaRota, lerOrdemNaRota, sugestaoDeOrdemNaRota } from '@/lib/rotas'
import type { NumeroDigitado } from '@/lib/rotas'
import type { Cliente } from '@/types/cliente'

/** Onde está, na tela, o botão do card que abriu o balão (`getBoundingClientRect()`). */
export type AncoraDoBalao = Readonly<{ top: number; bottom: number; left: number }>

type NumeroNaRotaProps = Readonly<{
  cliente: Cliente
  clientes: readonly Cliente[]
  /** A sugestão é local, como a do `numero`: com a lista parcial, não sugere. */
  confiavel: boolean
  ancora: AncoraDoBalao
  aoSalvar: (alteracoes: AlteracaoDeOrdemNaRota[]) => void
  aoFechar: () => void
}>

const MARGEM_DA_TELA = 8
const ESPACO_DO_BOTAO = 4
const BOTAO = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600'

function textoInicial(cliente: Cliente, clientes: readonly Cliente[], confiavel: boolean): string {
  if (cliente.ordemNaRota !== undefined) return formatarOrdemNaRota(cliente)
  const sugestao = confiavel ? sugestaoDeOrdemNaRota(clientes) : null
  return sugestao === null ? '' : String(sugestao)
}

// Abaixo do botão, alinhado à esquerda dele. Com o botão na metade de baixo da tela, acima, para o
// teclado do celular não cobrir. Nunca a menos de 8 px da borda.
function posicaoDoBalao(ancora: AncoraDoBalao, largura: number, altura: number): { top: number; left: number } {
  const meioDoBotao = (ancora.top + ancora.bottom) / 2
  const topo = meioDoBotao > window.innerHeight / 2
    ? ancora.top - ESPACO_DO_BOTAO - altura
    : ancora.bottom + ESPACO_DO_BOTAO
  const limitar = (valor: number, maximo: number) => Math.max(MARGEM_DA_TELA, Math.min(valor, maximo))
  return {
    top: limitar(topo, window.innerHeight - altura - MARGEM_DA_TELA),
    left: limitar(ancora.left, window.innerWidth - largura - MARGEM_DA_TELA),
  }
}

export function NumeroNaRota({ cliente, clientes, confiavel, ancora, aoSalvar, aoFechar }: NumeroNaRotaProps) {
  const [texto, setTexto] = useState(() => textoInicial(cliente, clientes, confiavel))
  const [posicao, setPosicao] = useState<{ top: number; left: number } | null>(null)
  const dialogo = useRef<HTMLDialogElement>(null)
  const campo = useRef<HTMLInputElement>(null)
  const base = useId()

  // `showModal()` aqui, e não num `useEffect`: o `<dialog>` fechado não tem tamanho, e o balão
  // precisa ser aberto e medido antes da primeira pintura, para não aparecer fora do lugar.
  useLayoutEffect(() => {
    const elemento = dialogo.current
    if (!elemento) return
    if (!elemento.open) elemento.showModal()
    const { width, height } = elemento.getBoundingClientRect()
    setPosicao(posicaoDoBalao(ancora, width, height))
    campo.current?.focus()
    campo.current?.select()
  }, [ancora])

  const erro = erroDaOrdemNaRota(texto)
  const idDoErro = base + '-erro'

  // `null` tira o número e apaga os três campos. Com número, o desempate vai a `null`: o número
  // completo mudou, e o cliente entra no fim dos iguais. Sem mudança, nada é gravado.
  function gravar(lido: NumeroDigitado | null) {
    const mudou = lido === null
      ? cliente.ordemNaRota !== undefined
      : lido.ordemNaRota !== cliente.ordemNaRota || lido.subOrdemNaRota !== (cliente.subOrdemNaRota ?? null)
    if (mudou) {
      aoSalvar([{
        clienteId: cliente.id,
        ordemNaRota: lido?.ordemNaRota ?? null,
        subOrdemNaRota: lido?.subOrdemNaRota ?? null,
        desempateNaRota: null,
      }])
    }
    aoFechar()
  }

  // Grava só o que `lerOrdemNaRota` devolve, nunca `Number(texto)`: "2.5" viraria 2,5, que a regra
  // recusa, e offline a recusa só chega horas depois.
  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (erro) return
    if (texto.trim() === '') {
      gravar(null)
      return
    }
    const lido = lerOrdemNaRota(texto)
    if (lido) gravar(lido)
  }

  return (
    <dialog
      ref={dialogo}
      aria-label={`Número na rota de ${cliente.nome}`}
      onClose={aoFechar}
      // O toque fora do balão cai no próprio `<dialog>`, que cobre a tela por trás do conteúdo.
      onClick={(evento) => {
        if (evento.target === evento.currentTarget) aoFechar()
      }}
      style={posicao ?? undefined}
      className="fixed m-0 overflow-visible bg-transparent p-0 backdrop:bg-slate-900/40"
    >
      <div className="rounded-xl bg-white p-2 shadow-lg">
        <form onSubmit={enviar} className="flex items-center gap-1.5">
          <label htmlFor={base + '-numero'} className="sr-only">
            Número de ordem
          </label>
          <input
            ref={campo}
            id={base + '-numero'}
            value={texto}
            // "decimal", e não "numeric": no iPhone o teclado numérico não tem ponto nem vírgula. Em
            // pt-BR o decimal mostra a vírgula, e `lerOrdemNaRota` aceita "1,1" como "1.1".
            inputMode="decimal"
            maxLength={8}
            autoComplete="off"
            aria-invalid={erro ? true : undefined}
            aria-describedby={erro ? idDoErro : undefined}
            onChange={(evento) => setTexto(evento.target.value)}
            className={`h-11 w-20 rounded-lg border bg-white text-center text-lg font-bold tabular-nums text-slate-900 outline-none focus:ring-1 ${
              erro ? 'border-danger focus:ring-danger' : 'border-slate-200 focus:border-brand-600 focus:ring-brand-600'
            }`}
          />
          <button type="submit" aria-label="Salvar" className={`${BOTAO} bg-brand-600 text-white hover:bg-brand-700`}>
            <Check size={20} aria-hidden />
          </button>
          {cliente.ordemNaRota === undefined ? null : (
            <button
              type="button"
              aria-label="Tirar o número"
              onClick={() => gravar(null)}
              className={`${BOTAO} border border-red-200 text-danger hover:bg-danger-soft`}
            >
              <Trash2 size={18} aria-hidden />
            </button>
          )}
          <button type="button" aria-label="Fechar" onClick={aoFechar} className={`${BOTAO} text-slate-500 hover:bg-slate-100`}>
            <X size={18} aria-hidden />
          </button>
        </form>
        {erro ? (
          <p id={idDoErro} role="alert" className="mt-1.5 max-w-[15rem] text-xs text-danger">
            {erro}
          </p>
        ) : null}
      </div>
    </dialog>
  )
}
