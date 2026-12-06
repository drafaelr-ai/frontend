import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AuthContext } from '../../auth/AuthContext';
import { fetchWithAuth } from '../../auth/fetchWithAuth';
import CronogramaFinanceiroSemanal from './Semanal';

jest.mock('../../auth/fetchWithAuth', () => ({ fetchWithAuth: jest.fn() }));
jest.mock('../Dashboard/components/DashboardHeader', () => () => null);
jest.mock('../../utils/notify', () => ({ notify: { success: jest.fn() } }));

afterEach(() => window.history.replaceState(null, '', '/'));

const resumo = rotulo => screen.getByText(
    (_, elemento) => Boolean(within(elemento).queryByText(rotulo, { selector: 'dt' })),
    { selector: 'dl > div' },
);

it('programa datas independentes, informa o saldo e remove apenas o desembolso escolhido', async () => {
    let desembolsos = [];
    let id = 0;
    const sucesso = dados => ({ ok: true, json: async () => dados });
    const estado = () => {
        const programado = desembolsos.reduce((total, item) => total + item.valor_centavos, 0);
        return sucesso({
            servicos: [{
                id: 1, nome: 'Pintura', total_centavos: 110000, saldo_centavos: 100000, pago_centavos: 10000,
                desembolsos, programado_centavos: programado, residual_centavos: 100000 - programado,
            }],
            grupos: [],
        });
    };
    fetchWithAuth.mockImplementation(async (url, options) => {
        if (url.includes('/obras?')) return sucesso([{ id: 9, nome: 'Galpão' }]);
        if (url.endsWith('/previsao-financeira/lancamentos')) return sucesso({ lancamentos: [] });
        if (url.endsWith('/semanal')) return estado();
        if (url.endsWith('/desembolsos') && options.method === 'POST') {
            const { data, valor_centavos } = JSON.parse(options.body);
            desembolsos = [...desembolsos, { id: ++id, data, valor_centavos }];
            return estado();
        }
        if (options.method === 'DELETE') {
            const removido = Number(url.split('/').at(-1));
            desembolsos = desembolsos.filter(desembolso => desembolso.id !== removido);
            return estado();
        }
        throw Error(url);
    });

    render(<AuthContext.Provider value={{ onBackToSelector: jest.fn() }}>
        <CronogramaFinanceiroSemanal />
    </AuthContext.Provider>);
    await screen.findByRole('option', { name: 'Galpão' });
    fireEvent.click(screen.getByRole('button', { name: 'Serviços das obras' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Obra' }), { target: { value: '9' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Previsão semanal' }));

    async function programar(dia, valor, saldo) {
        fireEvent.click(screen.getByRole('button', { name: 'Programar desembolso' }));
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Programar Pintura' }));
        const editor = within(screen.getByRole('dialog', { name: 'Programar desembolso' }));
        expect(editor.getByText(
            (_, elemento) => Boolean(within(elemento).queryByText('Saldo disponível para programar')),
            { selector: 'form > div' },
        )).toHaveTextContent(saldo);
        expect(screen.getByLabelText('Data do desembolso')).toHaveValue('');
        fireEvent.change(screen.getByLabelText('Data do desembolso'), { target: { value: dia } });
        fireEvent.change(screen.getByLabelText('Valor do desembolso (R$)'), { target: { value: valor } });
        fireEvent.click(screen.getByRole('button', { name: 'Salvar desembolso' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    }

    await programar('2026-12-02', '300', 'R$ 1.000,00');
    expect(screen.getByText('Semana 1')).toBeInTheDocument();
    expect(screen.queryByText('Semana 2')).not.toBeInTheDocument();
    await programar('2026-12-09', '200', 'R$ 700,00');
    await programar('2026-12-23', '100', 'R$ 500,00');
    expect(screen.queryByText('14/12/2026 a 20/12/2026')).not.toBeInTheDocument();
    expect(screen.queryByText('Semana 4')).not.toBeInTheDocument();
    await programar('2026-12-30', '150', 'R$ 400,00');
    expect(resumo('Total programado')).toHaveTextContent('R$ 750,00');
    const programacoes = fetchWithAuth.mock.calls
        .filter(([url, options]) => url.endsWith('/desembolsos') && options?.method === 'POST')
        .map(([, options]) => JSON.parse(options.body));
    expect(programacoes).toEqual([
        { tipo: 'servico', item_id: 1, data: '2026-12-02', valor_centavos: 30000 },
        { tipo: 'servico', item_id: 1, data: '2026-12-09', valor_centavos: 20000 },
        { tipo: 'servico', item_id: 1, data: '2026-12-23', valor_centavos: 10000 },
        { tipo: 'servico', item_id: 1, data: '2026-12-30', valor_centavos: 15000 },
    ]);

    const quartaSemana = screen.getAllByRole('group')
        .find(grupo => within(grupo).queryByText('Semana 4'));
    expect(quartaSemana).toBeInTheDocument();
    fireEvent.click(within(quartaSemana).getByText('Semana 4'));
    fireEvent.click(within(quartaSemana).getByRole('button', { name: 'Editar desembolso de Pintura em 30/12/2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover desembolso' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar remoção' }));
    await waitFor(() => expect(screen.queryByText('Semana 4')).not.toBeInTheDocument());
    expect(screen.getByText('Semana 1')).toBeInTheDocument();
    expect(screen.getByText('Semana 2')).toBeInTheDocument();
    expect(screen.getByText('Semana 3')).toBeInTheDocument();
    expect(resumo('A programar')).toHaveTextContent('R$ 400,00');
    expect(desembolsos.map(item => item.data)).toEqual(['2026-12-02', '2026-12-09', '2026-12-23']);
});
