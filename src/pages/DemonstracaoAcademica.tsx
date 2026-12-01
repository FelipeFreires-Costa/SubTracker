import { useMemo, useState } from 'react';
import {
  FaBullseye,
  FaCheckDouble,
  FaDice,
  FaFlask,
  FaPercentage,
  FaBalanceScale,
} from 'react-icons/fa';
import {
  PERFIS_DEMO,
  demoAcademicaService,
  type CasoDemoResultado,
  type CasoDemoResumo,
  type DatasetDemo,
  type MetricasDemo,
  type ResultadoDemo,
  type Veredito,
} from '../services/demoAcademicaService';
import { formatarDinheiro } from '../utils/contaHelpers';
import './DemonstracaoAcademica.css';

type Aba = 'visao' | 'algoritmo' | 'resultados' | 'sobre';
type Filtro = 'todas' | 'recorrentes' | 'nao' | 'divergencias';
type FiltroAvaliacao = 'todas' | 'recorrentes' | 'nao' | 'erros';

const CASOS_POR_PERFIL = 12;
const PERFIS_PADRAO = 3;

function formatarPct(valor: number) {
  return `${valor.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

function ehResultado(caso: CasoDemoResumo | CasoDemoResultado): caso is CasoDemoResultado {
  return 'veredito' in caso;
}

function ehDivergencia(veredito: Veredito) {
  return veredito === 'FP' || veredito === 'FN';
}

function rotuloVeredito(veredito: Veredito) {
  if (veredito === 'FP') return 'Falso positivo';
  if (veredito === 'FN') return 'Falso negativo';
  return 'Acertou';
}

export function DemonstracaoAcademica() {
  const [aba, setAba] = useState<Aba>('visao');
  const [perfis, setPerfis] = useState<number>(PERFIS_PADRAO);
  const [dataset, setDataset] = useState<DatasetDemo | null>(null);
  const [resultado, setResultado] = useState<ResultadoDemo | null>(null);
  const [metricas, setMetricas] = useState<MetricasDemo | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [buscaAvaliacao, setBuscaAvaliacao] = useState('');
  const [filtroAvaliacao, setFiltroAvaliacao] = useState<FiltroAvaliacao>('todas');
  const [busca, setBusca] = useState('');
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);

  /** Contas do conjunto de teste oficial (held-out), com busca e filtro próprios da aba de resultados. */
  const casosAvaliacaoTodos = useMemo(() => metricas?.experimental.casos ?? [], [metricas]);
  const totalErrosAvaliacao = casosAvaliacaoTodos.filter((c) => ehDivergencia(c.veredito)).length;
  const casosAvaliacao = useMemo(() => {
    const termo = buscaAvaliacao.trim().toLowerCase();
    return casosAvaliacaoTodos.filter((caso) => {
      if (filtroAvaliacao === 'recorrentes' && caso.esperado !== 'recorrente') return false;
      if (filtroAvaliacao === 'nao' && caso.esperado !== 'eventual') return false;
      if (filtroAvaliacao === 'erros' && !ehDivergencia(caso.veredito)) return false;
      if (!termo) return true;
      return `${caso.nome} ${caso.perfil} ${caso.cenarioRotulo}`.toLowerCase().includes(termo);
    });
  }, [casosAvaliacaoTodos, buscaAvaliacao, filtroAvaliacao]);

  /** Casos da tabela: com o resultado, quando já foi executado; senão, só os dados gerados. */
  const casosTabela: Array<CasoDemoResumo | CasoDemoResultado> = useMemo(() => {
    const fonte: Array<CasoDemoResumo | CasoDemoResultado> =
      resultado?.casos ?? dataset?.casos ?? [];
    const texto = busca.trim().toLowerCase();

    return fonte.filter((caso) => {
      const res = ehResultado(caso) ? caso : null;
      const classe = res ? res.obtido : caso.esperado;

      if (filtro === 'recorrentes' && classe !== 'recorrente') return false;
      if (filtro === 'nao' && classe !== 'eventual') return false;
      if (filtro === 'divergencias' && !(res && ehDivergencia(res.veredito))) return false;
      if (!texto) return true;
      return (
        caso.nome.toLowerCase().includes(texto) ||
        caso.cenarioRotulo.toLowerCase().includes(texto) ||
        caso.transacoes.some((t) => t.descricao.toLowerCase().includes(texto))
      );
    });
  }, [resultado, dataset, filtro, busca]);

  const selecionadoBase =
    (resultado?.casos ?? dataset?.casos ?? []).find((c) => c.id === selecionadoId) ?? null;
  const selecionado: CasoDemoResultado | null =
    selecionadoBase && ehResultado(selecionadoBase) ? selecionadoBase : null;

  const totalDivergencias = resultado
    ? resultado.casos.filter((c) => ehDivergencia(c.veredito)).length
    : 0;

  const semente = resultado?.semente ?? dataset?.semente ?? null;

  async function comCarregamento(tarefa: () => Promise<void>, mensagemErro: string) {
    setCarregando(true);
    setErro(null);
    try {
      await tarefa();
    } catch (e) {
      setErro(e instanceof Error ? e.message : mensagemErro);
    } finally {
      setCarregando(false);
    }
  }

  /** Pede ao servidor um conjunto NOVO e aleatório (nova semente a cada chamada). */
  async function gerarConjunto(): Promise<DatasetDemo> {
    const dados = await demoAcademicaService.gerar(perfis);
    setDataset(dados);
    setResultado(null);
    setSelecionadoId(dados.casos[0]?.id ?? null);
    setFiltro('todas');
    setBusca('');
    return dados;
  }

  /** Roda a heurística real no conjunto informado e mede a acurácia contra o gabarito. */
  async function medirConjunto(dados: DatasetDemo) {
    const saida = await demoAcademicaService.executar(dados.semente, dados.perfis);
    setResultado(saida);
    const primeiraDivergencia = saida.casos.find((c) => ehDivergencia(c.veredito));
    setSelecionadoId((primeiraDivergencia ?? saida.casos[0])?.id ?? null);
    setFiltro('todas');
  }

  function gerarDados() {
    void comCarregamento(async () => {
      await gerarConjunto();
      setAba('algoritmo');
    }, 'Falha ao gerar os dados de demonstração.');
  }

  function gerarEMedir() {
    void comCarregamento(async () => {
      const dados = await gerarConjunto();
      await medirConjunto(dados);
      setAba('algoritmo');
    }, 'Falha ao gerar e medir os dados de demonstração.');
  }

  function executarIdentificacao() {
    void comCarregamento(async () => {
      const dados = dataset ?? (await gerarConjunto());
      await medirConjunto(dados);
      setAba('algoritmo');
    }, 'Falha ao executar a identificação.');
  }

  function mudarTamanho(novo: number) {
    setPerfis(novo);
    setDataset(null);
    setResultado(null);
    setSelecionadoId(null);
    setErro(null);
  }

  async function carregarMetricas() {
    if (metricas) return;
    setCarregando(true);
    setErro(null);
    try {
      const dados = await demoAcademicaService.metricas();
      setMetricas(dados);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao carregar métricas oficiais.');
    } finally {
      setCarregando(false);
    }
  }

  function encerrarDemonstracao() {
    const ok = window.confirm(
      'Encerrar a demonstração? Somente o estado temporário desta página será limpo. Contas, Pluggy e banco permanecem intactos.',
    );
    if (!ok) return;
    setDataset(null);
    setResultado(null);
    setSelecionadoId(null);
    setBusca('');
    setFiltro('todas');
    setErro(null);
    setAba('visao');
  }

  const indicadores = resultado
    ? {
        transacoes: resultado.resumo.transacoesAnalisadas,
        recorrentes: resultado.resumo.recorrentesIdentificados,
        nao: resultado.resumo.naoRecorrentesIdentificados,
        casos: resultado.resumo.casosAnalisados,
      }
    : dataset
      ? {
          transacoes: dataset.totalTransacoes,
          recorrentes: dataset.recorrentesEsperados,
          nao: dataset.naoRecorrentesEsperados,
          casos: dataset.totalCasos,
        }
      : null;

  return (
    <div className="demo-pagina">
      <header className="demo-cabecalho">
        <h1>Demonstração Acadêmica</h1>
        <p>
          Ambiente de demonstração do processo de identificação de despesas recorrentes e dos
          resultados experimentais do SubTracker.
        </p>
        <div className="demo-selo">
          <FaFlask size={14} aria-hidden="true" />
          Ambiente acadêmico — dados de demonstração e resultados experimentais.
        </div>
      </header>

      <nav className="demo-abas" aria-label="Seções da demonstração">
        <button type="button" className={aba === 'visao' ? 'ativa' : ''} onClick={() => setAba('visao')}>
          Visão geral
        </button>
        <button
          type="button"
          className={aba === 'algoritmo' ? 'ativa' : ''}
          onClick={() => setAba('algoritmo')}
        >
          Demonstração do algoritmo
        </button>
        <button
          type="button"
          className={aba === 'resultados' ? 'ativa' : ''}
          onClick={() => {
            setAba('resultados');
            void carregarMetricas();
          }}
        >
          Resultados experimentais
        </button>
        <button
          type="button"
          className={aba === 'sobre' ? 'ativa' : ''}
          onClick={() => {
            setAba('sobre');
            void carregarMetricas();
          }}
        >
          Sobre a avaliação
        </button>
      </nav>

      {erro && <p className="demo-erro">{erro}</p>}

      {aba === 'visao' && (
        <section className="demo-card">
          <h2>Visão geral</h2>
          <p>
            Esta área é independente das telas Contas e Relatório. Serve para apresentar o
            classificador heurístico e as métricas documentadas no TCC 2, sem alterar dados reais.
          </p>

          {indicadores ? (
            <div className="demo-kpi-grid">
              <article className="demo-kpi">
                <span>Transações na demonstração</span>
                <strong>{indicadores.transacoes}</strong>
              </article>
              <article className="demo-kpi">
                <span>{resultado ? 'Identificadas como recorrentes' : 'Casos recorrentes (gabarito)'}</span>
                <strong>{indicadores.recorrentes}</strong>
              </article>
              <article className="demo-kpi">
                <span>{resultado ? 'Identificadas como não recorrentes' : 'Casos não recorrentes (gabarito)'}</span>
                <strong>{indicadores.nao}</strong>
              </article>
              <article className="demo-kpi">
                <span>Casos apresentados</span>
                <strong>{indicadores.casos}</strong>
              </article>
            </div>
          ) : (
            <div className="demo-aviso">
              Gere os dados na aba “Demonstração do algoritmo” para ver os indicadores do conjunto
              aleatório em memória.
            </div>
          )}

          <h3>Como funciona a identificação?</h3>
          <ol className="demo-passos">
            <li>O sistema recebe um conjunto de transações de saída.</li>
            <li>Normaliza a descrição e agrupa lançamentos pela mesma chave textual.</li>
            <li>Descarta ruído bancário, transferências a pessoa e parcelamentos.</li>
            <li>Analisa estabilidade de valor (tolerância por categoria) e intervalos entre datas.</li>
            <li>
              Classifica como recorrente quando há ciclo mensal, bimestral ou anual e o mínimo de
              ocorrências exigido (3; ou 2 se anual / categoria Subscriptions).
            </li>
          </ol>

          <div className="demo-aviso">
            Esta demonstração gera dados fictícios e aleatórios a cada execução, para fins acadêmicos, e
            não representa uma sincronização bancária real.
          </div>

          <div className="demo-acoes">
            <button type="button" className="primario" disabled={carregando} onClick={() => setAba('algoritmo')}>
              Ir para demonstração
            </button>
            <button
              type="button"
              disabled={carregando}
              onClick={() => {
                setAba('resultados');
                void carregarMetricas();
              }}
            >
              Ver resultados oficiais
            </button>
          </div>
        </section>
      )}

      {aba === 'algoritmo' && (
        <>
          <section className="demo-card">
            <h2>Demonstração da identificação de recorrências</h2>
            <p>
              A cada geração, o sistema cria um extrato novo e aleatório a partir de um catálogo
              JSON de estabelecimentos (assinaturas, consumo, PIX, parcelamentos), executa o
              algoritmo real de identificação e mede a acurácia contra o tipo de cenário gerado,
              sem tocar nas suas contas.
            </p>

            <div className="demo-controles">
              <label className="demo-tamanho">
                <span>Tamanho do conjunto</span>
                <select
                  value={perfis}
                  disabled={carregando}
                  onChange={(e) => mudarTamanho(Number(e.target.value))}
                >
                  {PERFIS_DEMO.map((n) => (
                    <option key={n} value={n}>
                      {n * CASOS_POR_PERFIL} casos ({n} {n === 1 ? 'perfil' : 'perfis'})
                    </option>
                  ))}
                </select>
              </label>
              {semente !== null && (
                <span
                  className="demo-semente"
                  title="Esta semente reproduz exatamente os mesmos dados no gerador."
                >
                  Semente {semente}
                </span>
              )}
            </div>

            <div className="demo-acoes">
              <button type="button" className="primario" disabled={carregando} onClick={gerarEMedir}>
                <FaDice size={14} aria-hidden="true" />
                {carregando ? 'Processando...' : 'Gerar dados aleatórios e medir'}
              </button>
              <button type="button" disabled={carregando} onClick={gerarDados}>
                Só gerar novos dados
              </button>
              <button
                type="button"
                disabled={carregando || resultado !== null}
                onClick={executarIdentificacao}
              >
                Executar identificação
              </button>
              <button
                type="button"
                className="perigo"
                disabled={!dataset && !resultado}
                onClick={encerrarDemonstracao}
              >
                Encerrar demonstração
              </button>
            </div>

            {!dataset && !resultado && (
              <div className="demo-aviso">
                Clique em “Gerar dados aleatórios e medir” para criar um conjunto novo e ver a
                acurácia do algoritmo nele. Cada clique usa dados diferentes.
              </div>
            )}

            {dataset && !resultado && (
              <>
                <p className="demo-texto" style={{ marginTop: 14 }}>
                  {dataset.totalCasos} casos gerados ({dataset.recorrentesEsperados} recorrentes /{' '}
                  {dataset.naoRecorrentesEsperados} não, segundo o gabarito) ·{' '}
                  {dataset.totalTransacoes} transações + {dataset.ruidoSalario} lançamentos de
                  salário como ruído. Clique em “Executar identificação” para classificar.
                </p>
                <div className="demo-aviso">{dataset.aviso}</div>
              </>
            )}

            {resultado && (
              <>
                <div className="demo-kpi-grid">
                  <article className="demo-kpi">
                    <span>Transações analisadas</span>
                    <strong>{resultado.resumo.transacoesAnalisadas}</strong>
                  </article>
                  <article className="demo-kpi">
                    <span>Recorrentes identificados</span>
                    <strong>{resultado.resumo.recorrentesIdentificados}</strong>
                  </article>
                  <article className="demo-kpi">
                    <span>Não recorrentes</span>
                    <strong>{resultado.resumo.naoRecorrentesIdentificados}</strong>
                  </article>
                  <article className="demo-kpi">
                    <span>Tempo de execução</span>
                    <strong>{resultado.resumo.tempoMs.toLocaleString('pt-BR')} ms</strong>
                    <em>medido nesta execução</em>
                  </article>
                </div>
                <div className="demo-aviso">{resultado.aviso}</div>
              </>
            )}
          </section>

          {resultado && (
            <section className="demo-card">
              <h2>Medição nesta execução</h2>
              <p className="demo-texto">
                {resultado.medicao.casos} casos ({resultado.medicao.recorrentesEsperados}{' '}
                recorrentes / {resultado.medicao.naoRecorrentesEsperados} não) ·{' '}
                {resultado.resumo.transacoesAnalisadas} transações · semente {resultado.semente}.
                Gere de novo para medir em outro conjunto.
              </p>

              <div className="demo-metricas-grid">
                <article className="demo-metrica">
                  <div className="demo-metrica-topo">
                    Acurácia
                    <FaBullseye size={14} aria-hidden="true" />
                  </div>
                  <strong>{formatarPct(resultado.medicao.heuristica.acuracia)}</strong>
                  <p>Classificações corretas entre todos os casos.</p>
                </article>
                <article className="demo-metrica">
                  <div className="demo-metrica-topo">
                    Precisão
                    <FaPercentage size={14} aria-hidden="true" />
                  </div>
                  <strong>{formatarPct(resultado.medicao.heuristica.precisao)}</strong>
                  <p>Dos casos marcados como recorrentes, quantos realmente eram.</p>
                </article>
                <article className="demo-metrica">
                  <div className="demo-metrica-topo">
                    Revocação
                    <FaCheckDouble size={14} aria-hidden="true" />
                  </div>
                  <strong>{formatarPct(resultado.medicao.heuristica.recall)}</strong>
                  <p>Dos casos recorrentes reais, quantos foram encontrados.</p>
                </article>
                <article className="demo-metrica">
                  <div className="demo-metrica-topo">
                    F1-score
                    <FaBalanceScale size={14} aria-hidden="true" />
                  </div>
                  <strong>{formatarPct(resultado.medicao.heuristica.f1)}</strong>
                  <p>Média harmônica entre precisão e revocação.</p>
                </article>
              </div>

              <h3>Matriz de confusão</h3>
              <div className="demo-matriz">
                <div />
                <div className="cabeca">Predito recorrente</div>
                <div className="cabeca">Predito não recorrente</div>
                <div className="rotulo">Real recorrente</div>
                <div className="celula">
                  <strong>{resultado.medicao.heuristica.verdadeirosPositivos}</strong>
                  <span>Verdadeiros positivos</span>
                </div>
                <div className="celula">
                  <strong>{resultado.medicao.heuristica.falsosNegativos}</strong>
                  <span>Falsos negativos</span>
                </div>
                <div className="rotulo">Real não recorrente</div>
                <div className="celula">
                  <strong>{resultado.medicao.heuristica.falsosPositivos}</strong>
                  <span>Falsos positivos</span>
                </div>
                <div className="celula">
                  <strong>{resultado.medicao.heuristica.verdadeirosNegativos}</strong>
                  <span>Verdadeiros negativos</span>
                </div>
              </div>

              <h3>Comparação com a linha de base</h3>
              <p className="demo-texto">
                A linha de base considera recorrente qualquer descrição que se repete 2 vezes ou
                mais, sem olhar valor, ciclo ou tipo de lançamento.
              </p>
              <div className="demo-comparacao">
                <div className="demo-barra-comp">
                  <span>Baseline</span>
                  <div className="trilha">
                    <div
                      className="preenchimento base"
                      style={{ width: `${resultado.medicao.linhaDeBase.acuracia}%` }}
                    />
                  </div>
                  <em>{formatarPct(resultado.medicao.linhaDeBase.acuracia)}</em>
                </div>
                <div className="demo-barra-comp">
                  <span>SubTracker</span>
                  <div className="trilha">
                    <div
                      className="preenchimento"
                      style={{ width: `${resultado.medicao.heuristica.acuracia}%` }}
                    />
                  </div>
                  <em>{formatarPct(resultado.medicao.heuristica.acuracia)}</em>
                </div>
              </div>
              <p className="demo-texto" style={{ marginTop: 12 }}>
                Diferença:{' '}
                {(
                  resultado.medicao.heuristica.acuracia - resultado.medicao.linhaDeBase.acuracia
                ).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}{' '}
                pontos percentuais.
                {resultado.medicao.acertoDeCicloEntreRecorrentes !== null &&
                  ` Ciclo (mensal, bimestral ou anual) correto em ${formatarPct(
                    resultado.medicao.acertoDeCicloEntreRecorrentes,
                  )} dos recorrentes.`}
              </p>

              <h3>Acertos por tipo de cenário</h3>
              <ul className="demo-lista-criterios">
                {resultado.medicao.porCenario.map((item) => (
                  <li key={item.cenario}>
                    <span>
                      {item.cenarioRotulo}
                      <small className="demo-esperado">
                        {' '}
                        · {item.esperado === 'recorrente' ? 'recorrente' : 'não recorrente'}
                      </small>
                    </span>
                    <strong className={item.acertos < item.casos ? 'demo-valor-erro' : ''}>
                      {item.acertos}/{item.casos}
                    </strong>
                  </li>
                ))}
              </ul>

              <div className="demo-aviso">{resultado.medicao.observacao}</div>
            </section>
          )}

          {casosTabela.length > 0 || dataset || resultado ? (
            <section className="demo-card">
              <h2>{resultado ? 'Casos analisados' : 'Casos gerados'}</h2>
              <p className="demo-texto">
                Selecione uma linha para ver as transações e, após a execução, a explicação da
                classificação.
              </p>

              <div className="demo-filtros">
                <input
                  type="search"
                  placeholder="Buscar por descrição ou cenário..."
                  aria-label="Buscar casos"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                />
                <button
                  type="button"
                  className={`demo-chip-filtro ${filtro === 'todas' ? 'ativa' : ''}`}
                  onClick={() => setFiltro('todas')}
                >
                  Todas
                </button>
                <button
                  type="button"
                  className={`demo-chip-filtro ${filtro === 'recorrentes' ? 'ativa' : ''}`}
                  onClick={() => setFiltro('recorrentes')}
                >
                  Recorrentes
                </button>
                <button
                  type="button"
                  className={`demo-chip-filtro ${filtro === 'nao' ? 'ativa' : ''}`}
                  onClick={() => setFiltro('nao')}
                >
                  Não recorrentes
                </button>
                {resultado && (
                  <button
                    type="button"
                    className={`demo-chip-filtro ${filtro === 'divergencias' ? 'ativa' : ''}`}
                    onClick={() => setFiltro('divergencias')}
                  >
                    Divergências ({totalDivergencias})
                  </button>
                )}
              </div>

              <div className="demo-tabela-wrap demo-tabela-rolagem">
                <table className="demo-tabela">
                  <thead>
                    <tr>
                      <th>Descrição</th>
                      <th>Cenário gerado</th>
                      <th>Ocorr.</th>
                      <th>Gabarito</th>
                      {resultado && <th>Classificação</th>}
                      {resultado && <th>Resultado</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {casosTabela.map((caso) => {
                      const res = ehResultado(caso) ? caso : null;
                      return (
                        <tr
                          key={caso.id}
                          className={selecionadoId === caso.id ? 'selecionada' : ''}
                          onClick={() => setSelecionadoId(caso.id)}
                        >
                          <td>{caso.nome}</td>
                          <td>{caso.cenarioRotulo}</td>
                          <td>{caso.ocorrencias}</td>
                          <td>
                            <span className={`demo-badge ${caso.esperado}`}>{caso.esperadoRotulo}</span>
                          </td>
                          {res && (
                            <td>
                              <span className={`demo-badge ${res.obtido}`}>{res.obtidoRotulo}</span>
                            </td>
                          )}
                          {res && (
                            <td>
                              <span
                                className={`demo-badge ${ehDivergencia(res.veredito) ? 'erro' : 'acerto'}`}
                              >
                                {rotuloVeredito(res.veredito)}
                              </span>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                    {casosTabela.length === 0 && (
                      <tr>
                        <td colSpan={resultado ? 6 : 4}>Nenhum caso neste filtro.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {selecionadoBase && (
                <div className="demo-painel">
                  <h3>{selecionadoBase.nome}</h3>
                  {selecionado && <p className="demo-texto">{selecionado.explicacao}</p>}
                  <dl>
                    <dt>Cenário gerado</dt>
                    <dd>{selecionadoBase.cenarioRotulo}</dd>
                    <dt>Gabarito</dt>
                    <dd>
                      {selecionadoBase.esperadoRotulo}
                      {selecionadoBase.periodicidadeEsperadaRotulo
                        ? ` (${selecionadoBase.periodicidadeEsperadaRotulo.toLowerCase()})`
                        : ''}
                    </dd>
                    {selecionado && (
                      <>
                        <dt>Classificação</dt>
                        <dd>
                          {selecionado.obtidoRotulo} · {rotuloVeredito(selecionado.veredito)}
                        </dd>
                        <dt>Linha de base</dt>
                        <dd>
                          {selecionado.linhaDeBaseObtido === 'recorrente'
                            ? 'Recorrente'
                            : 'Não recorrente'}{' '}
                          · {rotuloVeredito(selecionado.linhaDeBaseVeredito)}
                        </dd>
                        <dt>Periodicidade</dt>
                        <dd>{selecionado.periodicidadeObtidaRotulo ?? 'Não identificada'}</dd>
                      </>
                    )}
                    <dt>Ocorrências</dt>
                    <dd>{selecionadoBase.ocorrencias}</dd>
                    {selecionado && (
                      <>
                        <dt>Intervalos (dias)</dt>
                        <dd>
                          {selecionado.intervalosDias.length > 0
                            ? selecionado.intervalosDias.join(', ')
                            : '—'}
                        </dd>
                        <dt>Valores</dt>
                        <dd>{selecionado.valores.map((v) => formatarDinheiro(v)).join(' · ')}</dd>
                        <dt>Tolerância de valor</dt>
                        <dd>{(selecionado.toleranciaValor * 100).toFixed(0)}%</dd>
                        <dt>Valores estáveis</dt>
                        <dd>{selecionado.valoresEstaveis ? 'Sim' : 'Não'}</dd>
                        <dt>Filtros</dt>
                        <dd>
                          {[
                            selecionado.filtros.ruidoBancario ? 'ruído bancário' : null,
                            selecionado.filtros.transferenciaPessoa ? 'transferência a pessoa' : null,
                            selecionado.filtros.parcelamento ? 'parcelamento' : null,
                          ]
                            .filter(Boolean)
                            .join(', ') || 'nenhum'}
                        </dd>
                      </>
                    )}
                  </dl>

                  <h3>Histórico relacionado</h3>
                  <div className="demo-tabela-wrap">
                    <table className="demo-tabela">
                      <thead>
                        <tr>
                          <th>Data</th>
                          <th>Descrição</th>
                          <th>Valor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selecionadoBase.transacoes.map((t) => (
                          <tr key={`${t.data}-${t.descricao}-${t.valor}`}>
                            <td>{t.data.split('-').reverse().join('/')}</td>
                            <td>{t.descricao}</td>
                            <td>{formatarDinheiro(Math.abs(t.valor))}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          ) : null}
        </>
      )}

      {aba === 'resultados' && !metricas && (
        <section className="demo-card">
          <h2>Resultados da avaliação</h2>
          <p className="demo-texto">{carregando ? 'Carregando métricas oficiais...' : 'Não foi possível carregar as métricas.'}</p>
        </section>
      )}

      {aba === 'resultados' && metricas && (
        <>
          <section className="demo-card">
            <h2>Resultados da avaliação</h2>
            <p>
              Indicadores quantitativos obtidos durante a avaliação do mecanismo de identificação de
              despesas recorrentes.
            </p>
            <div className="demo-selo" style={{ marginTop: 12 }}>
              {metricas.experimental.identificacao}
            </div>
            <p className="demo-texto" style={{ marginTop: 10 }}>
              {metricas.experimental.perfis} perfis · {metricas.experimental.mesesPorPerfil} meses ·{' '}
              {metricas.experimental.totalCasos} casos ({metricas.experimental.recorrentes} recorrentes /{' '}
              {metricas.experimental.naoRecorrentes} não) · {metricas.experimental.totalTransacoes}{' '}
              transações · semente {metricas.experimental.semente}
            </p>

            <div className="demo-metricas-grid">
              <article className="demo-metrica">
                <div className="demo-metrica-topo">
                  Acurácia
                  <FaBullseye size={14} aria-hidden="true" />
                </div>
                <strong>{formatarPct(metricas.experimental.heuristica.acuracia)}</strong>
                <p>Proporção de classificações corretas entre todos os casos avaliados.</p>
              </article>
              <article className="demo-metrica">
                <div className="demo-metrica-topo">
                  Precisão
                  <FaPercentage size={14} aria-hidden="true" />
                </div>
                <strong>{formatarPct(metricas.experimental.heuristica.precisao)}</strong>
                <p>Proporção de identificações positivas que realmente eram recorrentes.</p>
              </article>
              <article className="demo-metrica">
                <div className="demo-metrica-topo">
                  Revocação
                  <FaCheckDouble size={14} aria-hidden="true" />
                </div>
                <strong>{formatarPct(metricas.experimental.heuristica.recall)}</strong>
                <p>Proporção dos casos recorrentes reais que foram identificados pelo sistema.</p>
              </article>
              <article className="demo-metrica">
                <div className="demo-metrica-topo">
                  F1-score
                  <FaBalanceScale size={14} aria-hidden="true" />
                </div>
                <strong>{formatarPct(metricas.experimental.heuristica.f1)}</strong>
                <p>Média harmônica entre precisão e revocação.</p>
              </article>
            </div>

            <h3>Matriz de confusão</h3>
            <p className="demo-texto">
              A matriz de confusão permite comparar as classificações realizadas pelo sistema com os
              resultados esperados para cada caso avaliado.
            </p>
            <div className="demo-matriz">
              <div />
              <div className="cabeca">Predito recorrente</div>
              <div className="cabeca">Predito não recorrente</div>
              <div className="rotulo">Real recorrente</div>
              <div className="celula">
                <strong>{metricas.experimental.matrizConfusao.realRecorrentePreditoRecorrente}</strong>
                <span>Verdadeiros positivos</span>
              </div>
              <div className="celula">
                <strong>{metricas.experimental.matrizConfusao.realRecorrentePreditoNao}</strong>
                <span>Falsos negativos</span>
              </div>
              <div className="rotulo">Real não recorrente</div>
              <div className="celula">
                <strong>{metricas.experimental.matrizConfusao.realNaoPreditoRecorrente}</strong>
                <span>Falsos positivos</span>
              </div>
              <div className="celula">
                <strong>{metricas.experimental.matrizConfusao.realNaoPreditoNao}</strong>
                <span>Verdadeiros negativos</span>
              </div>
            </div>
          </section>

          <section className="demo-card">
            <h2>Comparação de acurácia</h2>
            <p>
              Comparação entre o método desenvolvido e o método de referência utilizado na avaliação
              experimental (held-out 2027). Não é avaliação com usuários em produção.
            </p>
            <div className="demo-comparacao">
              <div className="demo-barra-comp">
                <span>Baseline</span>
                <div className="trilha">
                  <div
                    className="preenchimento base"
                    style={{ width: `${metricas.experimental.linhaDeBase.acuracia}%` }}
                  />
                </div>
                <em>{formatarPct(metricas.experimental.linhaDeBase.acuracia)}</em>
              </div>
              <div className="demo-barra-comp">
                <span>SubTracker</span>
                <div className="trilha">
                  <div
                    className="preenchimento"
                    style={{ width: `${metricas.experimental.heuristica.acuracia}%` }}
                  />
                </div>
                <em>{formatarPct(metricas.experimental.heuristica.acuracia)}</em>
              </div>
            </div>
            <p className="demo-texto" style={{ marginTop: 12 }}>
              Diferença:{' '}
              {(
                metricas.experimental.heuristica.acuracia - metricas.experimental.linhaDeBase.acuracia
              ).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}{' '}
              pontos percentuais.
            </p>
            {metricas.estabilidade && (
              <div className="demo-aviso">
                Estabilidade complementar ({metricas.estabilidade.nSementes} sementes ×{' '}
                {metricas.estabilidade.nPorSemente} casos): acurácia média{' '}
                {metricas.estabilidade.meanAcc != null
                  ? formatarPct(metricas.estabilidade.meanAcc)
                  : '—'}{' '}
                (mín. {metricas.estabilidade.minAcc ?? '—'}% · máx. {metricas.estabilidade.maxAcc ?? '—'}
                %). FP total = {metricas.estabilidade.totalFP ?? '—'}.
              </div>
            )}
            <div className="demo-aviso">{metricas.experimental.observacao}</div>
          </section>

          <section className="demo-card">
            <h2>Contas usadas na avaliação</h2>
            <p className="demo-texto">
              Os {casosAvaliacaoTodos.length} casos do conjunto de teste (held-out, semente{' '}
              {metricas.experimental.semente}), com o gabarito e a classificação do sistema. Busque por
              conta ou use um filtro.
            </p>

            <div className="demo-filtros">
              <input
                type="search"
                placeholder="Buscar por conta, perfil ou cenário..."
                aria-label="Buscar contas da avaliação"
                value={buscaAvaliacao}
                onChange={(e) => setBuscaAvaliacao(e.target.value)}
              />
              <button
                type="button"
                className={`demo-chip-filtro ${filtroAvaliacao === 'todas' ? 'ativa' : ''}`}
                onClick={() => setFiltroAvaliacao('todas')}
              >
                Todas ({casosAvaliacaoTodos.length})
              </button>
              <button
                type="button"
                className={`demo-chip-filtro ${filtroAvaliacao === 'recorrentes' ? 'ativa' : ''}`}
                onClick={() => setFiltroAvaliacao('recorrentes')}
              >
                Recorrentes
              </button>
              <button
                type="button"
                className={`demo-chip-filtro ${filtroAvaliacao === 'nao' ? 'ativa' : ''}`}
                onClick={() => setFiltroAvaliacao('nao')}
              >
                Não recorrentes
              </button>
              <button
                type="button"
                className={`demo-chip-filtro ${filtroAvaliacao === 'erros' ? 'ativa' : ''}`}
                onClick={() => setFiltroAvaliacao('erros')}
              >
                Erros ({totalErrosAvaliacao})
              </button>
            </div>

            <div className="demo-tabela-wrap demo-tabela-rolagem">
              <table className="demo-tabela">
                <thead>
                  <tr>
                    <th>Conta</th>
                    <th>Perfil</th>
                    <th>Cenário gerado</th>
                    <th>Ocorr.</th>
                    <th>Gabarito</th>
                    <th>Sistema</th>
                    <th>Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {casosAvaliacao.map((caso) => (
                    <tr key={caso.id}>
                      <td>{caso.nome}</td>
                      <td>{caso.perfil}</td>
                      <td>{caso.cenarioRotulo}</td>
                      <td>{caso.ocorrencias}</td>
                      <td>
                        <span className={`demo-badge ${caso.esperado}`}>
                          {caso.esperado === 'recorrente' ? 'Recorrente' : 'Não recorrente'}
                        </span>
                      </td>
                      <td>
                        <span className={`demo-badge ${caso.obtido}`}>
                          {caso.obtido === 'recorrente' ? 'Recorrente' : 'Não recorrente'}
                        </span>
                      </td>
                      <td>
                        <span className={`demo-badge ${ehDivergencia(caso.veredito) ? 'erro' : 'acerto'}`}>
                          {rotuloVeredito(caso.veredito)}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {casosAvaliacao.length === 0 && (
                    <tr>
                      <td colSpan={7}>Nenhum caso neste filtro.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="demo-card">
            <h2>Conjunto de desenvolvimento (separado)</h2>
            <div className="demo-selo">{metricas.desenvolvimento.identificacao}</div>
            <p className="demo-texto" style={{ marginTop: 10 }}>
              {metricas.desenvolvimento.totalCasos} casos · {metricas.desenvolvimento.recorrentes}{' '}
              recorrentes / {metricas.desenvolvimento.naoRecorrentes} não ·{' '}
              {metricas.desenvolvimento.totalTransacoes} transações (+{' '}
              {metricas.desenvolvimento.ruidoForaAvaliacao} ruído fora da pontuação). Acurácia{' '}
              {formatarPct(metricas.desenvolvimento.acuracia)} — não é evidência independente.
            </p>
            <div className="demo-aviso">{metricas.desenvolvimento.observacao}</div>
          </section>
        </>
      )}

      {aba === 'sobre' && (
        <section className="demo-card">
          <h2>Metodologia de avaliação</h2>
          <p className="demo-texto">
            A avaliação quantitativa do classificador usou conjuntos sintéticos rotulados pelo tipo de
            cenário, independentes da saída do algoritmo. Os conjuntos não são misturados nem
            médios entre si.
          </p>

          <div className="demo-duas-colunas" style={{ marginTop: 14 }}>
            <div>
              <h3>Conjunto de desenvolvimento</h3>
              <ul className="demo-lista-criterios">
                <li>
                  <span>Casos</span>
                  <strong>21</strong>
                </li>
                <li>
                  <span>Recorrentes / não</span>
                  <strong>10 / 11</strong>
                </li>
                <li>
                  <span>Transações</span>
                  <strong>59 (+ 2 ruído)</strong>
                </li>
              </ul>
            </div>
            <div>
              <h3>Evidência formal (held-out)</h3>
              <ul className="demo-lista-criterios">
                <li>
                  <span>Semente</span>
                  <strong>2027</strong>
                </li>
                <li>
                  <span>Casos</span>
                  <strong>120 (60 / 60)</strong>
                </li>
                <li>
                  <span>Transações</span>
                  <strong>958</strong>
                </li>
              </ul>
            </div>
          </div>

          <h3>Critérios utilizados</h3>
          <ul className="demo-lista-criterios">
            <li>
              <span>Tolerância geral</span>
              <strong>15%</strong>
            </li>
            <li>
              <span>Tolerância de consumo</span>
              <strong>35%</strong>
            </li>
            <li>
              <span>Folga monetária</span>
              <strong>R$ 2,00</strong>
            </li>
            <li>
              <span>Intervalo mensal</span>
              <strong>25 a 36 dias</strong>
            </li>
            <li>
              <span>Intervalo bimestral</span>
              <strong>55 a 75 dias</strong>
            </li>
            <li>
              <span>Intervalo anual</span>
              <strong>340 a 390 dias</strong>
            </li>
          </ul>
          <p className="demo-texto" style={{ marginTop: 10 }}>
            Os parâmetros foram utilizados na identificação de padrões de recorrência, respeitando as
            características de cada periodicidade (regras congeladas em REGRAS-CONGELADAS.md).
          </p>

          <h3>Integração com Open Finance</h3>
          <p className="demo-texto">
            O SubTracker utiliza a integração com a Pluggy para obter dados financeiros autorizados,
            que podem ser utilizados no processo de identificação e organização de despesas
            recorrentes. Esta demonstração acadêmica não realiza nova autenticação nem sincronização
            Pluggy.
          </p>

          <h3>Limitações e considerações</h3>
          <div className="demo-aviso">
            Os resultados estão relacionados aos conjuntos de dados utilizados na avaliação. O
            desempenho observado não garante o mesmo comportamento para todos os históricos
            financeiros. A quantidade e a qualidade das transações disponíveis influenciam a
            identificação de padrões. A avaliação não deve ser interpretada como comprovação de
            desempenho universal.
          </div>

          {metricas?.avaliacaoReal && (
            <div className="demo-aviso" style={{ marginTop: 10 }}>
              {metricas.avaliacaoReal.observacao}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
