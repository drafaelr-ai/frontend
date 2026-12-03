import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { DetalheVeiculo } from './VeiculosFrota';
import { frotaApi } from './frotaApi';
import { logger } from '../../utils/logger';

jest.mock('./frotaApi', () => ({
    frotaApi: {
        documentos: jest.fn(),
        editarVeiculo: jest.fn(),
        criarDocumento: jest.fn(),
        editarDocumento: jest.fn(),
    },
}));

jest.mock('../../utils/notify', () => ({
    notify: { success: jest.fn(), error: jest.fn(), warning: jest.fn() },
    confirmDialog: jest.fn(),
}));

describe('DetalheVeiculo', () => {
    const montar = () => render(
        <DetalheVeiculo
            veiculo={{
                id: 8, placa: 'ABC1D23', modelo: 'Doblo', marca: 'Fiat',
                tipo: 'carro', status: 'ativo', km_atual: 84808,
            }}
            obras={[]}
            imoveis={[]}
            condutores={[]}
            onVoltar={jest.fn()}
            onChanged={jest.fn()}
        />
    );

    beforeEach(() => {
        jest.clearAllMocks();
        frotaApi.documentos.mockResolvedValue([]);
    });

    it('oferece edição do cadastro dentro do detalhe', async () => {
        montar();

        await screen.findByText('Nenhum documento.');
        fireEvent.click(screen.getByRole('button', { name: 'Editar veículo' }));
        expect(screen.getByRole('heading', { name: 'Editar veículo' })).toBeInTheDocument();
        expect(screen.getByDisplayValue('Doblo')).toBeInTheDocument();
    });

    it('anexa um PDF ao veículo pelo atalho e exibe o documento ao recarregar', async () => {
        frotaApi.criarDocumento.mockImplementation(async () => {
            const documento = { id: 7, tipo: 'crlv', arquivo_url: 'documentos/crlv.pdf' };
            frotaApi.documentos.mockResolvedValue([documento]);
            return documento;
        });
        montar();
        await screen.findByText('Nenhum documento.');
        fireEvent.click(screen.getByRole('button', { name: 'Anexar documento' }));
        const modal = within(screen.getByRole('dialog'));
        fireEvent.click(modal.getByRole('button', { name: 'Salvar anexo' }));
        expect(modal.getByRole('alert')).toHaveTextContent('Selecione o arquivo');

        const arquivo = new File(['%PDF-1.7'], 'crlv.pdf', { type: 'application/pdf' });
        fireEvent.change(modal.getByLabelText('Arquivo'), { target: { files: [arquivo] } });
        fireEvent.click(modal.getByRole('button', { name: 'Salvar anexo' }));
        expect(await screen.findByRole('button', { name: 'Abrir' })).toBeInTheDocument();
        const [veiculo, corpo, multipart] = frotaApi.criarDocumento.mock.calls[0];
        expect(veiculo).toBe(8);
        expect(corpo.get('arquivo').name).toBe('crlv.pdf');
        expect(corpo.get('tipo')).toBe('crlv');
        expect(multipart).toBe(true);
    });

    it('mantém o arquivo selecionado se falhar o anexo a um documento existente', async () => {
        frotaApi.documentos.mockResolvedValue([{ id: 7, tipo: 'crlv' }]);
        frotaApi.editarDocumento.mockRejectedValueOnce(new Error('Tente novamente.')).mockResolvedValueOnce({ id: 7 });
        const logErro = jest.spyOn(logger, 'error').mockImplementation(() => {});
        try {
            montar();
            fireEvent.click(await screen.findByRole('button', { name: 'Anexar', exact: true }));
            const modal = within(screen.getByRole('dialog'));
            const arquivo = new File(['%PDF-1.7'], 'crlv.pdf', { type: 'application/pdf' });
            fireEvent.change(modal.getByLabelText('Arquivo'), { target: { files: [arquivo] } });
            fireEvent.click(modal.getByRole('button', { name: 'Salvar anexo' }));
            expect(await modal.findByRole('alert')).toHaveTextContent('Tente novamente.');
            fireEvent.click(modal.getByRole('button', { name: 'Salvar anexo' }));
            expect(await screen.findByRole('button', { name: 'Anexar', exact: true })).toBeInTheDocument();
            const [id, corpo] = frotaApi.editarDocumento.mock.calls[1];
            expect(id).toBe(7);
            expect([...corpo.keys()]).toEqual(['arquivo']);
        } finally {
            logErro.mockRestore();
        }
    });
});
