import { describe, expect, it } from 'vitest'
import {
  VERSAO_EXPORTACAO,
  conferenciaDoCarne,
  nomeDoArquivo,
  paraCSV,
  paraJSON,
  resumoDaLista,
  serializar,
  situacaoDoBackup,
  situacaoExportacao,
} from './exportacao'
import type { CarneExportavel, ClienteExportavel, DocumentoExportavel } from './exportacao'

function carimbo(iso: string) {
  return { toDate: () => new Date(iso) }
}

function cliente(partes: Partial<ClienteExportavel> = {}): ClienteExportavel {
  return {
    numero: 137,
    nome: 'Maria Aparecida Santos',
    cadastradoEm: '2026-09-21',
    criadoEm: carimbo('2026-09-21T18:30:00.000Z'),
    atualizadoEm: carimbo('2026-09-21T18:30:00.000Z'),
    atualizadoPor: 'a1b2c3d4',
    ...partes,
  }
}

const AGORA = new Date(2026, 8, 21, 15, 30)

const SEM_CARNE: CarneExportavel = { vendas: [], parcelas: [], pagamentos: [] }

function documento(id: string, dados: Record<string, unknown>): DocumentoExportavel {
  return { id, dados }
}

function vendaCom(id: string, numeroParcelas: unknown): DocumentoExportavel {
  return documento(id, { clientId: 'c1', numeroParcelas })
}

function parcelas(quantidade: number): DocumentoExportavel[] {
  return Array.from({ length: quantidade }, (_, i) => documento(`p${i}`, { numero: i + 1 }))
}

describe('paraCSV', () => {
  it('exporta referência depois de cidade e deixa a célula vazia quando ausente', () => {
    const linhas = paraCSV([
      cliente({ cidade: 'Recife', referencia: 'Perto da padaria', observacao: 'De manhã' }), cliente(),
    ]).replace('﻿', '').split('\r\n')
    expect(linhas[0].split(';').slice(7, 11)).toEqual(['cidade', 'referencia', 'ordemNaRota', 'observacao'])
    expect(linhas[1].split(';').slice(7, 11)).toEqual(['Recife', 'Perto da padaria', '', 'De manhã'])
    expect(linhas[2].split(';')[8]).toBe('')
  })

  it('leva a ordem na rota logo depois da referência, vazia em quem não tem número', () => {
    const linhas = paraCSV([cliente({ ordemNaRota: 7 }), cliente(), cliente({ ordemNaRota: 9999 })])
      .replace('﻿', '').split('\r\n')
    expect(linhas[0].split(';')[9]).toBe('ordemNaRota')
    expect(linhas.slice(1, 4).map((linha) => linha.split(';')[9])).toEqual(['7', '', '9999'])
  })

  it('leva o subnúmero e o desempate como as duas últimas colunas, nessa ordem, vazias quando não houver', () => {
    const linhas = paraCSV([
      cliente({ ordemNaRota: 3, subOrdemNaRota: 1, desempateNaRota: 2 }),
      cliente({ ordemNaRota: 3, subOrdemNaRota: 999 }),
      cliente({ ordemNaRota: 3, desempateNaRota: 1 }),
      cliente({ ordemNaRota: 3 }),
      cliente(),
    ]).replace('﻿', '').split('\r\n')
    const ultimas = (linha: string) => linha.split(';').slice(-2)

    expect(ultimas(linhas[0])).toEqual(['subOrdemNaRota', 'desempateNaRota'])
    expect(linhas.slice(1, 6).map(ultimas)).toEqual([['1', '2'], ['999', ''], ['', '1'], ['', ''], ['', '']])
    expect(linhas.slice(1, 6).map((linha) => linha.split(';')[9])).toEqual(['3', '3', '3', '3', ''])
    expect(linhas.slice(1, 6).every((linha) => linha.split(';').length === 18)).toBe(true)
  })

  it('escapa separador, aspas e quebras de linha também na referência', () => {
    expect(paraCSV([cliente({ referencia: 'Perto; da "padaria"\nAzul' })]))
      .toContain('"Perto; da ""padaria""\nAzul"')
  })

  it('leva o endereço antigo e as três partes nas colunas próprias, inclusive opcionais vazios', () => {
    const linhas = paraCSV([
      cliente({ endereco: 'Antigo', rua: 'Rua A, 10', bairro: 'Centro', cidade: 'João Pessoa' }),
      cliente({ bairro: 'Bairro B' }),
    ]).replace('﻿', '').split('\r\n')
    expect(linhas[1].split(';').slice(4, 8)).toEqual(['Antigo', 'Rua A, 10', 'Centro', 'João Pessoa'])
    expect(linhas[2].split(';').slice(4, 8)).toEqual(['', '', 'Bairro B', ''])
  })

  it('começa com BOM, para o Excel não comer os acentos', () => {
    expect(paraCSV([cliente()]).startsWith('﻿')).toBe(true)
  })

  it('separa por ponto e vírgula, que é o que o Excel em pt-BR espera', () => {
    const linhas = paraCSV([cliente()]).replace('﻿', '').split('\r\n')

    expect(linhas[0]).toBe(
      'numero;nome;telefone;cpf;endereco;rua;bairro;cidade;referencia;ordemNaRota;observacao;arquivado;cadastradoEm;criadoEm;atualizadoEm;atualizadoPor;subOrdemNaRota;desempateNaRota',
    )
    expect(linhas[1].startsWith('137;Maria Aparecida Santos;')).toBe(true)
  })

  it('escreve arquivado como sim ou não, para o dono ler', () => {
    const ativo = paraCSV([cliente()]).split('\r\n')[1]
    const arquivado = paraCSV([cliente({ arquivado: true })]).split('\r\n')[1]

    expect(ativo).toContain(';não;')
    expect(arquivado).toContain(';sim;')
  })

  it('deixa célula vazia onde o campo opcional não existe', () => {
    const linha = paraCSV([cliente()]).split('\r\n')[1]

    expect(linha).toContain('137;Maria Aparecida Santos;;;;;')
  })

  it('protege o campo que contém o próprio separador', () => {
    const linha = paraCSV([cliente({ observacao: 'Paga dia 5; às vezes dia 6' })]).split('\r\n')[1]

    expect(linha).toContain('"Paga dia 5; às vezes dia 6"')
  })

  it('dobra as aspas de dentro do campo', () => {
    const linha = paraCSV([cliente({ nome: 'Maria "Bié" Santos' })]).split('\r\n')[1]

    expect(linha).toContain('"Maria ""Bié"" Santos"')
  })

  it('protege quebra de linha dentro da observação', () => {
    const csv = paraCSV([cliente({ observacao: 'primeira\nsegunda' })])

    expect(csv).toContain('"primeira\nsegunda"')
  })

  it('deixa a data em branco quando o carimbo ainda não subiu', () => {
    const linha = paraCSV([cliente({ criadoEm: null, atualizadoEm: null })]).split('\r\n')[1]

    expect(linha.endsWith(';;;a1b2c3d4;;')).toBe(true)
  })
})

