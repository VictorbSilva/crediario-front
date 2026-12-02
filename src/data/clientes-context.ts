import { createContext } from 'react'
import type { EntradaCliente } from '@/lib/cliente'
import type { AlteracaoDeEncaixe } from '@/lib/rotas'
import type { ConfiancaDaLista, EstadoSync } from '@/lib/sync'
import type { Cliente } from '@/types/cliente'

export type FalhaDeEscrita = {
  id: string
  mensagem: string
  quando: Date
}

export type AcaoNaRota = 'visitado' | 'ausente' | 'desmarcar'

/**
 * Os três campos como devem ficar; `null` apaga o campo. `ordemNaRota` `null` tira o número e
 * apaga os três, porque a regra recusa subnúmero e desempate sem `ordemNaRota`.
 */
export type AlteracaoDeOrdemNaRota = {
  clienteId: string
  ordemNaRota: number | null
  subOrdemNaRota: number | null
  desempateNaRota: number | null
}

export type ClientesContextValue = {
  clientes: Cliente[]
  ativos: Cliente[]
  arquivados: Cliente[]
  carregando: boolean
  erro: string | null
  pendentes: number
  doCache: boolean
  estadoSync: EstadoSync
  confianca: ConfiancaDaLista
  falhas: FalhaDeEscrita[]
  descartarFalha: (id: string) => void
  criarCliente: (entrada: EntradaCliente) => void
  editarCliente: (cliente: Cliente, entrada: EntradaCliente) => boolean
  alternarArquivo: (cliente: Cliente) => void
  marcarNaRota: (cliente: Cliente, acao: AcaoNaRota) => void
  definirProximaCobranca: (cliente: Cliente, data: string) => void
  removerProximaCobranca: (cliente: Cliente) => void
  definirOrdensNaRota: (alteracoes: AlteracaoDeOrdemNaRota[]) => void
  definirEncaixesNoDia: (alteracoes: AlteracaoDeEncaixe[]) => void
}

export const ClientesContext = createContext<ClientesContextValue | null>(null)
