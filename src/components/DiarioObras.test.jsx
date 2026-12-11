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

const DESCRICAO = 'Concretagem liberada pela manhã, sem chuva.';
const PLANEJADAS = [{
    id: 7, titulo: 'Concretagem da laje', etapa_nome: 'Estrutura',
    responsavel: 'Equipe B', status: 'em_andamento'
}];

const maisFotos = (quantas) => Array.from({ length: quantas }, (_, i) =>
    new File(['f'], `extra${i}.jpg`, { type: 'image/jpeg' }));

// jsdom não implementa createObjectURL. A prévia é justamente o que estes
// testes precisam ver, então ela entra aqui como espiã — e revokeObjectURL
// junto, para dar para provar que a prévia é solta e não vaza memória.
let urlsCriadas;
let urlsSoltas;

// Roteia por URL em vez de por ordem de chamada: o formulário busca as
// atividades do planejamento ao abrir, e uma fila ordenada quebraria a cada
// pedido novo que o componente passasse a fazer.
const servidor = ({ entradas = [], atividades = PLANEJADAS } = {}) => {
    fetchWithAuth.mockImplementation(async (url, init) => {
        if (url.endsWith('/diario/atividades-planejadas')) return resposta({ atividades });
        if (url.endsWith('/imagens')) return resposta({});
        // O POST da entrada e o GET da lista batem na mesma URL; o que separa
        // os dois é o método.
        if (init?.method) return resposta({ entrada });
        return resposta({ entradas });
    });
};

const gravacoes = () => fetchWithAuth.mock.calls
    .filter(([url, init]) => init?.method && !url.endsWith('/imagens'))
    .map(([url, init]) => [new URL(url).pathname, init.method, JSON.parse(init.body)]);

const anexosEnviados = () => fetchWithAuth.mock.calls
    .filter(([url]) => url.endsWith('/imagens'))
    .map(([, init]) => JSON.parse(init.body));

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

async function abrirFormulario() {
    render(<DiarioObras obraId={5} obraNome="Obra teste" embedded />);
    await screen.findByText('Nenhuma entrada encontrada.');
    fireEvent.click(screen.getByRole('button', { name: 'Nova Entrada' }));
    await screen.findByText('Atividade 1');
}

const preencherDia = (texto = DESCRICAO) =>
    fireEvent.change(screen.getByLabelText('Descrição do dia *'), { target: { value: texto } });

const preencherAtividade = (indice, titulo, arquivos) => {
    fireEvent.change(screen.getAllByLabelText('Atividade *')[indice], { target: { value: titulo } });
    if (arquivos) {
        fireEvent.change(screen.getAllByLabelText('Fotos ou PDFs do celular')[indice],
            { target: { files: arquivos } });
    }
};

const salvar = () => fireEvent.click(screen.getByRole('button', { name: 'Salvar diário do dia' }));

