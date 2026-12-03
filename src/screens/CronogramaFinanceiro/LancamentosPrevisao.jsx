import React, { useEffect, useState } from 'react';
import { fetchWithAuth } from '../../auth/fetchWithAuth';
import Modal from '../../components/Modal/Modal';
import { API_URL } from '../../config';
import { formatCurrency } from '../../utils/format';
import CalendarioSemanal from './CalendarioSemanal';
import CompartilharCronograma from './CompartilharCronograma';
import { DATA_LIMITE, agruparDesembolsos, dataBR, dataValida, fimDaSemana, inicioDaSemana } from './datasCronograma';

const tipos = {
    lancamento: 'Conta a pagar',
    pagamento_servico: 'Pagamento de serviço',
    boleto: 'Boleto',
    parcela: 'Parcela',
    pagamento_futuro: 'Pagamento previsto',
};
const moeda = centavos => formatCurrency(centavos / 100);
const termoDeBusca = valor => valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

async function carregarLancamentos(url, options) {
    const res = await fetchWithAuth(url, options);
    const dados = await res.json().catch(() => null);
    if (!res.ok || !Array.isArray(dados?.lancamentos)) {
        throw new Error(dados?.erro || 'Não foi possível carregar os lançamentos.');
    }
    return dados.lancamentos;
}

