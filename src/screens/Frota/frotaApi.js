import { fetchWithAuth } from '../../auth/fetchWithAuth';
import { API_URL } from '../../config';

const base = `${API_URL}/frota`;

async function j(res) {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const err = new Error(data.erro || data.msg || `Erro ${res.status}`);
        err.status = res.status;
        throw err;
    }
    return data;
}

export const frotaApi = {
    // referência
    obras: () => fetchWithAuth(`${API_URL}/obras`).then(j),
    imoveisAdmin: () => fetchWithAuth(`${base}/imoveis-admin`).then(j),
    funcionarios: () => fetchWithAuth(`${API_URL}/rh/funcionarios?status=ativo`).then(j),
    usuariosNotificaveis: () => fetchWithAuth(`${base}/usuarios-notificaveis`).then(j),

    // veículos
    veiculos: (params = '') => fetchWithAuth(`${base}/veiculos${params}`).then(j),
    veiculo: (id) => fetchWithAuth(`${base}/veiculos/${id}`).then(j),
    criarVeiculo: (body) =>
        fetchWithAuth(`${base}/veiculos`, { method: 'POST', body: JSON.stringify(body) }).then(j),
    editarVeiculo: (id, body) =>
        fetchWithAuth(`${base}/veiculos/${id}`, { method: 'PUT', body: JSON.stringify(body) }).then(j),
    inativarVeiculo: (id) =>
        fetchWithAuth(`${base}/veiculos/${id}`, { method: 'DELETE' }).then(j),
    atribuirCondutor: (id, condutorId, transferirVeiculo = false) =>
        fetchWithAuth(`${base}/veiculos/${id}/condutor`, {
            method: 'PATCH', body: JSON.stringify({
                condutor_id: condutorId,
                transferir_veiculo: transferirVeiculo,
            }),
        }).then(j),

    // movimentações
    movimentacoes: (veiculoId) =>
        fetchWithAuth(`${base}/veiculos/${veiculoId}/movimentacoes`).then(j),
    criarMovimentacao: (veiculoId, body) =>
        fetchWithAuth(`${base}/veiculos/${veiculoId}/movimentacoes`, {
            method: 'POST', body: JSON.stringify(body),
        }).then(j),

    // condutores
    condutores: (params = '') => fetchWithAuth(`${base}/condutores${params}`).then(j),
    criarCondutor: (body) =>
        fetchWithAuth(`${base}/condutores`, { method: 'POST', body: JSON.stringify(body) }).then(j),
    editarCondutor: (id, body) =>
        fetchWithAuth(`${base}/condutores/${id}`, { method: 'PUT', body: JSON.stringify(body) }).then(j),
    inativarCondutor: (id) =>
        fetchWithAuth(`${base}/condutores/${id}`, { method: 'DELETE' }).then(j),

    // documentos
    documentos: (veiculoId) =>
        fetchWithAuth(`${base}/veiculos/${veiculoId}/documentos`).then(j),
    criarDocumento: (veiculoId, body, isForm) =>
        fetchWithAuth(`${base}/veiculos/${veiculoId}/documentos`, {
            method: 'POST', body: isForm ? body : JSON.stringify(body),
        }).then(j),
    editarDocumento: (id, body, isForm) =>
        fetchWithAuth(`${base}/documentos/${id}`, {
            method: 'PUT', body: isForm ? body : JSON.stringify(body),
        }).then(j),
    removerDocumento: (id) =>
        fetchWithAuth(`${base}/documentos/${id}`, { method: 'DELETE' }).then(j),

    // manutenções
    manutencoes: (params = '') => fetchWithAuth(`${base}/manutencoes${params}`).then(j),
    criarManutencao: (body, isForm) =>
        fetchWithAuth(`${base}/manutencoes`, {
            method: 'POST', body: isForm ? body : JSON.stringify(body),
        }).then(j),
    editarManutencao: (id, body, isForm) =>
        fetchWithAuth(`${base}/manutencoes/${id}`, {
            method: 'PUT', body: isForm ? body : JSON.stringify(body),
        }).then(j),
    removerManutencao: (id) =>
        fetchWithAuth(`${base}/manutencoes/${id}`, { method: 'DELETE' }).then(j),

    // postos de combustível
    postosCombustivel: () => fetchWithAuth(`${base}/postos-combustivel`).then(j),
    criarPostoCombustivel: (nome, unidade = 'reais') =>
        fetchWithAuth(`${base}/postos-combustivel`, {
            method: 'POST', body: JSON.stringify({ nome, unidade }),
        }).then(j),
    editarPostoCombustivel: (id, body) =>
        fetchWithAuth(`${base}/postos-combustivel/${id}`, {
            method: 'PATCH', body: JSON.stringify(body),
        }).then(j),

    // recarga: saldo pré-pago na conta de cada posto
    saldosPostos: (params = '') =>
        fetchWithAuth(`${base}/postos-combustivel/saldos${params}`, { cache: 'no-store' }).then(j),
    recargasPostos: (params = '') =>
        fetchWithAuth(`${base}/postos-combustivel/recargas${params}`, { cache: 'no-store' }).then(j),
    criarRecargaPosto: (postoId, body) =>
        fetchWithAuth(`${base}/postos-combustivel/${postoId}/recargas`, {
            method: 'POST', body: JSON.stringify(body),
        }).then(j),
    removerRecargaPosto: (id) =>
        fetchWithAuth(`${base}/postos-combustivel/recargas/${id}`, {
            method: 'DELETE',
        }).then(j),
    extratoPosto: (postoId, params = '') =>
        fetchWithAuth(`${base}/postos-combustivel/${postoId}/extrato${params}`, { cache: 'no-store' }).then(j),
    // O operador informa o saldo que o posto diz que ele tem; a API grava a
    // diferença como ajuste, mantendo o saldo derivado dos movimentos.
    ajustarSaldoPosto: (postoId, body) =>
        fetchWithAuth(`${base}/postos-combustivel/${postoId}/saldo`, {
            method: 'PUT', body: JSON.stringify(body),
        }).then(j),

    // abastecimentos
    abastecimentos: (params = '') => fetchWithAuth(`${base}/abastecimentos${params}`).then(j),
    criarAbastecimento: (body) =>
        fetchWithAuth(`${base}/abastecimentos`, { method: 'POST', body: JSON.stringify(body) }).then(j),
    editarAbastecimento: (id, body) =>
        fetchWithAuth(`${base}/abastecimentos/${id}`, { method: 'PUT', body: JSON.stringify(body) }).then(j),
    removerAbastecimento: (id) =>
        fetchWithAuth(`${base}/abastecimentos/${id}`, { method: 'DELETE' }).then(j),

    // solicitações de abastecimento — o link que o motorista abre sem login
    solicitacoesAbastecimento: (params = '') =>
        fetchWithAuth(`${base}/abastecimento-solicitacoes${params}`).then(j),
    criarSolicitacaoAbastecimento: (body) =>
        fetchWithAuth(`${base}/abastecimento-solicitacoes`, {
            method: 'POST', body: JSON.stringify(body),
        }).then(j),
    cancelarSolicitacaoAbastecimento: (id) =>
        fetchWithAuth(`${base}/abastecimento-solicitacoes/${id}/cancelar`, {
            method: 'PATCH',
        }).then(j),
    removerSolicitacaoAbastecimento: (id) =>
        fetchWithAuth(`${base}/abastecimento-solicitacoes/${id}`, {
            method: 'DELETE',
        }).then(j),

    // consumo por veículo (km/l, R$/km e histórico)
    consumoVeiculo: (veiculoId, params = '') =>
        fetchWithAuth(`${base}/veiculos/${veiculoId}/consumo${params}`).then(j),

    // multas
    multas: (params = '') => fetchWithAuth(`${base}/multas${params}`).then(j),
    criarMulta: (body, isForm) =>
        fetchWithAuth(`${base}/multas`, {
            method: 'POST', body: isForm ? body : JSON.stringify(body),
        }).then(j),
    editarMulta: (id, body) =>
        fetchWithAuth(`${base}/multas/${id}`, { method: 'PUT', body: JSON.stringify(body) }).then(j),
    removerMulta: (id) =>
        fetchWithAuth(`${base}/multas/${id}`, { method: 'DELETE' }).then(j),

    // e-Frotas — credenciais e certificado permanecem exclusivamente na API
    efrotasStatus: () => fetchWithAuth(`${base}/efrotas/status`).then(j),
    sincronizacoesEfrotas: () => fetchWithAuth(`${base}/efrotas/sincronizacoes`).then(j),
    sincronizarInfracoes: (body) =>
        fetchWithAuth(`${base}/efrotas/sincronizacoes`, {
            method: 'POST', body: JSON.stringify(body),
        }).then(j),
    excecoesEfrotas: () => fetchWithAuth(`${base}/efrotas/excecoes`).then(j),
    reprocessarExcecaoEfrotas: (id) =>
        fetchWithAuth(`${base}/efrotas/excecoes/${id}/reprocessar`, {
            method: 'POST',
        }).then(j),

    // arquivo (signed url) + dashboard
    arquivoUrl: (tipo, id) => fetchWithAuth(`${base}/arquivo/${tipo}/${id}`).then(j),
    dashboard: (competencia) => fetchWithAuth(`${base}/dashboard?competencia=${competencia}`).then(j),
};
