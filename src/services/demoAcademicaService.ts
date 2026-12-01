import { apiRequest } from './apiClient';

export type Veredito = 'VP' | 'VN' | 'FP' | 'FN';

export interface TransacaoDemo {
  descricao: string;
  valor: number;
  data: string;
  categoria: string;
  tipoConta: string | null;
}

export interface CasoDemoResumo {
  id: string;
  nome: string;
  perfil: string;
  cenario: string;
  cenarioRotulo: string;
  esperado: 'recorrente' | 'eventual';
  esperadoRotulo: string;
  periodicidadeEsperada: string | null;
  periodicidadeEsperadaRotulo: string | null;
  ocorrencias: number;
  transacoes: TransacaoDemo[];
}

export interface DatasetDemo {
  semente: number;
  perfis: number;
  mesesPorPerfil: number;
  totalTransacoes: number;
  ruidoSalario: number;
  totalCasos: number;
  recorrentesEsperados: number;
  naoRecorrentesEsperados: number;
  aviso: string;
  casos: CasoDemoResumo[];
}

export interface CasoDemoResultado extends CasoDemoResumo {
  chave: string;
  obtido: 'recorrente' | 'eventual';
  obtidoRotulo: string;
  veredito: Veredito;
  linhaDeBaseObtido: 'recorrente' | 'eventual';
  linhaDeBaseVeredito: Veredito;
  cicloCorreto: boolean | null;
  periodicidadeObtida: string | null;
  periodicidadeObtidaRotulo: string | null;
  categoria: string | null;
  valores: number[];
  intervalosDias: number[];
  toleranciaValor: number;
  valoresEstaveis: boolean;
  filtros: {
    ruidoBancario: boolean;
    transferenciaPessoa: boolean;
    parcelamento: boolean;
  };
  explicacao: string;
}

export interface ResumoMedicao {
  verdadeirosPositivos: number;
  verdadeirosNegativos: number;
  falsosPositivos: number;
  falsosNegativos: number;
  acuracia: number;
  precisao: number;
  recall: number;
  f1: number;
}

export interface ResultadoDemo {
  aviso: string;
  semente: number;
  perfis: number;
  resumo: {
    transacoesAnalisadas: number;
    casosAnalisados: number;
    recorrentesIdentificados: number;
    naoRecorrentesIdentificados: number;
    tempoMs: number;
  };
  medicao: {
    casos: number;
    recorrentesEsperados: number;
    naoRecorrentesEsperados: number;
    heuristica: ResumoMedicao;
    linhaDeBase: ResumoMedicao & { nome: string };
    acertoDeCicloEntreRecorrentes: number | null;
    porCenario: Array<{
      cenario: string;
      cenarioRotulo: string;
      esperado: 'recorrente' | 'eventual';
      casos: number;
      acertos: number;
      acertosLinhaDeBase: number;
    }>;
    observacao: string;
  };
  casos: CasoDemoResultado[];
}

/** Caso do conjunto de teste oficial (held-out), com gabarito e classificação do sistema. */
export interface CasoAvaliacao {
  id: string;
  perfil: string;
  nome: string;
  cenario: string;
  cenarioRotulo: string;
  ocorrencias: number;
  esperado: 'recorrente' | 'eventual';
  obtido: 'recorrente' | 'eventual';
  veredito: Veredito;
  periodicidadeEsperada: string | null;
  periodicidadeObtida: string | null;
}

export interface MetricasDemo {
  avisoGeral: string;
  divergenciasPromptIgnoradas: string[];
  experimental: {
    identificacao: string;
    papel: string;
    semente: number;
    perfis: number;
    mesesPorPerfil: number;
    totalCasos: number;
    totalTransacoes: number;
    recorrentes: number;
    naoRecorrentes: number;
    heuristica: {
      verdadeirosPositivos: number;
      verdadeirosNegativos: number;
      falsosPositivos: number;
      falsosNegativos: number;
      acuracia: number;
      precisao: number;
      recall: number;
      f1: number;
      acertoDeCicloEntreRecorrentes: number;
    };
    linhaDeBase: {
      nome: string;
      acuracia: number;
      precisao: number;
      recall: number;
      f1: number;
      verdadeirosPositivos: number;
      verdadeirosNegativos: number;
      falsosPositivos: number;
      falsosNegativos: number;
    };
    matrizConfusao: {
      realRecorrentePreditoRecorrente: number;
      realRecorrentePreditoNao: number;
      realNaoPreditoRecorrente: number;
      realNaoPreditoNao: number;
    };
    observacao: string;
    casos: CasoAvaliacao[];
  };
  desenvolvimento: {
    identificacao: string;
    papel: string;
    totalCasos: number;
    totalTransacoes: number;
    ruidoForaAvaliacao: number;
    recorrentes: number;
    naoRecorrentes: number;
    acuracia: number;
    precisao: number;
    recall: number;
    f1: number;
    verdadeirosPositivos: number;
    verdadeirosNegativos: number;
    falsosPositivos: number;
    falsosNegativos: number;
    observacao: string;
  };
  estabilidade: {
    nSementes: number;
    nPorSemente: number;
    totalCasos: number;
    meanAcc: number | null;
    minAcc: number | null;
    maxAcc: number | null;
    meanF1: number | null;
    totalFP: number | null;
    totalFN: number | null;
  } | null;
  criterios: {
    toleranciaPadrao: number;
    toleranciaConsumo: number;
    folgaAbsolutaReais: number;
    intervaloMensalDias: [number, number];
    intervaloBimestralDias: [number, number];
    intervaloAnualDias: [number, number];
    ocorrenciasMinimas: number;
    ocorrenciasComAtalho: number;
    atalhoAnualOuSubscriptions: boolean;
    fonte: string;
  };
  avaliacaoReal: {
    disponivelNoRepositorio: boolean;
    observacao: string;
  };
}

export const PERFIS_DEMO = [1, 3, 5, 10] as const;

export const demoAcademicaService = {
  /** Gera um conjunto novo e aleatório (nova semente a cada chamada). */
  gerar: (perfis: number) =>
    apiRequest<DatasetDemo>('/demo-academica/gerar', {
      method: 'POST',
      body: JSON.stringify({ perfis }),
    }),
  /** Executa a heurística no conjunto da semente informada. */
  executar: (semente: number, perfis: number) =>
    apiRequest<ResultadoDemo>('/demo-academica/executar', {
      method: 'POST',
      body: JSON.stringify({ semente, perfis }),
    }),
  metricas: () => apiRequest<MetricasDemo>('/demo-academica/metricas'),
};