function SeletorDeLancamentos({ itens, endpoint, buscaInicial, onClose, onSaved }) {
    const [busca, setBusca] = useState(buscaInicial);
    const [de, setDe] = useState('');
    const [ate, setAte] = useState('');
    const [dataEmLote, setDataEmLote] = useState('');
    const [soProgramados, setSoProgramados] = useState(false);
    const [selecao, setSelecao] = useState(() => new Map(
        itens.filter(item => item.incluido).map(item => [item.id, item.data_prevista || '']),
    ));
    const [salvando, setSalvando] = useState(false);
    const [erro, setErro] = useState('');
    const termo = termoDeBusca(busca);
    const filtrados = itens.filter(item => {
        const dados = termoDeBusca([item.nome, item.obra_nome, item.fornecedor, tipos[item.tipo]].join(' '));
        const vencimento = item.data_vencimento;
        return dados.includes(termo) && (!soProgramados || item.incluido) &&
            (!de || (vencimento && vencimento >= de)) && (!ate || (vencimento && vencimento <= ate));
    });
    const visiveisSelecionados = filtrados.filter(item => selecao.has(item.id));
    const todosVisiveis = filtrados.length > 0 && visiveisSelecionados.length === filtrados.length;
    const faltaData = Array.from(selecao.values()).some(data => !dataValida(data));
    const soma = itens.reduce((total, item) => total + (selecao.has(item.id) ? item.total_centavos : 0), 0);

    function selecionar(item, marcado) {
        setSelecao(atual => {
            const proxima = new Map(atual);
            if (marcado) proxima.set(item.id, item.data_prevista || item.data_vencimento || '');
            else proxima.delete(item.id);
            return proxima;
        });
    }

    function selecionarVisiveis() {
        setSelecao(atual => {
            const proxima = new Map(atual);
            for (const item of filtrados) {
                if (todosVisiveis) proxima.delete(item.id);
                else if (!proxima.has(item.id)) proxima.set(item.id, item.data_vencimento || '');
            }
            return proxima;
        });
    }

    function alterarData(ids, data) {
        setSelecao(atual => {
            const proxima = new Map(atual);
            for (const id of ids) proxima.set(id, data);
            return proxima;
        });
    }

    function filtrarSemanaAtual() {
        const hoje = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza' }).format(new Date());
        const inicio = inicioDaSemana(hoje);
        setDe(inicio);
        setAte(fimDaSemana(inicio));
    }

    async function salvar(event) {
        event.preventDefault();
        if (salvando || faltaData) return;
        const alteracoes = itens.flatMap(item => {
            const incluido = selecao.has(item.id);
            const data = selecao.get(item.id);
            if (incluido === item.incluido && (!incluido || data === item.data_prevista)) return [];
            return [{ id: item.id, incluido, data_prevista: incluido && data !== item.data_vencimento ? data : null }];
        });
        if (!alteracoes.length) {
            onClose();
            return;
        }
        setSalvando(true);
        setErro('');
        try {
            const atualizados = await carregarLancamentos(endpoint, {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ alteracoes }),
            });
            onSaved(atualizados);
        } catch (error) {
            setErro(error.message);
        } finally {
            setSalvando(false);
        }
    }

    return (
        <Modal id="cfs-lancamentos" isOpen width="large" scrollBody title="Selecionar lançamentos"
            subtitle="Escolha as contas que entram no planejamento e ajuste a data prevista de pagamento."
            onClose={salvando ? () => {} : onClose}
            footer={<button form="cfs-form-lancamentos" type="submit" className="cfs-btn cfs-btn--primary"
                disabled={salvando || faltaData}>{salvando ? 'Salvando…' : 'Salvar planejamento'}</button>}>
            <form id="cfs-form-lancamentos" className="cfs-form" onSubmit={salvar}>
                <label>Buscar lançamento
                    <input type="search" placeholder="Descrição, fornecedor ou obra" value={busca}
                        onChange={event => setBusca(event.target.value)} />
                </label>
                <div className="cfs-lancamentos-filtros">
                    <label>Vencimento de
                        <input type="date" max={ate || DATA_LIMITE} value={de} onChange={event => setDe(event.target.value)} />
                    </label>
                    <label>Vencimento até
                        <input type="date" min={de || '0001-01-01'} max={DATA_LIMITE} value={ate}
                            onChange={event => setAte(event.target.value)} />
                    </label>
                    <button type="button" className="cfs-btn" onClick={filtrarSemanaAtual}>Esta semana</button>
                    {(de || ate) && <button type="button" className="cfs-btn" onClick={() => {
                        setDe('');
                        setAte('');
                    }}>Limpar período</button>}
                </div>
                <div className="cfs-lancamentos-filtros">
                    <button type="button" className="cfs-btn" disabled={!filtrados.length || salvando}
                        onClick={selecionarVisiveis}>{todosVisiveis ? 'Desmarcar visíveis' : 'Selecionar visíveis'}</button>
                    <label className="cfs-lancamento-check">
                        <input type="checkbox" checked={soProgramados} onChange={event => setSoProgramados(event.target.checked)} />
                        Já programados
                    </label>
                    <span role="status">{selecao.size} {selecao.size === 1 ? 'selecionado' : 'selecionados'} · <strong>{moeda(soma)}</strong></span>
                </div>
                {visiveisSelecionados.length > 0 && <div className="cfs-lancamentos-filtros">
                    <label>Data prevista em lote
                        <input type="date" max={DATA_LIMITE} value={dataEmLote} onChange={event => setDataEmLote(event.target.value)} />
                    </label>
                    <button type="button" className="cfs-btn" disabled={salvando || !dataValida(dataEmLote)}
                        onClick={() => alterarData(visiveisSelecionados.map(item => item.id), dataEmLote)}>
                        Aplicar aos selecionados visíveis
                    </button>
                </div>}
                {faltaData && <p className="cfs-error" role="status">Preencha a data prevista dos lançamentos selecionados.</p>}
                {erro && <p className="cfs-error" role="alert">{erro}</p>}
                <ul className="cfs-lancamentos-lista">
                    {filtrados.map(item => (
                        <li className="cfs-lancamento" key={item.id}>
                            <label className="cfs-lancamento-check">
                                <input type="checkbox" checked={selecao.has(item.id)} disabled={salvando}
                                    onChange={event => selecionar(item, event.target.checked)} />
                                <span>
                                    <strong>{item.nome}</strong>
                                    <small>{[item.obra_nome, tipos[item.tipo], item.fornecedor].filter(Boolean).join(' · ')}</small>
                                    <small>{item.data_vencimento ? `Vence em ${dataBR(item.data_vencimento)}` : 'Sem vencimento cadastrado'}</small>
                                </span>
                            </label>
                            <strong>{moeda(item.total_centavos)}</strong>
                            {selecao.has(item.id) && <label>Data prevista
                                <input aria-label={`Data prevista de ${item.nome}`} type="date" max={DATA_LIMITE}
                                    value={selecao.get(item.id)} disabled={salvando}
                                    onChange={event => alterarData([item.id], event.target.value)} />
                            </label>}
                        </li>
                    ))}
                </ul>
                {!filtrados.length && <p className="cfs-empty">Nenhum lançamento encontrado com esses filtros.</p>}
            </form>
        </Modal>
    );
}

