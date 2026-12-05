import React, { useEffect, useState } from 'react';
import { fetchWithAuth } from '../../auth/fetchWithAuth';
import { API_URL } from '../../config';
import { formatCurrency } from '../../utils/format';
import './ExtratoObra.css';

const fontesHistorico = {
    lancamento: ['lancamento', 'lancamento_id'],
    pagamento_servico: ['pagamento_servico', 'pagamento_id'],
    pagamento_futuro_pago: ['pagamento_futuro', 'pagamento_futuro_id'],
    parcela_individual: ['parcela', 'parcela_id'],
    boleto: ['boleto', 'boleto_id'],
};

const nomesFontes = {
    lancamento: 'Lançamento',
    pagamento_servico: 'Pagamento de serviço',
    pagamento_futuro: 'Pagamento previsto',
    parcela: 'Parcela',
    boleto: 'Boleto',
};

const centavos = valor => Math.round((Number(valor) || 0) * 100);
const moeda = valor => formatCurrency(valor / 100);
const textoBusca = texto => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const dataBR = data => data.slice(0, 10).split('-').reverse().join('/');

function montarExtrato(historico, pendencias) {
    const linhas = new Map();
    for (const registro of historico) {
        const [fonte, campoId] = fontesHistorico[registro.tipo_registro] ?? [];
        const id = campoId && registro[campoId] != null ? `${fonte}:${registro[campoId]}` : registro.id;
        const pago = centavos(registro.valor_pago);
        const cancelado = textoBusca(registro.status ?? '') === 'cancelado';
        const aberto = cancelado ? 0 : Math.max(0, centavos(registro.valor_total) - pago);
        if (!aberto && !pago) continue;

        linhas.set(id, {
            id, pago, aberto,
            descricao: registro.descricao || 'Sem descrição',
            fornecedor: registro.fornecedor,
            tipo: registro.tipo || nomesFontes[fonte],
            data: aberto ? registro.data_vencimento || '' : registro.data || '',
        });
    }

    for (const pendencia of pendencias) {
        const existente = linhas.get(pendencia.id);
        if (existente && !existente.aberto) continue;

        linhas.set(pendencia.id, {
            id: pendencia.id,
            pago: existente?.pago ?? 0,
            aberto: pendencia.total_centavos,
            descricao: existente?.descricao ?? pendencia.nome,
            fornecedor: existente?.fornecedor ?? pendencia.fornecedor,
            tipo: existente?.tipo ?? nomesFontes[pendencia.tipo],
            data: pendencia.data_vencimento || '',
        });
    }

    return Array.from(linhas.values()).sort((a, b) =>
        b.data.localeCompare(a.data) || a.descricao.localeCompare(b.descricao, 'pt-BR'));
}

