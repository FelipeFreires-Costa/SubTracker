import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import CardsContas from '../Components/CardsContas/CardsContas';
import { PluggyConnect } from 'react-pluggy-connect';
import {
  FaCalendarAlt,
  FaLightbulb,
  FaSearch,
  FaSyncAlt,
} from 'react-icons/fa';
import { HiOutlineTrendingDown } from 'react-icons/hi';
import { ModalConfirmacao } from '../Components/ModalConfirmacao/ModalConfirmacao';
import { ModalConta } from '../Components/ModalConta/ModalConta';
import { ModalNaoEntraram } from '../Components/ModalNaoEntraram/ModalNaoEntraram';
import { useContas } from '../hooks/useContas';
import { pluggyService } from '../services/pluggyService';
import { ApiError } from '../services/apiClient';
import { iconeDaConta } from '../utils/categoriaIcones';
import {
  resumoDeGastos,
  dataDeAlerta,
  diasRestantes,
  formatarData,
  formatarDiaMes,
  formatarDinheiro,
  proximaContaAberta,
  proximasCobrancas,
  resumoAlertas,
  rotuloPeriodicidade,
  verificarSituacao,
  ehParcela,
  nomeParaExibicao,
  contaEstaPaga,
  agruparPorMes,
  textoHistoricoGasto,
  totalJaGasto,
  serieGastoMensal,
  contasNoMes,
  cabecalhoDoMes,
} from '../utils/contaHelpers';
import './Home.css';

const MODO_SANDBOX = import.meta.env.VITE_PLUGGY_SANDBOX !== 'false';

type FiltroLista = 'todos' | 'proximos' | 'pagar' | 'pagas';

/** Rótulo curto para o eixo do gráfico: R$600, R$2,4k, R$37k. */
function rotuloEixoValor(valor: number) {
  if (valor < 1000) return `R$${Math.round(valor)}`;
  const mil = valor / 1000;
  const texto = mil >= 10 ? String(Math.round(mil)) : mil.toFixed(1).replace('.', ',').replace(',0', '');
  return `R$${texto}k`;
}

function rolarPara(elemento: HTMLElement | null, bloco: ScrollLogicalPosition) {
  if (!elemento) return;
  const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  elemento.scrollIntoView({ behavior: reduzir ? 'auto' : 'smooth', block: bloco });
}

// Usa a mensagem do servidor/conexão quando houver; senão, o texto padrão da ação.
function mensagemDoErro(error: unknown, padrao: string): string {
  return error instanceof ApiError && error.message ? `${padrao}\n\n${error.message}` : padrao;
}

