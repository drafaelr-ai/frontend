import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import DiarioObras from './DiarioObras';
import { fetchWithAuth, fetchWithAuthTimeout } from '../auth/fetchWithAuth';
import { compressImages } from '../utils/imageCompression';
import { notify } from '../utils/notify';

jest.mock('../auth/fetchWithAuth', () => ({ fetchWithAuth: jest.fn(), fetchWithAuthTimeout: jest.fn() }));
jest.mock('../utils/imageCompression', () => ({ compressImages: jest.fn() }));
jest.mock('../utils/notify', () => ({ notify: { success: jest.fn(), error: jest.fn() } }));
jest.mock('../utils/logger', () => ({ logger: { debug: jest.fn(), error: jest.fn() } }));

const resposta = (dados) => ({ ok: true, json: async () => dados });
const respostaPdf = () => ({ ok: true, blob: async () => new Blob(['%PDF'], { type: 'application/pdf' }) });
const foto = new File(['foto'], 'camera.jpg', { type: 'image/jpeg' });
const pdf = new File(['pdf'], 'relatorio.pdf', { type: 'application/pdf' });
const entrada = { id: 13, titulo: 'Fundação', data: '2026-12-09', imagens: [] };

// jsdom não implementa createObjectURL. A prévia é justamente o que estes
// testes precisam ver, então ela entra aqui como espiã — e revokeObjectURL
// junto, para dar para provar que a prévia é solta e não vaza memória.
let urlsCriadas;
let urlsSoltas;

beforeEach(() => {
    fetchWithAuth.mockReset();
    fetchWithAuthTimeout.mockReset();
    notify.error.mockReset();
    urlsCriadas = [];
    urlsSoltas = [];
    window.URL.createObjectURL = jest.fn((arquivo) => {
        const url = `blob:obraly/${urlsCriadas.length}`;
        urlsCriadas.push({ url, arquivo });
        return url;
    });
    window.URL.revokeObjectURL = jest.fn((url) => urlsSoltas.push(url));
    window.open = jest.fn(() => ({}));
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

it('mostra a prévia da foto antes de salvar e manda o comentário de cada uma', async () => {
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
    fireEvent.change(screen.getByLabelText('Foto da câmera'), { target: { files: [foto] } });
    fireEvent.change(screen.getByLabelText('Fotos ou PDFs do celular'), { target: { files: [pdf] } });

    // A foto vira miniatura; o PDF, que não tem o que pré-visualizar, fica com ícone.
    const previa = screen.getByRole('img', { name: `Prévia de ${foto.name}` });
    expect(previa).toHaveAttribute('src', urlsCriadas[0].url);
    expect(urlsCriadas.map(u => u.arquivo)).toEqual([foto]);
    expect(screen.queryByRole('img', { name: `Prévia de ${pdf.name}` })).not.toBeInTheDocument();

    const comentarioFoto = screen.getByLabelText(`Comentário de ${foto.name}`);
    expect(comentarioFoto).toHaveAttribute('maxlength', '500');
    fireEvent.change(comentarioFoto, { target: { value: '  Ferragem do pilar P3  ' } });
    fireEvent.change(screen.getByLabelText(`Comentário de ${pdf.name}`), { target: { value: 'Memorial' } });

    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(await screen.findByText(entrada.titulo)).toBeVisible();

    const envios = fetchWithAuth.mock.calls.filter(([url]) => url.endsWith('/diario/13/imagens'));
    expect(envios.map(([, init]) => JSON.parse(init.body))).toEqual([
        { nome: foto.name, base64: 'YWJj', legenda: 'Ferragem do pilar P3' },
        { nome: pdf.name, base64: 'YWJj', legenda: 'Memorial' },
    ]);
    // Enviada a foto, a prévia é solta: senão o arquivo inteiro fica preso na memória.
    expect(urlsSoltas).toContain(urlsCriadas[0].url);
});

it('solta a prévia quando a foto é removida da lista', async () => {
    fetchWithAuth.mockResolvedValue(resposta({ entradas: [] }));

    render(<DiarioObras obraId={5} obraNome="Obra teste" embedded />);
    await screen.findByText('Nenhuma entrada encontrada.');
    fireEvent.click(screen.getByRole('button', { name: 'Nova Entrada' }));
    fireEvent.change(screen.getByLabelText('Foto da câmera'), { target: { files: [foto] } });

    expect(screen.getByRole('img', { name: `Prévia de ${foto.name}` })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: `Remover ${foto.name}` }));

    expect(screen.queryByRole('img', { name: `Prévia de ${foto.name}` })).not.toBeInTheDocument();
    expect(urlsSoltas).toEqual([urlsCriadas[0].url]);
});

