import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import { Check, Trash2, X } from 'lucide-react'
import type { AlteracaoDeOrdemNaRota } from '@/data/clientes-context'
import { erroDaOrdemNaRota, sugestaoDeOrdemNaRota } from '@/lib/rotas'
import type { Cliente } from '@/types/cliente'

/** Onde está, na tela, o botão do card que abriu o balão (`getBoundingClientRect()`). */
export type AncoraDoBalao = Readonly<{ top: number; bottom: number; left: number }>

type NumeroNaRotaProps = Readonly<{
  cliente: Cliente
  clientes: readonly Cliente[]
  /** A conferência é local, como a do `numero`: com a lista parcial, avisa e não sugere. */
  confiavel: boolean
  ancora: AncoraDoBalao
  aoSalvar: (alteracoes: AlteracaoDeOrdemNaRota[]) => void
  aoFechar: () => void
}>

const MARGEM_DA_TELA = 8
const ESPACO_DO_BOTAO = 4
const BOTAO = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600'

function textoInicial(cliente: Cliente, clientes: readonly Cliente[], confiavel: boolean): string {
  if (cliente.ordemNaRota !== undefined) return String(cliente.ordemNaRota)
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

  const erro = erroDaOrdemNaRota(texto, cliente.id, clientes)
  const idDoErro = base + '-erro'

  function gravar(ordemNaRota: number | null) {
    if (ordemNaRota !== (cliente.ordemNaRota ?? null)) aoSalvar([{ clienteId: cliente.id, ordemNaRota }])
    aoFechar()
  }

  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (erro) return
    const limpo = texto.trim()
    gravar(limpo === '' ? null : Number(limpo))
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
            inputMode="numeric"
            maxLength={4}
            autoComplete="off"
            aria-invalid={erro ? true : undefined}
            aria-describedby={erro ? idDoErro : undefined}
            onChange={(evento) => setTexto(evento.target.value)}
            className={`h-11 w-16 rounded-lg border bg-white text-center text-lg font-bold tabular-nums text-slate-900 outline-none focus:ring-1 ${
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
        {confiavel ? null : (
          <p className="mt-1.5 max-w-[15rem] text-xs text-warning">
            Este aparelho ainda não sincronizou a lista de clientes: não dá para conferir se outro
            cliente já tem este número.
          </p>
        )}
      </div>
    </dialog>
  )
}
