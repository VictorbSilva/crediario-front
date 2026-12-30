import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { FieldPath, deleteDoc, deleteField, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import type { Firestore } from 'firebase/firestore'
import {
  UID_DONO,
  UID_INTRUSO,
  caminhoCliente,
  caminhoMembro,
  clienteComoOAppEscreve,
  clienteValido,
  criarAmbiente,
  membroValido,
  veredito,
} from './ambiente.ts'

let ambiente: RulesTestEnvironment

beforeAll(async () => {
  ambiente = await criarAmbiente()
})

afterEach(async () => {
  await ambiente.clearFirestore()
})

afterAll(async () => {
  await ambiente.cleanup()
})

function bancoDono(): Firestore {
  return ambiente.authenticatedContext(UID_DONO).firestore() as unknown as Firestore
}

async function semear(clientId: string, dados: Record<string, unknown>) {
  await ambiente.withSecurityRulesDisabled(async (contexto) => {
    await setDoc(
      doc(contexto.firestore() as unknown as Firestore, caminhoCliente(clientId)),
      dados,
    )
  })
}

describe('clients — criação válida', () => {
  it('aceita o documento mínimo', async () => {
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteValido()))).toBe('permitido')
  })

  it('aceita os campos opcionais preenchidos', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({
          telefone: '(11) 98421-0075',
          telefoneDigits: '11984210075',
          cpf: '123.456.789-09',
          cpfDigits: '12345678909',
          endereco: 'Rua das Flores 120, Centro',
          rotaId: 'rota-centro',
          observacao: 'Prefere ser cobrada de manhã.',
          arquivado: false,
        }),
      ))).toBe('permitido')
  })

  it('aceita rotaId nulo — cliente sem rota é estado normal', async () => {
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteValido({ rotaId: null })))).toBe('permitido')
  })

  it('aceita o documento que o formulário monta com tudo preenchido', async () => {
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteComoOAppEscreve()))).toBe('permitido')
  })

  it('aceita o documento que o formulário monta com só o obrigatório', async () => {
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), {
        numero: 138,
        nome: 'João Batista Lima',
        nomeBusca: 'joao batista lima',
        arquivado: false,
        cadastradoEm: '2026-09-03',
        criadoEm: serverTimestamp(),
        atualizadoEm: serverTimestamp(),
        atualizadoPor: 'a3f91c07',
      }))).toBe('permitido')
  })
})

describe('clients — campos obrigatórios', () => {
  const obrigatorios = [
    'numero',
    'nome',
    'nomeBusca',
    'cadastradoEm',
    'criadoEm',
    'atualizadoEm',
    'atualizadoPor',
  ]

  for (const campo of obrigatorios) {
    it(`recusa criação sem ${campo}`, async () => {
      const dados = clienteValido() as Record<string, unknown>
      delete dados[campo]
      expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), dados))).toBe('negado')
    })
  }
})

describe('clients — tipos', () => {
  it('recusa numero como string', async () => {
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteValido({ numero: '7' })))).toBe('negado')
  })

  it('recusa numero fracionário', async () => {
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteValido({ numero: 7.5 })))).toBe('negado')
  })

  it('recusa numero zero ou negativo', async () => {
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteValido({ numero: 0 })))).toBe('negado')
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c2')), clienteValido({ numero: -1 })))).toBe('negado')
  })

  it('recusa nome vazio', async () => {
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteValido({ nome: '' })))).toBe('negado')
  })

  it('recusa nome absurdamente longo', async () => {
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteValido({ nome: 'x'.repeat(121) })))).toBe('negado')
  })

  it('recusa nome que não é string', async () => {
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteValido({ nome: 12345 })))).toBe('negado')
  })

  it('recusa arquivado como string', async () => {
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteValido({ arquivado: 'sim' })))).toBe('negado')
  })

  it('recusa cpfDigits com mais de 11 caracteres', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ cpfDigits: '123456789090' }),
      ))).toBe('negado')
  })
})

describe('clients — cadastradoEm', () => {
  it('aceita datas de calendário bem formadas', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ cadastradoEm: '2026-01-01' }),
      ))).toBe('permitido')
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c2')),
        clienteValido({ cadastradoEm: '2026-12-31' }),
      ))).toBe('permitido')
  })

  it('recusa cadastradoEm que não é string', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ cadastradoEm: new Date('2026-09-03') }),
      ))).toBe('negado')
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c2')),
        clienteValido({ cadastradoEm: serverTimestamp() }),
      ))).toBe('negado')
  })

  const malFormadas = [
    '',
    '2026-9-3',
    '03/09/2026',
    '2026/09/03',
    '2026-09-03T00:00:00Z',
    '2026-09-03 ',
    '26-09-03',
  ]

  for (const valor of malFormadas) {
    it(`recusa cadastradoEm fora do formato: ${JSON.stringify(valor)}`, async () => {
      expect(await veredito(setDoc(
          doc(bancoDono(), caminhoCliente('c1')),
          clienteValido({ cadastradoEm: valor }),
        ))).toBe('negado')
    })
  }

  const foraDoCalendario = ['2026-00-10', '2026-13-01', '2026-01-00', '2026-01-32', '9999-99-99']

  for (const valor of foraDoCalendario) {
    it(`recusa cadastradoEm impossível: ${valor}`, async () => {
      expect(await veredito(setDoc(
          doc(bancoDono(), caminhoCliente('c1')),
          clienteValido({ cadastradoEm: valor }),
        ))).toBe('negado')
    })
  }

  it('aceita 30 de fevereiro — a regra não tem calendário, o dono disso é o formulário', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ cadastradoEm: '2026-02-30' }),
      ))).toBe('permitido')
  })
})

