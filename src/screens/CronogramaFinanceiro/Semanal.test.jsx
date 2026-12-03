import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AuthContext } from '../../auth/AuthContext';
import { fetchWithAuth } from '../../auth/fetchWithAuth';
import CronogramaFinanceiroSemanal from './Semanal';

jest.mock('../../auth/fetchWithAuth', () => ({ fetchWithAuth: jest.fn() }));
jest.mock('../Dashboard/components/DashboardHeader', () => () => null);
jest.mock('../../utils/notify', () => ({ notify: { success: jest.fn() } }));

afterEach(() => window.history.replaceState(null, '', '/'));

it('monta e agrupa itens na previsão semanal, preservando a soma e a previsão individual', async () => {
    let pintura = { id: 1, nome: 'Pintura', total_centavos: 110000, saldo_centavos: 100000, pago_centavos: 10000, previsao: null };
    const material = { id: 2, nome: 'Materiais', total_centavos: 25000, saldo_centavos: 25000, pago_centavos: 0, previsao: null };
    let grupo;
    const sucesso = dados => ({ ok: true, json: async () => dados });
    fetchWithAuth.mockImplementation(async (url, options) => {
        if (url.includes('/obras?')) return sucesso([{ id: 9, nome: 'Galpão' }]);
        if (url.endsWith('/previsao-financeira/lancamentos')) return sucesso({ lancamentos: [] });
        if (url.endsWith('/semanal')) return sucesso({ servicos: [pintura, material], grupos: [] });
        if (url.endsWith('/servicos/1')) {
            pintura = { ...pintura, previsao: JSON.parse(options.body) };
            return sucesso(pintura);
        }
        if (url.endsWith('/grupos')) {
            grupo = { ...JSON.parse(options.body), id: 1, total_centavos: 135000, saldo_centavos: 125000, pago_centavos: 10000, previsao: null };
            return sucesso(grupo);
        }
        if (url.endsWith('/grupos/1/previsao')) {
            grupo = { ...grupo, previsao: options.method === 'DELETE' ? null : JSON.parse(options.body) };
            return sucesso(grupo);
        }
        throw Error(url);
    });

    render(<AuthContext.Provider value={{ onBackToSelector: jest.fn() }}>
        <CronogramaFinanceiroSemanal />
    </AuthContext.Provider>);
    await screen.findByRole('option', { name: 'Galpão' });
    fireEvent.click(screen.getByRole('button', { name: 'Serviços das obras' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Obra' }), { target: { value: '9' } });
    const abaSemanal = await screen.findByRole('button', { name: 'Previsão semanal' });
    fireEvent.click(abaSemanal);
    fireEvent.click(screen.getByRole('button', { name: 'Montar cronograma' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Programar Pintura' }));
    expect(screen.getByText('Saldo a pagar').parentElement).toHaveTextContent('R$ 1.000,00');
    fireEvent.change(screen.getByLabelText('Início da previsão'), { target: { value: '2026-12-02' } });
    fireEvent.change(screen.getByLabelText('Valor semanal (R$)'), { target: { value: '300' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar previsão' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(pintura.previsao.semana_inicio).toBe('2026-12-02');

    fireEvent.click(screen.getByRole('button', { name: 'Agrupar itens' }));
    const modal = within(screen.getByRole('dialog'));
    fireEvent.change(modal.getByLabelText('Nome do grupo'), { target: { value: 'Serviço X' } });
    fireEvent.click(modal.getByRole('checkbox', { name: /Pintura/ }));
    fireEvent.click(modal.getByRole('checkbox', { name: /Materiais/ }));
    expect(modal.getByRole('status')).toHaveTextContent('R$ 1.250,00');
    fireEvent.click(modal.getByRole('button', { name: 'Criar grupo' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('Total programado').parentElement).toHaveTextContent('R$ 1.000,00');

    fireEvent.click(screen.getByRole('button', { name: 'Programar desembolso' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Programar Serviço X' }));
    fireEvent.change(screen.getByLabelText('Início da previsão'), { target: { value: '2026-12-03' } });
    fireEvent.change(screen.getByLabelText('Valor semanal (R$)'), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar previsão' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(abaSemanal).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Total programado').parentElement).toHaveTextContent('R$ 1.250,00');
    const semana = screen.getByText('30/11/2026 a 06/12/2026');
    fireEvent.click(semana);
    expect(within(semana.closest('details')).getByText('Semana 1')).toBeInTheDocument();
    expect(within(semana.closest('details')).getByText('03/12/2026')).toBeInTheDocument();
    expect(screen.queryByText('Pintura')).not.toBeInTheDocument();
    fireEvent.click(within(semana.closest('details')).getByRole('button', { name: 'Editar previsão de Serviço X' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover previsão' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar remoção' }));
    await waitFor(() => expect(screen.getByText('Total programado').parentElement).toHaveTextContent('R$ 1.000,00'));
});
