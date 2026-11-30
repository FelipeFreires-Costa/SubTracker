import type { Classificacao } from '../utils/heuristica.recorrencia';
import { chaveDescricao, identificarRecorrencias } from '../utils/heuristica.recorrencia';
import { classificarPorRepeticao, resumir, vereditoDe } from '../avaliacao/avaliar.heuristica';
import { MESES_NO_PERIODO, type Cenario, type PerfilTeste } from '../avaliacao/dataset.teste';
import type { LinhaTeste, RelatorioTeste } from '../avaliacao/avaliar.teste';

/**
 * Mesma regra de avaliação do TCC (avaliarConjuntoTeste), aplicada a perfis já gerados.
 * Existe para a demonstração aceitar o gerador com catálogo JSON sem alterar o código oficial.
 * Unidade de avaliação: o caso (grupo de transações de um mesmo credor dentro de um perfil).
 */
export function avaliarPerfisDemo(perfis: PerfilTeste[], semente: number): RelatorioTeste {
  const linhas: LinhaTeste[] = [];

  for (const perfil of perfis) {
    const extrato = [...perfil.casos.flatMap((caso) => caso.transacoes), ...perfil.ruido];
    const detectadas = identificarRecorrencias(extrato);

    for (const caso of perfil.casos) {
      const chaves = new Set(caso.transacoes.map((t) => chaveDescricao(t.description)));
      const grupos = detectadas.filter((grupo) => chaves.has(grupo.chave));
      const recorrentes = grupos
        .filter((grupo) => grupo.classificacao === 'recorrente')
        .sort((a, b) => b.ocorrencias - a.ocorrencias);
      const obtido: Classificacao = recorrentes.length > 0 ? 'recorrente' : 'eventual';
      const periodicidadeObtida = recorrentes[0]?.periodicidade;

      const obtidoLinhaDeBase: Classificacao = [...chaves].some(
        (chave) => classificarPorRepeticao(caso.transacoes, chave) === 'recorrente',
      )
        ? 'recorrente'
        : 'eventual';

      linhas.push({
        perfil: perfil.nome,
        nome: caso.nome,
        cenario: caso.cenario,
        transacoes: caso.transacoes.length,
        esperado: caso.esperado,
        obtido,
        veredito: vereditoDe(caso.esperado, obtido),
        obtidoLinhaDeBase,
        vereditoLinhaDeBase: vereditoDe(caso.esperado, obtidoLinhaDeBase),
        periodicidadeEsperada: caso.periodicidadeEsperada,
        periodicidadeObtida,
        cicloCorreto:
          caso.esperado === 'recorrente' && obtido === 'recorrente' && caso.periodicidadeEsperada
            ? periodicidadeObtida === caso.periodicidadeEsperada
            : null,
      });
    }
  }

  const cenarios = [...new Set(linhas.map((linha) => linha.cenario))].sort() as Cenario[];
  const porCenario = cenarios.map((cenario) => {
    const doCenario = linhas.filter((linha) => linha.cenario === cenario);
    return {
      cenario,
      casos: doCenario.length,
      heuristica: resumir(doCenario),
      linhaDeBase: resumir(doCenario.map((linha) => ({ veredito: linha.vereditoLinhaDeBase }))),
    };
  });

  const ciclos = linhas.filter((linha) => linha.cicloCorreto !== null);
  const ciclosOk = ciclos.filter((linha) => linha.cicloCorreto).length;

  return {
    geradoEm: new Date().toISOString(),
    semente,
    perfis: perfis.length,
    mesesPorPerfil: MESES_NO_PERIODO,
    totalCasos: linhas.length,
    totalTransacoes: perfis.reduce(
      (total, perfil) => total + perfil.casos.reduce((soma, caso) => soma + caso.transacoes.length, 0),
      0,
    ),
    heuristica: resumir(linhas),
    linhaDeBase: resumir(linhas.map((linha) => ({ veredito: linha.vereditoLinhaDeBase }))),
    acertoDeCicloEntreRecorrentes:
      ciclos.length === 0 ? null : Number(((ciclosOk / ciclos.length) * 100).toFixed(1)),
    porCenario,
    linhas,
    observacao:
      'Conjunto de demonstração gerado com catálogo JSON e semente aleatória. O rótulo vem do tipo de cenário, não da saída do algoritmo.',
  };
}
