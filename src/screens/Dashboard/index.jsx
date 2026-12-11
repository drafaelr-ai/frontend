import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { fetchWithAuth } from '../../auth/fetchWithAuth';
import { API_URL } from '../../config';
import { formatCurrency } from '../../utils/format';
import { notify } from '../../utils/notify';
import { logger } from '../../utils/logger';
import StatCard from './components/StatCard';
import ProgressBar from './components/ProgressBar';
import ActivityItem from './components/ActivityItem';
import DashboardHeader from './components/DashboardHeader';
import ObraCardActions from './components/ObraCardActions';
import NovaObraModal from '../../components/modals/NovaObraModal';
import './Dashboard.css';

// --- helpers ---

function getGreeting() {
    const h = new Date().getHours();
    if (h < 12) return 'Bom dia';
    if (h < 18) return 'Boa tarde';
    return 'Boa noite';
}

function competenciaAtual() {
    const hoje = new Date();
    return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
}

function valorOuTraco(valor) {
    return valor == null ? '—' : formatCurrency(valor);
}

function OperationalRow({ icon, label, value, detail }) {
    return (
        <div className="db-operation-row">
            <i className={`ti ${icon}`} aria-hidden="true" />
            <dt>{label}</dt>
            <dd><strong>{value}</strong>{detail && <small>{detail}</small>}</dd>
        </div>
    );
}

function FinancialMetric({ icon, label, value }) {
    return (
        <div className="db-financial-metric">
            <span><i className={`ti ${icon}`} aria-hidden="true" /> {label}</span>
            <strong>{valorOuTraco(value)}</strong>
        </div>
    );
}

function dataBRcurta(iso) {
    if (!iso) return '';
    const [, m, d] = String(iso).slice(0, 10).split('-');
    return `${d}/${m}`;
}

function situacaoPendenciaLabel(p) {
    if (p.situacao === 'vencido') return `vencido há ${Math.abs(p.dias)} dia${Math.abs(p.dias) !== 1 ? 's' : ''}`;
    if (p.situacao === 'vence_hoje') return 'vence hoje';
    if (p.dias === 1) return 'vence amanhã';
    return `vence ${dataBRcurta(p.data_vencimento)}`;
}

function formatTimestamp(dateStr) {
    if (!dateStr) return '';
    try {
        const d = new Date(dateStr);
        const now = new Date();
        const diffMs = now - d;
        const diffDays = Math.floor(diffMs / 86400000);
        if (diffDays === 0) return 'Hoje';
        if (diffDays === 1) return 'Ontem';
        if (diffDays < 7) return `${diffDays}d atrás`;
        return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    } catch {
        return '';
    }
}

function ultimaAtividadeLabel(historico) {
    if (!Array.isArray(historico) || historico.length === 0) return '—';
    const datas = historico
        .map(h => h.data ?? h.data_lancamento ?? h.created_at)
        .filter(Boolean)
        .sort()
        .reverse();
    if (!datas.length) return '—';
    const label = formatTimestamp(datas[0]);
    return label ? (label === 'Hoje' || label === 'Ontem' ? label.toLowerCase() : `há ${label.replace('d atrás', ' dias')}`.replace('há Hoje', 'hoje')) : '—';
}

function ActivityIcon({ tipo }) {
    const map = {
        lancamento:  <i className="ti ti-cash" aria-hidden="true" />,
        servico:     <i className="ti ti-tools" aria-hidden="true" />,
        nota_fiscal: <i className="ti ti-file-invoice" aria-hidden="true" />,
        orcamento:   <i className="ti ti-clipboard-list" aria-hidden="true" />,
        boleto:      <i className="ti ti-receipt" aria-hidden="true" />,
    };
    return map[tipo] ?? <i className="ti ti-dots-circle-horizontal" aria-hidden="true" />;
}

