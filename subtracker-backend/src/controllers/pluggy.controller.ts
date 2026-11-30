import type { NextFunction, Request, Response } from 'express';
import PluggyService from '../services/pluggy.service';
import ImportacaoService from '../services/importacao.service';
import { hojeIso } from '../utils/heuristica.recorrencia';
import { sandboxApiAtiva } from '../utils/ambiente';

function obterItemId(params: Request['params']): string | null {
  const itemId = params.itemId;
  return typeof itemId === 'string' ? itemId : null;
}

const PluggyController = {
  async getConnectToken(_req: Request, res: Response) {
    try {
      const token = await PluggyService.generateConnectToken();

      res.json({
        mensagem: 'Token gerado com sucesso!',
        accessToken: token,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro desconhecido';
      console.error('[PLUGGY] Erro ao gerar connect token:', message);
      res.status(500).json({ erro: 'Não foi possível conectar ao banco agora. Tente de novo.' });
    }
  },

  async importarAssinaturas(req: Request, res: Response, next: NextFunction) {
    try {
      const itemId = obterItemId(req.params);

      if (!itemId) {
        res.status(400).json({ erro: 'itemId é obrigatório' });
        return;
      }

      const resultado = await ImportacaoService.importarAssinaturas(itemId);
      res.status(201).json(resultado);
    } catch (error) {
      next(error);
    }
  },

  async sincronizar(_req: Request, res: Response, next: NextFunction) {
    try {
      const resultado = await ImportacaoService.sincronizarSalva();
      res.json(resultado);
    } catch (error) {
      next(error);
    }
  },

  async statusConexao(_req: Request, res: Response, next: NextFunction) {
    try {
      const status = await ImportacaoService.statusConexao();
      res.json(status);
    } catch (error) {
      next(error);
    }
  },

  async desconectar(_req: Request, res: Response, next: NextFunction) {
    try {
      const status = await ImportacaoService.desconectar();
      res.json(status);
    } catch (error) {
      next(error);
    }
  },

  async faturaMesAtual(req: Request, res: Response, next: NextFunction) {
    try {
      const mesBruto = typeof req.query.mes === 'string' ? req.query.mes.trim() : '';
      const mesChave = /^\d{4}-\d{2}$/.test(mesBruto) ? mesBruto : null;
      const fatura = await ImportacaoService.faturaMesAtual(mesChave);
      res.json(fatura);
    } catch (error) {
      next(error);
    }
  },

  async contasQueNaoEntraram(req: Request, res: Response, next: NextFunction) {
    try {
      const pedidoLocal = req.query.origem === 'local';
      if (pedidoLocal && !sandboxApiAtiva()) {
        res.status(404).json({ erro: 'Gerador local desativado neste ambiente.' });
        return;
      }

      const relatorio = await ImportacaoService.contasQueNaoEntraram(pedidoLocal ? 'local' : 'banco');
      res.set('Cache-Control', 'no-store');
      res.json(relatorio);
    } catch (error) {
      next(error);
    }
  },

  async exportarExtrato(_req: Request, res: Response, next: NextFunction) {
    try {
      if (!ImportacaoService.exportacaoAtiva()) {
        res.status(404).json({ erro: 'A exportação do extrato está desativada.' });
        return;
      }

      const csv = await ImportacaoService.exportarExtratoCsv();
      const hoje = hojeIso();
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="subtracker-extrato-${hoje}.csv"`);
      res.send(csv);
    } catch (error) {
      next(error);
    }
  },
};

export default PluggyController;