describe('serializar', () => {
  it('converte carimbo aninhado para ISO', () => {
    const valor = { venda: { criadoEm: { toDate: () => new Date('2026-10-13T12:00:00Z') } } }

    expect(serializar(valor)).toEqual({ venda: { criadoEm: '2026-10-13T12:00:00.000Z' } })
  })

  it('deixa null, número, texto e booleano como estão', () => {
    expect(serializar(null)).toBeNull()
    expect(serializar(5000)).toBe(5000)
    expect(serializar('2026-11-05')).toBe('2026-11-05')
    expect(serializar(false)).toBe(false)
    expect(serializar({ a: null, b: 1, c: 'x', d: true })).toEqual({ a: null, b: 1, c: 'x', d: true })
  })

  it('converte carimbo dentro de lista', () => {
    const valor = [1, carimbo('2026-10-13T12:00:00Z'), { quando: carimbo('2026-10-14T00:00:00Z') }]

    expect(serializar(valor)).toEqual([
      1,
      '2026-10-13T12:00:00.000Z',
      { quando: '2026-10-14T00:00:00.000Z' },
    ])
  })
})

describe('paraJSON', () => {
  it('inclui referência no backup e omite o campo dos clientes que não a têm', () => {
    const conteudo = JSON.parse(paraJSON([
      cliente({ referencia: 'Perto da padaria' }), cliente(),
    ], SEM_CARNE, AGORA))
    expect(conteudo.clientes[0].referencia).toBe('Perto da padaria')
    expect(conteudo.clientes[1]).not.toHaveProperty('referencia')
  })

  it('leva rua, bairro, cidade e proximaCobranca sem mudar a versão 2', () => {
    const novos = { rua: 'Rua A, 10', bairro: 'Centro', cidade: 'João Pessoa', proximaCobranca: '2026-11-05' }
    const conteudo = JSON.parse(paraJSON([cliente(novos), cliente()], SEM_CARNE, AGORA))
    expect(conteudo.versao).toBe(2)
    expect(conteudo.clientes[0]).toMatchObject(novos)
    for (const campo of Object.keys(novos)) expect(conteudo.clientes[1]).not.toHaveProperty(campo)
  })

  it('leva os doze campos de rota presentes no cliente, inclusive a ordem fixa, o subnúmero, o desempate e o encaixe', () => {
    const rota = {
      diasDeVisita: [5, 20],
      rotaDesde: '2026-09-21',
      ordemPorDia: { '5': 1024, '20': 2048 },
      ordemDoDia: { data: '2026-09-21', valor: 512 },
      encaixeNoDia: { data: '2026-09-21', depoisDe: 'c7' },
      ordemNaRota: 12,
      subOrdemNaRota: 10,
      desempateNaRota: 2,
      ultimaMarca: 'visitado' as const,
      ultimaMarcaEm: '2026-09-21',
      ultimoVisitado: '2026-09-21',
      visitadoAnterior: '2026-09-05',
    }
    const conteudo = JSON.parse(paraJSON([cliente(rota), cliente()], SEM_CARNE, AGORA))

    expect(conteudo.versao).toBe(2)
    expect(conteudo.clientes[0]).toMatchObject(rota)
    for (const campo of ['ordemNaRota', 'subOrdemNaRota', 'desempateNaRota', 'encaixeNoDia']) {
      expect(conteudo.clientes[1]).not.toHaveProperty(campo)
    }
  })

  it('leva ausenteAnterior de quem tem e o omite em quem não tem', () => {
    const conteudo = JSON.parse(paraJSON([cliente({ ausenteAnterior: '2026-09-20' }), cliente()], SEM_CARNE, AGORA))

    expect(conteudo.clientes[0].ausenteAnterior).toBe('2026-09-20')
    expect(conteudo.clientes[1]).not.toHaveProperty('ausenteAnterior')
  })

  it('leva o encaixe sem depoisDe como está, sem inventar a chave', () => {
    const conteudo = JSON.parse(paraJSON([cliente({ encaixeNoDia: { data: '2026-09-21' } })], SEM_CARNE, AGORA))

    expect(conteudo.clientes[0].encaixeNoDia).toStrictEqual({ data: '2026-09-21' })
  })

  it('leva o subnúmero e o desempate um sem o outro, cada um no seu campo', () => {
    const conteudo = JSON.parse(paraJSON([
      cliente({ ordemNaRota: 3, subOrdemNaRota: 1 }),
      cliente({ ordemNaRota: 3, desempateNaRota: 1 }),
    ], SEM_CARNE, AGORA))

    expect(conteudo.clientes[0].subOrdemNaRota).toBe(1)
    expect(conteudo.clientes[0]).not.toHaveProperty('desempateNaRota')
    expect(conteudo.clientes[1].desempateNaRota).toBe(1)
    expect(conteudo.clientes[1]).not.toHaveProperty('subOrdemNaRota')
  })

  it('embrulha em envelope com versão, para poder evoluir depois', () => {
    const carne: CarneExportavel = {
      vendas: [vendaCom('v1', 2)],
      parcelas: parcelas(2),
      pagamentos: [documento('g1', { valorCentavos: 5000 })],
    }
    const conteudo = JSON.parse(paraJSON([cliente()], carne, AGORA))

    expect(conteudo.formato).toBe('crediario-backup')
    expect(conteudo.versao).toBe(2)
    expect(conteudo.versao).toBe(VERSAO_EXPORTACAO)
    expect(conteudo.quantidades).toEqual({ clientes: 1, vendas: 1, parcelas: 2, pagamentos: 1 })
    expect(conteudo.clientes).toHaveLength(1)
    expect(conteudo.vendas).toHaveLength(1)
    expect(conteudo.parcelas).toHaveLength(2)
    expect(conteudo.pagamentos).toHaveLength(1)
  })

  it('leva o documento do carnê inteiro, com id e carimbos em texto', () => {
    const carne: CarneExportavel = {
      vendas: [
        documento('v1', {
          clientId: 'c1',
          numeroParcelas: 3,
          criadoEm: carimbo('2026-10-13T12:00:00Z'),
          atualizadoEm: null,
        }),
      ],
      parcelas: [documento('p1', { saleId: 'v1', vencimento: '2026-11-05' })],
      pagamentos: [documento('g1', { saleId: 'v1', valorCentavos: 5000, cancelado: false })],
    }
    const conteudo = JSON.parse(paraJSON([cliente()], carne, AGORA))

    expect(conteudo.vendas[0]).toEqual({
      id: 'v1',
      clientId: 'c1',
      numeroParcelas: 3,
      criadoEm: '2026-10-13T12:00:00.000Z',
      atualizadoEm: null,
    })
    expect(conteudo.parcelas[0]).toEqual({ id: 'p1', saleId: 'v1', vencimento: '2026-11-05' })
    expect(conteudo.pagamentos[0]).toEqual({
      id: 'g1',
      saleId: 'v1',
      valorCentavos: 5000,
      cancelado: false,
    })
  })

  it('preserva campo que este código ainda não conhece', () => {
    const carne: CarneExportavel = {
      ...SEM_CARNE,
      vendas: [documento('v1', { numeroParcelas: 3, cancelada: true })],
    }
    const conteudo = JSON.parse(paraJSON([cliente()], carne, AGORA))

    expect(conteudo.vendas[0].cancelada).toBe(true)
  })

  it('converte os carimbos para texto, que é o que o JSON sabe guardar', () => {
    const conteudo = JSON.parse(paraJSON([cliente()], SEM_CARNE, AGORA))

    expect(conteudo.clientes[0].criadoEm).toBe('2026-09-21T18:30:00.000Z')
  })

  it('guarda null no carimbo que ainda não subiu, em vez de inventar data', () => {
    const conteudo = JSON.parse(paraJSON([cliente({ criadoEm: null })], SEM_CARNE, AGORA))

    expect(conteudo.clientes[0].criadoEm).toBeNull()
  })

  it('não leva estado de tela para dentro do backup', () => {
    const comLixo = { ...cliente(), id: 'abc123', pendente: true } as ClienteExportavel
    const conteudo = JSON.parse(paraJSON([comLixo], SEM_CARNE, AGORA))

    expect(conteudo.clientes[0].id).toBe('abc123')
    expect('pendente' in conteudo.clientes[0]).toBe(false)
  })

  it('preserva todos os campos do cliente', () => {
    const cheio = cliente({
      telefone: '(62) 98114-2270',
      telefoneDigits: '62981142270',
      cpf: '529.982.247-25',
      cpfDigits: '52998224725',
      endereco: 'Rua das Acácias, 412',
      observacao: 'Paga sempre no dia 5',
      arquivado: false,
    })
    const conteudo = JSON.parse(paraJSON([cheio], SEM_CARNE, AGORA))

    expect(conteudo.clientes[0]).toMatchObject({
      numero: 137,
      telefoneDigits: '62981142270',
      cpfDigits: '52998224725',
      endereco: 'Rua das Acácias, 412',
      arquivado: false,
      cadastradoEm: '2026-09-21',
      atualizadoPor: 'a1b2c3d4',
    })
  })
})

