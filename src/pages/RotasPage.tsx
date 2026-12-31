import { Fragment, useMemo, useState } from 'react'
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { Announcements, DragEndEvent, ScreenReaderInstructions } from '@dnd-kit/core'
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import type { SortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { NumeroNaRota } from '@/components/rotas/NumeroNaRota'
import type { AncoraDoBalao } from '@/components/rotas/NumeroNaRota'
import { ParadaDaRota, ParadaFixa } from '@/components/rotas/ParadaDaRota'
import { SeletorDoDia } from '@/components/rotas/SeletorDoDia'
import { EmptyState } from '@/components/ui/EmptyState'
import { Kpi } from '@/components/ui/Kpi'
import { Nota } from '@/components/ui/Nota'
import { useClientes } from '@/data/useClientes'
import { dataBonita, dataLocalISO } from '@/lib/data'
import {
  arrasteNaRotaDeHoje,
  cobrancasDaDataFixa,
  contagemPorData,
  dataDaVisita,
  mesSeguinte,
  numerosDoArraste,
  rotaDaDataFixa,
  rotaDeHojeFixa,
} from '@/lib/rotas'
import type { Cliente } from '@/types/cliente'

const INSTRUCOES: ScreenReaderInstructions = {
  draggable:
    'Para mover este cliente na ordem da rota, pressione espaço ou enter. Use as setas para cima ou para baixo para escolher a posição, espaço ou enter para soltar, ou escape para cancelar.',
}

// O separador também é alvo de soltura, só na rota de hoje: solto nele, o cliente fica como último
// do bloco do dia, lugar que nenhum card dá (sobre o último do dia ele fica antes dele; sobre o
// primeiro pendente, nos pendentes). Não entra em `ids`, que são só os cards.
const FIM_DO_DIA = 'fim-do-dia'

// O separador entra no SortableContext, sem se arrastar, para o dnd-kit deslocá-lo junto com os
// cards. Fora dele, a prévia desloca cada card pela distância até o vizinho, e na fronteira essa
// distância inclui o separador: o primeiro pendente subia para o bloco do dia (ou o último do dia
// descia para os pendentes) enquanto outro card cruzava o separador.
function SeparadorDosAtrasados() {
  const { setNodeRef, isOver, transform, transition } = useSortable({
    id: FIM_DO_DIA, disabled: { draggable: true },
  })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`rounded-lg px-1 pt-2 text-xs font-semibold text-danger ${isOver ? 'bg-danger-soft' : ''}`}
    >
      Visitas de dias anteriores
    </li>
  )
}

// Solto no separador, o card fica no fim do bloco do dia. Vindo de cima, a prévia padrão o poria
// logo depois do separador, nos pendentes: ela passa a ser a de soltar sobre o último do dia.
function estrategiaComSeparador(indiceDoSeparador: number): SortingStrategy {
  return (argumentos) => verticalListSortingStrategy(
    argumentos.overIndex === indiceDoSeparador && argumentos.activeIndex < indiceDoSeparador
      ? { ...argumentos, overIndex: indiceDoSeparador - 1 }
      : argumentos,
  )
}

type Mes = { ano: number; mes: number }

function mesDaData(data: string): Mes {
  return { ano: Number(data.slice(0, 4)), mes: Number(data.slice(5, 7)) }
}

function mesmoMes(a: Mes, b: Mes): boolean {
  return a.ano === b.ano && a.mes === b.mes
}

function antesDe(a: Mes, b: Mes): boolean {
  return a.ano * 12 + a.mes < b.ano * 12 + b.mes
}