describe('clients — campos desconhecidos', () => {
  it('recusa um campo que ninguém declarou', async () => {
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteValido({ nomeCompleto: 'Maria' })))).toBe('negado')
  })

  it('recusa valor monetário gravado como string em campo não declarado', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ valorPrincipal: '1.234,56' }),
      ))).toBe('negado')
  })
})

describe('clients — carimbos de tempo', () => {
  it('recusa atualizadoEm escolhido pelo dispositivo', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ atualizadoEm: new Date('2020-01-01') }),
      ))).toBe('negado')
  })

  it('recusa criadoEm escolhido pelo dispositivo', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ criadoEm: new Date('2020-01-01') }),
      ))).toBe('negado')
  })
})

describe('clients — edição', () => {
  it('aceita a edição com remoção dos opcionais e preserva rotaId e os campos fixos', async () => {
    const antes = {
      ...clienteComoOAppEscreve(),
      rotaId: 'rota-centro',
      criadoEm: new Date('2026-09-03'),
      atualizadoEm: new Date('2026-09-03'),
    }
    await semear('c1', antes)
    const referencia = doc(bancoDono(), caminhoCliente('c1'))
    expect(await veredito(updateDoc(referencia, {
      nome: 'Maria Cláudia Santos',
      nomeBusca: 'maria claudia santos',
      telefone: deleteField(),
      telefoneDigits: deleteField(),
      cpf: deleteField(),
      cpfDigits: deleteField(),
      endereco: deleteField(),
      observacao: deleteField(),
      atualizadoPor: 'celular-do-dono',
      atualizadoEm: serverTimestamp(),
    }))).toBe('permitido')
    const depois = (await getDoc(referencia)).data()!
    expect(depois).toMatchObject({
      nome: 'Maria Cláudia Santos', nomeBusca: 'maria claudia santos',
      numero: antes.numero, cadastradoEm: antes.cadastradoEm, arquivado: antes.arquivado,
      rotaId: 'rota-centro', atualizadoPor: 'celular-do-dono',
    })
    expect(depois.criadoEm.toDate()).toEqual(antes.criadoEm)
    for (const campo of ['telefone', 'telefoneDigits', 'cpf', 'cpfDigits', 'endereco', 'observacao']) {
      expect(depois).not.toHaveProperty(campo)
    }
  })

  async function semearValido(clientId: string) {
    await semear(clientId, {
      numero: 7,
      nome: 'Maria Aparecida Santos',
      nomeBusca: 'maria aparecida santos',
      cadastradoEm: '2026-01-01',
      criadoEm: new Date('2026-01-01'),
      atualizadoEm: new Date('2026-01-01'),
      atualizadoPor: 'importacao',
    })
  }

  it('aceita alterar o nome mantendo numero, criadoEm e cadastradoEm', async () => {
    await semearValido('c1')
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
        nome: 'Maria A. Santos',
        nomeBusca: 'maria a. santos',
        atualizadoEm: serverTimestamp(),
        atualizadoPor: 'celular-do-dono',
      }))).toBe('permitido')
  })

  it('recusa alterar o numero', async () => {
    await semearValido('c1')
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
        numero: 8,
        atualizadoEm: serverTimestamp(),
      }))).toBe('negado')
  })

  it('recusa reescrever criadoEm', async () => {
    await semearValido('c1')
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
        criadoEm: serverTimestamp(),
        atualizadoEm: serverTimestamp(),
      }))).toBe('negado')
  })

  it('recusa reescrever cadastradoEm', async () => {
    await semearValido('c1')
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
        cadastradoEm: '2026-09-03',
        atualizadoEm: serverTimestamp(),
      }))).toBe('negado')
  })

  it('recusa edição que não atualiza atualizadoEm', async () => {
    await semearValido('c1')
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), { nome: 'Maria A. Santos' }))).toBe('negado')
  })

  it('aceita arquivar em vez de apagar', async () => {
    await semearValido('c1')
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
        arquivado: true,
        atualizadoEm: serverTimestamp(),
        atualizadoPor: 'celular-do-dono',
      }))).toBe('permitido')
  })

  it('aceita desarquivar — o toggle é reversível nos dois sentidos', async () => {
    await semear('c1', {
      numero: 7,
      nome: 'Maria Aparecida Santos',
      nomeBusca: 'maria aparecida santos',
      arquivado: true,
      cadastradoEm: '2026-01-01',
      criadoEm: new Date('2026-01-01'),
      atualizadoEm: new Date('2026-01-01'),
      atualizadoPor: 'importacao',
    })
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
        arquivado: false,
        atualizadoEm: serverTimestamp(),
        atualizadoPor: 'celular-do-dono',
      }))).toBe('permitido')
  })

  it('recusa edição de documento sem cadastradoEm', async () => {
    await semear('c1', {
      numero: 7,
      nome: 'Maria Aparecida Santos',
      nomeBusca: 'maria aparecida santos',
      criadoEm: new Date('2026-01-01'),
      atualizadoEm: new Date('2026-01-01'),
      atualizadoPor: 'importacao',
    })
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
        nome: 'Maria A. Santos',
        nomeBusca: 'maria a. santos',
        atualizadoEm: serverTimestamp(),
        atualizadoPor: 'celular-do-dono',
      }))).toBe('negado')
  })
})

describe('clients — exclusão', () => {
  it('nega delete até para o dono', async () => {
    await semear('c1', {
      numero: 7,
      nome: 'Maria',
      nomeBusca: 'maria',
      cadastradoEm: '2026-01-01',
      criadoEm: new Date('2026-01-01'),
      atualizadoEm: new Date('2026-01-01'),
      atualizadoPor: 'importacao',
    })
    expect(await veredito(deleteDoc(doc(bancoDono(), caminhoCliente('c1'))))).toBe('negado')
  })
})

