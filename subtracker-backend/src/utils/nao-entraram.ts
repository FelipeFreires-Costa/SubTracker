import { formatarNomeServico } from './categoria.mapper';
import {
  chaveDescricao,
  ehDespesa,
  ehRuidoBancario,
  ehTransferenciaPessoa,
  hojeIso,
  identificarRecorrencias,
  toleranciaDeValor,
  type Periodicidade,
  type TransacaoAnalise,
} from './heuristica.recorrencia';

/**
 * Explica, para a interface, por que um grupo de lançamentos não entrou na lista de recorrentes.
 * Só lê o resultado da heurística congelada; não altera nenhuma regra dela.
 */
export type MotivoNaoEntrou =
  | 'parcelada'
  | 'encerrada'
  | 'sem_ciclo'
  | 'poucas_ocorrencias'
  | 'valor_variavel'
  | 'avulsa';

export interface ItemNaoEntrou {
  chave: string;
  nome: string;
  categoria: string;
  ocorrencias: number;
  ultimaCobranca: string;
  valor: number;
  periodicidade: Periodicidade;
  motivo: MotivoNaoEntrou;
  motivoTexto: string;
}

export interface RelatorioNaoEntraram {
  totalTransacoes: number;
  totalDespesas: number;
  /** Grupos que entraram na lista principal (recorrentes ainda ativas). */
  entraram: number;
  itens: ItemNaoEntrou[];
  ignorados: {
    transferenciasPessoa: number;
    ruidoBancario: number;
  };
}

function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}

function percentual(valor: number) {
  return `${Math.round(valor * 100)}%`;
}

export function resumirNaoEntraram(
  transacoes: TransacaoAnalise[],
  hoje = hojeIso(),
): RelatorioNaoEntraram {
  const despesas = transacoes.filter((item) => ehDespesa(item.amount, item.tipoConta));

  let transferenciasPessoa = 0;
  let ruidoBancario = 0;
  for (const item of despesas) {
    const chave = chaveDescricao(item.description);
    if (!chave) continue;
    if (ehRuidoBancario(chave)) ruidoBancario += 1;
    else if (ehTransferenciaPessoa(item.description, item.category)) transferenciasPessoa += 1;
  }

  const itens: ItemNaoEntrou[] = [];
  let entraram = 0;

  for (const grupo of identificarRecorrencias(transacoes, hoje)) {
    const recorrente = grupo.classificacao === 'recorrente';
    if (recorrente && grupo.situacao !== 'encerrada') {
      entraram += 1;
      continue;
    }

    let motivo: MotivoNaoEntrou;
    let motivoTexto: string;

    if (recorrente) {
      motivo = 'encerrada';
      motivoTexto = 'Era recorrente, mas parou de cobrar. Parece cancelada.';
    } else if (grupo.parcelaTotal && grupo.parcelaTotal > 1) {
      motivo = 'parcelada';
      motivoTexto = `Compra parcelada${
        grupo.parcelaAtual ? ` (${grupo.parcelaAtual}/${grupo.parcelaTotal})` : ''
      }, não é assinatura.`;
    } else if (grupo.ocorrencias < 2) {
      motivo = 'avulsa';
      motivoTexto = 'Apareceu uma vez só.';
    } else if (grupo.periodicidade === 'indefinida') {
      motivo = 'sem_ciclo';
      motivoTexto = 'As datas não seguem um ciclo regular (mensal, bimestral ou anual).';
    } else if (grupo.ocorrencias < 3) {
      motivo = 'poucas_ocorrencias';
      motivoTexto = `Só ${plural(grupo.ocorrencias, 'cobrança', 'cobranças')}; o mínimo é 3 (2 se for anual ou assinatura).`;
    } else {
      motivo = 'valor_variavel';
      motivoTexto = `O valor varia mais que o tolerado (${percentual(toleranciaDeValor(grupo.categoria))}).`;
    }

    itens.push({
      chave: grupo.chave,
      nome: formatarNomeServico(grupo.nome),
      categoria: grupo.categoria,
      ocorrencias: grupo.ocorrencias,
      ultimaCobranca: grupo.ultimaCobranca,
      valor: Number(grupo.preco.toFixed(2)),
      periodicidade: grupo.periodicidade,
      motivo,
      motivoTexto,
    });
  }

  itens.sort(
    (a, b) =>
      b.ocorrencias - a.ocorrencias ||
      b.ultimaCobranca.localeCompare(a.ultimaCobranca) ||
      a.nome.localeCompare(b.nome),
  );

  return {
    totalTransacoes: transacoes.length,
    totalDespesas: despesas.length,
    entraram,
    itens,
    ignorados: { transferenciasPessoa, ruidoBancario },
  };
}
