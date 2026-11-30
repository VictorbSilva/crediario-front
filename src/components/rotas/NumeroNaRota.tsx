import { useId, useState } from 'react'
import type { SubmitEvent } from 'react'
import { Campo } from '@/components/ui/Campo'
import { ModalDeFormulario } from '@/components/ui/ModalDeFormulario'
import { Nota } from '@/components/ui/Nota'
import type { AlteracaoDeOrdemNaRota } from '@/data/clientes-context'
import { erroDaOrdemNaRota, sugestaoDeOrdemNaRota } from '@/lib/rotas'
import type { Cliente } from '@/types/cliente'

type NumeroNaRotaProps = Readonly<{
  cliente: Cliente
  clientes: readonly Cliente[]
  /** A conferência é local, como a do `numero`: com a lista parcial, avisa e não sugere. */
  confiavel: boolean
  aoSalvar: (alteracoes: AlteracaoDeOrdemNaRota[]) => void
  aoFechar: () => void
}>

function textoInicial(cliente: Cliente, clientes: readonly Cliente[], confiavel: boolean): string {
  if (cliente.ordemNaRota !== undefined) return String(cliente.ordemNaRota)
  const sugestao = confiavel ? sugestaoDeOrdemNaRota(clientes) : null
  return sugestao === null ? '' : String(sugestao)
}

export function NumeroNaRota({ cliente, clientes, confiavel, aoSalvar, aoFechar }: NumeroNaRotaProps) {
  const [texto, setTexto] = useState(() => textoInicial(cliente, clientes, confiavel))
  const base = useId()

  const erro = erroDaOrdemNaRota(texto, cliente.id, clientes)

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
    <ModalDeFormulario
      titulo="Número na rota"
      subtitulo={cliente.nome}
      rotuloDeEnvio="Salvar"
      idDoTitulo={base + '-titulo'}
      rodape={
        cliente.ordemNaRota === undefined ? null : (
          <button
            type="button"
            onClick={() => gravar(null)}
            className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-danger transition-colors hover:bg-danger-soft"
          >
            Tirar o número
          </button>
        )
      }
      aoEnviar={enviar}
      aoFechar={aoFechar}
    >
      {confiavel ? null : (
        <Nota tom="alerta">
          Este aparelho ainda não sincronizou a lista de clientes: não dá para conferir se outro
          cliente já tem este número.
        </Nota>
      )}
      <Campo
        id={base + '-numero'}
        rotulo="Número de ordem"
        valor={texto}
        inputMode="numeric"
        focoInicial
        erro={erro ?? undefined}
        aoMudar={setTexto}
        aoSair={() => undefined}
      />
    </ModalDeFormulario>
  )
}