describe('clients — rota', () => {
  const rotaCompleta = {
    diasDeVisita: [5, 20],
    rotaDesde: '2026-10-14',
    ordemPorDia: { '5': 1000, '20': 2500.5 },
    ordemDoDia: { data: '2026-10-14', valor: 1500 },
    ultimaMarca: 'ausente',
    ultimaMarcaEm: '2026-10-14',
    ultimoVisitado: '2026-10-05',
    visitadoAnterior: '2026-09-20',
  }

  function bancoIntruso(): Firestore {
    return ambiente.authenticatedContext(UID_INTRUSO).firestore() as unknown as Firestore
  }

  async function semearSemRota(clientId: string, extra: Record<string, unknown> = {}) {
    await semear(clientId, {
      numero: 7,
      nome: 'Maria Aparecida Santos',
      nomeBusca: 'maria aparecida santos',
      cadastradoEm: '2026-01-01',
      criadoEm: new Date('2026-01-01'),
      atualizadoEm: new Date('2026-01-01'),
      atualizadoPor: 'importacao',
      ...extra,
    })
  }

  it('aceita todos os campos de rota preenchidos', async () => {
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteValido(rotaCompleta)))).toBe('permitido')
  })

  it('aceita diasDeVisita vazio', async () => {
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteValido({ diasDeVisita: [] })))).toBe('permitido')
  })

  const diasInvalidos: Array<[string, unknown]> = [
    ['com o dia 0', [0]],
    ['com o dia 32', [32]],
    ['com dia repetido', [5, 5]],
    ['com dia em string', ['5']],
    ['que não é lista', 5],
  ]

  for (const [caso, valor] of diasInvalidos) {
    it(`recusa diasDeVisita ${caso}`, async () => {
      expect(await veredito(setDoc(
          doc(bancoDono(), caminhoCliente('c1')),
          clienteValido({ diasDeVisita: valor }),
        ))).toBe('negado')
    })
  }

  it('recusa rotaDesde fora do formato de data civil', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ rotaDesde: '14/10/2026' }),
      ))).toBe('negado')
  })

  const ordensPorDiaInvalidas: Array<[string, unknown]> = [
    ["com a chave '32'", { '32': 1000 }],
    ["com a chave 'cinco'", { cinco: 1000 }],
    ['que não é mapa', [1000, 2500.5]],
  ]

  for (const [caso, valor] of ordensPorDiaInvalidas) {
    it(`recusa ordemPorDia ${caso}`, async () => {
      expect(await veredito(setDoc(
          doc(bancoDono(), caminhoCliente('c1')),
          clienteValido({ ordemPorDia: valor }),
        ))).toBe('negado')
    })
  }

  const ordensDoDiaInvalidas: Array<[string, unknown]> = [
    ['sem valor', { data: '2026-10-14' }],
    ['com chave extra', { data: '2026-10-14', valor: 1500, dia: 14 }],
    ['com data inválida', { data: '14/10/2026', valor: 1500 }],
    ['com valor em string', { data: '2026-10-14', valor: '1' }],
  ]

  for (const [caso, valor] of ordensDoDiaInvalidas) {
    it(`recusa ordemDoDia ${caso}`, async () => {
      expect(await veredito(setDoc(
          doc(bancoDono(), caminhoCliente('c1')),
          clienteValido({ ordemDoDia: valor }),
        ))).toBe('negado')
    })
  }

  it('recusa ultimaMarca fora de visitado e ausente', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ ultimaMarca: 'pago', ultimaMarcaEm: '2026-10-14' }),
      ))).toBe('negado')
  })

  it('recusa ultimaMarca sem ultimaMarcaEm', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ ultimaMarca: 'visitado' }),
      ))).toBe('negado')
  })

  it('recusa ultimaMarcaEm sem ultimaMarca', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ ultimaMarcaEm: '2026-10-14' }),
      ))).toBe('negado')
  })

  it('recusa visitadoAnterior sem ultimoVisitado', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ visitadoAnterior: '2026-09-20' }),
      ))).toBe('negado')
  })

  it('aceita gravar um dia de ordemPorDia por FieldPath em cliente sem rota', async () => {
    await semearSemRota('c1')
    const referencia = doc(bancoDono(), caminhoCliente('c1'))
    expect(await veredito(updateDoc(
        referencia,
        new FieldPath('ordemPorDia', '5'), 1500,
        'atualizadoEm', serverTimestamp(),
      ))).toBe('permitido')
    expect((await getDoc(referencia)).data()!.ordemPorDia).toEqual({ '5': 1500 })
  })

  it('recusa gravar por FieldPath um dia de ordemPorDia que não existe', async () => {
    await semearSemRota('c1')
    expect(await veredito(updateDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        new FieldPath('ordemPorDia', '40'), 1500,
        'atualizadoEm', serverTimestamp(),
      ))).toBe('negado')
  })

  it('aceita remover ultimaMarca e ultimaMarcaEm juntos', async () => {
    await semearSemRota('c1', { ultimaMarca: 'visitado', ultimaMarcaEm: '2026-10-05' })
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
        ultimaMarca: deleteField(),
        ultimaMarcaEm: deleteField(),
        atualizadoEm: serverTimestamp(),
      }))).toBe('permitido')
  })

  it('recusa intruso gravando diasDeVisita', async () => {
    await semearSemRota('c1')
    expect(await veredito(updateDoc(doc(bancoIntruso(), caminhoCliente('c1')), {
        diasDeVisita: [5],
        atualizadoEm: serverTimestamp(),
      }))).toBe('negado')
  })
})