export default function ExtratoObra({ obra, historico }) {
    const [resultado, setResultado] = useState(null);
    const [tentativa, setTentativa] = useState(0);
    const [busca, setBusca] = useState('');
    const [filtro, setFiltro] = useState('todos');

    useEffect(() => {
        const controle = new AbortController();
        fetchWithAuth(`${API_URL}/previsao-financeira/lancamentos?obra_id=${obra.id}`, { signal: controle.signal })
            .then(async resposta => {
                const dados = await resposta.json().catch(() => null);
                if (!resposta.ok || !Array.isArray(dados?.lancamentos)) {
                    throw new Error(dados?.erro || 'Não foi possível carregar os lançamentos em aberto.');
                }
                if (!controle.signal.aborted) setResultado({ pendencias: dados.lancamentos });
            })
            .catch(erro => {
                if (!controle.signal.aborted) setResultado({ erro: erro.message });
            });
        return () => controle.abort();
    }, [obra.id, tentativa]);

    const linhas = resultado?.pendencias ? montarExtrato(historico, resultado.pendencias) : [];
    const termo = textoBusca(busca);
    const exibidos = linhas.filter(linha => (
        (filtro === 'todos' || (filtro === 'abertos' ? linha.aberto > 0 : !linha.aberto)) &&
        textoBusca([linha.descricao, linha.fornecedor, linha.tipo].filter(Boolean).join(' ')).includes(termo)
    ));
    const totais = exibidos.reduce((soma, linha) => ({
        pago: soma.pago + linha.pago, aberto: soma.aberto + linha.aberto,
    }), { pago: 0, aberto: 0 });

    return (
        <section className="extrato-obra" aria-labelledby="extrato-titulo">
            <header className="extrato-cabecalho ob-pagehead">
                <h1 id="extrato-titulo">Extrato da obra</h1>
                <p>{obra.nome}</p>
            </header>
            {!resultado && <p className="extrato-aviso" role="status">Carregando extrato…</p>}
            {resultado?.erro && <div className="extrato-aviso">
                <p role="alert">{resultado.erro}</p>
                <button type="button" className="m-btn-secondary" onClick={() => {
                    setResultado(null);
                    setTentativa(valor => valor + 1);
                }}>Tentar novamente</button>
            </div>}
            {resultado?.pendencias && <>
                <div className="extrato-filtros">
                    <label>Buscar lançamento
                        <input type="search" placeholder="Descrição ou fornecedor"
                            value={busca} onChange={event => setBusca(event.target.value)} />
                    </label>
                    <label>Situação
                        <select value={filtro} onChange={event => setFiltro(event.target.value)}>
                            <option value="todos">Todos</option>
                            <option value="pagos">Pagos</option>
                            <option value="abertos">Em aberto</option>
                        </select>
                    </label>
                </div>
                <dl className="extrato-resumo">
                    <div><dt>Total pago</dt><dd>{moeda(totais.pago)}</dd></div>
                    <div><dt>Saldo em aberto</dt><dd>{moeda(totais.aberto)}</dd></div>
                </dl>
                {!exibidos.length ? (
                    <p className="extrato-aviso" role="status">{linhas.length
                        ? 'Nenhum lançamento corresponde aos filtros.' : 'Nenhum lançamento registrado para esta obra.'}</p>
                ) : (
                    <div className="extrato-tabela-wrap">
                        <table className="extrato-tabela" role="table" aria-label="Lançamentos da obra">
                            <thead><tr>
                                <th scope="col">Lançamento</th>
                                <th scope="col">Data</th>
                                <th scope="col">Situação</th>
                                <th scope="col" className="extrato-valor">Pago</th>
                                <th scope="col" className="extrato-valor">Em aberto</th>
                            </tr></thead>
                            <tbody role="rowgroup">
                                {exibidos.map(linha => (
                                    <tr key={linha.id} role="row">
                                        <td role="cell">
                                            <strong>{linha.descricao}</strong>
                                            <small>{[linha.fornecedor, linha.tipo].filter(Boolean).join(' · ')}</small>
                                        </td>
                                        <td role="cell">
                                            {linha.data ? <time dateTime={linha.data}>{dataBR(linha.data)}</time> : '—'}
                                            {linha.aberto > 0 && <small>{linha.data ? 'Vencimento' : 'Sem vencimento'}</small>}
                                        </td>
                                        <td role="cell"><span className={`extrato-status ${linha.aberto ? 'extrato-status--aberto' : ''}`}>
                                            {linha.aberto ? (linha.pago ? 'Parcial' : 'Em aberto') : 'Pago'}
                                        </span></td>
                                        <td role="cell" className="extrato-valor">
                                            <small className="extrato-rotulo-mobile" aria-hidden="true">Pago</small>{moeda(linha.pago)}
                                        </td>
                                        <td role="cell" className="extrato-valor">
                                            <small className="extrato-rotulo-mobile" aria-hidden="true">Em aberto</small>{moeda(linha.aberto)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </>}
        </section>
    );
}
