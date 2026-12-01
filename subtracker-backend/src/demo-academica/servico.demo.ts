import { randomInt } from 'crypto';
import { MESES_NO_PERIODO, type Cenario, type CasoTeste } from '../avaliacao/dataset.teste';
import { gerarConjuntoDemo } from './gerador-demo';
import { avaliarPerfisDemo } from './avaliar-demo';
import {
  chaveDescricao,
  classificarPeriodicidadePorDatas,
  ehParcelaCartao,
  ehRuidoBancario,
  ehTransferenciaPessoa,
  identificarRecorrencias,
  toleranciaDeValor,
  valoresProximos,
  type Classificacao,
  type Periodicidade,
  type RecorrenciaDetectada,
} from '../utils/heuristica.recorrencia';

/**
 * Demonstração Acadêmica: a cada execução gera um conjunto NOVO e aleatório, usando o mesmo
 * gerador sintético do teste do TCC (dataset.teste.ts), e mede a heurística real nele.
 *
 * - Em memória: nada é gravado no banco nem enviado à Pluggy.
 * - As regras da heurística não são tocadas.
 * - A semente é sempre >= SEMENTE_MINIMA para nunca coincidir com as sementes do
 *   desenvolvimento (2026), do held-out oficial (2027) ou da análise de estabilidade.
 */
export const SEMENTE_MINIMA = 100_000;
export const SEMENTE_MAXIMA = 2_147_483_647;
export const PERFIS_PERMITIDOS = [1, 3, 5, 10] as const;
export const PERFIS_PADRAO = 3;

export const ROTULO_CENARIO: Record<Cenario, string> = {
  R1_assinatura_fixa: 'Assinatura de valor fixo',
  R2_assinatura_reajuste: 'Assinatura com reajuste',
  R3_assinatura_mes_falho: 'Assinatura com mês sem cobrança',
  R4_consumo_valor_variavel: 'Consumo de valor variável (luz, água, gás)',
  R5_anual: 'Cobrança anual',
  R6_bimestral: 'Cobrança bimestral',
  R7_pix_de_conta: 'PIX para conta fixa (aluguel, condomínio, escola)',
  R8_assinatura_recente: 'Assinatura recente (2 cobranças)',
  R9_assinatura_cancelada: 'Assinatura já cancelada',
  E1_frequente_valor_irregular: 'Compras frequentes de valor irregular',
  E2_compra_unica: 'Compra única',
  E3_pix_para_pessoa: 'PIX para pessoa',
  E4_parcelamento: 'Parcelamento',
  E5_pagamento_fatura: 'Pagamento de fatura',
  E6_mesmo_valor_datas_irregulares: 'Mesmo valor em datas irregulares',
  E7_ted_irregular: 'TED irregular',
};

export class EntradaDemoInvalida extends Error {}

export interface EntradaDemo {
  semente: number;
  perfis: number;
}

export function gerarSementeAleatoria(): number {
  return randomInt(SEMENTE_MINIMA, SEMENTE_MAXIMA);
}

export function lerPerfis(valor: unknown): number {
  if (valor === undefined || valor === null || valor === '') return PERFIS_PADRAO;
  const n = Number(valor);
  if (!Number.isInteger(n) || !(PERFIS_PERMITIDOS as readonly number[]).includes(n)) {
    throw new EntradaDemoInvalida(
      `Quantidade de perfis inválida. Use um destes valores: ${PERFIS_PERMITIDOS.join(', ')}.`,
    );
  }
  return n;
}

export function lerSemente(valor: unknown): number {
  if (valor === undefined || valor === null || valor === '') return gerarSementeAleatoria();
  const n = Number(valor);
  if (!Number.isInteger(n) || n < SEMENTE_MINIMA || n > SEMENTE_MAXIMA) {
    throw new EntradaDemoInvalida(
      `Semente inválida. Use um inteiro entre ${SEMENTE_MINIMA} e ${SEMENTE_MAXIMA}.`,
    );
  }
  return n;
}

function parseData(valor: string): Date {
  return new Date(`${valor.split('T')[0]}T00:00:00`);
}

function intervalosEmDias(datas: Date[]): number[] {
  const ordenadas = [...datas].sort((a, b) => a.getTime() - b.getTime());
  const gaps: number[] = [];
  for (let i = 1; i < ordenadas.length; i += 1) {
    const atual = ordenadas[i];
    const anterior = ordenadas[i - 1];
    if (!atual || !anterior) continue;
    gaps.push(Math.round((atual.getTime() - anterior.getTime()) / (1000 * 60 * 60 * 24)));
  }
  return gaps;
}

