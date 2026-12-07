import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import AbastecimentoPublico from './index';
import { prepareFuelReceiptUpload } from './prepareUpload';

jest.mock('./prepareUpload', () => ({ prepareFuelReceiptUpload: jest.fn() }));

const resposta = dados => ({ ok: true, json: async () => dados });
const fetchOriginal = global.fetch;

afterEach(() => {
    global.fetch = fetchOriginal;
});

it('mantém o posto autorizado quando o cupom traz outro nome', async () => {
    const arquivo = new File(['comprovante'], 'cupom.jpg', { type: 'image/jpeg' });
    prepareFuelReceiptUpload.mockResolvedValue(arquivo);
    const consultar = jest.fn()
        .mockResolvedValueOnce(resposta({
            status: 'pendente', veiculo_placa: 'ABC1A23', posto_fixo: true, posto_id: 6, posto: 'Tempus',
        }))
        .mockResolvedValueOnce(resposta({
            dados: { posto: 'OUTRO POSTO', litros: 20, valor_total: 120, km: 10000 },
        }))
        .mockResolvedValueOnce(resposta({ resumo: { posto: 'Tempus', litros: 20, valor_total: 120 } }));
    global.fetch = consultar;

    render(<AbastecimentoPublico token="link-de-teste" />);
    const posto = await screen.findByLabelText('Posto autorizado');
    expect(posto).toHaveValue('Tempus');
    expect(posto).toHaveAttribute('readonly');
    fireEvent.change(screen.getByLabelText('Foto ou PDF do comprovante'), { target: { files: [arquivo] } });
    await screen.findByText(/O cupom indica OUTRO POSTO/);
    expect(posto).toHaveValue('Tempus');

    fireEvent.click(screen.getByRole('button', { name: 'Enviar abastecimento' }));
    await screen.findByText(/Abastecimento registrado/i);
    const carga = JSON.parse(consultar.mock.calls[2][1].body);
    expect(carga).toMatchObject({ litros: '20,00', valor_total: '120,00' });
    expect(carga).not.toHaveProperty('posto_id');
});
