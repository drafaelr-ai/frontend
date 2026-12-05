import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchWithAuth } from '../../auth/fetchWithAuth';
import { API_URL } from '../../config';
import { formatCurrency } from '../../utils/format';
import { notify } from '../../utils/notify';
import InserirPagamentoModal from '../../components/modals/InserirPagamentoModal';
import DashboardHeader from '../Dashboard/components/DashboardHeader';
import './GlobalFinanceiro.css';


function openWork(obraId, page = 'home') {
    window.location.href = `${window.location.pathname}?obra=${obraId}&page=${page}`;
}

function getFinancialSummary(row) {
    const detail = row.detail?.sumarios;
    return {
        orcamento_total: detail?.orcamento_total ?? row.orcamento_total ?? 0,
        valores_pagos: detail?.valores_pagos ?? row.total_pago ?? 0,
        liberado_pagamento: detail?.liberado_pagamento ?? row.liberado_pagamento ?? 0,
        despesas_extras: detail?.despesas_extras ?? row.despesas_extras ?? 0,
    };
}

function getDueByWork(home) {
    // A previsão da home traz a lista completa até o fim da competência.
    // O status da API diferencia vencidos, vencimentos de hoje e futuros.
    const items = home?.kpis?.previsao_pagar?.itens;
    if (!Array.isArray(home?.obras) || !Array.isArray(items)) {
        throw new Error('Previsão de vencimentos indisponível.');
    }

    const byWork = new Map(home.obras.map(obra => [obra.id, { overdue: 0, dueThisMonth: 0 }]));
    for (const item of items) {
        const due = byWork.get(item.origem_id);
        if (!due) continue;
        if (!Number.isFinite(item.valor)) throw new Error('Valor de vencimento inválido.');
        if (item.situacao === 'vencido') due.overdue += item.valor;
        if (['vence_hoje', 'a_vencer'].includes(item.situacao)) due.dueThisMonth += item.valor;
    }
    return byWork;
}