function rotuloClassificacao(valor: Classificacao): string {
  return valor === 'recorrente' ? 'Recorrente' : 'Não recorrente';
}

function rotuloPeriodicidade(valor?: Periodicidade | null): string | null {
  if (!valor || valor === 'indefinida') return null;
  if (valor === 'mensal') return 'Mensal';
  if (valor === 'bimestral') return 'Bimestral';
  if (valor === 'anual') return 'Anual';
  return valor;
}

function criteriosAplicados(caso: CasoTeste, detectada?: RecorrenciaDetectada) {
  const amostra = caso.transacoes[0];
  const chave = detectada?.chave ?? chaveDescricao(amostra?.description ?? caso.nome);
  const filtradoRuido = ehRuidoBancario(chave);
  const filtradoPix = caso.transacoes.some((t) =>
    ehTransferenciaPessoa(t.description, t.category),
  );
  const filtradoParcela = caso.transacoes.some((t) => ehParcelaCartao(t.description, t));
  const datas = caso.transacoes.map((t) => parseData(t.date));
  const gaps = intervalosEmDias(datas);
  const valores = caso.transacoes.map((t) => t.amount);
  const categoria = caso.transacoes.find((t) => t.category)?.category ?? '';
  const tolerancia = toleranciaDeValor(categoria);
  const valoresOk = valoresProximos(valores, tolerancia);
  const periodicidade = classificarPeriodicidadePorDatas(datas);
  const assinatura = caso.transacoes.some(
    (t) => t.category?.toLowerCase() === 'subscriptions',
  );

  return {
    chave,
    filtradoRuido,
    filtradoPix,
    filtradoParcela,
    ocorrencias: caso.transacoes.length,
    intervalosDias: gaps,
    valores: valores.map((v) => Math.abs(v)),
    toleranciaValor: tolerancia,
    valoresEstaveis: valoresOk,
    periodicidadeDetectada: periodicidade,
    periodicidadeRotulo: rotuloPeriodicidade(periodicidade),
    categoriaAssinatura: assinatura,
    periodicidadeObtida: detectada?.periodicidade ?? periodicidade,
  };
}

function explicarCaso(
  esperado: Classificacao,
  obtido: Classificacao,
  criterios: ReturnType<typeof criteriosAplicados>,
): string {
  const divergencia =
    esperado === obtido
      ? ''
      : `Divergência: o gabarito sintético marca este caso como ${rotuloClassificacao(esperado).toLowerCase()}, ` +
        `mas o algoritmo o classificou como ${rotuloClassificacao(obtido).toLowerCase()}. `;

  if (criterios.filtradoRuido) {
    return (
      divergencia +
      'Não foi considerada recorrente porque a descrição corresponde a pagamento de fatura/boleto, filtrado antes da análise de padrão.'
    );
  }

  if (criterios.filtradoPix) {
    return (
      divergencia +
      'Não foi considerada recorrente porque as transações foram identificadas como transferência a pessoa (PIX/TED), sem indicador de compromisso periódico.'
    );
  }

  if (criterios.filtradoParcela) {
    return (
      divergencia +
      'Não foi considerada recorrente porque as ocorrências seguem padrão de parcelamento (metadado ou texto no formato N/M), excluído pelos filtros do algoritmo.'
    );
  }

  if (obtido === 'recorrente') {
    const ciclo = criterios.periodicidadeRotulo ?? 'reconhecida';
    const atalho =
      criterios.ocorrencias === 2 && criterios.categoriaAssinatura
        ? ' Com duas ocorrências, a categoria Subscriptions permitiu a identificação.'
        : criterios.ocorrencias === 2 && criterios.periodicidadeDetectada === 'anual'
          ? ' Com duas ocorrências e ciclo anual, o critério mínimo foi atendido.'
          : '';
    return (
      divergencia +
      `Esta despesa foi identificada como recorrente porque apresenta ${criterios.ocorrencias} ocorrências ` +
      `com intervalos compatíveis com periodicidade ${ciclo.toLowerCase()}, valores dentro da tolerância ` +
      `aplicada (${(criterios.toleranciaValor * 100).toFixed(0)}%) e sem filtros de exclusão.` +
      atalho
    );
  }

  if (criterios.ocorrencias < 2) {
    return (
      divergencia +
      'Não foram encontrados elementos suficientes para caracterizar um padrão de recorrência: há menos de duas ocorrências comparáveis.'
    );
  }

  if (!criterios.valoresEstaveis) {
    return (
      divergencia +
      'Não foi identificada como recorrente porque a variação dos valores ultrapassa a tolerância ' +
      `aplicada à categoria (${(criterios.toleranciaValor * 100).toFixed(0)}%), mesmo com ocorrências repetidas.`
    );
  }

  if (criterios.periodicidadeDetectada === 'indefinida') {
    return (
      divergencia +
      'Não foi identificada como recorrente porque os intervalos entre datas não se enquadram nas faixas mensal (25–36 dias), bimestral (55–75) ou anual (340–390).'
    );
  }

  if (
    criterios.ocorrencias === 2 &&
    !criterios.categoriaAssinatura &&
    criterios.periodicidadeDetectada !== 'anual'
  ) {
    return (
      divergencia +
      'Não foi identificada como recorrente: com apenas duas ocorrências, o algoritmo exige ciclo anual ou categoria Subscriptions.'
    );
  }

  return (
    divergencia +
    'Não foram encontrados elementos suficientes para caracterizar um padrão de recorrência segundo os critérios do algoritmo.'
  );
}