// Mapeia o tipo da pendência (vindo de /home/alertas) pra aba certa dentro
// da obra. 'lancamento' fica de fora: não existe na Cronograma Financeiro
// (só tem pagamento futuro/parcelado) — mora na lista "a pagar" da home da
// obra, então usa ?foco= pra pré-filtrar em vez de mudar de página.
const PAGINA_POR_TIPO = {
    parcela: 'financeiro',
    pagamento_futuro: 'financeiro',
    boleto: 'boletos',
};

async function navigateToObra(obraId, tipo, descricao, selectModule) {
    const pagina = PAGINA_POR_TIPO[tipo];
    if (pagina) {
        await selectModule?.('financeiro');
        window.location.href = `?obra=${obraId}&page=${pagina}`;
        return;
    }
    if (tipo === 'lancamento' && descricao) {
        await selectModule?.('financeiro');
        // descrição chega como "Nome — Fornecedor"; a lista "a pagar" filtra
        // só pelo nome (fornecedor é comparado à parte lá), então usa só a 1ª parte.
        const foco = descricao.split(' — ')[0];
        window.location.href = `?obra=${obraId}&foco=${encodeURIComponent(foco)}`;
        return;
    }
    window.location.href = `?obra=${obraId}`;
}

async function carregarDetalhesObras(obras, signal) {
    const resultados = await Promise.allSettled(obras.map(async obra => {
        const id = obra.id ?? obra.obra_id;
        const response = await fetchWithAuth(`${API_URL}/obras/${id}`, { signal });
        return [id, { detail: response.ok ? await response.json() : null }];
    }));
    return Object.fromEntries(resultados.flatMap(r => r.status === 'fulfilled' ? [r.value] : []));
}

// --- loading skeleton ---
function LoadingSkeleton() {
    return (
        <div className="db-root">
            <div className="db-header">
                <div className="db-header-left">
                    <div className="db-skeleton" style={{ width: 180, height: 22, marginBottom: 6 }} />
                    <div className="db-skeleton" style={{ width: 120, height: 14 }} />
                </div>
            </div>
            <div className="db-kpi-grid" style={{ marginBottom: 12 }}>
                {[0,1,2,3,4].map(i => <div key={i} className="db-skeleton db-skeleton-kpi" />)}
            </div>
            <div className="db-section">
                <div className="db-skeleton" style={{ width: 80, height: 12, marginBottom: 10 }} />
                <div className="db-obras-grid">
                    {[0,1,2,3].map(i => <div key={i} className="db-skeleton db-skeleton-obra" />)}
                </div>
            </div>
            <div className="db-section">
                <div className="db-skeleton" style={{ width: 100, height: 12, marginBottom: 10 }} />
                <div className="db-activity-list">
                    {[0,1,2,3,4].map(i => <div key={i} className="db-skeleton db-skeleton-activity" style={{ margin: '0 14px', marginBottom: 8 }} />)}
                </div>
            </div>
        </div>
    );
}

