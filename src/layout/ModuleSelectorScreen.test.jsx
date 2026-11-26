import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import ModuleSelectorScreen from './ModuleSelectorScreen';
import { fetchWithAuth } from '../auth/fetchWithAuth';


jest.mock('../auth/fetchWithAuth', () => ({ fetchWithAuth: jest.fn() }));
jest.mock('../utils/notify', () => ({ notify: { error: jest.fn() } }));

describe('ModuleSelectorScreen', () => {
    it('mostra Financeiro e Planejamento como modulos principais', async () => {
        // Este teste cobre somente a escolha de modulos. Mantemos o painel de
        // alertas pendente para nao introduzir uma atualizacao assincrona alheia.
        fetchWithAuth.mockReturnValue(new Promise(() => {}));
        const onSelectModule = jest.fn();
        render(
            <ModuleSelectorScreen
                user={{ username: 'Diego', role: 'master' }}
                allowedModules={['obras', 'financeiro', 'planejamento']}
                onSelectModule={onSelectModule}
            />
        );

        expect(screen.getByText('Financeiro')).toBeInTheDocument();
        expect(screen.getByText('Planejamento')).toBeInTheDocument();
        fireEvent.click(screen.getByLabelText('Conta de Diego'));
        expect(screen.getByRole('button', { name: 'Instalar no computador' })).toBeInTheDocument();

        fireEvent.click(screen.getByText('Financeiro'));
        expect(onSelectModule).toHaveBeenCalledWith('financeiro');
    });

    it('mostra apenas módulos permitidos e usa o primeiro como destaque quando Obras não está liberado', () => {
        fetchWithAuth.mockReturnValue(new Promise(() => {}));
        const onSelectModule = jest.fn();
        render(
            <ModuleSelectorScreen
                user={{ username: 'Diego', role: 'comum' }}
                allowedModules={['frota', 'solicitacoes']}
                onSelectModule={onSelectModule}
            />
        );

        const modulos = screen.getByRole('region', { name: 'Módulos' });
        expect(within(modulos).queryByText('Obras')).not.toBeInTheDocument();
        fireEvent.click(within(modulos).getByRole('button', { name: 'Entrar em Frota' }));
        expect(onSelectModule).toHaveBeenCalledWith('frota');
        fireEvent.click(within(modulos).getByRole('button', { name: /Solicitações/ }));
        expect(onSelectModule).toHaveBeenLastCalledWith('solicitacoes');
    });

    it('abre pendências reais, preserva a navegação e permite fechar a lista', async () => {
        const alerta = { modulo: 'admin', descricao: 'Aluguel', valor: 150, situacao: 'vencido', dias: -1 };
        fetchWithAuth.mockImplementation(url => Promise.resolve({
            ok: true,
            json: async () => url.endsWith('/home/alertas')
                ? { resumo: { admin: { qtd: 1, vencidos: 1 } }, pendencias: [alerta] }
                : { count: 0 },
        }));
        const onSelectModule = jest.fn();
        render(<ModuleSelectorScreen user={{ username: 'Diego' }} onSelectModule={onSelectModule} />);

        const abrir = await screen.findByRole('button', { name: 'Ver pendências' });
        expect(abrir).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByRole('button', { name: /Aluguel/ })).not.toBeInTheDocument();
        fireEvent.click(abrir);
        fireEvent.click(screen.getByRole('button', { name: /Exportar pendências/ }));
        expect(screen.getByRole('button', { name: 'Só vencidas' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Aluguel/ }));
        expect(onSelectModule).toHaveBeenCalledWith('admin');
        fireEvent.click(screen.getByRole('button', { name: 'Ocultar pendências' }));
        expect(screen.queryByRole('button', { name: /Aluguel/ })).not.toBeInTheDocument();
    });
});