describe('clients — endereço e próxima cobrança', () => {
  const enderecoCompleto = {
    rua: 'Rua das Flores, 120',
    bairro: 'Centro',
    cidade: 'Sorocaba',
    proximaCobranca: '2026-11-06',
  }

  async function semearAntigo(clientId: string, extra: Record<string, unknown> = {}) {
    await semear(clientId, {
      numero: 7,
      nome: 'Maria Aparecida Santos',
      nomeBusca: 'maria aparecida santos',
      cadastradoEm: '2026-01-01',
      criadoEm: new Date('2026-01-01'),
      atualizadoEm: new Date('2026-01-01'),
      atualizadoPor: 'importacao',
      ...extra,
    })
  }

  it('aceita rua, bairro, cidade e proximaCobranca preenchidos', async () => {
    expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteValido(enderecoCompleto)))).toBe('permitido')
  })

  it('aceita referencia preenchida', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ referencia: 'Perto da padaria' }),
      ))).toBe('permitido')
  })

  const limites: Array<[string, number]> = [
    ['rua', 120],
    ['bairro', 80],
    ['cidade', 80],
    ['referencia', 120],
  ]

  for (const [campo, limite] of limites) {
    it(`aceita ${campo} com 1 e com ${limite} caracteres`, async () => {
      expect(await veredito(setDoc(
          doc(bancoDono(), caminhoCliente('c1')),
          clienteValido({ [campo]: 'x' }),
        ))).toBe('permitido')
      expect(await veredito(setDoc(
          doc(bancoDono(), caminhoCliente('c2')),
          clienteValido({ [campo]: 'x'.repeat(limite) }),
        ))).toBe('permitido')
    })

    it(`recusa ${campo} vazio`, async () => {
      expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteValido({ [campo]: '' })))).toBe('negado')
    })

    it(`recusa ${campo} com ${limite + 1} caracteres`, async () => {
      expect(await veredito(setDoc(
          doc(bancoDono(), caminhoCliente('c1')),
          clienteValido({ [campo]: 'x'.repeat(limite + 1) }),
        ))).toBe('negado')
    })

    it(`recusa ${campo} que não é string, inclusive lista, que também tem size()`, async () => {
      expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c1')), clienteValido({ [campo]: 5 })))).toBe('negado')
      expect(await veredito(setDoc(doc(bancoDono(), caminhoCliente('c2')), clienteValido({ [campo]: ['Centro'] })))).toBe('negado')
    })
  }

  it('recusa proximaCobranca fora do formato de data civil', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ proximaCobranca: '06/11/2026' }),
      ))).toBe('negado')
  })

  it('aceita gravar só proximaCobranca em cliente que não a tinha', async () => {
    await semearAntigo('c1')
    const referencia = doc(bancoDono(), caminhoCliente('c1'))
    expect(await veredito(updateDoc(referencia, {
        proximaCobranca: '2026-11-06',
        atualizadoEm: serverTimestamp(),
        atualizadoPor: 'celular-do-dono',
      }))).toBe('permitido')
    expect((await getDoc(referencia)).data()!.proximaCobranca).toBe('2026-11-06')
  })

  it('aceita remover proximaCobranca com deleteField', async () => {
    await semearAntigo('c1', { proximaCobranca: '2026-11-06' })
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
        proximaCobranca: deleteField(),
        atualizadoEm: serverTimestamp(),
        atualizadoPor: 'celular-do-dono',
      }))).toBe('permitido')
  })

  it('aceita remover rua, bairro e cidade com deleteField', async () => {
    await semearAntigo('c1', { rua: 'Rua das Flores, 120', bairro: 'Centro', cidade: 'Sorocaba' })
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
        rua: deleteField(),
        bairro: deleteField(),
        cidade: deleteField(),
        atualizadoEm: serverTimestamp(),
        atualizadoPor: 'celular-do-dono',
      }))).toBe('permitido')
  })

  it('aceita gravar só referencia em cliente que não a tinha', async () => {
    await semearAntigo('c1')
    const documento = doc(bancoDono(), caminhoCliente('c1'))
    expect(await veredito(updateDoc(documento, {
        referencia: 'Perto da padaria',
        atualizadoEm: serverTimestamp(),
        atualizadoPor: 'celular-do-dono',
      }))).toBe('permitido')
    expect((await getDoc(documento)).data()!.referencia).toBe('Perto da padaria')
  })

  it('aceita remover referencia com deleteField', async () => {
    await semearAntigo('c1', { referencia: 'Perto da padaria' })
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
        referencia: deleteField(),
        atualizadoEm: serverTimestamp(),
        atualizadoPor: 'celular-do-dono',
      }))).toBe('permitido')
  })

  it('aceita editar o nome de cliente antigo que só tem endereco', async () => {
    await semearAntigo('c1', { endereco: 'Rua das Flores 120, Centro' })
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
        nome: 'Maria A. Santos',
        nomeBusca: 'maria a. santos',
        atualizadoEm: serverTimestamp(),
        atualizadoPor: 'celular-do-dono',
      }))).toBe('permitido')
  })
})

