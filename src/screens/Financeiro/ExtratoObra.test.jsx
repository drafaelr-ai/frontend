import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { fetchWithAuth } from '../../auth/fetchWithAuth';
import ExtratoObra from './ExtratoObra';

jest.mock('../../auth/fetchWithAuth', () => ({ fetchWithAuth: jest.fn() }));

const resumo = rotulo => screen.getByText(
    (_, elemento) => Boolean(within(elemento).queryByText(rotulo, { selector: 'dt' })),
    { selector: 'dl > div' },
);

const obra = { id: 17, nome: 'Reforma do Galpão' };
const historico = [
    { id: 'lanc-1', tipo_registro: 'lancamento', lancamento_id: 1, descricao: 'Pintura',
        data: '2026-12-01', valor_total: 300, valor_pago: 300, status: 'Pago' },
    { id: 'serv-pag-9', tipo_registro: 'pagamento_servico', pagamento_id: 9, descricao: 'Instalação elétrica',
        valor_total: 500, valor_pago: 125, status: 'A Pagar' },
];

it('mostra pagos, parciais e pendentes juntos sem repetir o mesmo pagamento', async () => {
    fetchWithAuth.mockResolvedValueOnce({ ok: true, json: async () => ({
        lancamentos: [
            { id: 'pagamento_servico:9', tipo: 'pagamento_servico', nome: 'Elétrica', total_centavos: 37500,
                data_vencimento: '2026-12-03', fornecedor: 'Fornecedor A' },
            { id: 'boleto:21', tipo: 'boleto', nome: 'Aluguel do equipamento', total_centavos: 15500,
                data_vencimento: '2026-12-09', fornecedor: 'Locação Araújo' },
        ],
    }) });
    render(<ExtratoObra obra={obra} historico={historico} />);

    const tabela = await screen.findByRole('table', { name: 'Lançamentos da obra' });
    expect(fetchWithAuth.mock.calls[0][0]).toMatch(/lancamentos\?obra_id=17$/);
    expect(within(tabela).getAllByRole('row')).toHaveLength(4);
    const pintura = within(tabela).getByRole('row', { name: /Pintura/ });
    expect(within(pintura).getByRole('cell', { name: 'Pago' })).toBeInTheDocument();
    const parcial = within(tabela).getByRole('row', { name: /Instalação elétrica/ });
    expect(within(parcial).getByRole('cell', { name: 'Parcial' })).toBeInTheDocument();
    expect(parcial).toHaveTextContent('R$ 125,00');
    expect(parcial).toHaveTextContent('R$ 375,00');
    expect(resumo('Total pago')).toHaveTextContent('R$ 425,00');
    expect(resumo('Saldo em aberto')).toHaveTextContent('R$ 530,00');

    fireEvent.change(screen.getByLabelText('Situação'), { target: { value: 'abertos' } });
    expect(within(tabela).queryByText('Pintura')).not.toBeInTheDocument();
    expect(within(tabela).getByText('Instalação elétrica')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Buscar lançamento'), { target: { value: 'Araujo' } });
    expect(within(tabela).getAllByRole('row')).toHaveLength(2);
    expect(within(tabela).getByText('Aluguel do equipamento')).toBeInTheDocument();
});

it('avisa quando a consulta falha e recarrega o extrato ao tentar novamente', async () => {
    fetchWithAuth.mockResolvedValueOnce({ ok: false, json: async () => ({ erro: 'Consulta indisponível.' }) });
    fetchWithAuth.mockResolvedValueOnce({ ok: true, json: async () => ({ lancamentos: [] }) });
    render(<ExtratoObra obra={obra} historico={historico} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Consulta indisponível.');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Pintura')).toBeInTheDocument();
});