function transacoesParaTela(caso: CasoTeste) {
  return caso.transacoes.map((t) => ({
    descricao: t.description,
    valor: t.amount,
    data: t.date,
    categoria: t.category,
    tipoConta: t.tipoConta ?? null,
  }));
}

function descreverCaso(caso: CasoTeste, indicePerfil: number, indiceCaso: number) {
  return {
    id: `${indicePerfil + 1}-${indiceCaso + 1}`,
    nome: caso.nome,
    perfil: caso.perfil,
    cenario: caso.cenario,
    cenarioRotulo: ROTULO_CENARIO[caso.cenario],
    esperado: caso.esperado,
    esperadoRotulo: rotuloClassificacao(caso.esperado),
    periodicidadeEsperada: caso.periodicidadeEsperada ?? null,
    periodicidadeEsperadaRotulo: rotuloPeriodicidade(caso.periodicidadeEsperada),
    ocorrencias: caso.transacoes.length,
    transacoes: transacoesParaTela(caso),
  };
}

const AVISO_DADOS =
  'Dados fictícios gerados agora, com semente aleatória, a partir do catálogo JSON de demonstração (mesma lógica de cenários do TCC). Não representam sincronização bancária real.';

/** Gera um conjunto NOVO e aleatório (nova semente a cada chamada). */
export function gerarDatasetAleatorio(perfis = PERFIS_PADRAO, semente = gerarSementeAleatoria()) {
  const conjunto = gerarConjuntoDemo(semente, perfis);
  const casos = conjunto.flatMap((perfil, p) =>
    perfil.casos.map((caso, c) => descreverCaso(caso, p, c)),
  );
  const totalTransacoes = casos.reduce((soma, caso) => soma + caso.ocorrencias, 0);
  const recorrentes = casos.filter((c) => c.esperado === 'recorrente').length;

  return {
    semente,
    perfis,
    mesesPorPerfil: MESES_NO_PERIODO,
    totalTransacoes,
    ruidoSalario: conjunto.reduce((soma, perfil) => soma + perfil.ruido.length, 0),
    totalCasos: casos.length,
    recorrentesEsperados: recorrentes,
    naoRecorrentesEsperados: casos.length - recorrentes,
    aviso: AVISO_DADOS,
    casos,
  };
}

/**
 * Executa a heurística real sobre o conjunto da semente informada (o mesmo que foi gerado antes)
 * e mede acurácia, precisão, revocação e F1 contra o gabarito do gerador.
 */
