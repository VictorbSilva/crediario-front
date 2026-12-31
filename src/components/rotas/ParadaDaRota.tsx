import type { CSSProperties, ReactNode } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { StatusPill } from '@/components/ui/StatusPill'
import type { AcaoNaRota } from '@/data/clientes-context'
import { dataBonita } from '@/lib/data'
import { enderecoDoCliente } from '@/lib/cliente'
import { formatarOrdemNaRota } from '@/lib/rotas'
import type { EstadoNaRota } from '@/lib/rotas'
import type { Cliente } from '@/types/cliente'
import type { AncoraDoBalao } from './NumeroNaRota'

type ParadaDaRotaProps = Readonly<{
  cliente: Cliente
  // Só a rota de hoje tem marcas de visita; no planejamento de outro dia os dois ficam de fora.
  estado?: EstadoNaRota
  aoMarcar?: (cliente: Cliente, acao: AcaoNaRota) => void
  // No calendário de outra data não há `estado`: só isto diz que o cliente é de cobrança.
  cobrancaMarcada?: boolean
  // Abre o balão do número de ordem, ancorado no botão tocado; sem isto, o card não mostra o botão.
  aoNumerar?: (cliente: Cliente, ancora: AncoraDoBalao) => void
}>

type PropsDoLi = Readonly<{
  ref?: (elemento: HTMLElement | null) => void
  style?: CSSProperties
  arrastando?: boolean
}>

type CorpoDaParadaProps = ParadaDaRotaProps &
  Readonly<{
    alca: ReactNode
    liProps?: PropsDoLi
  }>

const botaoBase =
  'inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2'
const botaoNeutro = `${botaoBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`

function BotaoDoNumero({
  cliente, aoNumerar,
}: Readonly<{ cliente: Cliente; aoNumerar: (cliente: Cliente, ancora: AncoraDoBalao) => void }>) {
  const numero = formatarOrdemNaRota(cliente)
  const foco = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600'

  if (cliente.ordemNaRota === undefined) {
    return (
      <button
        type="button"
        onClick={(evento) => aoNumerar(cliente, evento.currentTarget.getBoundingClientRect())}
        aria-label={`Dar número de ordem a ${cliente.nome}`}
        className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 text-slate-500 hover:bg-slate-50 ${foco}`}
      >
        <Plus size={18} aria-hidden />
      </button>
    )
  }
  // Sem largura fixa: `shrink-0` e `whitespace-nowrap` fazem o botão crescer com o número, e
  // "12.10" fica numa linha só. Quem cede espaço é o nome, que já trunca.
  return (
    <button
      type="button"
      onClick={(evento) => aoNumerar(cliente, evento.currentTarget.getBoundingClientRect())}
      aria-label={`Número de ordem ${numero} de ${cliente.nome}. Trocar`}
      className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-brand-50 px-2 text-base font-bold tabular-nums text-brand-700 hover:bg-brand-100 ${foco}`}
    >
      {numero}
    </button>
  )
}

