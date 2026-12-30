import type { Timestamp } from 'firebase/firestore'

export type Cliente = {
  id: string
  numero: number
  nome: string
  nomeBusca: string
  telefone?: string
  telefoneDigits?: string
  cpf?: string
  cpfDigits?: string
  endereco?: string
  rua?: string
  bairro?: string
  cidade?: string
  referencia?: string
  rotaId?: string | null
  diasDeVisita?: number[]
  rotaDesde?: string
  ordemPorDia?: Record<string, number>
  ordemDoDia?: { data: string; valor: number }
  ordemNaRota?: number
  subOrdemNaRota?: number
  desempateNaRota?: number
  encaixeNoDia?: { data: string; depoisDe?: string }
  ultimaMarca?: 'visitado' | 'ausente'
  ultimaMarcaEm?: string
  ultimoVisitado?: string
  visitadoAnterior?: string
  ausenteAnterior?: string
  proximaCobranca?: string
  observacao?: string
  arquivado?: boolean
  cadastradoEm: string
  criadoEm: Timestamp | null
  atualizadoEm: Timestamp | null
  atualizadoPor: string
  pendente: boolean
}