export function executarDemo(semente = gerarSementeAleatoria(), perfis = PERFIS_PADRAO) {
  const conjunto = gerarConjuntoDemo(semente, perfis);
  const relatorio = avaliarPerfisDemo(conjunto, semente);

  // Detalhe de cada caso (critérios aplicados). O veredito oficial vem do relatório de avaliação.
  const inicio = process.hrtime.bigint();
  const detalhes: Array<{ caso: CasoTeste; detectada?: RecorrenciaDetectada; p: number; c: number }> = [];
  let transacoesAnalisadas = 0;

  conjunto.forEach((perfil, p) => {
    const extrato = [...perfil.casos.flatMap((caso) => caso.transacoes), ...perfil.ruido];
    transacoesAnalisadas += extrato.length;
    const detectadas = identificarRecorrencias(extrato);

    perfil.casos.forEach((caso, c) => {
      const chaves = new Set(caso.transacoes.map((t) => chaveDescricao(t.description)));
      const grupos = detectadas.filter((grupo) => chaves.has(grupo.chave));
      const recorrentes = grupos
        .filter((grupo) => grupo.classificacao === 'recorrente')
        .sort((a, b) => b.ocorrencias - a.ocorrencias);
      detalhes.push({ caso, detectada: recorrentes[0] ?? grupos[0], p, c });
    });
  });
  const tempoMs = Number(process.hrtime.bigint() - inicio) / 1_000_000;

  const casos = detalhes.map(({ caso, detectada, p, c }, indice) => {
    const linha = relatorio.linhas[indice];
    if (!linha) throw new Error('Relatório de avaliação inconsistente com o conjunto gerado.');
    const criterios = criteriosAplicados(caso, detectada);
    const obtido = linha.obtido;

    return {
      ...descreverCaso(caso, p, c),
      chave: criterios.chave,
      obtido,
      obtidoRotulo: rotuloClassificacao(obtido),
      veredito: linha.veredito,
      linhaDeBaseObtido: linha.obtidoLinhaDeBase,
      linhaDeBaseVeredito: linha.vereditoLinhaDeBase,
      cicloCorreto: linha.cicloCorreto,
      periodicidadeObtida: linha.periodicidadeObtida ?? criterios.periodicidadeDetectada,
      periodicidadeObtidaRotulo: rotuloPeriodicidade(
        linha.periodicidadeObtida ?? criterios.periodicidadeDetectada,
      ),
      categoria: caso.transacoes[0]?.category ?? null,
      valores: criterios.valores,
      intervalosDias: criterios.intervalosDias,
      toleranciaValor: criterios.toleranciaValor,
      valoresEstaveis: criterios.valoresEstaveis,
      filtros: {
        ruidoBancario: criterios.filtradoRuido,
        transferenciaPessoa: criterios.filtradoPix,
        parcelamento: criterios.filtradoParcela,
      },
      explicacao: explicarCaso(caso.esperado, obtido, criterios),
    };
  });

  const h = relatorio.heuristica;
  const base = relatorio.linhaDeBase;
  const recorrentesIdentificados = casos.filter((c) => c.obtido === 'recorrente').length;

  return {
    aviso:
      'Execução em memória com identificarRecorrencias (algoritmo real, regras congeladas) sobre dados gerados agora. Nenhum dado foi gravado no banco nem sincronizado com a Pluggy.',
    semente,
    perfis,
    resumo: {
      transacoesAnalisadas,
      casosAnalisados: casos.length,
      recorrentesIdentificados,
      naoRecorrentesIdentificados: casos.length - recorrentesIdentificados,
      tempoMs: Number(tempoMs.toFixed(2)),
    },
    medicao: {
      casos: casos.length,
      recorrentesEsperados: casos.filter((c) => c.esperado === 'recorrente').length,
      naoRecorrentesEsperados: casos.filter((c) => c.esperado === 'eventual').length,
      heuristica: {
        verdadeirosPositivos: h.verdadeirosPositivos,
        verdadeirosNegativos: h.verdadeirosNegativos,
        falsosPositivos: h.falsosPositivos,
        falsosNegativos: h.falsosNegativos,
        acuracia: h.acuracia,
        precisao: h.precisao,
        recall: h.recall,
        f1: h.f1,
      },
      linhaDeBase: {
        nome: 'Repetição textual da descrição',
        verdadeirosPositivos: base.verdadeirosPositivos,
        verdadeirosNegativos: base.verdadeirosNegativos,
        falsosPositivos: base.falsosPositivos,
        falsosNegativos: base.falsosNegativos,
        acuracia: base.acuracia,
        precisao: base.precisao,
        recall: base.recall,
        f1: base.f1,
      },
      acertoDeCicloEntreRecorrentes: relatorio.acertoDeCicloEntreRecorrentes,
      porCenario: relatorio.porCenario.map((item) => ({
        cenario: item.cenario,
        cenarioRotulo: ROTULO_CENARIO[item.cenario],
        esperado: item.cenario.startsWith('R') ? 'recorrente' : 'eventual',
        casos: item.casos,
        acertos: item.heuristica.verdadeirosPositivos + item.heuristica.verdadeirosNegativos,
        acertosLinhaDeBase:
          item.linhaDeBase.verdadeirosPositivos + item.linhaDeBase.verdadeirosNegativos,
      })),
      observacao:
        'Acurácia medida contra o gabarito do gerador sintético (o rótulo vem do tipo de cenário, não da saída do algoritmo). Cada execução usa dados novos, então o resultado varia levemente. Não mede acurácia em extratos reais.',
    },
    casos,
  };
}

export type DatasetDemo = ReturnType<typeof gerarDatasetAleatorio>;
export type ResultadoDemo = ReturnType<typeof executarDemo>;