// --- main component ---
export default function Dashboard({ podeAcessarFinanceiro }) {
    const { user, selectModule } = useAuth();
    const [tela, setTela] = useState(() => window.location.hash === '#obras' ? 'obras' : 'dashboard');
    const [competencia, setCompetencia] = useState(competenciaAtual);
    const [obras, setObras] = useState([]);
    const [obraDetails, setObraDetails] = useState({});  // { [id]: { detail } }
    const [homeData, setHomeData] = useState(null);      // /home/obras (MO, material, previsão)
    const [alertas, setAlertas] = useState(null);        // /home/alertas
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [filtroObras, setFiltroObras] = useState('ativas');
    const [vencidasListOpen, setVencidasListOpen] = useState(false);
    const [previsaoListOpen, setPrevisaoListOpen] = useState(false);
    const [detalhamentoOpen, setDetalhamentoOpen] = useState(false);
    const [exportMenuOpen, setExportMenuOpen] = useState(false);
    const [exportando, setExportando] = useState(false);
    const [novaObraOpen, setNovaObraOpen] = useState(false);
    const podeCadastrarObra = ['administrador', 'master'].includes(user?.role);

    const exportarPendenciasPdf = async (escopo) => {
        setExportMenuOpen(false);
        setExportando(true);
        try {
            const res = await fetchWithAuth(`${API_URL}/home/pendencias/export-pdf?escopo=${escopo}`);
            if (!res.ok) {
                const body = await res.json().catch(() => ({}));
                notify.error(body.mensagem || body.erro || 'Nenhuma pendência encontrada para esse filtro.');
                return;
            }
            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `pendencias_${escopo}_${new Date().toISOString().slice(0, 10)}.pdf`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (e) {
            logger.error('export pendências pdf', e);
            notify.error('Erro ao exportar PDF.');
        } finally {
            setExportando(false);
        }
    };

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [obrasRes, alertasRes] = await Promise.allSettled([
                fetchWithAuth(`${API_URL}/obras?incluir_arquivadas=true`),
                fetchWithAuth(`${API_URL}/home/alertas`),
            ]);
            if (obrasRes.status !== 'fulfilled' || !obrasRes.value.ok) {
                throw new Error('Falha ao carregar obras');
            }
            const obrasData = await obrasRes.value.json();
            const list = Array.isArray(obrasData) ? obrasData
                : Array.isArray(obrasData.obras) ? obrasData.obras
                : [];
            setObras(list);

            if (alertasRes.status === 'fulfilled' && alertasRes.value.ok) {
                setAlertas(await alertasRes.value.json());
            }

            setObraDetails(await carregarDetalhesObras(list.filter(o => !o.concluida && !o.arquivada)));
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { loadData(); }, [loadData]);

    const consultarArquivadas = tela === 'obras' && filtroObras !== 'ativas';
    useEffect(() => {
        if (loading || !consultarArquivadas) return;
        const controller = new AbortController();
        carregarDetalhesObras(obras.filter(o => o.arquivada), controller.signal).then(detalhes => {
            if (!controller.signal.aborted) setObraDetails(anteriores => ({ ...anteriores, ...detalhes }));
        });
        return () => controller.abort();
    }, [loading, consultarArquivadas, obras]);

    useEffect(() => {
        const sincronizarTela = () => setTela(window.location.hash === '#obras' ? 'obras' : 'dashboard');
        window.addEventListener('hashchange', sincronizarTela);
        return () => window.removeEventListener('hashchange', sincronizarTela);
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        fetchWithAuth(`${API_URL}/home/obras?competencia=${encodeURIComponent(competencia)}`, {
            signal: controller.signal,
        }).then(async response => {
            const data = response.ok ? await response.json() : null;
            if (!controller.signal.aborted) setHomeData(data);
        }).catch(err => {
            if (!controller.signal.aborted) {
                setHomeData(null);
                logger.error('carregar resumo de obras', err);
            }
        });
        return () => controller.abort();
    }, [competencia, obras]);

    // --- agregações ---
    const kpis = useMemo(() => {
        let totalOrcamento = 0;
        let totalPago = 0;
        let countObrasAtivas = 0;
        obras.filter(o => !o.concluida && !o.arquivada).forEach(obra => {
            const id = obra.id ?? obra.obra_id;
            const d = obraDetails[id];
            countObrasAtivas++;
            if (d?.detail?.sumarios) {
                totalOrcamento += d.detail.sumarios.orcamento_total ?? 0;
                totalPago      += d.detail.sumarios.valores_pagos ?? 0;
            }
        });
        return { totalOrcamento, totalPago, countObrasAtivas };
    }, [obras, obraDetails]);

    const homePorObra = useMemo(() => {
        const map = {};
        (homeData?.obras || []).forEach(o => { map[o.id] = o; });
        return map;
    }, [homeData]);

    const pendObras = useMemo(
        () => (alertas?.pendencias || []).filter(p => p.modulo === 'obras'),
        [alertas]
    );
    const pendVencidas = pendObras.filter(p => p.situacao === 'vencido');
    // Contagem/soma vêm de resumo (calculado no backend sobre a lista
    // completa, sem corte) em vez de pendVencidas.length — se algum dia a
    // API voltar a paginar/cortar a lista de itens, a contagem exibida
    // continua correta mesmo assim.
    const vencidosQtd = alertas?.resumo?.obras?.vencidos ?? pendVencidas.length;
    const vencidosValor = alertas?.resumo?.obras?.valor_vencido ?? pendVencidas.reduce((s, p) => s + p.valor, 0);

    const activityFeed = useMemo(() => {
        const items = [];
        obras.filter(o => !o.concluida && !o.arquivada).forEach(obra => {
            const id = obra.id ?? obra.obra_id;
            const historico = obraDetails[id]?.detail?.historico_unificado;
            if (!Array.isArray(historico)) return;
            historico.forEach(h => items.push({ ...h, obraId: id, obraName: obra.nome }));
        });
        items.sort((a, b) => {
            const da = new Date(a.data ?? a.data_lancamento ?? a.created_at ?? 0);
            const db = new Date(b.data ?? b.data_lancamento ?? b.created_at ?? 0);
            return db - da;
        });
        return items.slice(0, 10);
    }, [obras, obraDetails]);

    const displayObras = useMemo(() => {
        if (filtroObras === 'arquivadas') return obras.filter(o => o.arquivada);
        if (filtroObras === 'todas') return obras.filter(o => !o.concluida);
        return obras.filter(o => !o.concluida && !o.arquivada);
    }, [obras, filtroObras]);

    if (loading) return <LoadingSkeleton />;

    if (error) {
        return (
            <div className="db-root">
                <div className="db-empty">
                    <i className="ti ti-alert-triangle" aria-hidden="true" />
                    <p>Erro ao carregar: {error}</p>
                    <button className="db-section-link" onClick={loadData} style={{ marginTop: 8 }}>
                        Tentar novamente
                    </button>
                </div>
            </div>
        );
    }

    const obrasView = tela === 'obras';
    const hk = homeData?.competencia === competencia ? homeData.kpis : null;
    const operacional = hk ? homeData.operacional : null;
    const previsao = hk?.previsao_pagar;
    const pctOrc = kpis.totalOrcamento > 0 ? (kpis.totalPago / kpis.totalOrcamento) * 100 : null;

    return (
        <div className="db-root db-redesign">
            <DashboardHeader
                tela={tela}
                onFinanceiro={podeAcessarFinanceiro ? () => selectModule('financeiro') : undefined}
            />
            <main className="db-redesign-content">
            <NovaObraModal
                isOpen={novaObraOpen}
                onClose={() => setNovaObraOpen(false)}
                onSaved={loadData}
            />
            <div className="db-header">
                <div className="db-header-left">
                    <h1>{obrasView ? 'Visão geral das obras' :
                        `${getGreeting()}${user?.username ? `, ${user.username.split(' ')[0]}` : ''}`}</h1>
                    <p>{obrasView
                        ? `${kpis.countObrasAtivas} obra${kpis.countObrasAtivas === 1 ? ' ativa' : 's ativas'}`
                        : 'Visão geral das operações'}</p>
                </div>
                <div className="db-header-actions">
                    <input
                        type="month"
                        aria-label="Mês de referência"
                        value={competencia}
                        onChange={event => {
                            if (event.target.value) {
                                setCompetencia(event.target.value);
                                setPrevisaoListOpen(false);
                            }
                        }}
                    />
                    {!obrasView && <a href="#obras" className="db-new-obra-btn">Ver obras <i className="ti ti-arrow-right" aria-hidden="true" /></a>}
                    {obrasView && podeCadastrarObra && (
                        <button className="db-new-obra-btn" onClick={() => setNovaObraOpen(true)}>
                            <i className="ti ti-plus" aria-hidden="true" /> Nova obra
                        </button>
                    )}
                </div>
            </div>

            <div className="db-financial-overview">
                <section className="db-budget">
                    <h2><i className="ti ti-coins" aria-hidden="true" /> Orçamento executado</h2>
                    <strong>{pctOrc == null ? '—' : `${pctOrc.toFixed(0)}%`}</strong>
                    <p>de {formatCurrency(kpis.totalOrcamento)}</p>
                    {pctOrc > 100 ? (
                        <div className="db-budget-overrun" style={{ '--budget-limit': `${10000 / pctOrc}%` }}>
                            <span className="db-budget-limit">100%</span>
                            <span className="db-budget-excess">+{Math.round(pctOrc - 100)} p.p.</span>
                        </div>
                    ) : pctOrc != null && (
                        <ProgressBar current={kpis.totalPago} total={kpis.totalOrcamento}
                            showLabels={false} variant="warning" height={10} />
                    )}
                </section>
                <div className="db-financial-metrics">
                    <FinancialMetric label="Saídas no mês" value={hk?.saidas_mes} icon="ti-arrows-diagonal" />
                    <button type="button" className="db-kpi-previsao"
                        disabled={!previsao?.qtd} aria-expanded={previsaoListOpen}
                        onClick={() => setPrevisaoListOpen(v => !v)}>
                        <span className="db-kpi-previsao-label">
                            <i className="ti ti-calendar-due" aria-hidden="true" /> A pagar no mês
                            {!!previsao?.qtd && <i className={`ti ti-chevron-${previsaoListOpen ? 'up' : 'down'}`} aria-hidden="true" />}
                        </span>
                        <span className="db-kpi-previsao-value num">{valorOuTraco(previsao?.total)}</span>
                        {previsao && (
                            <span className="db-kpi-previsao-sub">
                                {previsao.qtd} título{previsao.qtd === 1 ? '' : 's'} até {dataBRcurta(previsao.ate)}
                            </span>
                        )}
                    </button>
                    {obrasView && (
                        <>
                            <FinancialMetric label="Mão de obra" value={hk?.mo_total} icon="ti-users" />
                            <FinancialMetric label="Material" value={hk?.material_total} icon="ti-wall" />
                        </>
                    )}
                </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: detalhamentoOpen ? 0 : 20, flexWrap: 'wrap', gap: 8 }}>
                <button className="db-section-link" onClick={() => setDetalhamentoOpen(v => !v)}>
                    {detalhamentoOpen ? 'Ocultar' : 'Ver'} detalhamento completo (Equipamento, Serviço, Despesa, Boleto)
                    <i className={`ti ti-chevron-${detalhamentoOpen ? 'up' : 'down'}`} aria-hidden="true" style={{ marginLeft: 4 }} />
                </button>
                <div className="db-export-wrap">
                    <button
                        className="db-section-link"
                        disabled={exportando}
                        onClick={() => setExportMenuOpen(v => !v)}
                    >
                        <i className="ti ti-file-type-pdf" aria-hidden="true" style={{ marginRight: 4 }} />
                        {exportando ? 'Gerando PDF…' : 'Exportar pendências'}
                        {!exportando && <i className={`ti ti-chevron-${exportMenuOpen ? 'up' : 'down'}`} aria-hidden="true" style={{ marginLeft: 4 }} />}
                    </button>
                    {exportMenuOpen && (
                        <>
                            <div className="db-export-overlay" onClick={() => setExportMenuOpen(false)} />
                            <div className="db-export-menu">
                                <button onClick={() => exportarPendenciasPdf('vencidas')}>
                                    <i className="ti ti-alert-triangle" aria-hidden="true" /> Só vencidas
                                </button>
                                <button onClick={() => exportarPendenciasPdf('todas')}>
                                    <i className="ti ti-calendar-due" aria-hidden="true" /> Vencidas + a vencer no mês
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </div>
            {detalhamentoOpen && (
                <div className="db-kpi-grid db-kpi-grid--4" style={{ marginBottom: 20 }}>
                    <StatCard label="Equipamento (total)" value={formatCurrency(hk?.equipamento_total ?? 0)}
                        icon={<i className="ti ti-forklift" aria-hidden="true" />} />
                    <StatCard label="Serviço (total)" value={formatCurrency(hk?.servico_total ?? 0)}
                        icon={<i className="ti ti-tools" aria-hidden="true" />} />
                    <StatCard label="Despesa (total)" value={formatCurrency(hk?.despesa_total ?? 0)}
                        icon={<i className="ti ti-receipt-2" aria-hidden="true" />} />
                    <StatCard label="Boleto (total)" value={formatCurrency(hk?.boleto_total ?? 0)}
                        icon={<i className="ti ti-file-invoice" aria-hidden="true" />} />
                </div>
            )}

            {previsaoListOpen && (previsao?.itens?.length ?? 0) > 0 && (
                <div className="db-previsao-list">
                    {previsao.itens.map((p, i) => (
                        <div
                            key={i}
                            className="db-previsao-list-item"
                            onClick={() => p.origem_id && navigateToObra(p.origem_id, p.tipo, p.descricao, selectModule)}
                        >
                            <div className="db-previsao-list-main">
                                <span className="db-previsao-list-desc">{p.descricao}</span>
                                <span className={`db-previsao-list-sit${p.situacao === 'vencido' ? ' vencido' : ''}`}>
                                    {situacaoPendenciaLabel(p)}
                                </span>
                            </div>
                            <div className="db-previsao-list-origem">{p.origem || '—'}</div>
                            <div className="db-previsao-list-valor">{formatCurrency(p.valor)}</div>
                            {p.origem_id
                                ? <i className="ti ti-chevron-right" aria-hidden="true" />
                                : <span className="db-alert-list-none">indisponível</span>}
                        </div>
                    ))}
                </div>
            )}

            {/* Alerta de vencidos */}
            {vencidosQtd > 0 && (
                <div className="db-alert-wrap">
                    <div className="db-alert-banner">
                        <i className="ti ti-alert-triangle" aria-hidden="true" />
                        <span>
                            {vencidosQtd} pendência{vencidosQtd !== 1 ? 's' : ''} vencida{vencidosQtd !== 1 ? 's' : ''}
                            {' '}({formatCurrency(vencidosValor)})
                            {' '}— {[...new Set(pendVencidas.map(p => p.origem).filter(Boolean))].slice(0, 3).join(', ')}
                        </span>
                        <span style={{ flex: 1 }} />
                        <button
                            className="db-alert-banner-cta"
                            disabled={exportando}
                            onClick={() => exportarPendenciasPdf('vencidas')}
                        >
                            <i className="ti ti-file-type-pdf" aria-hidden="true" /> PDF completo
                        </button>
                        <button
                            className="db-alert-banner-cta"
                            onClick={() => setVencidasListOpen(v => !v)}
                        >
                            {vencidasListOpen ? 'Ocultar' : 'Ver pendências'} <i className={`ti ti-chevron-${vencidasListOpen ? 'up' : 'down'}`} aria-hidden="true" />
                        </button>
                    </div>
                    {vencidasListOpen && (
                        <div className="db-alert-list">
                            {pendVencidas.map((p, i) => (
                                <div
                                    key={i}
                                    className={`db-alert-list-item${p.origem_id ? '' : ' db-alert-list-item--disabled'}`}
                                    onClick={() => p.origem_id && navigateToObra(p.origem_id, p.tipo, p.descricao, selectModule)}
                                >
                                    <div className="db-alert-list-main">
                                        <span className="db-alert-list-desc">{p.descricao}</span>
                                        <span className="db-alert-list-sit">{situacaoPendenciaLabel(p)}</span>
                                    </div>
                                    <div className="db-alert-list-origem">{p.origem || '—'}</div>
                                    <div className="db-alert-list-valor">{formatCurrency(p.valor)}</div>
                                    {p.origem_id
                                        ? <i className="ti ti-chevron-right" aria-hidden="true" />
                                        : <span className="db-alert-list-none" title="Obra de origem não encontrada — pode ter sido arquivada ou excluída">indisponível</span>}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {obrasView ? (
                <div className="db-works">
                    {/* Obras */}
                    <div className="db-section">
                        <div className="db-filtro-obras">
                            <button
                                className={`db-filtro-chip${filtroObras === 'ativas' ? ' active' : ''}`}
                                onClick={() => setFiltroObras('ativas')}
                            >
                                Ativas
                            </button>
                            <button
                                className={`db-filtro-chip${filtroObras === 'arquivadas' ? ' active' : ''}`}
                                onClick={() => setFiltroObras('arquivadas')}
                            >
                                Arquivadas
                            </button>
                            <button
                                className={`db-filtro-chip${filtroObras === 'todas' ? ' active' : ''}`}
                                onClick={() => setFiltroObras('todas')}
                            >
                                Todas
                            </button>
                        </div>
                        <div className="db-section-header">
                            <h2 className="db-section-title">
                                {filtroObras === 'ativas' && `Obras Ativas (${displayObras.length})`}
                                {filtroObras === 'arquivadas' && `Obras Arquivadas (${displayObras.length})`}
                                {filtroObras === 'todas' && `Todas as Obras (${displayObras.length})`}
                            </h2>
                        </div>
                        {displayObras.length === 0 ? (
                            <div className="db-card">
                                <div className="db-empty">
                                    <i className="ti ti-building-off" aria-hidden="true" />
                                    <p>{filtroObras === 'arquivadas' ? 'Nenhuma obra arquivada' : 'Nenhuma obra ativa'}</p>
                                </div>
                            </div>
                        ) : (
                            <div className="db-obras-grid">
                                {displayObras.map(obra => {
                                    const id = obra.id ?? obra.obra_id;
                                    const d = obraDetails[id];
                                    const h = homePorObra[id];
                                    const sumarios = d?.detail?.sumarios;
                                    const orcTotal = sumarios?.orcamento_total ?? 0;
                                    const pago = sumarios?.valores_pagos ?? null;
                                    const pct = orcTotal > 0 ? (pago / orcTotal) * 100 : 0;
                                    const vencidos = h?.vencidos_qtd ?? 0;

                                    return (
                                        <div
                                            key={id}
                                            className={`db-obra-tile${obra.arquivada ? ' db-obra-tile--arquivada' : ''}`}
                                            onClick={() => navigateToObra(id)}
                                            role="button"
                                            tabIndex={0}
                                            aria-label={`Abrir obra ${obra.nome}`}
                                            onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === 'Enter') navigateToObra(id); }}
                                        >
                                            <div className="db-obra-tile-header">
                                                <span className="db-obra-tile-name">
                                                    <span
                                                        className="db-obra-status-dot"
                                                        style={{ background: vencidos > 0 ? 'var(--status-danger)' : 'var(--status-success)' }}
                                                    />
                                                    {obra.nome}
                                                </span>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                                                    {obra.arquivada && (
                                                        <span className="db-obra-badge-archived">
                                                            <i className="ti ti-archive" aria-hidden="true" />
                                                            Arquivada
                                                        </span>
                                                    )}
                                                    {!obra.arquivada && vencidos > 0 && (
                                                        <span className="db-obra-badge" style={{
                                                            background: 'var(--status-danger-bg)',
                                                            color: 'var(--status-danger)',
                                                        }}>
                                                            {vencidos} vencido{vencidos !== 1 ? 's' : ''}
                                                        </span>
                                                    )}
                                                    {!obra.arquivada && vencidos === 0 && (
                                                        <span className="db-obra-badge" style={{
                                                            background: 'var(--status-success-bg)',
                                                            color: 'var(--status-success-text)',
                                                        }}>
                                                            Em dia
                                                        </span>
                                                    )}
                                                    <ObraCardActions
                                                        obraId={id}
                                                        obraName={obra.nome}
                                                        obraCliente={obra.cliente}
                                                        obraArquivada={obra.arquivada}
                                                        onNavigate={() => navigateToObra(id)}
                                                        onDeleted={loadData}
                                                        onArchived={loadData}
                                                        onUnarchived={loadData}
                                                        onEdited={loadData}
                                                    />
                                                </div>
                                            </div>
                                            {obra.cliente && (
                                                <div className="db-obra-tile-client">{obra.cliente}</div>
                                            )}
                                            <div className="db-obra-stats-row">
                                                <div className="db-obra-stat">
                                                    <span className="db-obra-stat-label">Orçamento executado</span>
                                                    <span className={`db-obra-stat-value${pct > 100 ? ' db-over-budget' : ''}`}>
                                                        {orcTotal > 0 && pago != null ? `${pct.toFixed(0)}%` : '—'}
                                                    </span>
                                                    {orcTotal > 0 && <small>Previsto {formatCurrency(orcTotal)}</small>}
                                                </div>
                                                <div className="db-obra-stat">
                                                    <span className="db-obra-stat-label">Total já pago</span>
                                                    <span className="db-obra-stat-value">{valorOuTraco(pago)}</span>
                                                </div>
                                            </div>
                                            <ProgressBar current={pago ?? 0} total={orcTotal} showLabels={false}
                                                variant={pct > 100 ? 'danger' : 'success'} height={6} />
                                            <div className="db-obra-footer">
                                                <span>Última atividade: {ultimaAtividadeLabel(d?.detail?.historico_unificado)}</span>
                                                <a className="extrato-atalho" href={`?obra=${id}&page=extrato&modulo=obras`}
                                                    aria-label={`Extrato de ${obra.nome}`} onClick={event => event.stopPropagation()}>
                                                    <i className="ti ti-list-details" aria-hidden="true" /> Extrato
                                                </a>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

            ) : (
                <div className="db-main-cols">
                    <section className="db-section db-operational-summary" aria-labelledby="db-operational-title">
                        <div className="db-section-header">
                            <h2 className="db-section-title" id="db-operational-title">
                                <i className="ti ti-chart-bar" aria-hidden="true" /> Resumo operacional
                            </h2>
                        </div>
                        <dl className="db-operation-list">
                            <OperationalRow icon="ti-helmet" label="Obras ativas" value={kpis.countObrasAtivas} />
                            {operacional?.disponivel && (
                                <>
                                    <OperationalRow icon="ti-packages" label="Estoque disponível"
                                        value={valorOuTraco(operacional.valor_estoque)}
                                        detail={`${operacional.quantidade_estoque} un. em ${operacional.itens_com_estoque} itens`} />
                                    <OperationalRow icon="ti-tool" label="Equipamentos em estoque"
                                        value={valorOuTraco(operacional.valor_equipamentos)} />
                                    <OperationalRow icon="ti-calendar" label="Locações mensais"
                                        value={valorOuTraco(operacional.valor_locacao_mensal)} />
                                </>
                            )}
                            <OperationalRow icon="ti-gas-station" label="Gasto com combustível"
                                value={valorOuTraco(hk?.combustivel_mes)} detail="No mês" />
                            <OperationalRow icon="ti-tools-kitchen-2" label="Gasto com alimentação"
                                value={valorOuTraco(hk?.alimentacao_mes)} detail="No mês" />
                        </dl>
                    </section>
                <div className="db-section db-activity-col">
                    <div className="db-section-header">
                        <h2 className="db-section-title"><i className="ti ti-clock" aria-hidden="true" /> Atividade recente</h2>
                    </div>
                    {activityFeed.length === 0 ? (
                        <div className="db-card">
                            <div className="db-empty">
                                <i className="ti ti-history" aria-hidden="true" />
                                <p>Sem atividade recente</p>
                            </div>
                        </div>
                    ) : (
                        <div className="db-activity-list">
                            {activityFeed.map((item, idx) => {
                                const tipo = item.tipo ?? item.type ?? 'lancamento';
                                const title = item.descricao ?? item.titulo ?? item.nome ?? tipo;
                                const description = item.valor != null ? formatCurrency(item.valor) : undefined;
                                const dateKey = item.data ?? item.data_lancamento ?? item.created_at;
                                return (
                                    <ActivityItem
                                        key={`${item.obraId}-${idx}`}
                                        icon={<ActivityIcon tipo={tipo} />}
                                        title={title}
                                        description={description}
                                        timestamp={formatTimestamp(dateKey)}
                                        obraName={item.obraName}
                                        isLast={idx === activityFeed.length - 1}
                                        onClick={() => navigateToObra(item.obraId)}
                                    />
                                );
                            })}
                        </div>
                    )}
                </div>
                </div>
            )}
            </main>
        </div>
    );
}