export function RotasPage() {
  const {
    clientes, carregando, erro, confianca, falhas, descartarFalha, marcarNaRota, definirOrdensNaRota,
    definirEncaixesNoDia,
  } = useClientes()

  const hoje = dataLocalISO(new Date())

  // `null` segue o dia de hoje, mesmo que o app fique aberto durante a virada da meia-noite.
  const [escolhida, setEscolhida] = useState<string | null>(null)
  const [mesVisivel, setMesVisivel] = useState<Mes>(() => mesDaData(hoje))
  const [naoCabe, setNaoCabe] = useState(false)
  // O id, e não o cliente: o balão acompanha o snapshot e fecha se o cliente sair da lista. A âncora
  // é onde estava o botão tocado, para o balão abrir junto dele.
  const [numerando, setNumerando] = useState<{ clienteId: string; ancora: AncoraDoBalao } | null>(null)

  // App aberto na virada do mês: mês e data guardados num mês que já passou valem como o mês
  // atual e hoje, senão o calendário ficaria no mês velho com as duas setas desabilitadas.
  const mesAtual = mesDaData(hoje)
  const mesMostrado = antesDe(mesVisivel, mesAtual) ? mesAtual : mesVisivel
  const dataEscolhida = escolhida !== null && escolhida.slice(0, 7) >= hoje.slice(0, 7) ? escolhida : hoje
  const ehHoje = dataEscolhida === hoje
  const podeVoltar = mesmoMes(mesMostrado, mesSeguinte(mesAtual.ano, mesAtual.mes))
  const podeAvancar = mesmoMes(mesMostrado, mesAtual)

  const contagem = useMemo(
    () => contagemPorData(clientes, mesMostrado.ano, mesMostrado.mes),
    [clientes, mesMostrado.ano, mesMostrado.mes],
  )
  const rotaHoje = useMemo(
    () => (ehHoje ? rotaDeHojeFixa(clientes, hoje) : { itens: [], inicioDosAtrasados: -1 }),
    [clientes, hoje, ehHoje],
  )
  const itensHoje = rotaHoje.itens
  const inicioDosAtrasados = rotaHoje.inicioDosAtrasados
  const itensData = useMemo(
    () => (ehHoje ? [] : rotaDaDataFixa(clientes, dataEscolhida)),
    [clientes, dataEscolhida, ehHoje],
  )
  // Na rota de hoje a cobrança entra em `rotaDeHojeFixa`; em outra data ela fica numa lista à
  // parte, sem alça.
  const cobrancas = useMemo(
    () => (ehHoje ? [] : cobrancasDaDataFixa(clientes, dataEscolhida)),
    [clientes, dataEscolhida, ehHoje],
  )
  const ids = useMemo(
    () => (ehHoje ? itensHoje : itensData).map((item) => item.cliente.id),
    [ehHoje, itensHoje, itensData],
  )
  // Na ordem da tela: o separador vai logo antes do primeiro pendente, onde é desenhado.
  const ordenaveis = useMemo(
    () => (ehHoje && inicioDosAtrasados !== -1
      ? [...ids.slice(0, inicioDosAtrasados), FIM_DO_DIA, ...ids.slice(inicioDosAtrasados)]
      : ids),
    [ehHoje, ids, inicioDosAtrasados],
  )
  const estrategia = useMemo(
    () => estrategiaComSeparador(ordenaveis.indexOf(FIM_DO_DIA)),
    [ordenaveis],
  )
  const clienteNumerando = numerando === null ? undefined : clientes.find((c) => c.id === numerando.clienteId)
  const numerar = (cliente: Cliente, ancora: AncoraDoBalao) => setNumerando({ clienteId: cliente.id, ancora })
  const nomes = useMemo(
    () => new Map(clientes.map((cliente) => [cliente.id, cliente.nome])),
    [clientes],
  )

  // Mouse e toque só arrastam depois de 0,3 s segurando (decisão do Victor, para evitar mudança
  // sem querer), com 8 px de folga: o mesmo gesto não pode ser ao mesmo tempo rolar a lista e
  // arrastar um item. PointerSensor fica de fora de propósito.
  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const nomeDe = (id: string | number) => nomes.get(String(id)) ?? 'Cliente'
  const posicaoDe = (id: string | number) => `${ids.indexOf(String(id)) + 1} de ${ids.length}`
  // O separador não está em `ids`: pela posição, ele seria "0 de N".
  const lugarDe = (id: string | number) =>
    id === FIM_DO_DIA ? 'no fim dos clientes do dia' : `na posição ${posicaoDe(id)}`
  const anuncios: Announcements = {
    onDragStart: ({ active }) => `Pegou ${nomeDe(active.id)}. Posição ${posicaoDe(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${nomeDe(active.id)} está ${lugarDe(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `${nomeDe(active.id)} foi solto ${lugarDe(over.id)}.`
        : `${nomeDe(active.id)} foi solto no mesmo lugar.`,
    onDragCancel: ({ active }) => `Arrasto cancelado. ${nomeDe(active.id)} ficou onde estava.`,
  }

  function aoSoltar({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    const de = ids.indexOf(String(active.id))
    const para = ids.indexOf(String(over.id))
    const noFimDoDia = ehHoje && over.id === FIM_DO_DIA
    if (de === -1 || (para === -1 && !noFimDoDia)) return

    if (!ehHoje) {
      const numeros = numerosDoArraste(itensData.map((item) => item.cliente), de, para, clientes)
      setNaoCabe(numeros === null)
      if (numeros && numeros.length > 0) definirOrdensNaRota(numeros)
      return
    }

    // O separador divide a rota de hoje em dois blocos. Pendente solto no bloco do dia fica
    // encaixado ali só hoje, sem mudar de número, e o encaixado devolvido aos pendentes perde o
    // encaixe; cliente do dia solto nos pendentes não muda nada. Solto no próprio separador, o
    // cliente vai para o fim do bloco do dia. Grava só o que `arrasteNaRotaDeHoje` devolve, que a
    // regra aceita: offline, uma recusa chegaria horas depois, sem ninguém para ver.
    const { numeros, encaixes } = arrasteNaRotaDeHoje(
      itensHoje, inicioDosAtrasados, de, para, clientes, hoje, noFimDoDia,
    )
    setNaoCabe(numeros === null)
    if (numeros && numeros.length > 0) definirOrdensNaRota(numeros)
    if (encaixes.length > 0) definirEncaixesNoDia(encaixes)
  }

  function escolher(data: string) {
    setEscolhida(data === hoje ? null : data)
  }

  // Só dois meses: o atual e o seguinte. Avançar abre o dia 1; voltar retorna à rota de hoje.
  function trocarMes(direcao: -1 | 1) {
    if (direcao === 1 && podeAvancar) {
      const proximo = mesSeguinte(mesAtual.ano, mesAtual.mes)
      setMesVisivel(proximo)
      setEscolhida(dataDaVisita(proximo.ano, proximo.mes, 1))
    } else if (direcao === -1 && podeVoltar) {
      setMesVisivel(mesAtual)
      setEscolhida(null)
    }
  }

  const visitados = itensHoje.filter((item) => item.estado.situacao === 'visitado').length
  // O ausente de dia anterior conta em "Ausentes", não em "Visitas atrasadas".
  const ausentes = itensHoje.filter(({ estado }) =>
    estado.ausenteHoje || (estado.ausenteEm !== null && estado.situacao === 'pendente')).length
  const atrasados = itensHoje.filter(({ estado }) => estado.atrasado && estado.ausenteEm === null).length

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Rotas</h1>
        <p className="mt-1 text-sm text-slate-500">
          Veja a rota de hoje e ajuste a ordem de visita de qualquer dia do mês.
        </p>
      </div>

      {erro ? (
        <div className="mb-4">
          <Nota tom="alerta" titulo="Não foi possível carregar">
            {erro}
          </Nota>
        </div>
      ) : null}

      {falhas.length > 0 ? (
        <div className="mb-4 flex flex-col gap-2">
          {falhas.map((falha) => (
            <Nota key={falha.id} tom="alerta" titulo="Uma escrita foi recusada">
              <span>{falha.mensagem}</span>
              <button
                type="button"
                onClick={() => descartarFalha(falha.id)}
                className="ml-2 font-semibold underline underline-offset-2"
              >
                Entendi
              </button>
            </Nota>
          ))}
        </div>
      ) : null}

      {naoCabe ? (
        <div className="mb-4">
          <Nota tom="alerta">
            Não cabe mais número nesta posição. Libere números em outros clientes.
          </Nota>
        </div>
      ) : null}

      <div className="grid items-start gap-5 lg:grid-cols-[320px_1fr]">
        <section aria-labelledby="titulo-dia-do-mes">
          <h2 id="titulo-dia-do-mes" className="mb-2 text-sm font-semibold text-slate-900">
            Dia do mês
          </h2>
          <SeletorDoDia
            ano={mesMostrado.ano}
            mes={mesMostrado.mes}
            hoje={hoje}
            escolhida={dataEscolhida}
            contagem={contagem}
            podeVoltar={podeVoltar}
            podeAvancar={podeAvancar}
            aoEscolher={escolher}
            aoTrocarMes={trocarMes}
          />
        </section>

        <section aria-labelledby="titulo-da-rota">
          {ehHoje ? (
            <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Kpi rotulo="Na rota" valor={String(itensHoje.length)} />
              <Kpi rotulo="Visitados" valor={String(visitados)} tom="sucesso" />
              <Kpi rotulo="Ausentes" valor={String(ausentes)} tom="alerta" />
              <Kpi rotulo="Visitas atrasadas" valor={String(atrasados)} tom="perigo" />
            </div>
          ) : (
            <div className="mb-4">
              <Nota tom="info">
                Aqui você ajusta a ordem de visita. O número de cada cliente vale para todos os
                dias da rota. As marcas de visita ficam na rota de hoje.
              </Nota>
            </div>
          )}

          <h2 id="titulo-da-rota" className="mb-3 text-sm font-semibold text-slate-900">
            {ehHoje ? `Rota de hoje · ${dataBonita(hoje)}` : `Rota de ${dataBonita(dataEscolhida)}`}
          </h2>

          {carregando ? (
            <EmptyState>Carregando os clientes deste aparelho…</EmptyState>
          ) : ids.length === 0 && cobrancas.length === 0 ? (
            <EmptyState>
              Nenhum cliente neste dia. Escolha os dias de visita no cadastro do cliente.
            </EmptyState>
          ) : ids.length === 0 ? null : (
            <DndContext
              sensors={sensores}
              collisionDetection={closestCenter}
              // Só na vertical e sem sair do <ul>: o item não passa por cima dos KPIs nem do seletor.
              modifiers={[restrictToVerticalAxis, restrictToParentElement]}
              accessibility={{ announcements: anuncios, screenReaderInstructions: INSTRUCOES }}
              onDragEnd={aoSoltar}
            >
              <SortableContext items={ordenaveis} strategy={estrategia}>
                <ul className="flex max-w-3xl flex-col gap-2.5">
                  {ehHoje
                    ? itensHoje.map((item, indice) => (
                        <Fragment key={item.cliente.id}>
                          {indice === inicioDosAtrasados ? <SeparadorDosAtrasados /> : null}
                          <ParadaDaRota
                            cliente={item.cliente}
                            estado={item.estado}
                            aoMarcar={marcarNaRota}
                            aoNumerar={numerar}
                          />
                        </Fragment>
                      ))
                    : itensData.map((item) => (
                        <ParadaDaRota
                          key={item.cliente.id}
                          cliente={item.cliente}
                          aoNumerar={numerar}
                        />
                      ))}
                </ul>
              </SortableContext>
            </DndContext>
          )}

          {cobrancas.length > 0 ? (
            <>
              <h3
                id="titulo-cobrancas-marcadas"
                className={`mb-3 text-sm font-semibold text-slate-900 ${ids.length > 0 ? 'mt-5' : ''}`}
              >
                Cobranças marcadas
              </h3>
              <ul aria-labelledby="titulo-cobrancas-marcadas" className="flex max-w-3xl flex-col gap-2.5">
                {cobrancas.map((cliente) => (
                  <ParadaFixa
                    key={cliente.id}
                    cliente={cliente}
                    cobrancaMarcada
                    aoNumerar={numerar}
                  />
                ))}
              </ul>
            </>
          ) : null}
        </section>
      </div>

      {numerando && clienteNumerando ? (
        <NumeroNaRota
          cliente={clienteNumerando}
          clientes={clientes}
          ancora={numerando.ancora}
          confiavel={confianca === 'confiavel'}
          aoSalvar={definirOrdensNaRota}
          aoFechar={() => setNumerando(null)}
        />
      ) : null}
    </div>
  )
}