describe('clients — ordem na rota', () => {
  async function semearSemOrdem(clientId: string, extra: Record<string, unknown> = {}) {
    await semear(clientId, {
      numero: 7,
      nome: 'Maria Aparecida Santos',
      nomeBusca: 'maria aparecida santos',
      cadastradoEm: '2026-01-01',
      criadoEm: new Date('2026-01-01'),
      atualizadoEm: new Date('2026-01-01'),
      atualizadoPor: 'importacao',
      ...extra,
    })
  }

  async function semearMembroAtivo(uid: string) {
    await ambiente.withSecurityRulesDisabled(async (contexto) => {
      await setDoc(doc(contexto.firestore() as unknown as Firestore, caminhoMembro(uid)), {
        ...membroValido(),
        criadoEm: new Date('2026-11-01T12:00:00Z'),
        atualizadoEm: new Date('2026-11-01T12:00:00Z'),
      })
    })
  }

  for (const valor of [1, 9999]) {
    it(`aceita criar com ordemNaRota ${valor}`, async () => {
      expect(await veredito(setDoc(
          doc(bancoDono(), caminhoCliente('c1')),
          clienteValido({ ordemNaRota: valor }),
        ))).toBe('permitido')
    })

    it(`aceita atualizar cliente sem ordem gravando ordemNaRota ${valor}`, async () => {
      await semearSemOrdem('c1')
      const referencia = doc(bancoDono(), caminhoCliente('c1'))
      expect(await veredito(updateDoc(referencia, {
          ordemNaRota: valor,
          atualizadoEm: serverTimestamp(),
          atualizadoPor: 'celular-do-dono',
        }))).toBe('permitido')
      expect((await getDoc(referencia)).data()!.ordemNaRota).toBe(valor)
    })
  }

  it('aceita remover ordemNaRota com deleteField', async () => {
    await semearSemOrdem('c1', { ordemNaRota: 12 })
    const referencia = doc(bancoDono(), caminhoCliente('c1'))
    expect(await veredito(updateDoc(referencia, {
        ordemNaRota: deleteField(),
        atualizadoEm: serverTimestamp(),
        atualizadoPor: 'celular-do-dono',
      }))).toBe('permitido')
    expect((await getDoc(referencia)).data()!).not.toHaveProperty('ordemNaRota')
  })

  const invalidos: Array<[string, unknown]> = [
    ['0', 0],
    ['10000', 10000],
    ['-1', -1],
    ['fracionário (2.5)', 2.5],
    ["em string ('7')", '7'],
    ['null', null],
  ]

  for (const [caso, valor] of invalidos) {
    it(`recusa ordemNaRota ${caso}`, async () => {
      expect(await veredito(setDoc(
          doc(bancoDono(), caminhoCliente('c1')),
          clienteValido({ ordemNaRota: valor }),
        ))).toBe('negado')
    })
  }

  it('aceita editar o nome de cliente gravado sem ordemNaRota', async () => {
    await semearSemOrdem('c1')
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
        nome: 'Maria A. Santos',
        nomeBusca: 'maria a. santos',
        atualizadoEm: serverTimestamp(),
        atualizadoPor: 'celular-do-dono',
      }))).toBe('permitido')
  })

  it('aceita membro ativo gravando ordemNaRota', async () => {
    await semearMembroAtivo('funcionario-1')
    await semearSemOrdem('c1')
    const banco = ambiente.authenticatedContext('funcionario-1', {}).firestore() as unknown as Firestore
    expect(await veredito(updateDoc(doc(banco, caminhoCliente('c1')), {
        ordemNaRota: 3,
        atualizadoEm: serverTimestamp(),
        atualizadoPor: 'celular-do-funcionario',
      }))).toBe('permitido')
  })
})

