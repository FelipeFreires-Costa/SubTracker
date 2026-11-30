import { useEffect, useMemo, useRef, useState } from 'react';
import { FaSearch } from 'react-icons/fa';
import '../ModalConfirmacao/ModalConfirmacao.css';
import './ModalNaoEntraram.css';
import { pluggyService } from '../../services/pluggyService';
import { ApiError } from '../../services/apiClient';
import type { ItemNaoEntrou, MotivoNaoEntrou, RelatorioNaoEntraram } from '../../types/Conta';
import {
  formatarData,
  formatarDinheiro,
  nomeParaExibicao,
  rotuloCategoria,
  rotuloPeriodicidade,
} from '../../utils/contaHelpers';

type FonteAnalise = 'banco' | 'local';

interface ModalNaoEntraramProps {
  aberto: boolean;
  aoFechar: () => void;
  /** Há banco conectado com extrato. */
  temBanco: boolean;
  /** Há contas geradas pelo gerador local (não é Pluggy). */
  temLocal: boolean;
}

const ROTULO_MOTIVO: Record<MotivoNaoEntrou, string> = {
  encerrada: 'Parece cancelada',
  parcelada: 'Parcelada',
  sem_ciclo: 'Sem ciclo regular',
  poucas_ocorrencias: 'Poucas cobranças',
  valor_variavel: 'Valor muito variável',
  avulsa: 'Compra avulsa',
};

function textoDoItem(item: ItemNaoEntrou) {
  return `${item.nome} ${nomeParaExibicao(item.nome)} ${item.categoria} ${ROTULO_MOTIVO[item.motivo]}`.toLowerCase();
}