describe('nomeDoArquivo', () => {
  it('usa a data local do aparelho', () => {
    expect(nomeDoArquivo('json', AGORA)).toBe('crediario-backup-2026-09-21.json')
    expect(nomeDoArquivo('csv', AGORA)).toBe('crediario-clientes-2026-09-21.csv')
  })
})

describe('conferenciaDoCarne', () => {
  it('não diz nada quando as parcelas fecham com o que as vendas anunciam', () => {
    expect(conferenciaDoCarne([vendaCom('v1', 3), vendaCom('v2', 2)], parcelas(5))).toBeNull()
    expect(conferenciaDoCarne([], [])).toBeNull()
  })

  it('avisa quantas parcelas faltam', () => {
    const mensagem = conferenciaDoCarne([vendaCom('v1', 3), vendaCom('v2', 2)], parcelas(3))

    expect(mensagem).toContain('faltam 2')
  })

  it('usa o singular quando falta uma só', () => {
    expect(conferenciaDoCarne([vendaCom('v1', 3)], parcelas(2))).toContain('falta 1')
  })

  it('avisa também quando sobra parcela, porque aí falta venda', () => {
    expect(conferenciaDoCarne([vendaCom('v1', 2)], parcelas(3))).not.toBeNull()
  })

  it('conta zero para numeroParcelas ausente ou que não é número', () => {
    const vendas = [vendaCom('v1', 2), documento('v2', { clientId: 'c1' }), vendaCom('v3', '4')]

    expect(conferenciaDoCarne(vendas, parcelas(2))).toBeNull()
  })
})