describe('clients — sub-ordem e desempate na rota', () => {
  async function semearCliente(clientId: string, extra: Record<string, unknown> = {}) {
    await semear(clientId, {
      numero: 7,
      nome: 'Maria Aparecida Santos',
      nomeBusca: 'maria aparecida santos',
      cadastradoEm: '2026-01-01',
      criadoEm: new Date('2026-01-01'),
      atualizadoEm: new Date('2026-01-01'),
      atualizadoPor: 'importacao',
      ...extra,
    })
  }

  function carimbo() {
    return { atualizadoEm: serverTimestamp(), atualizadoPor: 'celular-do-dono' }
  }

  for (const campo of ['subOrdemNaRota', 'desempateNaRota']) {
    describe(campo, () => {
      for (const valor of [1, 999]) {
        it(`aceita criar com ${campo} ${valor} junto com ordemNaRota`, async () => {
          expect(await veredito(setDoc(
              doc(bancoDono(), caminhoCliente('c1')),
              clienteValido({ ordemNaRota: 1, [campo]: valor }),
            ))).toBe('permitido')
        })

        it(`aceita gravar ${campo} ${valor} em cliente que já tem ordemNaRota`, async () => {
          await semearCliente('c1', { ordemNaRota: 1 })
          const referencia = doc(bancoDono(), caminhoCliente('c1'))
          expect(await veredito(updateDoc(referencia, { [campo]: valor, ...carimbo() })))
            .toBe('permitido')
          expect((await getDoc(referencia)).data()![campo]).toBe(valor)
        })
      }

      it(`aceita remover ordemNaRota e ${campo} juntos com deleteField`, async () => {
        await semearCliente('c1', { ordemNaRota: 1, [campo]: 2 })
        const referencia = doc(bancoDono(), caminhoCliente('c1'))
        expect(await veredito(updateDoc(referencia, {
            ordemNaRota: deleteField(),
            [campo]: deleteField(),
            ...carimbo(),
          }))).toBe('permitido')
        const dados = (await getDoc(referencia)).data()!
        expect(dados).not.toHaveProperty('ordemNaRota')
        expect(dados).not.toHaveProperty(campo)
      })

      it(`aceita remover só o ${campo}, mantendo ordemNaRota`, async () => {
        await semearCliente('c1', { ordemNaRota: 1, [campo]: 2 })
        const referencia = doc(bancoDono(), caminhoCliente('c1'))
        expect(await veredito(updateDoc(referencia, { [campo]: deleteField(), ...carimbo() })))
          .toBe('permitido')
        const dados = (await getDoc(referencia)).data()!
        expect(dados.ordemNaRota).toBe(1)
        expect(dados).not.toHaveProperty(campo)
      })

      it(`recusa criar com ${campo} sem ordemNaRota`, async () => {
        expect(await veredito(setDoc(
            doc(bancoDono(), caminhoCliente('c1')),
            clienteValido({ [campo]: 1 }),
          ))).toBe('negado')
      })

      it(`recusa gravar ${campo} em cliente sem ordemNaRota`, async () => {
        await semearCliente('c1')
        expect(await veredito(updateDoc(
            doc(bancoDono(), caminhoCliente('c1')),
            { [campo]: 1, ...carimbo() },
          ))).toBe('negado')
      })

      it(`recusa remover só o ordemNaRota, deixando ${campo}`, async () => {
        await semearCliente('c1', { ordemNaRota: 1, [campo]: 2 })
        expect(await veredito(updateDoc(
            doc(bancoDono(), caminhoCliente('c1')),
            { ordemNaRota: deleteField(), ...carimbo() },
          ))).toBe('negado')
      })

      const invalidos: Array<[string, unknown]> = [
        ['0', 0],
        ['1000', 1000],
        ['-1', -1],
        ['fracionário (1.5)', 1.5],
        ["em string ('1')", '1'],
        ['null', null],
      ]

      for (const [caso, valor] of invalidos) {
        it(`recusa ${campo} ${caso}, mesmo com ordemNaRota`, async () => {
          expect(await veredito(setDoc(
              doc(bancoDono(), caminhoCliente('c1')),
              clienteValido({ ordemNaRota: 1, [campo]: valor }),
            ))).toBe('negado')
        })
      }

      it(`aceita editar o nome de cliente com ordemNaRota gravado sem ${campo}`, async () => {
        await semearCliente('c1', { ordemNaRota: 1 })
        expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
            nome: 'Maria A. Santos',
            nomeBusca: 'maria a. santos',
            ...carimbo(),
          }))).toBe('permitido')
      })

      it(`aceita dois clientes com o mesmo ordemNaRota e o mesmo ${campo}`, async () => {
        const banco = bancoDono()
        expect(await veredito(setDoc(
            doc(banco, caminhoCliente('c1')),
            clienteValido({ numero: 7, ordemNaRota: 1, [campo]: 1 }),
          ))).toBe('permitido')
        expect(await veredito(setDoc(
            doc(banco, caminhoCliente('c2')),
            clienteValido({ numero: 8, ordemNaRota: 1, [campo]: 1 }),
          ))).toBe('permitido')
      })
    })
  }

  it('aceita ordemNaRota, subOrdemNaRota e desempateNaRota no mesmo cliente', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ ordemNaRota: 1, subOrdemNaRota: 2, desempateNaRota: 3 }),
      ))).toBe('permitido')
  })
})

describe('clients — encaixe no dia', () => {
  async function semearCliente(clientId: string, extra: Record<string, unknown> = {}) {
    await semear(clientId, {
      numero: 7,
      nome: 'Maria Aparecida Santos',
      nomeBusca: 'maria aparecida santos',
      cadastradoEm: '2026-01-01',
      criadoEm: new Date('2026-01-01'),
      atualizadoEm: new Date('2026-01-01'),
      atualizadoPor: 'importacao',
      ...extra,
    })
  }

  function carimbo() {
    return { atualizadoEm: serverTimestamp(), atualizadoPor: 'celular-do-dono' }
  }

  const validos: Array<[string, Record<string, unknown>]> = [
    ['só com data', { data: '2026-12-01' }],
    ['com data e depoisDe', { data: '2026-12-01', depoisDe: 'c2' }],
    ['com depoisDe de 1 caractere', { data: '2026-12-01', depoisDe: 'c' }],
    ['com depoisDe de 64 caracteres', { data: '2026-12-01', depoisDe: 'a'.repeat(64) }],
  ]

  for (const [caso, valor] of validos) {
    it(`aceita criar com encaixeNoDia ${caso}`, async () => {
      expect(await veredito(setDoc(
          doc(bancoDono(), caminhoCliente('c1')),
          clienteValido({ encaixeNoDia: valor }),
        ))).toBe('permitido')
    })

    it(`aceita gravar encaixeNoDia ${caso} em cliente sem o campo`, async () => {
      await semearCliente('c1')
      const referencia = doc(bancoDono(), caminhoCliente('c1'))
      expect(await veredito(updateDoc(referencia, { encaixeNoDia: valor, ...carimbo() })))
        .toBe('permitido')
      expect((await getDoc(referencia)).data()!.encaixeNoDia).toEqual(valor)
    })
  }

  it('aceita remover encaixeNoDia com deleteField', async () => {
    await semearCliente('c1', { encaixeNoDia: { data: '2026-11-30', depoisDe: 'c2' } })
    const referencia = doc(bancoDono(), caminhoCliente('c1'))
    expect(await veredito(updateDoc(referencia, { encaixeNoDia: deleteField(), ...carimbo() })))
      .toBe('permitido')
    expect((await getDoc(referencia)).data()!).not.toHaveProperty('encaixeNoDia')
  })

  const invalidos: Array<[string, unknown]> = [
    ['com chave a mais', { data: '2026-12-01', depoisDe: 'c2', valor: 1 }],
    ['sem data, só com depoisDe', { depoisDe: 'c2' }],
    ['vazio', {}],
    ["com data '2026-13-01'", { data: '2026-13-01' }],
    ['com data em número', { data: 20261201 }],
    ["com depoisDe ''", { data: '2026-12-01', depoisDe: '' }],
    ['com depoisDe de 65 caracteres', { data: '2026-12-01', depoisDe: 'a'.repeat(65) }],
    ['com depoisDe em número', { data: '2026-12-01', depoisDe: 7 }],
    ['que não é mapa (string)', '2026-12-01'],
    ['que não é mapa (lista)', ['2026-12-01', 'c2']],
    ['null', null],
  ]

  for (const [caso, valor] of invalidos) {
    it(`recusa encaixeNoDia ${caso}`, async () => {
      expect(await veredito(setDoc(
          doc(bancoDono(), caminhoCliente('c1')),
          clienteValido({ encaixeNoDia: valor }),
        ))).toBe('negado')
    })
  }

  it('aceita editar o nome de cliente gravado sem encaixeNoDia', async () => {
    await semearCliente('c1')
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
        nome: 'Maria A. Santos',
        nomeBusca: 'maria a. santos',
        ...carimbo(),
      }))).toBe('permitido')
  })
})