export default function LancamentosPrevisao({ obraId }) {
    const [resultado, setResultado] = useState(null);
    const [tentativa, setTentativa] = useState(0);
    const [seletor, setSeletor] = useState(null);
    const [compartilhar, setCompartilhar] = useState(false);
    const base = `${API_URL}/previsao-financeira/lancamentos`;
    const filtro = obraId ? `?obra_id=${obraId}` : '';
    const endpoint = base + filtro;

    useEffect(() => {
        const ctrl = new AbortController();
        carregarLancamentos(endpoint, { signal: ctrl.signal })
            .then(itens => { if (!ctrl.signal.aborted) setResultado({ itens }); })
            .catch(erro => { if (!ctrl.signal.aborted) setResultado({ erro: erro.message }); });
        return () => ctrl.abort();
    }, [endpoint, tentativa]);

    if (!resultado) return <p className="cfs-empty" role="status">Carregando lançamentos do Financeiro…</p>;
    if (resultado.erro) return <div className="cfs-empty">
        <p className="cfs-error" role="alert">{resultado.erro}</p>
        <button type="button" className="cfs-btn" onClick={() => {
            setResultado(null);
            setTentativa(valor => valor + 1);
        }}>Tentar novamente</button>
    </div>;

    const { itens } = resultado;
    const total = itens.reduce((soma, item) => soma + item.total_centavos, 0);
    const planos = itens.filter(item => item.incluido && item.data_prevista).map(item => ({
        id: item.id, nome: obraId ? item.nome : `${item.nome} · ${item.obra_nome}`, busca: item.nome,
        data: item.data_prevista, valor_centavos: item.total_centavos,
    }));
    const programado = planos.reduce((soma, plano) => soma + plano.valor_centavos, 0);
    const semanas = agruparDesembolsos(planos);
    const temSemanas = semanas.length > 0;

    return (
        <>
            <dl className="cfs-totais">
                <div><dt>Total em aberto</dt><dd>{moeda(total)}</dd></div>
                <div><dt>Total programado</dt><dd>{moeda(programado)}</dd></div>
                <div><dt>A programar</dt><dd>{moeda(total - programado)}</dd></div>
            </dl>
            <div className="cfs-toolbar cfs-lancamentos-acoes">
                <div className="cfs-toolbar-actions">
                    {temSemanas && <button type="button" className="cfs-btn" onClick={() => setCompartilhar(true)}>
                        <i className="ti ti-file-type-pdf" aria-hidden="true" /> Compartilhar PDF
                    </button>}
                    <button type="button" className="cfs-btn cfs-btn--primary" disabled={!itens.length} aria-haspopup="dialog"
                        onClick={() => setSeletor('')}>
                        <i className="ti ti-list-check" aria-hidden="true" /> Selecionar lançamentos
                    </button>
                </div>
            </div>
            {temSemanas
                ? <CalendarioSemanal semanas={semanas} onEditar={plano => setSeletor(plano.busca)} />
                : <p className="cfs-empty">{itens.length
                    ? 'Selecione os lançamentos para montar o planejamento semanal.'
                    : 'Nenhum lançamento em aberto para este filtro.'}</p>}
            {seletor !== null && <SeletorDeLancamentos itens={itens} endpoint={endpoint} buscaInicial={seletor}
                onClose={() => setSeletor(null)} onSaved={atualizados => {
                    setResultado({ itens: atualizados });
                    setSeletor(null);
                }} />}
            {compartilhar && temSemanas && <CompartilharCronograma endpoint={`${base}/pdf${filtro}`}
                obraId={obraId ?? 'todas-as-obras'} semanas={semanas} onClose={() => setCompartilhar(false)} />}
        </>
    );
}