describe('situacaoDoBackup', () => {
  it('bloqueia enquanto o carnê não carregou', () => {
    const situacao = situacaoDoBackup({ confianca: 'desconhecida', pendentes: 0, conferencia: null })

    expect(situacao.pode).toBe(false)
    expect(!situacao.pode && situacao.motivo).toBeTruthy()
  })

  it('bloqueia quando a leitura do carnê falhou, em vez de sair sem ele', () => {
    const situacao = situacaoDoBackup({
      confianca: 'confiavel',
      pendentes: 0,
      conferencia: null,
      erro: 'Não foi possível carregar o carnê da empresa.',
    })

    expect(situacao.pode).toBe(false)
    expect(!situacao.pode && situacao.motivo).toContain('Não foi possível carregar o carnê')
  })

  it('deixa sair com carnê parcial, mas avisa', () => {
    const situacao = situacaoDoBackup({ confianca: 'parcial', pendentes: 0, conferencia: null })

    expect(situacao.pode).toBe(true)
    expect(situacao.pode && situacao.alerta).toContain('parte do carnê')
  })

  it('avisa sobre lançamentos que ainda não subiram, no singular e no plural', () => {
    const um = situacaoDoBackup({ confianca: 'confiavel', pendentes: 1, conferencia: null })
    const varios = situacaoDoBackup({ confianca: 'confiavel', pendentes: 3, conferencia: null })

    expect(um.pode && um.alerta).toContain('1 lançamento do carnê ainda não subiu')
    expect(varios.pode && varios.alerta).toContain('3 lançamentos do carnê ainda não subiram')
  })

  it('repete o aviso da conferência', () => {
    const situacao = situacaoDoBackup({
      confianca: 'confiavel',
      pendentes: 0,
      conferencia: 'faltam 2 parcelas',
    })

    expect(situacao.pode).toBe(true)
    expect(situacao.pode && situacao.alerta).toContain('faltam 2 parcelas')
  })

  it('sai calado quando o carnê é confiável, nada está pendente e as parcelas fecham', () => {
    expect(situacaoDoBackup({ confianca: 'confiavel', pendentes: 0, conferencia: null })).toEqual({
      pode: true,
      alerta: null,
    })
  })
})