export function Home() {
  const {
    contas,
    carregando,
    erro,
    notificacao,
    criarConta,
    atualizarConta,
    alternarStatus,
    removerConta,
    importarDaPluggy,
    tratarErro,
    conexao,
    sincronizarPluggy,
    importarSandbox,
    limparContasGeradas,
    desconectarPluggy,
  } = useContas();

  const [connectToken, setConnectToken] = useState<string | null>(null);
  const [contaParaApagar, setContaParaApagar] = useState<number | null>(null);
  const [modalContaAberto, setModalContaAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [nomeInput, setNomeInput] = useState('');
  const [precoInput, setPrecoInput] = useState('');
  const [dataInput, setDataInput] = useState('');
  const [categoriaInput, setCategoriaInput] = useState('');
  const [cicloInput, setCicloInput] = useState('mensal');

  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroLista>('todos');
  const [mesSelecionado, setMesSelecionado] = useState<string | null>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const detalheMesRef = useRef<HTMLElement>(null);
  const [baixandoExtrato, setBaixandoExtrato] = useState(false);
  const [atualizandoBanco, setAtualizandoBanco] = useState(false);
  const [avisoBanco, setAvisoBanco] = useState<string | null>(null);
  const [modoSerie, setModoSerie] = useState<'mensal' | 'anual'>('mensal');
  const [confirmarLimpezaAberto, setConfirmarLimpezaAberto] = useState(false);
  const [naoEntraramAberto, setNaoEntraramAberto] = useState(false);

  const totalGeradasLocalmente = useMemo(
    () => contas.filter((conta) => conta.origem === 'local').length,
    [contas],
  );

  const listaContas = useMemo(
    () => contas.filter((conta) => !ehParcela(conta)),
    [contas],
  );
  const gastos = useMemo(() => resumoDeGastos(listaContas), [listaContas]);
  const jaGasto = useMemo(() => totalJaGasto(listaContas), [listaContas]);
  const proximas30 = useMemo(() => proximasCobrancas(listaContas, 30), [listaContas]);
  const proximas = useMemo(() => proximas30.slice(0, 5), [proximas30]);
  const idsProximos = useMemo(() => new Set(proximas30.map((conta) => conta.id)), [proximas30]);
  const serieMensal = useMemo(() => serieGastoMensal(listaContas, 12), [listaContas]);
  const contasDoMes = useMemo(
    () => (mesSelecionado ? contasNoMes(listaContas, mesSelecionado) : []),
    [listaContas, mesSelecionado],
  );
  const totalDoMes = useMemo(
    () => Number(contasDoMes.reduce((soma, item) => soma + item.valor, 0).toFixed(2)),
    [contasDoMes],
  );
  const serieGrafico = useMemo(() => {
    if (modoSerie === 'mensal') return serieMensal;
    const anual = serieMensal.reduce((soma, ponto) => soma + ponto.total, 0);
    return [{ chave: 'ano', rotulo: '12 meses', total: Number(anual.toFixed(2)) }];
  }, [modoSerie, serieMensal]);
  const ativas = useMemo(
    () => listaContas.filter((conta) => conta.situacao !== 'encerrada').length,
    [listaContas],
  );

  const contasVisiveis = useMemo(() => {
    const texto = busca.trim().toLowerCase();

    const filtradas = listaContas.filter((conta) => {
      const paga = contaEstaPaga(conta);
      if (filtro === 'proximos' && !idsProximos.has(conta.id)) return false;
      if (filtro === 'pagar' && paga) return false;
      if (filtro === 'pagas' && !paga) return false;
      if (!texto) return true;
      return (
        conta.nome.toLowerCase().includes(texto) ||
        nomeParaExibicao(conta.nome).toLowerCase().includes(texto) ||
        (conta.categoria || '').toLowerCase().includes(texto)
      );
    });

    return [...filtradas].sort((a, b) => {
      const pagaA = contaEstaPaga(a);
      const pagaB = contaEstaPaga(b);
      if (pagaA !== pagaB) return pagaA ? 1 : -1;
      return dataDeAlerta(a).localeCompare(dataDeAlerta(b));
    });
  }, [listaContas, busca, filtro, idsProximos]);

  const gruposMes = useMemo(() => agruparPorMes(contasVisiveis), [contasVisiveis]);

  // Ao escolher um mês no gráfico, leva a vista até o detalhe (só se ele estiver fora da tela).
  useEffect(() => {
    if (mesSelecionado) rolarPara(detalheMesRef.current, 'nearest');
  }, [mesSelecionado]);

  function irParaLista(novoFiltro: FiltroLista) {
    setBusca('');
    setFiltro(novoFiltro);
    window.requestAnimationFrame(() => rolarPara(listaRef.current, 'start'));
  }

  function selecionarMes(indice: number) {
    if (modoSerie !== 'mensal') return;
    const chave = serieGrafico[indice]?.chave;
    if (!chave) return;
    setMesSelecionado((atual) => (atual === chave ? null : chave));
  }

  const proxima = useMemo(() => proximaContaAberta(listaContas), [listaContas]);
  const alertas = useMemo(() => resumoAlertas(listaContas), [listaContas]);

  function limparFormulario() {
    setNomeInput('');
    setPrecoInput('');
    setDataInput('');
    setCategoriaInput('');
    setCicloInput('mensal');
    setEditandoId(null);
    setModalContaAberto(false);
  }

  function abrirNovaConta() {
    setNomeInput('');
    setPrecoInput('');
    setDataInput('');
    setCategoriaInput('');
    setCicloInput('mensal');
    setEditandoId(null);
    setModalContaAberto(true);
  }

  function validarFormulario() {
    if (!nomeInput || !precoInput || !dataInput) {
      alert('Preencha nome, valor e vencimento.');
      return false;
    }
    return true;
  }

  async function abrirWidget() {
    try {
      setAvisoBanco(null);
      const dados = await pluggyService.obterConnectToken();
      setConnectToken(dados.accessToken);
    } catch (error) {
      tratarErro(error, 'Não foi possível abrir a conexão com o banco.');
      setAvisoBanco(
        'Não foi possível abrir a conexão agora. Espere um instante e tente de novo.',
      );
    }
  }

  async function atualizarDoBanco() {
    try {
      setAtualizandoBanco(true);
      setAvisoBanco(null);
      await sincronizarPluggy();
    } catch (error) {
      tratarErro(error, 'Não deu para atualizar as assinaturas.');
      setAvisoBanco(
        'Não deu para atualizar com a conexão atual. Use “Reconectar banco” para entrar de novo no Open Finance.',
      );
    } finally {
      setAtualizandoBanco(false);
    }
  }

  async function carregarCenariosTeste() {
    try {
      await importarSandbox();
    } catch (error) {
      tratarErro(error, 'Não deu para carregar os cenários de teste.');
      alert(mensagemDoErro(error, 'Não deu para carregar os cenários de teste.'));
    }
  }

  async function confirmarLimpezaGeradas() {
    try {
      await limparContasGeradas();
      setMesSelecionado(null);
    } catch (error) {
      tratarErro(error, 'Não deu para limpar as contas geradas.');
      alert(mensagemDoErro(error, 'Não deu para limpar as contas geradas. Tente de novo.'));
    } finally {
      setConfirmarLimpezaAberto(false);
    }
  }

  async function baixarExtrato() {
    if (!conexao.conectado) {
      alert('Conecte o banco primeiro para baixar o extrato.');
      return;
    }

    try {
      setBaixandoExtrato(true);
      await pluggyService.baixarExtrato();
    } catch (error) {
      tratarErro(error, 'Não deu para baixar o extrato.');
      alert(mensagemDoErro(error, 'Não deu para baixar o extrato. Conecte o banco e tente de novo.'));
    } finally {
      setBaixandoExtrato(false);
    }
  }

  async function desconectarBanco() {
    try {
      await desconectarPluggy();
    } catch (error) {
      tratarErro(error, 'Não deu para desconectar o banco.');
      alert(mensagemDoErro(error, 'Não deu para desconectar o banco.'));
    }
  }

  function dataUltimaSincronizacao(): Date | null {
    if (!conexao.ultimaSincronizacao) return null;
    const data = new Date(conexao.ultimaSincronizacao);
    return Number.isNaN(data.getTime()) ? null : data;
  }

  function textoUltimaSincronizacao() {
    const data = dataUltimaSincronizacao();
    if (!data) return '';
    return data.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function diasDesdeSincronizacao(): number | null {
    const data = dataUltimaSincronizacao();
    if (!data) return null;
    return Math.floor((Date.now() - data.getTime()) / (24 * 60 * 60 * 1000));
  }

  function sincronizacaoAntiga(): boolean {
    if (!conexao.conectado) return false;
    const dias = diasDesdeSincronizacao();
    return dias !== null && dias >= 7;
  }

  function textoIdadeSincronizacao(): string {
    const dias = diasDesdeSincronizacao();
    if (dias === null) return '';
    if (dias <= 0) return 'hoje';
    if (dias === 1) return 'há 1 dia';
    return `há ${dias} dias`;
  }

  async function sucessoAoConectar(itemData: { item: { id: string } }) {
    try {
      setAvisoBanco(null);
      await importarDaPluggy(itemData.item.id);
      setConnectToken(null);
    } catch (error) {
      console.error('Erro ao importar assinaturas:', error);
      setConnectToken(null);
      setAvisoBanco(
        'O banco conectou, mas as assinaturas não vieram. Toque em “Buscar cobranças novas”.',
      );
    }
  }

  async function confirmarRemocao() {
    if (contaParaApagar === null) return;

    try {
      await removerConta(contaParaApagar);
    } catch (error) {
      tratarErro(error, 'Não deu para excluir a conta.');
      alert(mensagemDoErro(error, 'Não deu para excluir a conta. Tente de novo.'));
    } finally {
      setContaParaApagar(null);
    }
  }

  async function adicionarConta() {
    if (!validarFormulario()) return;

    try {
      await criarConta({
        nome: nomeInput,
        preco: Number(precoInput),
        data: dataInput,
        pago: false,
        categoria: categoriaInput || 'Outros',
        periodicidade: cicloInput as 'mensal' | 'bimestral' | 'anual',
      });
      limparFormulario();
    } catch (error) {
      tratarErro(error, 'Não deu para salvar a conta.');
      alert(mensagemDoErro(error, 'Não deu para salvar a conta. Tente de novo.'));
    }
  }

  async function salvarEdicao() {
    if (!validarFormulario() || editandoId === null) return;

    try {
      await atualizarConta(editandoId, {
        nome: nomeInput,
        preco: Number(precoInput),
        data: dataInput,
        categoria: categoriaInput || 'Outros',
        periodicidade: cicloInput as 'mensal' | 'bimestral' | 'anual',
      });
      limparFormulario();
    } catch (error) {
      tratarErro(error, 'Não deu para salvar as alterações.');
      alert(mensagemDoErro(error, 'Não deu para salvar as alterações. Tente de novo.'));
    }
  }

  async function handleAlternarStatus(id: number) {
    try {
      await alternarStatus(id);
    } catch (error) {
      tratarErro(error, 'Não deu para marcar como paga.');
      alert(mensagemDoErro(error, 'Não deu para marcar como paga. Tente de novo.'));
    }
  }

  function prepararEdicao(conta: (typeof contas)[number]) {
    setNomeInput(nomeParaExibicao(conta.nome));
    setPrecoInput(conta.preco.toString());
    setDataInput(conta.data);
    setCategoriaInput(conta.categoria);
    setCicloInput(
      conta.periodicidade === 'bimestral' || conta.periodicidade === 'anual'
        ? conta.periodicidade
        : 'mensal',
    );
    setEditandoId(conta.id);
    setModalContaAberto(true);
  }

  async function salvarConta() {
    if (editandoId !== null) {
      await salvarEdicao();
      return;
    }
    await adicionarConta();
  }

  return (
    <div className="home-content">
      <main className="main-content">
        <header className="home-cabecalho">
          <h1>Visão geral</h1>
          <p>O que sai todo mês, o que vence em breve e o histórico dos últimos meses.</p>
        </header>

        <div className="home-dashboard">
          <section className="home-kpi-grid" aria-label="Resumo">
            <article className="home-kpi destaque">
              <div className="home-kpi-topo">
                <span>
                  <HiOutlineTrendingDown size={14} aria-hidden="true" />
                  Total em assinaturas
                </span>
              </div>
              <strong>{formatarDinheiro(gastos.porMes)}</strong>
              <em>/mês · {formatarDinheiro(jaGasto)} já saiu no histórico</em>
            </article>

            <article className="home-kpi ok">
              <div className="home-kpi-topo">
                <span>
                  <FaSyncAlt size={13} aria-hidden="true" />
                  Assinaturas ativas
                </span>
              </div>
              <strong>
                {ativas}
                <span style={{ fontSize: '1rem', color: 'var(--tinta-fraca)', fontWeight: 600 }}>
                  {' '}
                  de {listaContas.length}
                </span>
              </strong>
              <em>cadastradas neste espaço</em>
            </article>

            <article className={`home-kpi ${gastos.aPagarNoMes > 0 ? 'alerta' : 'ok'}`}>
              <div className="home-kpi-topo">
                <span>
                  <FaCalendarAlt size={13} aria-hidden="true" />
                  Próximo vencimento
                </span>
              </div>
              {proxima ? (
                <>
                  <strong>{formatarDiaMes(dataDeAlerta(proxima))}</strong>
                  <em>
                    {nomeParaExibicao(proxima.nome)} · {formatarDinheiro(Number(proxima.preco))}
                  </em>
                </>
              ) : (
                <>
                  <strong>Em dia</strong>
                  <em>nada em aberto neste mês</em>
                </>
              )}
            </article>
          </section>

          <section className="home-painel-grade">
            <article className="home-painel">
              <div className="home-painel-topo">
                <h2>Seu gasto ao longo do tempo</h2>
                <div className="home-modo-serie" role="group" aria-label="Período do gráfico">
                  <button
                    type="button"
                    className={modoSerie === 'mensal' ? 'ativo' : ''}
                    onClick={() => setModoSerie('mensal')}
                  >
                    Mensal
                  </button>
                  <button
                    type="button"
                    className={modoSerie === 'anual' ? 'ativo' : ''}
                    onClick={() => {
                      setModoSerie('anual');
                      setMesSelecionado(null);
                    }}
                  >
                    Anual
                  </button>
                </div>
              </div>
              {modoSerie === 'mensal' && serieGrafico.some((p) => p.total > 0) && (
                <p className="home-dica">Clique em uma barra para ver as contas daquele mês.</p>
              )}
              {serieGrafico.some((p) => p.total > 0) ? (
                <div className={`home-grafico${modoSerie === 'mensal' ? ' clicavel' : ''}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={serieGrafico} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <XAxis
                        dataKey="rotulo"
                        tick={{ fill: '#8a8a8a', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: '#8a8a8a', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={58}
                        tickFormatter={(v) => rotuloEixoValor(Number(v))}
                      />
                      <Tooltip
                        formatter={(valor) => [formatarDinheiro(Number(valor)), 'Gasto']}
                        contentStyle={{
                          background: '#121212',
                          border: '1px solid #222',
                          borderRadius: 3,
                          color: '#f2f2f2',
                        }}
                      />
                      <Bar
                        dataKey="total"
                        fill="#5a7d9a"
                        radius={[2, 2, 0, 0]}
                        onClick={(_barra, indice) => selecionarMes(indice)}
                      >
                        {serieGrafico.map((ponto) => (
                          <Cell
                            key={ponto.chave}
                            fill={ponto.chave === mesSelecionado ? '#8fb8d6' : '#5a7d9a'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="home-vazio-painel">
                  Adicione ou importe contas para ver o histórico dos meses.
                </p>
              )}
            </article>

            <article className="home-painel">
              <div className="home-painel-topo">
                <h2>Próximos vencimentos</h2>
                <button type="button" className="linkish" onClick={() => irParaLista('proximos')}>
                  Ver todas
                </button>
              </div>
              {proximas.length === 0 ? (
                <p className="home-vazio-painel">Nenhuma cobrança nos próximos 30 dias.</p>
              ) : (
                <ul className="home-proximos">
                  {proximas.map((conta) => {
                    const vencimento = dataDeAlerta(conta);
                    const atrasada = !conta.pago && verificarSituacao(vencimento) === 'vencida';
                    return (
                      <li key={conta.id}>
                        <span className="home-prox-icone" aria-hidden="true">
                          {iconeDaConta(conta.categoria, conta.nome, 15)}
                        </span>
                        <div className="home-prox-info">
                          <strong>{nomeParaExibicao(conta.nome)}</strong>
                          <span className={atrasada ? 'atrasada' : ''}>
                            {atrasada
                              ? `Atrasada · ${formatarData(vencimento)}`
                              : formatarData(vencimento)}
                          </span>
                        </div>
                        <span className="home-prox-valor">
                          {formatarDinheiro(Number(conta.preco))}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </article>
          </section>

          {modoSerie === 'mensal' && mesSelecionado && (
            <section
              className="home-painel home-mes-detalhe"
              ref={detalheMesRef}
              aria-label={`Contas em ${cabecalhoDoMes(mesSelecionado)}`}
            >
              <div className="home-painel-topo">
                <h2>Contas em {cabecalhoDoMes(mesSelecionado)}</h2>
                <button type="button" className="linkish" onClick={() => setMesSelecionado(null)}>
                  Fechar
                </button>
              </div>
              {contasDoMes.length === 0 ? (
                <p className="home-vazio-painel">Nenhuma conta recorrente ativa neste mês.</p>
              ) : (
                <>
                  <p className="home-mes-resumo">
                    {contasDoMes.length} conta{contasDoMes.length === 1 ? '' : 's'} recorrente
                    {contasDoMes.length === 1 ? '' : 's'} ·{' '}
                    <strong>{formatarDinheiro(totalDoMes)}</strong> no mês
                  </p>
                  <ul className="home-proximos">
                    {contasDoMes.map(({ conta, valor }) => {
                      const ciclo = rotuloPeriodicidade(conta.periodicidade) ?? 'Mensal';
                      const naoMensal = conta.periodicidade === 'bimestral' || conta.periodicidade === 'anual';
                      return (
                        <li key={conta.id}>
                          <span className="home-prox-icone" aria-hidden="true">
                            {iconeDaConta(conta.categoria, conta.nome, 15)}
                          </span>
                          <div className="home-prox-info">
                            <strong>{nomeParaExibicao(conta.nome)}</strong>
                            <span>
                              {ciclo}
                              {naoMensal ? ` · cobrança de ${formatarDinheiro(Number(conta.preco))}` : ''}
                            </span>
                          </div>
                          <span className="home-prox-valor">{formatarDinheiro(valor)}</span>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </section>
          )}

          {proximas30.length > 0 && (
            <aside className="home-alerta-faixa" role="status">
              <p>
                <FaLightbulb size={14} aria-hidden="true" style={{ marginRight: 8 }} />
                Você tem {proximas30.length} vencimento
                {proximas30.length === 1 ? '' : 's'} nos próximos 30 dias
                {alertas.atrasadas > 0
                  ? ` · ${alertas.atrasadas} atrasada${alertas.atrasadas === 1 ? '' : 's'}`
                  : ''}
                . Mantenha as contas em dia.
              </p>
              <button type="button" onClick={() => irParaLista('proximos')}>
                Ver detalhes
              </button>
            </aside>
          )}
        </div>

        <div className="acoes-contas home-acoes-compactas">
          <button className="btn-nova-conta" onClick={abrirNovaConta}>
            Adicionar
          </button>
          {connectToken ? (
            <button type="button" className="pluggy-secundario" onClick={() => setConnectToken(null)}>
              Fechar conexão
            </button>
          ) : (
            <>
              {conexao.conectado && (
                <button type="button" onClick={atualizarDoBanco} disabled={atualizandoBanco}>
                  {atualizandoBanco ? 'Buscando...' : 'Buscar cobranças novas'}
                </button>
              )}
              <button type="button" onClick={abrirWidget} disabled={atualizandoBanco}>
                {conexao.conectado ? 'Reconectar banco' : 'Conectar banco'}
              </button>
              {conexao.exportarExtratoAtivo && (
                <button
                  type="button"
                  className="pluggy-secundario"
                  onClick={baixarExtrato}
                  disabled={!conexao.conectado || baixandoExtrato}
                >
                  {baixandoExtrato ? 'Baixando...' : 'Baixar extrato'}
                </button>
              )}
              {(conexao.conectado || totalGeradasLocalmente > 0) && (
                <button
                  type="button"
                  className="pluggy-secundario"
                  onClick={() => setNaoEntraramAberto(true)}
                >
                  Contas que ficaram de fora
                </button>
              )}
              {conexao.conectado && (
                <button type="button" className="pluggy-secundario" onClick={desconectarBanco}>
                  Desconectar
                </button>
              )}
              {MODO_SANDBOX && (
                <button type="button" className="pluggy-secundario" onClick={carregarCenariosTeste}>
                  Gerador local (não é Pluggy)
                </button>
              )}
              {totalGeradasLocalmente > 0 && (
                <button
                  type="button"
                  className="pluggy-secundario"
                  onClick={() => setConfirmarLimpezaAberto(true)}
                >
                  Limpar contas geradas ({totalGeradasLocalmente})
                </button>
              )}
            </>
          )}
          {!connectToken && conexao.conectado && conexao.ultimaSincronizacao && (
            <span className="acao-nota">
              Atualizado {textoIdadeSincronizacao()} ({textoUltimaSincronizacao()})
            </span>
          )}
        </div>

        {(sincronizacaoAntiga() || avisoBanco) && !connectToken && (
          <div className="aviso-sync" role="status">
            <p>
              {avisoBanco
                ? avisoBanco
                : `Os dados do banco estão desatualizados (${textoIdadeSincronizacao()}, em ${textoUltimaSincronizacao()}). Busque cobranças novas. Se o banco pedir senha de novo, reconecte.`}
            </p>
            <div className="aviso-sync-acoes">
              {conexao.conectado && (
                <button type="button" onClick={atualizarDoBanco} disabled={atualizandoBanco}>
                  {atualizandoBanco ? 'Buscando...' : '1. Buscar cobranças novas'}
                </button>
              )}
              <button
                type="button"
                className="aviso-sync-secundario"
                onClick={abrirWidget}
                disabled={atualizandoBanco}
              >
                {conexao.conectado ? '2. Reconectar banco' : 'Conectar banco'}
              </button>
            </div>
          </div>
        )}

        {connectToken && (
          <div className="pluggy-widget-box">
            <p className="aviso-sync" role="status">
              Entre na instituição pelo painel abaixo. Se cancelar ou fechar, use “Fechar conexão”
              para voltar às suas contas.
            </p>
            <div className="pluggy-widget">
              <PluggyConnect
                connectToken={connectToken}
                includeSandbox={MODO_SANDBOX}
                allowFullscreen={false}
                onSuccess={sucessoAoConectar}
                onClose={() => setConnectToken(null)}
                onLoadError={(error) => {
                  console.error('Falha ao carregar a Pluggy:', error);
                  setConnectToken(null);
                  setAvisoBanco('Não deu para abrir a conexão com o banco. Tente de novo.');
                }}
                onError={(error) => {
                  console.error('Erro na Pluggy:', error);
                  setConnectToken(null);
                  setAvisoBanco(
                    'A conexão falhou ou o banco pediu login de novo. Use “Reconectar banco”.',
                  );
                }}
              />
            </div>
          </div>
        )}

        <div className="lista-extrato" ref={listaRef}>
          <div className="lista-extrato-topo">
            <h2 className="lista-titulo">Contas por vencimento</h2>
            <label className="lista-busca">
              <FaSearch size={14} aria-hidden="true" />
              <input
                type="search"
                placeholder="Buscar conta..."
                aria-label="Buscar conta"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </label>
            <div className="lista-filtros" role="group" aria-label="Filtro das contas">
              <button
                type="button"
                className={filtro === 'todos' ? 'ativo' : ''}
                onClick={() => setFiltro('todos')}
              >
                Todas
              </button>
              <button
                type="button"
                className={filtro === 'proximos' ? 'ativo' : ''}
                onClick={() => setFiltro('proximos')}
              >
                Próximos 30 dias
              </button>
              <button
                type="button"
                className={filtro === 'pagar' ? 'ativo' : ''}
                onClick={() => setFiltro('pagar')}
              >
                A pagar
              </button>
              <button
                type="button"
                className={filtro === 'pagas' ? 'ativo' : ''}
                onClick={() => setFiltro('pagas')}
              >
                Pagas
              </button>
            </div>
          </div>

          {carregando && <p className="lista-vazia">Carregando contas...</p>}

          {erro && !carregando && (
            <p className="lista-vazia" style={{ color: '#e07a70' }}>{erro}</p>
          )}

          {gruposMes.map((grupo) => (
            <section key={grupo.chave} className="grupo-mes">
              <h2>
                {grupo.rotulo}
                <span>{formatarDinheiro(grupo.total)}</span>
              </h2>
              {grupo.contas.map((item) => {
                const vencimento = dataDeAlerta(item);
                const paga = contaEstaPaga(item);

                return (
                  <CardsContas
                    key={item.id}
                    pago={paga}
                    foiPago={() => handleAlternarStatus(item.id)}
                    nome={item.nome}
                    preco={item.preco}
                    categoria={item.categoria}
                    periodicidade={rotuloPeriodicidade(item.periodicidade)}
                    data={formatarData(vencimento)}
                    historico={textoHistoricoGasto(item)}
                    aoRemover={() => setContaParaApagar(item.id)}
                    aoEditar={() => prepararEdicao(item)}
                    situacao={paga ? '' : verificarSituacao(vencimento)}
                    textoDias={diasRestantes(vencimento)}
                    situacaoHeuristica={item.situacao}
                    origem={item.origem}
                  />
                );
              })}
            </section>
          ))}

          {notificacao && <p className="lista-vazia" style={{ color: '#7dcea0' }}>{notificacao}</p>}

          {!carregando && listaContas.length === 0 && !erro && (
            <p className="lista-vazia">
              Nenhuma conta ainda. Conecte o banco ou adicione uma.
            </p>
          )}

          {!carregando && listaContas.length > 0 && contasVisiveis.length === 0 && (
            <p className="lista-vazia">Nenhuma conta nesse filtro.</p>
          )}

        </div>
      </main>

      <ModalConta
        aberto={modalContaAberto}
        editando={editandoId !== null}
        nome={nomeInput}
        preco={precoInput}
        data={dataInput}
        categoria={categoriaInput}
        onNome={setNomeInput}
        onPreco={setPrecoInput}
        onData={setDataInput}
        onCategoria={setCategoriaInput}
        periodicidade={cicloInput}
        onPeriodicidade={setCicloInput}
        onSalvar={salvarConta}
        onCancelar={limparFormulario}
      />

      <ModalConfirmacao
        aberto={contaParaApagar !== null}
        aoConfirmar={confirmarRemocao}
        aoCancelar={() => setContaParaApagar(null)}
      />

      <ModalConfirmacao
        aberto={confirmarLimpezaAberto}
        titulo="Limpar contas geradas"
        mensagem={`Apagar as ${totalGeradasLocalmente} contas criadas pelo gerador local? Contas manuais e as do banco conectado não são tocadas.`}
        textoConfirmar="Sim, limpar"
        aoConfirmar={confirmarLimpezaGeradas}
        aoCancelar={() => setConfirmarLimpezaAberto(false)}
      />

      <ModalNaoEntraram
        aberto={naoEntraramAberto}
        aoFechar={() => setNaoEntraramAberto(false)}
        temBanco={conexao.conectado}
        temLocal={totalGeradasLocalmente > 0}
      />
    </div>
  );
}