export default function GlobalFinanceiro() {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [dueUnavailable, setDueUnavailable] = useState(false);
    const [search, setSearch] = useState('');
    const [showNewPayment, setShowNewPayment] = useState(false);
    const [selectedObraId, setSelectedObraId] = useState('');
    const [itensOrcamento, setItensOrcamento] = useState([]);
    const [loadingItensOrcamento, setLoadingItensOrcamento] = useState(false);

    const loadRows = useCallback(async () => {
        setLoading(true);
        const dueRequest = fetchWithAuth(`${API_URL}/home/obras`)
            .then(async response => {
                if (!response.ok) throw new Error('Falha ao consultar os vencimentos.');
                return getDueByWork(await response.json());
            })
            .catch(() => null);

        try {
            const obrasResponse = await fetchWithAuth(`${API_URL}/obras?mostrar_concluidas=true&incluir_arquivadas=true`);
            if (!obrasResponse.ok) throw new Error('Não foi possível carregar as obras.');
            const payload = await obrasResponse.json();
            const obras = Array.isArray(payload) ? payload : (payload.obras || []);
            const detailsRequest = Promise.allSettled(obras.map(async obra => {
                const response = await fetchWithAuth(`${API_URL}/obras/${obra.id}`);
                if (!response.ok) throw new Error(`Falha ao carregar ${obra.nome}`);
                return response.json();
            }));
            const [details, dueByWork] = await Promise.all([detailsRequest, dueRequest]);
            setDueUnavailable(!dueByWork);
            setRows(obras.map((obra, index) => ({
                ...obra,
                detail: details[index].status === 'fulfilled' ? details[index].value : null,
                due: (obra.arquivada || obra.concluida) ? null : dueByWork?.get(obra.id),
            })));
        } catch (error) {
            setDueUnavailable(true);
            setRows(previous => previous.map(row => ({ ...row, due: null })));
            notify.error(error.message || 'Erro ao carregar o painel financeiro.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadRows();
    }, [loadRows]);

    useEffect(() => {
        let active = true;
        setItensOrcamento([]);

        if (!showNewPayment || !selectedObraId) {
            setLoadingItensOrcamento(false);
            return () => { active = false; };
        }

        setLoadingItensOrcamento(true);
        fetchWithAuth(`${API_URL}/obras/${selectedObraId}/orcamento-eng/itens-lista`)
            .then(async response => {
                if (!response.ok) {
                    const error = await response.json().catch(() => ({}));
                    throw new Error(error.erro || 'Não foi possível carregar os itens do orçamento.');
                }
                return response.json();
            })
            .then(payload => {
                if (active) setItensOrcamento(Array.isArray(payload) ? payload : []);
            })
            .catch(error => {
                if (active) notify.error(error.message || 'Erro ao carregar os itens do orçamento.');
            })
            .finally(() => {
                if (active) setLoadingItensOrcamento(false);
            });

        return () => { active = false; };
    }, [selectedObraId, showNewPayment]);

    const openNewPayment = () => {
        setSelectedObraId('');
        setItensOrcamento([]);
        setShowNewPayment(true);
    };

    const closeNewPayment = () => {
        setShowNewPayment(false);
        setSelectedObraId('');
        setItensOrcamento([]);
    };

    const savePayment = async (paymentData, saveAndNew = false) => {
        if (!selectedObraId) {
            const error = new Error('Selecione a obra do lançamento.');
            notify.error(error.message);
            throw error;
        }

        try {
            const response = await fetchWithAuth(`${API_URL}/obras/${selectedObraId}/inserir-pagamento`, {
                method: 'POST',
                body: JSON.stringify(paymentData),
            });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(payload.erro || 'Erro ao inserir o lançamento.');

            if (!saveAndNew) {
                notify.success('Lançamento salvo no financeiro da obra.');
                closeNewPayment();
            }
            await loadRows();
            return payload;
        } catch (error) {
            notify.error(error.message || 'Erro ao inserir o lançamento.');
            throw error;
        }
    };

    const filteredRows = useMemo(() => {
        const term = search.trim().toLocaleLowerCase('pt-BR');
        if (!term) return rows;
        return rows.filter(row => [row.nome, row.cliente]
            .some(value => value?.toLocaleLowerCase('pt-BR').includes(term)));
    }, [rows, search]);

    const activeRows = useMemo(() => rows.filter(row => !row.arquivada), [rows]);

    const totals = useMemo(() => rows.reduce((acc, row) => {
        const summary = getFinancialSummary(row);
        acc.budget += summary.orcamento_total || 0;
        acc.paid += summary.valores_pagos || 0;
        acc.pending += summary.liberado_pagamento || 0;
        acc.extras += summary.despesas_extras || 0;
        return acc;
    }, { budget: 0, paid: 0, pending: 0, extras: 0 }), [rows]);

    const totalVencido = useMemo(() => {
        if (dueUnavailable) return null;
        const obrasEmAcompanhamento = rows.filter(row => !row.arquivada && !row.concluida);
        if (obrasEmAcompanhamento.some(row => !row.due)) return null;
        return obrasEmAcompanhamento.reduce((total, row) => total + row.due.overdue, 0);
    }, [rows, dueUnavailable]);

    return (
        <div className="fin-global-root">
            <DashboardHeader />
            <main className="fin-global-page">
                <header className="fin-global-hero">
                    <div>
                        <span className="fin-global-eyebrow">Todas as obras</span>
                        <h1>Painel financeiro</h1>
                        <p>Pagamentos, compromissos, boletos e caixa em um único módulo.</p>
                    </div>
                    <div className="fin-global-actions">
                        <label className="fin-global-search">
                            <i className="ti ti-search" aria-hidden="true" />
                            <input
                                aria-label="Buscar obra no financeiro"
                                value={search}
                                onChange={event => setSearch(event.target.value)}
                                placeholder="Buscar obra..."
                            />
                        </label>
                        <a className="fin-global-new fin-global-forecast" href="?page=cronograma-financeiro&amp;fonte=financeiro">
                            <i className="ti ti-calendar-dollar" aria-hidden="true" />
                            Previsão financeira
                        </a>
                        <button className="fin-global-new" type="button" onClick={openNewPayment} disabled={loading || !activeRows.length}>
                            <i className="ti ti-plus" aria-hidden="true" />
                            Novo lançamento
                        </button>
                    </div>
                </header>

                <section className="fin-global-kpis" aria-label="Resumo financeiro">
                    <article><i className="ti ti-clipboard-data" /><span>Orçamento das obras</span><strong>{formatCurrency(totals.budget)}</strong></article>
                    <article><i className="ti ti-circle-check" /><span>Total pago</span><strong>{formatCurrency(totals.paid)}</strong></article>
                    <article><i className="ti ti-calendar-dollar" /><span>Liberado e previsto</span><strong>{formatCurrency(totals.pending)}</strong></article>
                    <article className={totalVencido > 0 ? 'fin-global-kpi--overdue' : undefined}>
                        <i className="ti ti-alert-circle" aria-hidden="true" />
                        <span>Total vencido</span>
                        <strong>{loading ? '…' : totalVencido == null ? '—' : formatCurrency(totalVencido)}</strong>
                    </article>
                    <article><i className="ti ti-receipt" /><span>Fora da planilha</span><strong>{formatCurrency(totals.extras)}</strong></article>
                </section>

                <section className="fin-global-panel">
                    <div className="fin-global-panel__title">
                        <div><span className="fin-global-eyebrow">Acesso rápido por obra</span><h2>Financeiro por obra</h2><p>Valores vencidos e a vencer no mês sem abrir a obra.</p></div>
                        <strong>{filteredRows.length}</strong>
                    </div>
                    {!loading && totalVencido == null && (
                        <p className="fin-global-due-notice" role="status">Não foi possível consultar todos os vencimentos agora.</p>
                    )}
                    {loading ? (
                        <div className="fin-global-empty"><i className="ti ti-loader-2" /><p>Consolidando os pagamentos...</p></div>
                    ) : filteredRows.length ? (
                        <div className="fin-global-list">
                            {filteredRows.map(row => {
                                const summary = getFinancialSummary(row);
                                const due = row.due;
                                const dueNote = row.arquivada || row.concluida
                                    ? 'Fora da previsão ativa'
                                    : 'Vencimentos indisponíveis';
                                const percent = summary.orcamento_total > 0
                                    ? summary.valores_pagos / summary.orcamento_total * 100
                                    : 0;
                                return (
                                    <article className={`fin-work-card${row.arquivada ? ' fin-work-card--archived' : ''}`} key={row.id}>
                                        <button className="fin-work-main" onClick={() => openWork(row.id, 'home')}>
                                            <span className="fin-work-icon"><i className="ti ti-building" /></span>
                                            <span className="fin-work-name">
                                                <span className="fin-work-title">
                                                    <strong>{row.nome}</strong>
                                                    {row.arquivada ? <em>Arquivada</em> : null}
                                                </span>
                                                <small>{row.arquivada ? 'Histórico preservado' : `${row.cliente || 'Obra ativa'} · ${percent.toFixed(0)}% pago`}</small>
                                            </span>
                                            <i className="ti ti-chevron-right" />
                                        </button>
                                        <div className={`fin-work-due${due ? '' : ' fin-work-due--unavailable'}`} aria-label={`Vencimentos de ${row.nome}`}>
                                            <div className="fin-work-due__overdue"><small>Vencido</small><strong>{due ? formatCurrency(due.overdue) : '—'}</strong></div>
                                            <div className="fin-work-due__month"><small>A vencer no mês</small><strong>{due ? formatCurrency(due.dueThisMonth) : '—'}</strong></div>
                                            {!due && <small className="fin-work-due__note">{dueNote}</small>}
                                        </div>
                                        <div className="fin-work-links" aria-label={`Atalhos financeiros de ${row.nome}`}>
                                            <button type="button" onClick={() => openWork(row.id, 'extrato')}><i className="ti ti-list-details" aria-hidden="true" /> Extrato</button>
                                            <button onClick={() => openWork(row.id, 'financeiro')}><i className="ti ti-calendar-dollar" /> Cronograma</button>
                                            <button onClick={() => openWork(row.id, 'boletos')}><i className="ti ti-file-invoice" /> Boletos</button>
                                            <button onClick={() => openWork(row.id, 'caixa')}><i className="ti ti-cash" /> Caixa</button>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="fin-global-empty"><i className="ti ti-building-off" /><h3>Nenhuma obra encontrada</h3><p>Ajuste a busca ou confira suas permissões.</p></div>
                    )}
                </section>
            </main>

            {showNewPayment && (
                <InserirPagamentoModal
                    obraId={selectedObraId}
                    obras={activeRows.map(({ id, nome, cliente }) => ({ id, nome, cliente }))}
                    onObraChange={setSelectedObraId}
                    onClose={closeNewPayment}
                    onSave={savePayment}
                    itensOrcamento={itensOrcamento}
                    loadingItensOrcamento={loadingItensOrcamento}
                />
            )}
        </div>
    );
}