describe('formulário do diário do dia', () => {
    it('grava o dia e a atividade com as fotos e os comentários de cada uma', async () => {
        servidor();
        await abrirFormulario();

        preencherDia();
        fireEvent.change(screen.getByLabelText('Equipe Presente'), { target: { value: 'João, Maria' } });
        preencherAtividade(0, 'Ferragem do pilar P3', [foto, ...maisFotos(2)]);
        fireEvent.change(screen.getAllByLabelText('Responsável')[0], { target: { value: 'Equipe A' } });
        fireEvent.change(screen.getAllByLabelText('Observações')[0], { target: { value: 'Faltou vibrador' } });
        fireEvent.change(screen.getByLabelText(`Comentário de ${foto.name}`),
            { target: { value: '  Pilar P3 armado  ' } });

        salvar();

        await waitFor(() => expect(gravacoes()).toHaveLength(1));
        const [caminho, metodo, corpo] = gravacoes()[0];
        expect([caminho, metodo]).toEqual(['/obras/5/diario', 'POST']);
        expect(corpo).toMatchObject({
            titulo: 'Ferragem do pilar P3',
            descricao: DESCRICAO,
            responsavel: 'Equipe A',
            observacoes: 'Faltou vibrador',
            equipe_presente: 'João, Maria'
        });
        await waitFor(() => expect(anexosEnviados()).toHaveLength(3));
        expect(anexosEnviados()[0]).toEqual({ nome: foto.name, base64: 'YWJj', legenda: 'Pilar P3 armado' });
    });

    it('não deixa salvar com a descrição do dia curta demais', async () => {
        servidor();
        await abrirFormulario();

        preencherDia('Dia normal');
        preencherAtividade(0, 'Ferragem', maisFotos(3));
        salvar();

        expect(await screen.findByText(/pelo menos 20 caracteres/)).toBeVisible();
        expect(gravacoes()).toEqual([]);
    });

    it('exige o mínimo de três fotos por atividade nova', async () => {
        servidor();
        await abrirFormulario();

        preencherDia();
        preencherAtividade(0, 'Ferragem', [foto, pdf]);
        salvar();

        // O PDF anexado não conta como foto — só uma das duas é imagem.
        expect(await screen.findByText(/pelo menos 3 fotos — tem 1/)).toBeVisible();
        expect(gravacoes()).toEqual([]);
    });

    it('cobra a atividade em branco antes de falar de foto', async () => {
        servidor();
        await abrirFormulario();

        preencherDia();
        salvar();

        expect(await screen.findByText('Informe a atividade.')).toBeVisible();
    });

    it('adiciona uma segunda atividade e grava as duas no mesmo dia', async () => {
        servidor();
        await abrirFormulario();

        preencherDia();
        preencherAtividade(0, 'Ferragem do pilar', maisFotos(3));
        fireEvent.click(screen.getByRole('button', { name: 'Adicionar atividade' }));
        await screen.findByText('Atividade 2');
        preencherAtividade(1, 'Assentamento de blocos', maisFotos(3));

        salvar();

        await waitFor(() => expect(gravacoes()).toHaveLength(2));
        const corpos = gravacoes().map(([, , corpo]) => corpo);
        expect(corpos.map(c => c.titulo)).toEqual(['Ferragem do pilar', 'Assentamento de blocos']);
        // O dia é o mesmo nas duas: é o que deixa o PDF juntar de volta.
        expect(corpos[0].data).toBe(corpos[1].data);
        expect(corpos[0].descricao).toBe(DESCRICAO);
        expect(corpos[1].descricao).toBe(DESCRICAO);
        expect(gravacoes().every(([caminho, metodo]) => caminho === '/obras/5/diario' && metodo === 'POST'))
            .toBe(true);
    });

    it('remove uma atividade que foi adicionada por engano', async () => {
        servidor();
        await abrirFormulario();

        fireEvent.click(screen.getByRole('button', { name: 'Adicionar atividade' }));
        await screen.findByText('Atividade 2');
        fireEvent.click(screen.getByRole('button', { name: 'Remover atividade 2' }));

        expect(screen.queryByText('Atividade 2')).not.toBeInTheDocument();
        // Com uma atividade só não há o que remover.
        expect(screen.queryByRole('button', { name: /Remover atividade/ })).not.toBeInTheDocument();
    });

    it('não oferece importação do planejamento — bloqueada no diário', async () => {
        servidor();
        await abrirFormulario();

        // Nem o campo aparece, nem a lista é pedida: campo que não existe não
        // justifica uma requisição a cada abertura do formulário.
        expect(screen.queryByLabelText('Importar do planejamento')).not.toBeInTheDocument();
        expect(screen.getAllByLabelText('Atividade *')).toHaveLength(1);
        expect(fetchWithAuth.mock.calls.some(
            ([url]) => url.includes('atividades-planejadas'))).toBe(false);
    });

    it('mantém o vínculo que a entrada já tinha ao ser editada', async () => {
        const comVinculo = {
            ...entrada, descricao: 'Concretagem liberada pela manhã, sem chuva.',
            planejamento_atividade_id: 7, fotos: [{ id: 1, arquivo_nome: 'a.jpg' }]
        };
        servidor({ entradas: [comVinculo] });
        render(<DiarioObras obraId={5} obraNome="Obra teste" embedded />);
        fireEvent.click(await screen.findByText(comVinculo.titulo));
        fireEvent.click(screen.getByRole('button', { name: /Editar/ }));
        await screen.findByText('Atividade 1');

        fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }));

        // Bloquear importação nova não apaga o que já estava ligado.
        await waitFor(() => expect(gravacoes()).toHaveLength(1));
        expect(gravacoes()[0][2].planejamento_atividade_id).toBe(7);
    });

    it('não pede mais materiais utilizados', async () => {
        servidor();
        await abrirFormulario();

        expect(screen.queryByText('Materiais Utilizados')).not.toBeInTheDocument();
        expect(screen.queryByPlaceholderText(/sacos de cimento/)).not.toBeInTheDocument();
    });

    it('abre o calendário pelo botão ao lado da data', async () => {
        servidor();
        await abrirFormulario();

        const campo = screen.getByLabelText('Data do diário');
        campo.showPicker = jest.fn();
        fireEvent.click(screen.getByRole('button', { name: 'Abrir calendário de Data do diário' }));

        expect(campo.showPicker).toHaveBeenCalledTimes(1);
    });

    it('cai no foco quando o WebView não tem showPicker', async () => {
        servidor();
        await abrirFormulario();

        const campo = screen.getByLabelText('Data do diário');
        expect(campo.showPicker).toBeUndefined();
        const clique = jest.spyOn(campo, 'click').mockImplementation(() => {});
        fireEvent.click(screen.getByRole('button', { name: 'Abrir calendário de Data do diário' }));

        expect(clique).toHaveBeenCalledTimes(1);
        expect(campo).toHaveFocus();
    });

    it('o filtro de data da lista também tem botão de calendário', async () => {
        servidor({ entradas: [entrada] });
        render(<DiarioObras obraId={5} obraNome="Obra teste" embedded />);
        await screen.findByText(entrada.titulo);

        const campo = screen.getByLabelText('Filtrar por data');
        campo.showPicker = jest.fn();
        fireEvent.click(screen.getByRole('button', { name: 'Abrir calendário de Filtrar por data' }));

        expect(campo.showPicker).toHaveBeenCalledTimes(1);
    });

    it('depois de uma falha parcial o reenvio atualiza, não duplica', async () => {
        fetchWithAuth.mockImplementation(async (url, init) => {
            if (url.endsWith('/diario/atividades-planejadas')) return resposta({ atividades: PLANEJADAS });
            if (url.endsWith('/imagens')) return { ok: false };
            if (init?.method) return resposta({ entrada });
            return resposta({ entradas: [] });
        });
        await abrirFormulario();

        preencherDia();
        preencherAtividade(0, 'Ferragem', maisFotos(3));
        salvar();

        expect(await screen.findByText(/estas fotos não subiram/)).toBeVisible();

        // Segundo envio: a entrada já existe, então vai de PUT no id que voltou.
        salvar();
        await waitFor(() => expect(gravacoes()).toHaveLength(2));
        expect(gravacoes().map(([caminho, metodo]) => [caminho, metodo])).toEqual([
            ['/obras/5/diario', 'POST'],
            ['/diario/13', 'PUT'],
        ]);
    });

    it('mostra a prévia da foto antes de salvar e solta ao remover', async () => {
        servidor();
        await abrirFormulario();

        fireEvent.change(screen.getAllByLabelText('Foto da câmera')[0], { target: { files: [foto] } });
        fireEvent.change(screen.getAllByLabelText('Fotos ou PDFs do celular')[0], { target: { files: [pdf] } });

        // A foto vira miniatura; o PDF, que não tem o que pré-visualizar, fica com ícone.
        expect(screen.getByRole('img', { name: `Prévia de ${foto.name}` }))
            .toHaveAttribute('src', urlsCriadas[0].url);
        expect(urlsCriadas.map(u => u.arquivo)).toEqual([foto]);
        expect(screen.queryByRole('img', { name: `Prévia de ${pdf.name}` })).not.toBeInTheDocument();
        expect(screen.getByLabelText(`Comentário de ${foto.name}`)).toHaveAttribute('maxlength', '500');

        fireEvent.click(screen.getByRole('button', { name: `Remover ${foto.name}` }));
        expect(screen.queryByRole('img', { name: `Prévia de ${foto.name}` })).not.toBeInTheDocument();
        expect(urlsSoltas).toEqual([urlsCriadas[0].url]);
    });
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

    const camera = screen.getByLabelText('Foto da câmera');
    const arquivos = screen.getByLabelText('Fotos ou PDFs do celular');
    expect(camera).toHaveAttribute('capture', 'environment');
    fireEvent.change(camera, { target: { files: [foto] } });
    fireEvent.change(arquivos, { target: { files: [pdf] } });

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