export function ModalNaoEntraram({ aberto, aoFechar, temBanco, temLocal }: ModalNaoEntraramProps) {
  const [fonte, setFonte] = useState<FonteAnalise>(temBanco ? 'banco' : 'local');
  const [relatorio, setRelatorio] = useState<RelatorioNaoEntraram | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [mostrarAvulsas, setMostrarAvulsas] = useState(false);
  const fecharRef = useRef<HTMLButtonElement>(null);

  // Ao abrir, volta para a fonte padrão (banco, se estiver conectado).
  useEffect(() => {
    if (aberto) setFonte(temBanco ? 'banco' : 'local');
  }, [aberto, temBanco]);

  // Busca o extrato na hora, toda vez que o modal abre ou a fonte muda. Nada disso fica salvo.
  useEffect(() => {
    if (!aberto) return;

    let cancelado = false;
    setCarregando(true);
    setErro(null);
    setRelatorio(null);
    setBusca('');
    setMostrarAvulsas(false);

    pluggyService
      .contasQueNaoEntraram(fonte)
      .then((dados) => {
        if (!cancelado) setRelatorio(dados);
      })
      .catch((error: unknown) => {
        if (cancelado) return;
        setRelatorio(null);
        setErro(
          error instanceof ApiError && error.message
            ? error.message
            : 'Não deu para carregar as contas que ficaram de fora. Tente de novo.',
        );
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [aberto, fonte]);

  useEffect(() => {
    if (!aberto) return;

    fecharRef.current?.focus();

    function aoTeclar(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        aoFechar();
      }
    }

    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [aberto, aoFechar]);

  const totalAvulsas = useMemo(
    () => relatorio?.itens.filter((item) => item.motivo === 'avulsa').length ?? 0,
    [relatorio],
  );

  const itensVisiveis = useMemo(() => {
    if (!relatorio) return [];
    const texto = busca.trim().toLowerCase();
    return relatorio.itens.filter((item) => {
      if (item.motivo === 'avulsa' && !mostrarAvulsas && !texto) return false;
      return !texto || textoDoItem(item).includes(texto);
    });
  }, [relatorio, busca, mostrarAvulsas]);

  if (!aberto) return null;

  const repetidas = relatorio ? relatorio.itens.length - totalAvulsas : 0;
  const ignorados = relatorio
    ? relatorio.ignorados.transferenciasPessoa + relatorio.ignorados.ruidoBancario
    : 0;

  return (
    <div className="modal-overlay" onClick={aoFechar}>
      <div
        className="modal-box modal-nao-entraram"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-nao-entraram-titulo"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="modal-nao-entraram-titulo">Contas que ficaram de fora</h2>
        <p className="nao-entraram-intro">
          {fonte === 'local'
            ? 'Contas do gerador local que o SubTracker analisou e não colocou na lista de recorrentes, com o motivo de cada uma. Nada disso é salvo.'
            : 'Lançamentos do seu banco que o SubTracker analisou e não colocou na lista de recorrentes, com o motivo de cada um.'}
        </p>

        {temBanco && temLocal && (
          <div className="nao-entraram-fonte" role="group" aria-label="De onde analisar">
            <button
              type="button"
              className={fonte === 'banco' ? 'ativo' : ''}
              onClick={() => setFonte('banco')}
            >
              Banco conectado
            </button>
            <button
              type="button"
              className={fonte === 'local' ? 'ativo' : ''}
              onClick={() => setFonte('local')}
            >
              Gerador local
            </button>
          </div>
        )}

        {carregando && (
          <p className="nao-entraram-estado">
            {fonte === 'local' ? 'Analisando o gerador local...' : 'Buscando no seu banco...'}
          </p>
        )}

        {erro && !carregando && (
          <p className="nao-entraram-estado erro" role="alert">
            {erro}
          </p>
        )}

        {relatorio && !carregando && (
          <>
            <div className="nao-entraram-resumo" role="status">
              <span>
                <strong>{relatorio.entraram}</strong> na lista
              </span>
              <span>
                <strong>{repetidas}</strong> repetidas fora da lista
              </span>
              <span>
                <strong>{totalAvulsas}</strong> avulsas
              </span>
            </div>

            <div className="nao-entraram-filtros">
              <label className="nao-entraram-busca">
                <FaSearch size={13} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Buscar..."
                  aria-label="Buscar nas contas que ficaram de fora"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                />
              </label>
              {totalAvulsas > 0 && (
                <label className="nao-entraram-opcao">
                  <input
                    type="checkbox"
                    checked={mostrarAvulsas}
                    onChange={(e) => setMostrarAvulsas(e.target.checked)}
                  />
                  Mostrar compras avulsas ({totalAvulsas})
                </label>
              )}
            </div>

            {itensVisiveis.length === 0 ? (
              <p className="nao-entraram-estado">
                {relatorio.itens.length === 0
                  ? 'Nada ficou de fora: tudo que se repete já está na lista.'
                  : 'Nenhum item com esse filtro.'}
              </p>
            ) : (
              <ul className="nao-entraram-lista">
                {itensVisiveis.map((item) => {
                  const ciclo = rotuloPeriodicidade(item.periodicidade);
                  return (
                    <li key={item.chave}>
                      <div className="nao-entraram-topo">
                        <strong title={item.nome}>{nomeParaExibicao(item.nome)}</strong>
                        <span className={`nao-entraram-motivo ${item.motivo}`}>
                          {ROTULO_MOTIVO[item.motivo]}
                        </span>
                      </div>
                      <p className="nao-entraram-texto">{item.motivoTexto}</p>
                      <div className="nao-entraram-meta">
                        <span>{formatarDinheiro(item.valor)}</span>
                        <span>
                          {item.ocorrencias} {item.ocorrencias === 1 ? 'cobrança' : 'cobranças'}
                        </span>
                        <span>última em {formatarData(item.ultimaCobranca)}</span>
                        {ciclo && <span>{ciclo}</span>}
                        <span>{rotuloCategoria(item.categoria)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {ignorados > 0 && (
              <p className="nao-entraram-rodape">
                Também foram ignorados {relatorio.ignorados.transferenciasPessoa} PIX/TED para
                pessoas e {relatorio.ignorados.ruidoBancario} pagamentos de fatura ou boleto, que
                são movimentações e não contas.
              </p>
            )}
          </>
        )}

        <div className="modal-botoes">
          <button ref={fecharRef} className="btn-cancelar" type="button" onClick={aoFechar}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