describe('clients — ausência anterior', () => {
  function carimbo() {
    return { atualizadoEm: serverTimestamp(), atualizadoPor: 'celular-do-dono' }
  }

  async function semearCliente(clientId: string, extra: Record<string, unknown> = {}) {
    await semear(clientId, {
      numero: 7,
      nome: 'Maria Aparecida Santos',
      nomeBusca: 'maria aparecida santos',
      cadastradoEm: '2026-01-01',
      criadoEm: new Date('2026-01-01'),
      atualizadoEm: new Date('2026-01-01'),
      atualizadoPor: 'importacao',
      ...extra,
    })
  }

  it('aceita criar com ausenteAnterior', async () => {
    expect(await veredito(setDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        clienteValido({ ausenteAnterior: '2026-12-07' }),
      ))).toBe('permitido')
  })

  it('aceita gravar ausenteAnterior em cliente que não o tinha', async () => {
    await semearCliente('c1')
    const referencia = doc(bancoDono(), caminhoCliente('c1'))
    expect(await veredito(updateDoc(referencia, { ausenteAnterior: '2026-12-07', ...carimbo() }))).toBe('permitido')
    expect((await getDoc(referencia)).data()!.ausenteAnterior).toBe('2026-12-07')
  })

  it('aceita remover ausenteAnterior com deleteField', async () => {
    await semearCliente('c1', { ausenteAnterior: '2026-12-07' })
    const referencia = doc(bancoDono(), caminhoCliente('c1'))
    expect(await veredito(updateDoc(referencia, { ausenteAnterior: deleteField(), ...carimbo() }))).toBe('permitido')
    expect((await getDoc(referencia)).data()).not.toHaveProperty('ausenteAnterior')
  })

  // É o que grava, ao desmarcar, um aparelho ainda com o app que não conhece ausenteAnterior.
  it('aceita apagar ultimaMarca e ultimaMarcaEm mantendo ausenteAnterior', async () => {
    await semearCliente('c1', {
      ultimaMarca: 'ausente',
      ultimaMarcaEm: '2026-12-08',
      ausenteAnterior: '2026-12-07',
    })
    const referencia = doc(bancoDono(), caminhoCliente('c1'))
    expect(await veredito(updateDoc(referencia, {
        ultimaMarca: deleteField(),
        ultimaMarcaEm: deleteField(),
        ...carimbo(),
      }))).toBe('permitido')
    const gravado = (await getDoc(referencia)).data()
    expect(gravado).not.toHaveProperty('ultimaMarca')
    expect(gravado).toHaveProperty('ausenteAnterior', '2026-12-07')
  })

  const invalidos: Array<[string, unknown]> = [
    ["'2026-13-01'", '2026-13-01'],
    ['em número', 20261207],
    ['nulo', null],
  ]

  for (const [caso, valor] of invalidos) {
    it(`recusa criar com ausenteAnterior ${caso}`, async () => {
      expect(await veredito(setDoc(
          doc(bancoDono(), caminhoCliente('c1')),
          clienteValido({ ausenteAnterior: valor }),
        ))).toBe('negado')
    })

    it(`recusa atualizar com ausenteAnterior ${caso}`, async () => {
      await semearCliente('c1')
      expect(await veredito(updateDoc(
          doc(bancoDono(), caminhoCliente('c1')),
          { ausenteAnterior: valor, ...carimbo() },
        ))).toBe('negado')
    })
  }

  it('aceita editar o nome de cliente gravado sem ausenteAnterior', async () => {
    await semearCliente('c1')
    expect(await veredito(updateDoc(doc(bancoDono(), caminhoCliente('c1')), {
        nome: 'Maria A. Santos',
        nomeBusca: 'maria a. santos',
        ...carimbo(),
      }))).toBe('permitido')
  })
})

