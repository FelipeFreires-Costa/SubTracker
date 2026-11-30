import type {
  ConexaoPluggyStatus,
  ConnectTokenResponse,
  FaturaMesAtual,
  ImportarPluggyResponse,
  RelatorioAvaliacaoHeuristica,
  RelatorioNaoEntraram,
} from '../types/Conta';
import { apiDownload, apiRequest } from './apiClient';

export const pluggyService = {
  obterConnectToken(): Promise<ConnectTokenResponse> {
    return apiRequest<ConnectTokenResponse>('/connect-token');
  },

  statusConexao(): Promise<ConexaoPluggyStatus> {
    return apiRequest<ConexaoPluggyStatus>('/pluggy/conexao');
  },

  importarAssinaturas(itemId: string): Promise<ImportarPluggyResponse> {
    return apiRequest<ImportarPluggyResponse>(`/pluggy/importar/${itemId}`, {
      method: 'POST',
    });
  },

  sincronizar(): Promise<ImportarPluggyResponse> {
    return apiRequest<ImportarPluggyResponse>('/pluggy/sincronizar', {
      method: 'POST',
    });
  },

  desconectar(): Promise<ConexaoPluggyStatus> {
    return apiRequest<ConexaoPluggyStatus>('/pluggy/conexao', {
      method: 'DELETE',
    });
  },

  contasQueNaoEntraram(fonte: 'banco' | 'local' = 'banco'): Promise<RelatorioNaoEntraram> {
    const query = fonte === 'local' ? '?origem=local' : '';
    return apiRequest<RelatorioNaoEntraram>(`/pluggy/nao-entraram${query}`);
  },

  avaliacaoHeuristica(): Promise<RelatorioAvaliacaoHeuristica> {
    return apiRequest<RelatorioAvaliacaoHeuristica>('/heuristica/avaliacao');
  },

  faturaMesAtual(mesChave?: string | null): Promise<FaturaMesAtual> {
    const query = mesChave ? `?mes=${encodeURIComponent(mesChave)}` : '';
    return apiRequest<FaturaMesAtual>(`/pluggy/fatura${query}`);
  },

  baixarExtrato(): Promise<void> {
    const hoje = new Date().toISOString().slice(0, 10);
    return apiDownload('/pluggy/extrato.csv', `subtracker-extrato-${hoje}.csv`);
  },

  importarSandbox(): Promise<ImportarPluggyResponse> {
    return apiRequest<ImportarPluggyResponse>('/sandbox/importar', {
      method: 'POST',
    });
  },
};