describe('diário agrupado por dia', () => {
    const DESCRICAO_DO_DIA = 'Dia seco, concretagem liberada pela manhã.';
    const doDia9 = [
        { id: 1, titulo: 'Assoalho e formas da piscina', data: '2026-12-09', descricao: DESCRICAO_DO_DIA, observacoes: 'Faltou vibrador', responsavel: 'Equipe A', fotos: [{ id: 1 }, { id: 2 }], imagens: [] },
        { id: 2, titulo: 'Ferragem da rampa', data: '2026-12-09', descricao: DESCRICAO_DO_DIA, fotos: [{ id: 3 }], imagens: [] },
    ];
    const doDia8 = [{ id: 3, titulo: 'Baldrame', data: '2026-12-08', fotos: [], imagens: [] }];

    const abrirLista = async () => {
        fetchWithAuth.mockResolvedValue(resposta({ entradas: [...doDia9, ...doDia8] }));
        render(<DiarioObras obraId={5} obraNome="Obra teste" embedded />);
        await screen.findByText('Assoalho e formas da piscina');
    };

    it('junta as atividades do mesmo dia num cartão só', async () => {
        await abrirLista();

        const dia9 = screen.getByRole('button', { name: /^09\/12\/2026/ });
        expect(dia9).toHaveTextContent('2 atividades');
        expect(dia9).toHaveTextContent('3');
        const dia8 = screen.getByRole('button', { name: /^08\/12\/2026/ });
        expect(dia8).toHaveTextContent('1 atividade');

        // Um cartão por dia, não um por atividade.
        expect(screen.getAllByRole('button', { name: /Abrir PDF do diário de/ })).toHaveLength(2);
        // E as atividades continuam ali dentro, cada uma clicável.
        expect(screen.getByText('Ferragem da rampa')).toBeVisible();
    });

    it('recolhe e expande uma data sem afetar as outras ou abrir o PDF', async () => {
        await abrirLista();

        const dia9 = screen.getByRole('button', { name: /^09\/12\/2026/ });
        const atividade = screen.getByRole('heading', { name: 'Ferragem da rampa' });
        expect(dia9).toHaveAttribute('aria-expanded', 'true');

        fireEvent.click(dia9);
        expect(dia9).toHaveAttribute('aria-expanded', 'false');
        expect(atividade).not.toBeVisible();
        expect(screen.getByText(DESCRICAO_DO_DIA)).not.toBeVisible();
        expect(screen.getByRole('heading', { name: 'Baldrame' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Abrir PDF do diário de 09/12/2026' })).toBeEnabled();
        expect(fetchWithAuthTimeout).not.toHaveBeenCalled();

        fireEvent.click(dia9);
        expect(dia9).toHaveAttribute('aria-expanded', 'true');
        expect(atividade).toBeVisible();
    });

    it('a descrição do dia aparece uma vez, e a atividade mostra o que é dela', async () => {
        await abrirLista();

        // As duas atividades do dia 9 guardam a mesma descrição; na tela ela
        // sai uma vez só, no cabeçalho do dia.
        expect(screen.getAllByText(DESCRICAO_DO_DIA)).toHaveLength(1);
        // No lugar dela, cada linha mostra o que é da atividade.
        expect(screen.getByText('Faltou vibrador')).toBeVisible();
        expect(screen.getByText(/Equipe A/)).toBeVisible();
    });

    it('abre o PDF do dia mesmo quando a data está recolhida', async () => {
        await abrirLista();
        fetchWithAuthTimeout.mockResolvedValue(respostaPdf());

        const dia9 = screen.getByRole('button', { name: /^09\/12\/2026/ });
        fireEvent.click(dia9);
        fireEvent.click(screen.getByRole('button', { name: 'Abrir PDF do diário de 09/12/2026' }));

        await waitFor(() => expect(fetchWithAuthTimeout).toHaveBeenCalled());
        const [url] = fetchWithAuthTimeout.mock.calls[0];
        expect(new URL(url).pathname).toBe('/obras/5/diario/relatorio');
        expect(new URL(url).search).toBe('?data_inicio=2026-12-09&data_fim=2026-12-09');

        await waitFor(() => expect(window.open).toHaveBeenCalled());
        expect(dia9).toHaveAttribute('aria-expanded', 'false');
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