function CorpoDaParada({
  cliente, estado, aoMarcar, cobrancaMarcada, aoNumerar, alca, liProps,
}: CorpoDaParadaProps) {
  const visitado = estado?.situacao === 'visitado'
  const pendente = estado?.situacao === 'pendente'
  const ausenteHoje = estado?.ausenteHoje === true
  // `=== null`, nunca `== null`: no calendário `estado` é undefined e não diz nada da cobrança.
  const deCobranca = cobrancaMarcada === true || estado?.diaAgendado === null
  const ausenteEm = estado?.ausenteEm ?? null
  // O visitado hoje volta ao branco esmaecido, como qualquer visitado.
  const cinza = pendente && ausenteEm !== null
  const corDaBorda = cinza ? 'border-slate-300' : 'border-slate-200'
  // Em `bg-slate-200`, `text-slate-500` não tem contraste suficiente.
  const corDoDetalhe = cinza ? 'text-slate-600' : 'text-slate-500'

  return (
    <li
      ref={liProps?.ref}
      style={liProps?.style}
      className={`relative rounded-xl border ${cinza ? 'bg-slate-200' : 'bg-white'} ${
        liProps?.arrastando ? 'z-10 border-brand-600 shadow-lg ring-1 ring-brand-600' : corDaBorda
      }`}
    >
      <div className="flex items-start gap-1 p-2">
        {alca ?? <div aria-hidden className="min-w-11 shrink-0" />}
        {aoNumerar ? <BotaoDoNumero cliente={cliente} aoNumerar={aoNumerar} /> : null}

        <div className={`min-w-0 flex-1 py-1.5 pr-1 ${visitado ? 'opacity-60' : ''}`}>
          <div className="truncate text-sm font-semibold text-slate-900">
            <span className="text-brand-700">#{cliente.numero}</span> · {cliente.nome}
          </div>
          <div className={`mt-0.5 truncate text-xs ${corDoDetalhe}`}>
            {enderecoDoCliente(cliente) || 'Sem endereço'}
          </div>
          {cliente.referencia ? (
            <div className={`mt-0.5 truncate text-xs ${corDoDetalhe}`}>Ref.: {cliente.referencia}</div>
          ) : null}
          <div className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden">
            {estado?.atrasado && estado.agendadoPara ? (
              <StatusPill tom={ausenteEm === null ? 'perigo' : 'neutro'}>
                {deCobranca ? 'Cobrança' : 'Visita'} pendente desde {dataBonita(estado.agendadoPara)}
              </StatusPill>
            ) : deCobranca ? (
              <StatusPill tom="neutro">Cobrança marcada</StatusPill>
            ) : null}
            {ausenteHoje ? (
              <StatusPill tom="alerta">Ausente</StatusPill>
            ) : cinza ? (
              <StatusPill tom="neutro">Ausente em {dataBonita(ausenteEm)}</StatusPill>
            ) : null}
            {visitado ? <StatusPill tom="sucesso">Visitado</StatusPill> : null}
            {cliente.pendente ? <StatusPill tom="marca">Pendente</StatusPill> : null}
          </div>
        </div>
      </div>

      <div className={`flex flex-wrap gap-2 border-t px-3 py-2 ${cinza ? 'border-slate-300' : 'border-slate-100'}`}>
        {aoMarcar && pendente ? (
          <button
            type="button"
            onClick={() => aoMarcar(cliente, 'visitado')}
            className={`${botaoBase} bg-success text-white hover:opacity-90`}
          >
            Visitado
          </button>
        ) : null}
        {aoMarcar && pendente && !ausenteHoje ? (
          <button type="button" onClick={() => aoMarcar(cliente, 'ausente')} className={botaoNeutro}>
            Ausente
          </button>
        ) : null}
        {aoMarcar && (visitado || ausenteHoje) ? (
          <button type="button" onClick={() => aoMarcar(cliente, 'desmarcar')} className={botaoNeutro}>
            Desmarcar
          </button>
        ) : null}
        <Link to={`/clientes/${cliente.id}`} className={`${botaoNeutro} ml-auto`}>
          Carnê
        </Link>
      </div>
    </li>
  )
}

export function ParadaDaRota({ cliente, estado, aoMarcar, cobrancaMarcada, aoNumerar }: ParadaDaRotaProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: cliente.id })

  return (
    <CorpoDaParada
      cliente={cliente}
      estado={estado}
      aoMarcar={aoMarcar}
      cobrancaMarcada={cobrancaMarcada}
      aoNumerar={aoNumerar}
      liProps={{
        ref: setNodeRef,
        // Só a translação: o DndContext põe no arrastado a escala do item de baixo, e os itens da
        // rota não têm a mesma altura. Sobre o separador, o card encolhia até a altura dele.
        style: { transform: CSS.Translate.toString(transform), transition },
        arrastando: isDragging,
      }}
      alca={
        // O arrasto nasce só aqui. `touch-none` (touch-action: none) vale só para a alça:
        // o resto do item continua deixando o dedo rolar a lista.
        <button
          type="button"
          ref={setActivatorNodeRef}
          aria-label={`Arrastar ${cliente.nome}`}
          className="flex min-h-11 min-w-11 shrink-0 cursor-grab touch-none select-none items-center justify-center rounded-lg text-slate-500 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 active:cursor-grabbing"
          {...attributes}
          {...listeners}
        >
          <GripVertical size={20} aria-hidden />
        </button>
      }
    />
  )
}

// Sem `useSortable` e sem alça: fica fora do SortableContext, e o espaço da alça mantém o
// texto alinhado com o dos itens arrastáveis.
export function ParadaFixa({ cliente, estado, aoMarcar, cobrancaMarcada, aoNumerar }: ParadaDaRotaProps) {
  return (
    <CorpoDaParada
      cliente={cliente}
      estado={estado}
      aoMarcar={aoMarcar}
      cobrancaMarcada={cobrancaMarcada}
      aoNumerar={aoNumerar}
      alca={null}
    />
  )
}
