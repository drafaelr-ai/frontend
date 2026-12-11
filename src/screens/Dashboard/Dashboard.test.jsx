import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { AuthContext } from '../../auth/AuthContext';
import { fetchWithAuth } from '../../auth/fetchWithAuth';
import Dashboard from './index';

jest.mock('../../auth/fetchWithAuth', () => ({ fetchWithAuth: jest.fn() }));
jest.mock('../../layout/NotificacoesDropdown', () => () => null);

function resposta(dados) {
    return Promise.resolve({ ok: true, json: async () => dados });
}

it('separa o Dashboard de Obras e calcula o resumo para o mês escolhido', async () => {
    window.history.replaceState(null, '', '/');
    fetchWithAuth.mockImplementation(url => {
        const caminho = new URL(url);
        if (caminho.pathname === '/home/alertas') return resposta({ pendencias: [] });
        if (caminho.pathname === '/obras') return resposta([{ id: 7, nome: 'Casa de teste' }]);
        if (caminho.pathname === '/obras/7') {
            return resposta({
                sumarios: { orcamento_total: 500, valores_pagos: 625 },
                historico_unificado: [{ descricao: 'Boleto de energia', data: '2026-12-10' }],
            });
        }
        const competencia = caminho.searchParams.get('competencia');
        return resposta({
            competencia,
            kpis: { alimentacao_mes: competencia === '2026-08' ? 168 : 0, combustivel_mes: 30 },
        });
    });

    render(
        <AuthContext.Provider value={{ user: { username: 'Diego' } }}>
            <Dashboard />
        </AuthContext.Provider>
    );

    expect(await screen.findByRole('heading', { name: 'Atividade recente' })).toBeVisible();
    expect(screen.getByText('Boleto de energia')).toBeVisible();
    expect(screen.queryByText('Total já pago')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Mês de referência'), { target: { value: '2026-08' } });
    expect(await screen.findByText(/R\$\s*168,00/)).toBeVisible();

    act(() => {
        window.history.pushState(null, '', '#obras');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
    });

    expect(screen.getByRole('heading', { name: 'Visão geral das obras' })).toBeVisible();
    expect(screen.getByText('Total já pago')).toBeVisible();
    expect(screen.getByText(/R\$\s*625,00/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Extrato de Casa de teste' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Atividade recente' })).not.toBeInTheDocument();
    window.history.replaceState(null, '', '/');
});