describe('diário agrupado por dia', () => {
    const doDia9 = [
        { id: 1, titulo: 'Assoalho e formas da piscina', data: '2026-12-09', fotos: [{ id: 1 }, { id: 2 }], imagens: [] },
        { id: 2, titulo: 'Ferragem da rampa', data: '2026-12-09', fotos: [{ id: 3 }], imagens: [] },
    ];
    const doDia8 = [{ id: 3, titulo: 'Baldrame', data: '2026-12-08', fotos: [], imagens: [] }];

    const abrirLista = async () => {
        fetchWithAuth.mockResolvedValue(resposta({ entradas: [...doDia9, ...doDia8] }));
        render(<DiarioObras obraId={5} obraNome="Obra teste" embedded />);
        await screen.findByText('Assoalho e formas da piscina');
    };

    it('junta as atividades do mesmo dia num cartão só', async () => {
        await abrirLista();

        const dia9 = screen.getByRole('button', { name: 'Abrir PDF do diário de 09/12/2026' });
        expect(dia9).toHaveTextContent('2 atividades');
        expect(dia9).toHaveTextContent('3');
        const dia8 = screen.getByRole('button', { name: 'Abrir PDF do diário de 08/12/2026' });
        expect(dia8).toHaveTextContent('1 atividade');

        // Um cartão por dia, não um por atividade.
        expect(screen.getAllByRole('button', { name: /Abrir PDF do diário de/ })).toHaveLength(2);
        // E as atividades continuam ali dentro, cada uma clicável.
        expect(screen.getByText('Ferragem da rampa')).toBeVisible();
    });

    it('clicar no dia abre o PDF daquele dia', async () => {
        await abrirLista();
        fetchWithAuthTimeout.mockResolvedValue(respostaPdf());

        fireEvent.click(screen.getByRole('button', { name: 'Abrir PDF do diário de 09/12/2026' }));

        await waitFor(() => expect(fetchWithAuthTimeout).toHaveBeenCalled());
        const [url] = fetchWithAuthTimeout.mock.calls[0];
        expect(new URL(url).pathname).toBe('/obras/5/diario/relatorio');
        expect(new URL(url).search).toBe('?data_inicio=2026-12-09&data_fim=2026-12-09');

        await waitFor(() => expect(window.open).toHaveBeenCalled());
        const [urlAberta, alvo] = window.open.mock.calls[0];
        expect(urlAberta).toBe(urlsCriadas[urlsCriadas.length - 1].url);
        expect(alvo).toBe('_blank');
        expect(notify.error).not.toHaveBeenCalled();
    });

    it('abrir o dia que ainda está vindo do servidor não dispara dois pedidos', async () => {
        await abrirLista();
        let liberar;
        fetchWithAuthTimeout.mockReturnValue(new Promise(r => { liberar = () => r(respostaPdf()); }));

        const dia9 = screen.getByRole('button', { name: 'Abrir PDF do diário de 09/12/2026' });
        fireEvent.click(dia9);
        await waitFor(() => expect(dia9).toHaveTextContent('Gerando PDF...'));
        fireEvent.click(dia9);

        expect(fetchWithAuthTimeout).toHaveBeenCalledTimes(1);
        liberar();
        await waitFor(() => expect(window.open).toHaveBeenCalled());
    });

    it('explica a demora em vez de deixar o erro cru quando o relatório estoura o tempo', async () => {
        await abrirLista();
        const estouro = new Error('Aborted');
        estouro.name = 'AbortError';
        fetchWithAuthTimeout.mockRejectedValue(estouro);

        fireEvent.click(screen.getByRole('button', { name: 'Abrir PDF do diário de 09/12/2026' }));

        await waitFor(() => expect(notify.error).toHaveBeenCalledWith(
            expect.stringContaining('demorou demais')));
        expect(window.open).not.toHaveBeenCalled();
        // E o botão volta a funcionar, em vez de ficar travado em "Gerando PDF...".
        await waitFor(() => expect(
            screen.getByRole('button', { name: 'Abrir PDF do diário de 09/12/2026' })).toBeEnabled());
    });
});