describe('situacaoExportacao', () => {
  it('bloqueia enquanto a lista não carregou', () => {
    const situacao = situacaoExportacao('desconhecida', 10, 0)

    expect(situacao.pode).toBe(false)
  })

  it('bloqueia quando não há cliente nenhum', () => {
    expect(situacaoExportacao('confiavel', 0, 0).pode).toBe(false)
  })

  it('exporta calado quando a lista é confiável e nada está pendente', () => {
    const situacao = situacaoExportacao('confiavel', 10, 0)

    expect(situacao).toEqual({ pode: true, alerta: null })
  })

  it('deixa exportar com lista parcial, mas avisa que o backup pode sair incompleto', () => {
    const situacao = situacaoExportacao('parcial', 3, 0)

    expect(situacao.pode).toBe(true)
    expect(situacao.pode && situacao.alerta).toContain('parte dos clientes')
  })

  it('avisa sobre cadastros que ainda não subiram, no singular e no plural', () => {
    const um = situacaoExportacao('confiavel', 10, 1)
    const varios = situacaoExportacao('confiavel', 10, 4)

    expect(um.pode && um.alerta).toContain('1 cadastro ainda não subiu')
    expect(varios.pode && varios.alerta).toContain('4 cadastros ainda não subiram')
  })

  it('junta os dois avisos quando os dois valem', () => {
    const situacao = situacaoExportacao('parcial', 3, 2)

    expect(situacao.pode && situacao.alerta).toContain('parte dos clientes')
    expect(situacao.pode && situacao.alerta).toContain('2 cadastros')
  })
})

