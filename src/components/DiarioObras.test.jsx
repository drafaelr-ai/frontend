import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import DiarioObras from './DiarioObras';
import { fetchWithAuth } from '../auth/fetchWithAuth';
import { compressImages } from '../utils/imageCompression';

jest.mock('../auth/fetchWithAuth', () => ({ fetchWithAuth: jest.fn() }));
jest.mock('../utils/imageCompression', () => ({ compressImages: jest.fn() }));
jest.mock('../utils/notify', () => ({ notify: { success: jest.fn(), error: jest.fn() } }));
jest.mock('../utils/logger', () => ({ logger: { debug: jest.fn(), error: jest.fn() } }));

const resposta = (dados) => ({ ok: true, json: async () => dados });
const foto = new File(['foto'], 'camera.jpg', { type: 'image/jpeg' });
const pdf = new File(['pdf'], 'relatorio.pdf', { type: 'application/pdf' });
const entrada = { id: 13, titulo: 'Fundação', data: '2026-12-09', imagens: [] };

beforeEach(() => {
    fetchWithAuth.mockReset();
    compressImages.mockImplementation(async ([arquivo]) => [{
        nome: arquivo.name, base64: `data:${arquivo.type};base64,YWJj`
    }]);
});

function escolherAnexos() {
    const camera = screen.getByLabelText('Foto da câmera');
    const arquivos = screen.getByLabelText('Fotos ou PDFs do celular');
    expect(camera).toHaveAttribute('capture', 'environment');
    expect(camera).toHaveAttribute('accept', 'image/*');
    expect(arquivos).not.toHaveAttribute('capture');
    expect(arquivos).toHaveAttribute('multiple');

    const abrirCamera = jest.spyOn(camera, 'click').mockImplementation(() => {});
    fireEvent.click(screen.getByRole('button', { name: 'Tirar foto' }));
    expect(abrirCamera).toHaveBeenCalledTimes(1);
    fireEvent.change(camera, { target: { files: [foto] } });
    fireEvent.change(arquivos, { target: { files: [pdf] } });
    expect(screen.getByText(foto.name)).toBeVisible();
    expect(screen.getByText(pdf.name)).toBeVisible();
}

it('anexa foto da câmera e PDF a uma nova entrada', async () => {
    fetchWithAuth
        .mockResolvedValueOnce(resposta({ entradas: [] }))
        .mockResolvedValueOnce(resposta({ entrada }))
        .mockResolvedValueOnce(resposta({}))
        .mockResolvedValueOnce(resposta({}))
        .mockResolvedValueOnce(resposta({ entradas: [entrada] }));

    render(<DiarioObras obraId={5} obraNome="Obra teste" embedded />);
    await screen.findByText('Nenhuma entrada encontrada.');
    fireEvent.click(screen.getByRole('button', { name: 'Nova Entrada' }));
    fireEvent.change(screen.getByPlaceholderText('Ex: Fundação concluída'), { target: { value: entrada.titulo } });
    escolherAnexos();
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));

    expect(await screen.findByText(entrada.titulo)).toBeVisible();
    const envios = fetchWithAuth.mock.calls.filter(([url]) => url.endsWith('/diario/13/imagens'));
    expect(envios.map(([, init]) => JSON.parse(init.body))).toEqual([
        { nome: foto.name, base64: 'YWJj', legenda: '' },
        { nome: pdf.name, base64: 'YWJj', legenda: '' },
    ]);
});

it('mostra a foto anexada aos detalhes e mantém disponível só o arquivo cujo envio falhou', async () => {
    const atualizada = { ...entrada, imagens: [{ id: 32, arquivo_nome: foto.name }] };
    fetchWithAuth.mockImplementation(async (url, init) => {
        if (url.endsWith('/diario/13/imagens')) {
            return JSON.parse(init.body).nome === foto.name ? resposta({}) : { ok: false };
        }
        if (url.endsWith('/diario/imagens/32')) return resposta({ arquivo_base64: 'YWJj' });
        return resposta({ entradas: [entrada] });
    });

    render(<DiarioObras obraId={5} obraNome="Obra teste" embedded />);
    fireEvent.click(await screen.findByText(entrada.titulo));
    escolherAnexos();

    fetchWithAuth.mockImplementationOnce(async () => resposta({}))
        .mockImplementationOnce(async () => ({ ok: false }))
        .mockImplementationOnce(async () => resposta({ entradas: [atualizada] }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar 2 arquivo(s)' }));

    const imagem = await screen.findByRole('img', { name: foto.name });
    expect(imagem).toHaveAttribute('src', 'data:image/jpeg;base64,YWJj');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enviar 1 arquivo(s)' })).toBeEnabled());
    expect(screen.queryByRole('button', { name: `Remover ${foto.name}` })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Remover ${pdf.name}` })).toBeEnabled();
});

it('repete o envio que falhou sem criar outra entrada no diário', async () => {
    fetchWithAuth
        .mockResolvedValueOnce(resposta({ entradas: [] }))
        .mockResolvedValueOnce(resposta({ entrada }))
        .mockResolvedValueOnce({ ok: false })
        .mockResolvedValueOnce(resposta({ entradas: [entrada] }))
        .mockResolvedValueOnce(resposta({ entrada }))
        .mockResolvedValueOnce(resposta({}))
        .mockResolvedValueOnce(resposta({ entradas: [entrada] }));

    render(<DiarioObras obraId={5} obraNome="Obra teste" embedded />);
    await screen.findByText('Nenhuma entrada encontrada.');
    fireEvent.click(screen.getByRole('button', { name: 'Nova Entrada' }));
    fireEvent.change(screen.getByPlaceholderText('Ex: Fundação concluída'), { target: { value: entrada.titulo } });
    fireEvent.change(screen.getByLabelText('Foto da câmera'), { target: { files: [foto] } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));

    await screen.findByText(/A entrada foi salva/);
    expect(screen.getByText(foto.name)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Tirar foto' })).not.toBeInTheDocument());

    const gravacoes = fetchWithAuth.mock.calls.filter(([url, init]) => init?.method && !url.endsWith('/imagens'));
    expect(gravacoes.map(([url, init]) => [new URL(url).pathname, init.method])).toEqual([
        ['/obras/5/diario', 'POST'], ['/diario/13', 'PUT'],
    ]);
});
