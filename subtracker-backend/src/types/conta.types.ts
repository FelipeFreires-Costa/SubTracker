export type Periodicidade = 'mensal' | 'bimestral' | 'anual' | 'indefinida';
/** manual: digitada; pluggy: veio de um banco conectado; local: gerada pelo gerador local (não é Pluggy). */
export type OrigemConta = 'manual' | 'pluggy' | 'local';
export type SituacaoConta = 'ativa' | 'pendente' | 'encerrada';

export interface Conta {
  id: number;
  nome: string;
  preco: number;
  data: string;
  pago: boolean;
  categoria: string;
  recorrente: boolean;
  periodicidade: Periodicidade | null;
  proximaCobranca: string | null;
  origem: OrigemConta;
  parcelaAtual: number | null;
  parcelaTotal: number | null;
  ocorrencias: number | null;
  primeiraCobranca: string | null;
  totalGasto: number | null;
  situacao: SituacaoConta | null;
}

export interface CriarContaInput {
  nome: string;
  preco: number;
  data: string;
  pago?: boolean;
  categoria?: string;
  recorrente?: boolean;
  periodicidade?: Periodicidade | null;
  proximaCobranca?: string | null;
  origem?: OrigemConta;
  parcelaAtual?: number | null;
  parcelaTotal?: number | null;
  ocorrencias?: number | null;
  primeiraCobranca?: string | null;
  totalGasto?: number | null;
  situacao?: SituacaoConta | null;
}

export interface AtualizarContaInput {
  nome: string;
  preco: number;
  data: string;
  categoria?: string;
  periodicidade?: Periodicidade | null;
  proximaCobranca?: string | null;
}

export interface AtualizarStatusInput {
  pago: boolean;
}