describe('resumoDaLista', () => {
  it('concorda em número com o que vai no arquivo', () => {
    expect(resumoDaLista(1, 0)).toBe('1 cliente')
    expect(resumoDaLista(4, 0)).toBe('4 clientes')
  })

  it('diz quantos estão arquivados, no singular e no plural', () => {
    expect(resumoDaLista(4, 1)).toBe('4 clientes, sendo 1 arquivado')
    expect(resumoDaLista(9, 2)).toBe('9 clientes, sendo 2 arquivados')
  })
})

describe('detalhes do arquivo que o dono vai abrir', () => {
  it('o encaixe no dia fica fora do CSV, como a ordemDoDia', () => {
    const csv = paraCSV([cliente({ encaixeNoDia: { data: '2030-01-02', depoisDe: 'vizinho' }, ordemDoDia: { data: '2030-01-03', valor: 1 } })])

    expect(csv).toBe(paraCSV([cliente()]))
    expect(csv).not.toMatch(/encaixe|2030-01-02|vizinho/)
  })

  it('o CSV leva as datas de sincronização em ISO e termina a última linha com CRLF', () => {
    const csv = paraCSV([cliente({ subOrdemNaRota: 1, desempateNaRota: 2 })])

    expect(csv.split('\r\n')[1].endsWith(';2026-09-21T18:30:00.000Z;2026-09-21T18:30:00.000Z;a1b2c3d4;1;2')).toBe(true)
    expect(csv.endsWith('a1b2c3d4;1;2\r\n')).toBe(true)
  })

  it('campo chamado toDate que não é função não é tratado como carimbo', () => {
    expect(serializar({ toDate: 'texto', n: 1 })).toEqual({ toDate: 'texto', n: 1 })
    expect(serializar({ toDate: 5 })).toEqual({ toDate: 5 })
  })

  it('numeroParcelas que não é número finito não entra na soma da conferência', () => {
    const vendas = [vendaCom('v1', 2), vendaCom('v2', Number.NaN), vendaCom('v3', Number.POSITIVE_INFINITY)]

    expect(conferenciaDoCarne(vendas, parcelas(2))).toBeNull()
  })

  it('parcela sobrando diz quantas, no singular e no plural', () => {
    expect(conferenciaDoCarne([vendaCom('v1', 2)], parcelas(3))).toBe(
      'Há 1 parcela a mais do que as vendas somam: alguma venda ainda não chegou a este aparelho e sairia fora do arquivo.',
    )
    expect(conferenciaDoCarne([vendaCom('v1', 1)], parcelas(3))).toMatch(/^Há 2 parcelas a mais/)
  })

  it('avisos juntos ficam separados por espaço, um depois do outro', () => {
    const lista = situacaoExportacao('parcial', 3, 1)
    expect(lista.pode && lista.alerta).toBe(
      'Este aparelho ainda não sincronizou a lista com o servidor, então o arquivo pode sair com apenas parte dos clientes. Um backup incompleto é pior do que nenhum, porque ninguém desconfia dele. 1 cadastro ainda não subiu: no arquivo ele sai sem a data de sincronização.',
    )

    const backup = situacaoDoBackup({ confianca: 'parcial', pendentes: 1, conferencia: 'Confira.' })
    expect(backup.pode && backup.alerta).toBe(
      'Este aparelho ainda não sincronizou as vendas e os pagamentos com o servidor, então o backup pode sair com apenas parte do carnê. 1 lançamento do carnê ainda não subiu: no arquivo ele sai sem a data de sincronização. Confira.',
    )
  })

  it('motivos de bloqueio da lista são os que a tela mostra', () => {
    expect(situacaoExportacao('desconhecida', 3, 0)).toEqual({
      pode: false, motivo: 'A lista de clientes ainda está carregando. Espere terminar para exportar.',
    })
    expect(situacaoExportacao('confiavel', 0, 0)).toEqual({ pode: false, motivo: 'Não há nenhum cliente para exportar ainda.' })
  })
})

describe('cada coluna de data do CSV leva o seu próprio carimbo', () => {
  it('criadoEm e atualizadoEm diferentes saem cada um na sua coluna', () => {
    const linha = paraCSV([
      cliente({ criadoEm: carimbo('2026-09-21T18:30:00.000Z'), atualizadoEm: carimbo('2026-10-02T09:00:00.000Z') }),
    ]).split('\r\n')[1]

    expect(linha.endsWith(';2026-09-21T18:30:00.000Z;2026-10-02T09:00:00.000Z;a1b2c3d4;;')).toBe(true)
  })
})