describe('clients — a edição valida só os campos que mudaram', () => {
  // Cliente com os opcionais acumulados, como o da DAIANA (incidente de 05 a 09/12/2026): a regra
  // que reavaliava o documento inteiro a cada edição passava do limite de 1.000 expressões por
  // requisição ao marcar visitado. Ver docs/armadilhas.md, "Limite de 1.000 expressões".
  const clientePesado = {
    numero: 412,
    nome: 'Daiana Pereira Lopes',
    nomeBusca: 'daiana pereira lopes',
    telefone: '(11) 98421-0075',
    telefoneDigits: '11984210075',
    cpf: '123.456.789-09',
    cpfDigits: '12345678909',
    rua: 'Rua das Flores, 120',
    bairro: 'Centro',
    cidade: 'São Paulo',
    referencia: 'Perto da padaria',
    observacao: 'Prefere ser cobrada de manhã.',
    arquivado: false,
    cadastradoEm: '2026-10-02',
    diasDeVisita: [5, 18, 27],
    rotaDesde: '2026-10-02',
    ordemPorDia: { '5': 1000, '18': 2500.5, '27': 3000 },
    ordemDoDia: { data: '2026-12-05', valor: 1500 },
    encaixeNoDia: { data: '2026-12-05', depoisDe: 'c2' },
    ordemNaRota: 3,
    subOrdemNaRota: 2,
    desempateNaRota: 1,
    ultimaMarca: 'ausente',
    ultimaMarcaEm: '2026-12-05',
    ultimoVisitado: '2026-11-18',
    criadoEm: new Date('2026-10-02'),
    atualizadoEm: new Date('2026-12-05'),
    atualizadoPor: 'celular-do-dono',
  }

  function carimbo(atualizadoPor = 'celular-do-dono') {
    return { atualizadoEm: serverTimestamp(), atualizadoPor }
  }

  function pesadoSem(...campos: string[]): Record<string, unknown> {
    return Object.fromEntries(Object.entries(clientePesado).filter(([chave]) => !campos.includes(chave)))
  }

  async function semearMembroAtivo(uid: string) {
    await ambiente.withSecurityRulesDisabled(async (contexto) => {
      await setDoc(doc(contexto.firestore() as unknown as Firestore, caminhoMembro(uid)), {
        ...membroValido(),
        criadoEm: new Date('2026-11-01T12:00:00Z'),
        atualizadoEm: new Date('2026-11-01T12:00:00Z'),
      })
    })
  }

  const marcarVisitado = {
    ultimaMarca: 'visitado',
    ultimaMarcaEm: '2026-12-09',
    ultimoVisitado: '2026-12-09',
    visitadoAnterior: '2026-11-18',
  }

  it('aceita o dono marcando visitado, com visitadoAnterior, no cliente pesado', async () => {
    await semear('c1', clientePesado)
    const referencia = doc(bancoDono(), caminhoCliente('c1'))
    expect(await veredito(updateDoc(referencia, { ...marcarVisitado, ...carimbo() }))).toBe('permitido')
    expect((await getDoc(referencia)).data()).toMatchObject(marcarVisitado)
  })

  it('aceita o membro ativo marcando visitado, com visitadoAnterior, no cliente pesado', async () => {
    await semearMembroAtivo('funcionario-1')
    await semear('c1', clientePesado)
    const banco = ambiente.authenticatedContext('funcionario-1', {}).firestore() as unknown as Firestore
    expect(await veredito(updateDoc(
        doc(banco, caminhoCliente('c1')),
        { ...marcarVisitado, ...carimbo('celular-do-funcionario') },
      ))).toBe('permitido')
  })

  const marcarVisitadoAposAusencia = { ...marcarVisitado, ausenteAnterior: '2026-12-05' }

  it('aceita o dono marcando visitado, com visitadoAnterior e ausenteAnterior, no cliente pesado', async () => {
    await semear('c1', clientePesado)
    const referencia = doc(bancoDono(), caminhoCliente('c1'))
    expect(await veredito(updateDoc(referencia, { ...marcarVisitadoAposAusencia, ...carimbo() }))).toBe('permitido')
    expect((await getDoc(referencia)).data()).toMatchObject(marcarVisitadoAposAusencia)
  })

  it('aceita o membro ativo marcando visitado, com visitadoAnterior e ausenteAnterior, no cliente pesado', async () => {
    await semearMembroAtivo('funcionario-1')
    await semear('c1', clientePesado)
    const banco = ambiente.authenticatedContext('funcionario-1', {}).firestore() as unknown as Firestore
    expect(await veredito(updateDoc(
        doc(banco, caminhoCliente('c1')),
        { ...marcarVisitadoAposAusencia, ...carimbo('celular-do-funcionario') },
      ))).toBe('permitido')
  })

  it('aceita o dono marcando ausente no cliente pesado', async () => {
    await semear('c1', clientePesado)
    expect(await veredito(updateDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        { ultimaMarca: 'ausente', ultimaMarcaEm: '2026-12-09', ...carimbo() },
      ))).toBe('permitido')
  })

  for (const campo of ['subOrdemNaRota', 'desempateNaRota']) {
    it(`recusa tirar só o ordemNaRota de quem tem ${campo}`, async () => {
      await semear('c1', { ...pesadoSem('subOrdemNaRota', 'desempateNaRota'), [campo]: 2 })
      expect(await veredito(updateDoc(
          doc(bancoDono(), caminhoCliente('c1')),
          { ordemNaRota: deleteField(), ...carimbo() },
        ))).toBe('negado')
    })
  }

  it('recusa tirar só o ultimoVisitado de quem tem visitadoAnterior', async () => {
    await semear('c1', { ...clientePesado, visitadoAnterior: '2026-11-05' })
    expect(await veredito(updateDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        { ultimoVisitado: deleteField(), ...carimbo() },
      ))).toBe('negado')
  })

  it('recusa gravar só ultimaMarca em quem não tem ultimaMarcaEm', async () => {
    await semear('c1', pesadoSem('ultimaMarca', 'ultimaMarcaEm'))
    expect(await veredito(updateDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        { ultimaMarca: 'visitado', ...carimbo() },
      ))).toBe('negado')
  })

  it('aceita mudar só ultimaMarcaEm em quem já tem ultimaMarca', async () => {
    await semear('c1', clientePesado)
    expect(await veredito(updateDoc(
        doc(bancoDono(), caminhoCliente('c1')),
        { ultimaMarcaEm: '2026-12-09', ...carimbo() },
      ))).toBe('permitido')
  })
})
