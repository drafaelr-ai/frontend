/**
 * ===================================================================================
 * OBRALY - MÓDULO ADMINISTRATIVO (Frontend)
 * Gestão Patrimonial - Controle de imóveis, despesas e receitas
 * ===================================================================================
 */

import React, { useState, useEffect, createContext, useContext } from 'react';
import { notify, confirmDialog } from './utils/notify';
import { logger } from './utils/logger';
import { fetchWithAuthAdmin } from './auth/fetchWithAuthAdmin';
import { fetchWithAuth } from './auth/fetchWithAuth';
import { API_URL } from './config';
import { setToken as storeToken, getToken as loadToken, removeToken as deleteToken } from './auth/tokenStorage';
import GerarSuperlinkAdminModal from './components/modals/GerarSuperlinkAdminModal';
import useModuleTabHistory from './hooks/useModuleTabHistory';
import { iconeCategoria } from './utils/iconeCategoria';


// ===================================================================================
// CONFIGURAÇÃO
// ===================================================================================

const API_URL_ADMIN = 'https://obraly-admin-api.fly.dev';

const EMPRESAS_IMPOSTOS = [
    ['construtora', 'Bayma Filho Construtora'],
    ['holding', 'Bayma Filho Capital Holding'],
    ['boa_estadia', 'Boa Estadia'],
];
const GRUPOS_IMPOSTOS = [...EMPRESAS_IMPOSTOS, ['sem_empresa', 'Sem empresa definida']];
const nomeEmpresaImposto = empresa => EMPRESAS_IMPOSTOS.find(([id]) => id === empresa)?.[1] ?? 'Sem empresa definida';

function EmpresaImpostoSelect({ value, onChange }) {
    const id = React.useId();
    return (
        <div style={styles.formGroup}>
            <label htmlFor={id} style={styles.label}>Empresa *</label>
            <select id={id} required value={value} onChange={e => onChange(e.target.value)} style={styles.select}>
                <option value="">Selecione a empresa</option>
                {EMPRESAS_IMPOSTOS.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
            </select>
        </div>
    );
}


// ===================================================================================
// CONTEXTO DE AUTENTICAÇÃO
// ===================================================================================

const AuthAdminContext = createContext();

const useAuthAdmin = () => useContext(AuthAdminContext);

// ===================================================================================
// HELPERS
// ===================================================================================

const formatCurrency = (value) => {
    if (typeof value !== 'number') value = 0;
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

// Escapa valores dinâmicos antes de interpolar em HTML gerado via string (ex: relatórios PDF),
// prevenindo XSS quando o valor vem de campos livres (nome de imóvel, categoria, etc).
const escapeHtml = (value) => {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr + 'T00:00:00');
    return date.toLocaleDateString('pt-BR');
};

const getTodayString = () => {
    const today = new Date();
    return today.toISOString().split('T')[0];
};

// ===================================================================================
// COMPONENTE: ERRO DE SSO (login próprio foi substituído pelo login único central)
// ===================================================================================

const SsoErrorScreen = ({ message, onRetry, onBack }) => (
    <div style={styles.loginContainer}>
        <button onClick={onBack} style={styles.backButton}>
            <i className="ti ti-arrow-left" aria-hidden="true" /> Voltar
        </button>

        <div style={styles.loginCard}>
            <div style={styles.loginHeader}>
                <div style={styles.loginIcon}><i className="ti ti-home-2" aria-hidden="true" /></div>
                <h1 style={styles.loginTitle}>Administração</h1>
                <p style={styles.loginSubtitle}>Gestão Patrimonial</p>
            </div>
            <p style={styles.error}>{message || 'Não foi possível entrar na Administração.'}</p>
            <button onClick={onRetry} style={styles.submitButton}>
                Tentar novamente
            </button>
        </div>
    </div>
);

// ===================================================================================
// COMPONENTE: SIDEBAR
// ===================================================================================

const Sidebar = ({ activeMenu, setActiveMenu, user, onLogout, onBackToModules, onNavigateBack, onGoToDashboard, isOpen, onClose }) => {
    // Guia "Usuários" removida: acesso agora é gerido pelo login central
    // (painel "Gerenciar acessos" do app principal) — ver PUT /admin/users/<id>/modulos.
    const menuItems = [
        { id: 'dashboard', icon: 'layout-dashboard', label: 'Dashboard' },
        { id: 'imoveis', icon: 'building-community', label: 'Imóveis' },
        { id: 'lancamentos', icon: 'receipt-2', label: 'Lançamentos' },
        { id: 'boletos', icon: 'file-text', label: 'Boletos' },
        { id: 'relatorios', icon: 'chart-line', label: 'Relatórios' },
    ];

    return (
        <div className={`admin-sidebar${isOpen ? ' open' : ''}`} style={styles.sidebar}>
            {/* Logo */}
            <div style={styles.sidebarHeader}>
                <button
                    type="button"
                    onClick={onGoToDashboard}
                    title="Ir para o dashboard principal"
                    aria-label="Ir para o dashboard principal"
                    style={{ ...styles.sidebarLogo, border: 0, padding: 0, cursor: 'pointer' }}
                >
                    <img src="/obraly-mark.png" alt="" style={{ width: 26, height: 26, objectFit: 'contain' }} />
                </button>
                <div style={{ flex: 1 }}>
                    <div style={styles.sidebarTitle}>Obraly</div>
                    <div style={styles.sidebarSubtitle}>Administração</div>
                </div>
                <button
                    className="admin-sidebar-close"
                    onClick={onClose}
                    aria-label="Fechar menu"
                    style={styles.sidebarCloseBtn}
                >
                    <i className="ti ti-x" aria-hidden="true" />
                </button>
            </div>

            {/* Menu */}
            <nav style={styles.sidebarNav}>
                {menuItems.map(item => (
                    <button
                        key={item.id}
                        onClick={() => setActiveMenu(item.id)}
                        style={{
                            ...styles.menuItem,
                            ...(activeMenu === item.id ? styles.menuItemActive : {})
                        }}
                    >
                        <span style={styles.menuIcon}><i className={`ti ti-${item.icon}`} aria-hidden="true" /></span>
                        {item.label}
                    </button>
                ))}
            </nav>

            {/* User */}
            <div style={styles.sidebarFooter}>
                <div style={styles.userInfo}>
                    <div style={styles.userAvatar}><i className="ti ti-user" aria-hidden="true" /></div>
                    <div>
                        <div style={styles.userName}>{user?.nome || 'Usuário'}</div>
                        <div style={styles.userRole}>{user?.role || 'operador'}</div>
                    </div>
                </div>
                {onNavigateBack && (
                    <button onClick={onNavigateBack} style={{ ...styles.logoutButton, marginBottom: 8 }}>
                        <i className="ti ti-arrow-left" aria-hidden="true" /> Voltar
                    </button>
                )}
                {onBackToModules && (
                    <button onClick={onBackToModules} style={{ ...styles.logoutButton, marginBottom: 8 }}>
                        <i className="ti ti-arrow-left" aria-hidden="true" /> Voltar aos módulos
                    </button>
                )}
                <button onClick={onLogout} style={styles.logoutButton}>
                    <i className="ti ti-logout" aria-hidden="true" /> Sair
                </button>
            </div>
        </div>
    );
};

// CSS responsivo do admin: drawer off-canvas em ≤768px
const AdminMobileStyles = () => (
    <style>{`
        .admin-hamburger { display: none; }
        .admin-back-modules { display: none; }
        .admin-overlay { display: none; }
        .admin-sidebar-close { display: none; }

        .adm-home-cols { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 16px; align-items: start; }
        .adm-imoveis-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
        @media (max-width: 1100px) {
            .adm-home-cols { grid-template-columns: 1fr; }
        }
        @media (max-width: 700px) {
            .adm-imoveis-grid { grid-template-columns: 1fr; }
        }

        @media (max-width: 768px) {
            .admin-sidebar {
                position: fixed !important;
                top: 0;
                left: 0;
                width: 260px !important;
                height: 100vh !important;
                transform: translateX(-100%);
                transition: transform 0.3s ease-in-out;
                z-index: 1002;
            }
            .admin-sidebar.open {
                transform: translateX(0);
            }
            .admin-overlay {
                display: block;
                position: fixed;
                top: 0; left: 0; right: 0; bottom: 0;
                background: rgba(0,0,0,0.5);
                z-index: 1000;
                opacity: 0;
                pointer-events: none;
                transition: opacity 0.3s ease-in-out;
            }
            .admin-overlay.open {
                opacity: 1;
                pointer-events: auto;
            }
            .admin-hamburger {
                display: flex;
                align-items: center;
                justify-content: center;
                position: fixed;
                top: 12px;
                left: 12px;
                width: 44px;
                height: 44px;
                border-radius: 8px;
                border: none;
                background: var(--module-admin-dark);
                color: var(--text-on-dark);
                font-size: 22px;
                cursor: pointer;
                z-index: 1001;
                box-shadow: 0 2px 8px rgba(0,0,0,0.2);
                -webkit-tap-highlight-color: transparent;
                touch-action: manipulation;
            }
            .admin-sidebar-close {
                display: flex;
                align-items: center;
                justify-content: center;
            }
            .admin-back-modules {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                position: fixed;
                top: 12px;
                right: 12px;
                height: 44px;
                padding: 0 14px;
                border-radius: 8px;
                border: none;
                background: var(--module-admin-dark);
                color: var(--text-on-dark);
                font-size: 14px;
                font-weight: 600;
                cursor: pointer;
                z-index: 1001;
                box-shadow: 0 2px 8px rgba(0,0,0,0.2);
                -webkit-tap-highlight-color: transparent;
                touch-action: manipulation;
            }
            .admin-main {
                padding-top: 56px;
            }
        }
    `}</style>
);

// ===================================================================================
// COMPONENTE: DASHBOARD
// ===================================================================================

const Dashboard = ({ onIrImoveis, onNovoImposto }) => {
    const { token } = useAuthAdmin();
    const [dados, setDados] = useState(null);
    const [dadosAcumulado, setDadosAcumulado] = useState(null);
    const [imoveis, setImoveis] = useState([]);
    const [imovelModal, setImovelModal] = useState(null);
    const [loading, setLoading] = useState(true);
    const [modo, setModo] = useState('mes'); // 'mes' | 'acumulado'
    const [mesAno, setMesAno] = useState({
        mes: new Date().getMonth() + 1,
        ano: new Date().getFullYear()
    });
    const [modalLancamentos, setModalLancamentos] = useState(null); // { titulo, tipo }

    const meses = [
        'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];

    useEffect(() => {
        fetchDashboard();
    }, [mesAno]);

    useEffect(() => {
        fetchWithAuthAdmin(`${API_URL_ADMIN}/imoveis`)
            .then(r => r.json())
            .then(d => setImoveis(Array.isArray(d) ? d : []))
            .catch(err => logger.error('Erro ao carregar imóveis:', err));
    }, []);

    useEffect(() => {
        if (modo === 'acumulado' && !dadosAcumulado) fetchAcumulado();
    }, [modo]);

    const fetchDashboard = async () => {
        try {
            setLoading(true);
            const response = await fetchWithAuthAdmin(
                `${API_URL_ADMIN}/dashboard?mes=${mesAno.mes}&ano=${mesAno.ano}`
            );
            const data = await response.json();
            setDados(data);
        } catch (err) {
            logger.error('Erro ao carregar dashboard:', err);
        } finally {
            setLoading(false);
        }
    };

    const fetchAcumulado = async () => {
        try {
            // Buscar todos os anos disponíveis e somar
            const response = await fetchWithAuthAdmin(
                `${API_URL_ADMIN}/lancamentos`
            );
            const lancamentos = await response.json();
            if (!Array.isArray(lancamentos)) return;

            const despesas = lancamentos
                .filter(l => l.tipo === 'despesa' && l.status !== 'cancelado')
                .reduce((a, l) => a + l.valor, 0);
            const receitas = lancamentos
                .filter(l => l.tipo === 'receita' && l.status !== 'cancelado')
                .reduce((a, l) => a + l.valor, 0);

            // Agrupar por categoria
            const porCategoria = {};
            lancamentos
                .filter(l => l.tipo === 'despesa' && l.status !== 'cancelado')
                .forEach(l => {
                    const key = l.categoria_nome || 'Outros';
                    if (!porCategoria[key]) porCategoria[key] = { nome: key, icone: l.categoria_icone || '', cor: 'var(--status-neutral)', total: 0 };
                    porCategoria[key].total += l.valor;
                });

            setDadosAcumulado({
                resumo: { despesas_mes: despesas, receitas_mes: receitas, saldo_mes: receitas - despesas },
                despesas_por_categoria: Object.values(porCategoria).sort((a, b) => b.total - a.total),
                ultimos_lancamentos: [...lancamentos].sort((a, b) => (b.data_lancamento || '').localeCompare(a.data_lancamento || '')).slice(0, 20),
            });
        } catch (err) {
            logger.error('Erro ao carregar acumulado:', err);
        }
    };

    const dadosAtivos = modo === 'acumulado' ? dadosAcumulado : dados;
    const labelPeriodo = modo === 'acumulado' ? 'Total Acumulado' : `${meses[mesAno.mes - 1]} ${mesAno.ano}`;

    if (loading) return <div style={styles.loading}>Carregando...</div>;

    // Contas gerais (tipo='geral', ex.: IMPOSTOS) não são imóveis físicos:
    // ficam fora das contagens/ocupação/grid e ganham seção própria.
    const imoveisFisicos = imoveis.filter(i => i.tipo !== 'geral');
    const contasGerais = imoveis.filter(i => i.tipo === 'geral');
    const alugados = imoveisFisicos.filter(i => ['alugado', 'alugado_terceiro'].includes(i.status)).length;
    const vencidos = dados?.alertas?.vencidos || [];
    const aVencer = dados?.alertas?.a_vencer || [];
    const vencidosPorImovel = {};
    vencidos.forEach(v => { vencidosPorImovel[v.imovel_nome] = (vencidosPorImovel[v.imovel_nome] || 0) + 1; });

    const statusChip = (status) => {
        const map = {
            alugado: { label: 'Alugado', bg: 'var(--status-success-bg)', fg: 'var(--module-admin-dark)' },
            alugado_terceiro: { label: 'Alugado', bg: 'var(--status-success-bg)', fg: 'var(--module-admin-dark)' },
            proprio: { label: 'Próprio', bg: 'var(--accent-indigo-bg)', fg: 'var(--accent-indigo)' },
            a_venda: { label: 'À venda', bg: 'var(--status-warning-bg)', fg: 'var(--status-warning-strong)' },
            em_obra: { label: 'Em obra', bg: 'var(--status-warning-bg)', fg: 'var(--status-warning-strong)' },
        };
        return map[status] || { label: status || '—', bg: 'var(--surface-muted)', fg: 'var(--text-muted)' };
    };

    const kpiCard = (icone, iconeBg, label, valor, cor, onClick, sub) => (
        <div
            onClick={onClick}
            style={{
                background: 'var(--surface-card)', border: '1px solid var(--border-subtle)',
                borderRadius: '14px', padding: '14px 16px', display: 'flex', alignItems: 'center',
                gap: '12px', cursor: onClick ? 'pointer' : 'default',
                boxShadow: '0 2px 6px rgba(15,23,42,0.05)'
            }}
            title={onClick ? 'Clique para ver lançamentos' : undefined}
        >
            <div style={{
                width: '38px', height: '38px', borderRadius: '10px', background: iconeBg,
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '17px', flexShrink: 0
            }}>{icone}</div>
            <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>{label}</div>
                <div className="num" style={{ fontSize: '19px', fontWeight: 700, color: cor || 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                    {valor}
                </div>
                {sub && <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{sub}</div>}
            </div>
        </div>
    );

    return (
        <div style={styles.content}>
            {/* Header */}
            <div style={styles.pageHeader}>
                <div>
                    <h1 style={{ ...styles.pageTitle, marginBottom: 2 }}>Patrimônio</h1>
                    <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                        {imoveisFisicos.length} imóve{imoveisFisicos.length === 1 ? 'l' : 'is'} · {alugados} alugado{alugados !== 1 ? 's' : ''}
                        {vencidos.length > 0 ? ` · ${vencidos.length} vencido${vencidos.length !== 1 ? 's' : ''}` : ''}
                    </div>
                </div>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                    {/* Toggle Modo */}
                    <div style={{ display: 'flex', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
                        {[['mes', 'ti-calendar', 'Mensal'], ['acumulado', 'ti-chart-bar', 'Acumulado']].map(([m, icone, label]) => (
                            <button key={m} onClick={() => setModo(m)} style={{
                                padding: '8px 16px', border: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: 600,
                                background: modo === m ? 'var(--surface-dark-soft)' : 'var(--surface-card)',
                                color: modo === m ? 'var(--surface-card)' : 'var(--status-neutral)',
                                transition: 'all 0.15s'
                            }}><i className={`ti ${icone}`} aria-hidden="true" /> {label}</button>
                        ))}
                    </div>

                    {/* Seletores mês/ano — só no modo mensal */}
                    {modo === 'mes' && (
                        <div style={styles.periodSelector}>
                            <select value={mesAno.mes} onChange={(e) => setMesAno({ ...mesAno, mes: parseInt(e.target.value) })} style={styles.select}>
                                {meses.map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
                            </select>
                            <select value={mesAno.ano} onChange={(e) => setMesAno({ ...mesAno, ano: parseInt(e.target.value) })} style={styles.select}>
                                {[2024, 2025, 2026, 2027].map(a => <option key={a} value={a}>{a}</option>)}
                            </select>
                        </div>
                    )}
                </div>
            </div>

            {/* KPIs — clicáveis */}
            <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                gap: '12px', marginBottom: '16px'
            }}>
                {kpiCard(<i className="ti ti-arrow-up-right" aria-hidden="true" />, 'var(--status-success-bg)',
                    modo === 'acumulado' ? 'Total Receitas' : 'Receitas do mês',
                    formatCurrency(dadosAtivos?.resumo?.receitas_mes || 0), 'var(--module-admin-dark)',
                    () => setModalLancamentos({ titulo: `Receitas — ${labelPeriodo}`, tipo: 'receita' }))}
                {kpiCard(<i className="ti ti-arrow-down-right" aria-hidden="true" />, 'var(--status-danger-bg)',
                    modo === 'acumulado' ? 'Total Despesas' : 'Despesas do mês',
                    formatCurrency(dadosAtivos?.resumo?.despesas_mes || 0), 'var(--status-danger)',
                    () => setModalLancamentos({ titulo: `Despesas — ${labelPeriodo}`, tipo: 'despesa' }))}
                {kpiCard(<i className="ti ti-sum" aria-hidden="true" />, (dadosAtivos?.resumo?.saldo_mes || 0) >= 0 ? 'var(--status-success-bg)' : 'var(--status-danger-bg)',
                    modo === 'acumulado' ? 'Saldo acumulado' : 'Saldo do mês',
                    formatCurrency(dadosAtivos?.resumo?.saldo_mes || 0),
                    (dadosAtivos?.resumo?.saldo_mes || 0) >= 0 ? 'var(--module-admin-dark)' : 'var(--status-danger)',
                    () => setModalLancamentos({ titulo: `Todos — ${labelPeriodo}`, tipo: '' }))}
                {kpiCard(<i className="ti ti-building-community" aria-hidden="true" />, 'var(--status-success-bg)', 'Ocupação',
                    `${alugados} de ${imoveisFisicos.length}`, undefined, onIrImoveis,
                    imoveisFisicos.length ? `${Math.round((alugados / imoveisFisicos.length) * 100)}% alugados` : undefined)}
            </div>

            {/* Banner de vencidos */}
            {vencidos.length > 0 && (
                <div style={{
                    display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap',
                    background: 'var(--status-danger-bg)', border: '1px solid var(--status-danger)',
                    borderRadius: '12px', padding: '10px 16px', marginBottom: '16px',
                    color: 'var(--status-danger)', fontSize: '13px', fontWeight: 600
                }}>
                    <span><i className="ti ti-alert-triangle" aria-hidden="true" /></span>
                    <span>
                        {vencidos.length} vencido{vencidos.length !== 1 ? 's' : ''} ({formatCurrency(dados?.alertas?.total_vencido || 0)})
                        {' '}— {[...new Set(vencidos.map(v => v.imovel_nome).filter(Boolean))].slice(0, 3).join(', ')}
                    </span>
                </div>
            )}

            {/* Imóveis + Próximos vencimentos */}
            <div className="adm-home-cols">
                <div style={styles.section}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                        <h2 style={{ ...styles.sectionTitle, margin: 0 }}>Imóveis</h2>
                        {onIrImoveis && (
                            <button onClick={onIrImoveis} style={{
                                background: 'none', border: 'none', color: 'var(--module-admin-dark)', fontWeight: 700,
                                fontSize: '13px', cursor: 'pointer', fontFamily: 'inherit'
                            }}>
                                Ver todos <i className="ti ti-arrow-right" aria-hidden="true" />
                            </button>
                        )}
                    </div>
                    {contasGerais.length > 0 && (
                        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                            {contasGerais.map(cg => (
                                <div
                                    key={cg.id}
                                    onClick={() => setImovelModal(cg)}
                                    title="Ver lançamentos"
                                    style={{
                                        display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer',
                                        background: 'var(--surface-card)', border: '1px dashed var(--border-strong)',
                                        borderRadius: '12px', padding: '10px 14px', flex: '1 1 260px'
                                    }}
                                >
                                    <span style={{ fontSize: '16px' }}><i className="ti ti-clipboard-list" aria-hidden="true" /></span>
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                            {cg.nome} <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}>· conta geral da empresa</span>
                                        </div>
                                        <div style={{ fontSize: '12px', color: 'var(--status-danger)' }} className="num">
                                            Despesas: {formatCurrency(cg.total_despesas || 0)}
                                        </div>
                                    </div>
                                    <span style={{ marginLeft: 'auto', fontSize: '12px', fontWeight: 700, color: 'var(--module-admin-dark)' }}>Ver <i className="ti ti-arrow-right" aria-hidden="true" /></span>
                                </div>
                            ))}
                        </div>
                    )}
                    <div className="adm-imoveis-grid">
                        {imoveisFisicos.slice(0, 6).map(im => {
                            const chip = statusChip(im.status);
                            const nVenc = vencidosPorImovel[im.nome] || 0;
                            return (
                                <div
                                    key={im.id}
                                    onClick={() => setImovelModal(im)}
                                    style={{
                                        background: 'var(--surface-card)', border: '1px solid var(--border-subtle)',
                                        borderRadius: '14px', padding: '14px 16px', cursor: 'pointer',
                                        boxShadow: '0 2px 6px rgba(15,23,42,0.05)'
                                    }}
                                    title="Ver lançamentos do imóvel"
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                        <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-primary)' }}>{im.nome}</span>
                                        <span style={{ flex: 1 }} />
                                        {nVenc > 0 && (
                                            <span style={{
                                                background: 'var(--status-danger-bg)', color: 'var(--status-danger)',
                                                fontSize: '10px', fontWeight: 700, padding: '3px 9px', borderRadius: '999px'
                                            }}>
                                                {nVenc} vencido{nVenc !== 1 ? 's' : ''}
                                            </span>
                                        )}
                                        <span style={{
                                            background: chip.bg, color: chip.fg, fontSize: '10px',
                                            fontWeight: 700, padding: '3px 9px', borderRadius: '999px'
                                        }}>
                                            {chip.label}
                                        </span>
                                    </div>
                                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '4px 0 10px' }}>
                                        {[im.endereco, im.cidade].filter(Boolean).join(' · ') || '—'}
                                    </div>
                                    <div style={{ display: 'flex', gap: '8px' }}>
                                        {[
                                            ['Aluguel', im.valor_aluguel ? `${formatCurrency(im.valor_aluguel)}/mês` : '—', 'var(--text-primary)'],
                                            ['Receitas', formatCurrency(im.total_receitas || 0), 'var(--module-admin-dark)'],
                                            ['Despesas', formatCurrency(im.total_despesas || 0), 'var(--status-danger)'],
                                        ].map(([lb, vl, cor]) => (
                                            <div key={lb} style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600 }}>{lb}</div>
                                                <div className="num" style={{ fontSize: '13px', fontWeight: 700, color: cor, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{vl}</div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                        {imoveisFisicos.length === 0 && <p style={styles.emptyText}>Nenhum imóvel cadastrado.</p>}
                    </div>
                </div>

                <div style={styles.section}>
                    <h2 style={{ ...styles.sectionTitle, marginBottom: '12px' }}>Próximos vencimentos</h2>
                    <div style={{
                        background: 'var(--surface-card)', border: '1px solid var(--border-subtle)',
                        borderRadius: '14px', padding: '6px 14px'
                    }}>
                        {[...vencidos.map(v => ({ ...v, _v: true })), ...aVencer].slice(0, 8).map((l, i) => (
                            <div key={i} style={{
                                display: 'flex', alignItems: 'flex-start', gap: '10px',
                                padding: '10px 0', borderBottom: '1px solid var(--surface-muted)'
                            }}>
                                <div style={{
                                    width: '30px', height: '30px', borderRadius: '999px', flexShrink: 0,
                                    background: l._v ? 'var(--status-danger-bg)' : 'var(--status-warning-bg)',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px'
                                }}><i className={`ti ${iconeCategoria(l.categoria_icone)}`} aria-hidden="true" /></div>
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                                        {l.descricao} — {formatCurrency(l.valor)}
                                    </div>
                                    <div style={{ fontSize: '12px', color: l._v ? 'var(--status-danger)' : 'var(--text-muted)' }}>
                                        {l.imovel_nome} · {l._v
                                            ? `vencido há ${Math.abs(l.dias_para_vencer)} dia${Math.abs(l.dias_para_vencer) !== 1 ? 's' : ''}`
                                            : (l.dias_para_vencer === 0 ? 'vence hoje' : `vence em ${l.dias_para_vencer} dia${l.dias_para_vencer !== 1 ? 's' : ''}`)}
                                    </div>
                                </div>
                            </div>
                        ))}
                        {vencidos.length + aVencer.length === 0 && (
                            <p style={{ ...styles.emptyText, padding: '14px 0' }}>Nada vencendo nos próximos dias.</p>
                        )}
                    </div>
                </div>
            </div>

            {/* Despesas por Categoria */}
            <div style={styles.section}>
                <h2 style={styles.sectionTitle}><i className="ti ti-chart-pie" aria-hidden="true" /> Despesas por Categoria</h2>
                <div style={styles.categoryList}>
                    {dadosAtivos?.despesas_por_categoria?.length > 0 ? (
                        dadosAtivos.despesas_por_categoria.map((cat, i) => (
                            <div key={i} style={styles.categoryItem}>
                                <div style={styles.categoryInfo}>
                                    <span style={styles.categoryIcon}><i className={`ti ${iconeCategoria(cat.icone)}`} aria-hidden="true" /></span>
                                    <span>{cat.nome}</span>
                                </div>
                                <div style={styles.categoryBar}>
                                    <div style={{
                                        ...styles.categoryBarFill,
                                        width: `${(cat.total / (dadosAtivos.resumo.despesas_mes || 1)) * 100}%`,
                                        backgroundColor: cat.cor
                                    }} />
                                </div>
                                <div style={styles.categoryValue}>{formatCurrency(cat.total)}</div>
                            </div>
                        ))
                    ) : (
                        <p style={styles.emptyText}>Nenhuma despesa no período</p>
                    )}
                </div>
            </div>

            {/* Últimos Lançamentos */}
            <div style={styles.section}>
                <h2 style={styles.sectionTitle}><i className="ti ti-list" aria-hidden="true" /> Últimos Lançamentos</h2>
                <div style={styles.tableContainer}>
                    {dadosAtivos?.ultimos_lancamentos?.length > 0 ? (
                        <table style={styles.table}>
                            <thead>
                                <tr>
                                    <th style={styles.th}>Data</th>
                                    <th style={styles.th}>Imóvel</th>
                                    <th style={styles.th}>Descrição</th>
                                    <th style={styles.th}>Tipo</th>
                                    <th style={styles.thRight}>Valor</th>
                                </tr>
                            </thead>
                            <tbody>
                                {dadosAtivos.ultimos_lancamentos.map((lanc, i) => (
                                    <tr key={i} style={styles.tr}>
                                        <td style={styles.td}>{formatDate(lanc.data_lancamento)}</td>
                                        <td style={styles.td}>{lanc.imovel_nome}</td>
                                        <td style={styles.td}>
                                            <span style={styles.lancIcon}>{lanc.categoria_icone}</span>
                                            {lanc.descricao}
                                        </td>
                                        <td style={styles.td}>
                                            <span style={{
                                                ...styles.badge,
                                                backgroundColor: lanc.tipo === 'receita' ? 'var(--status-success-bg)' : 'var(--status-danger-bg)',
                                                color: lanc.tipo === 'receita' ? 'var(--module-admin-dark)' : 'var(--status-danger)'
                                            }}>
                                                <><i className={`ti ${lanc.tipo === 'receita' ? 'ti-arrow-up' : 'ti-arrow-down'}`} aria-hidden="true" /> {lanc.tipo === 'receita' ? 'Receita' : 'Despesa'}</>
                                            </span>
                                        </td>
                                        <td style={{ ...styles.tdRight, color: lanc.tipo === 'receita' ? 'var(--module-admin-dark)' : 'var(--status-danger)', fontWeight: '600' }}>
                                            {lanc.tipo === 'receita' ? '+' : '-'} {formatCurrency(lanc.valor)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <p style={styles.emptyText}>Nenhum lançamento encontrado</p>
                    )}
                </div>
            </div>

            {/* Modal de lançamentos ao clicar no card */}
            {modalLancamentos && (
                <ModalLancamentosDashboard
                    titulo={modalLancamentos.titulo}
                    tipo={modalLancamentos.tipo}
                    mes={modo === 'mes' ? mesAno.mes : null}
                    ano={modo === 'mes' ? mesAno.ano : null}
                    token={token}
                    onClose={() => setModalLancamentos(null)}
                />
            )}

            {/* Lançamentos do imóvel clicado */}
            {imovelModal && (
                <LancamentosImovelModal
                    imovel={imovelModal}
                    token={token}
                    onNovoImposto={onNovoImposto}
                    onClose={() => setImovelModal(null)}
                />
            )}
        </div>
    );
};

// Modal de lançamentos do Dashboard
const ModalLancamentosDashboard = ({ titulo, tipo, mes, ano, token, onClose }) => {
    const [lancamentos, setLancamentos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showSuperlink, setShowSuperlink] = useState(false);

    useEffect(() => {
        const params = new URLSearchParams();
        if (tipo) params.append('tipo', tipo);
        if (mes) params.append('mes', mes);
        if (ano) params.append('ano', ano);

        fetchWithAuthAdmin(`${API_URL_ADMIN}/lancamentos?${params}`)
            .then(r => r.json())
            .then(d => setLancamentos(Array.isArray(d) ? d : []))
            .catch(logger.error)
            .finally(() => setLoading(false));
    }, [tipo, mes, ano, token]);

    const total = lancamentos.filter(l => l.status !== 'cancelado').reduce((a, l) => a + l.valor, 0);

    return (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
             onClick={e => e.target === e.currentTarget && onClose()}>
            <div style={{ background: 'var(--surface-card)', borderRadius: '16px', width: '100%', maxWidth: '860px', maxHeight: '88vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
                {/* Header */}
                <div style={{ padding: '18px 24px', background: 'var(--surface-dark-soft)', borderRadius: '16px 16px 0 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <h2 style={{ margin: 0, color: 'var(--surface-card)', fontSize: '17px', fontWeight: 700 }}><i className="ti ti-clipboard-list" aria-hidden="true" /> {titulo}</h2>
                        <p style={{ margin: '2px 0 0', color: 'var(--border-strong)', fontSize: '13px' }}>{lancamentos.length} lançamentos · Total: {formatCurrency(total)}</p>
                    </div>
                    <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: 'var(--surface-card)', borderRadius: '8px', width: '34px', height: '34px', cursor: 'pointer', fontSize: '18px' }}>×</button>
                </div>

                {/* Tabela */}
                <div style={{ overflow: 'auto', flex: 1 }}>
                    {loading ? (
                        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--status-neutral)' }}>Carregando...</div>
                    ) : lancamentos.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--border-strong)' }}>Nenhum lançamento encontrado.</div>
                    ) : (
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                            <thead>
                                <tr style={{ background: 'var(--surface-subtle)', borderBottom: '2px solid var(--border-subtle)' }}>
                                    {['Data', 'Imóvel', 'Categoria', 'Descrição', 'Status', 'Valor'].map(h =>
                                        <th key={h} style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>{h}</th>
                                    )}
                                </tr>
                            </thead>
                            <tbody>
                                {lancamentos.map(l => (
                                    <tr key={l.id} style={{ borderBottom: '1px solid var(--surface-muted)' }}>
                                        <td style={{ padding: '10px 14px', color: 'var(--status-neutral)', whiteSpace: 'nowrap' }}>{formatDate(l.data_lancamento)}</td>
                                        <td style={{ padding: '10px 14px', color: 'var(--text-muted)', fontSize: '13px' }}>{l.imovel_nome}</td>
                                        <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>{l.categoria_icone} {l.categoria_nome}</td>
                                        <td style={{ padding: '10px 14px', maxWidth: '220px', color: 'var(--surface-dark-soft)' }}>{l.descricao}</td>
                                        <td style={{ padding: '10px 14px' }}>
                                            <span style={{
                                                padding: '3px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 600,
                                                background: l.status === 'pago' ? 'var(--status-success-bg)' : l.status === 'cancelado' ? 'var(--surface-muted)' : 'var(--status-warning-bg)',
                                                color: l.status === 'pago' ? 'var(--status-success-text)' : l.status === 'cancelado' ? 'var(--border-strong)' : 'var(--status-warning-deep)',
                                            }}>
                                                <><i className={`ti ${l.status === 'pago' ? 'ti-check' : l.status === 'cancelado' ? 'ti-ban' : 'ti-clock'}`} aria-hidden="true" /> {l.status === 'pago' ? 'Pago' : l.status === 'cancelado' ? 'Cancelado' : 'Pendente'}</>
                                            </span>
                                        </td>
                                        <td style={{ padding: '10px 14px', fontWeight: 700, color: l.tipo === 'despesa' ? 'var(--status-danger-strong)' : 'var(--module-admin)', whiteSpace: 'nowrap' }}>
                                            {l.tipo === 'despesa' ? '-' : '+'}{formatCurrency(l.valor)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>

                <div style={{ padding: '14px 24px', borderTop: '1px solid var(--border-subtle)', background: 'var(--surface-subtle)', borderRadius: '0 0 16px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <button
                        onClick={() => setShowSuperlink(true)}
                        disabled={lancamentos.length === 0}
                        style={{ fontFamily: 'inherit', fontSize: '13px', fontWeight: 600, background: 'var(--brand-primary)', color: 'var(--text-on-dark)', border: 'none', borderRadius: '8px', padding: '8px 14px', cursor: lancamentos.length === 0 ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, opacity: lancamentos.length === 0 ? 0.5 : 1 }}>
                        <i className="ti ti-share-2" /> Gerar superlink
                    </button>
                    <button onClick={onClose} style={{ padding: '9px 20px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--surface-card)', color: 'var(--text-muted)', fontWeight: 600, cursor: 'pointer', fontSize: '14px' }}>
                        Fechar
                    </button>
                </div>
            </div>
            {showSuperlink && (
                <GerarSuperlinkAdminModal
                    // Superlink é um link de cobrança: só faz sentido levar o que ainda
                    // está pendente (itens já pagos/cancelados ficam de fora).
                    lancamentos={lancamentos.filter(l => l.status === 'pendente')}
                    onClose={() => setShowSuperlink(false)}
                />
            )}
        </div>
    );
};

// ===================================================================================
// COMPONENTE: MODAL LANÇAMENTOS DO IMÓVEL
// ===================================================================================

const LancamentosImovelModal = ({ imovel, token, onClose, onNovoImposto }) => {
    const hoje = new Date();
    // Abre SEM filtro de período (mostra tudo) — antes vinha travado no mês
    // atual e sumia lançamentos de meses passados (ex.: impostos lançados em
    // junho não apareciam abrindo em julho, parecendo que "sumiram").
    const [mes, setMes] = useState('');
    const [ano, setAno] = useState('');
    const [tipo, setTipo] = useState('');
    const [status, setStatus] = useState('');
    const [empresa, setEmpresa] = useState('');
    const [lancamentos, setLancamentos] = useState([]);
    const [loading, setLoading] = useState(false);
    const [editandoLanc, setEditandoLanc] = useState(null);
    const [categorias, setCategorias] = useState([]);

    useEffect(() => {
        fetchWithAuthAdmin(`${API_URL_ADMIN}/categorias`)
            .then(r => r.json()).then(d => setCategorias(Array.isArray(d) ? d : [])).catch(() => {});
    }, [token]);

    const carregar = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({ imovel_id: imovel.id });
            if (mes) params.append('mes', mes);
            if (ano) params.append('ano', ano);
            if (tipo) params.append('tipo', tipo);
            if (status) params.append('status', status);
            const r = await fetchWithAuthAdmin(`${API_URL_ADMIN}/lancamentos?${params}`);
            const d = await r.json();
            setLancamentos(Array.isArray(d) ? d : []);
        } catch (e) { logger.error(e); } finally { setLoading(false); }
    };

    useEffect(() => { carregar(); }, [mes, ano, tipo, status]);

    const handleDelete = async (id) => {
        if (!await confirmDialog('Remover este lançamento?', { danger: true, confirmText: 'Remover' })) return;
        await fetchWithAuthAdmin(`${API_URL_ADMIN}/lancamentos/${id}`, { method: 'DELETE' });
        carregar();
    };

    const contaImpostos = imovel.eh_impostos === true;
    const isProprio = imovel.status === 'proprio';
    const grupos = contaImpostos
        ? GRUPOS_IMPOSTOS.filter(([id]) => !empresa || id === empresa)
            .map(([id, nome]) => ({ id, nome, itens: lancamentos.filter(l => (l.empresa_imposto || 'sem_empresa') === id) }))
            .filter(grupo => grupo.itens.length > 0)
        : [{ id: 'lancamentos', itens: lancamentos }];
    const lancamentosVisiveis = grupos.flatMap(grupo => grupo.itens);
    const totalDespesas = lancamentosVisiveis.filter(l => l.tipo === 'despesa' && l.status !== 'cancelado').reduce((a, l) => a + l.valor, 0);
    const totalReceitas = lancamentosVisiveis.filter(l => l.tipo === 'receita' && l.status !== 'cancelado').reduce((a, l) => a + l.valor, 0);
    const saldo = totalReceitas - totalDespesas;

    const mesesNomes = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
    const anos = [hoje.getFullYear() - 1, hoje.getFullYear(), hoje.getFullYear() + 1];

    return (
        <>
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', zIndex:1050, display:'flex', alignItems:'center', justifyContent:'center', padding:'16px' }}
             onClick={e => e.target === e.currentTarget && onClose()}>
            <div style={{ background:'var(--surface-card)', borderRadius:'16px', width:'100%', maxWidth:'960px', maxHeight:'90vh', display:'flex', flexDirection:'column', boxShadow:'0 20px 60px rgba(0,0,0,0.3)' }}>
                {/* Header */}
                <div style={{ padding:'18px 24px', background:'var(--surface-dark-soft)', borderRadius:'16px 16px 0 0', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                    <div>
                        <h2 style={{ margin:0, color:'var(--surface-card)', fontSize:'17px', fontWeight:700 }}><i className="ti ti-receipt-2" aria-hidden="true" /> Lançamentos — {imovel.nome}</h2>
                        <p style={{ margin:'2px 0 0', color:'var(--border-strong)', fontSize:'13px' }}>{contaImpostos ? 'Despesas tributárias por empresa' : isProprio ? 'Imóvel próprio' : imovel.status}</p>
                    </div>
                    {contaImpostos && onNovoImposto && (
                        <button type="button" style={{ ...styles.primaryButton, marginLeft: 'auto', marginRight: 10 }}
                            onClick={() => onNovoImposto(imovel.id)}>Novo lançamento</button>
                    )}
                    <button onClick={onClose} style={{ background:'rgba(255,255,255,0.15)', border:'none', color:'var(--surface-card)', borderRadius:'8px', width:'34px', height:'34px', cursor:'pointer', fontSize:'18px' }}>×</button>
                </div>
                {/* Filtros */}
                <div style={{ padding:'12px 24px', background:'var(--surface-subtle)', borderBottom:'1px solid var(--border-subtle)', display:'flex', gap:'10px', flexWrap:'wrap' }}>
                    <select value={mes} onChange={e => setMes(e.target.value ? Number(e.target.value) : '')} style={styles.select}>
                        <option value=''>Todos os meses</option>
                        {mesesNomes.map((m,i) => <option key={i+1} value={i+1}>{m}</option>)}
                    </select>
                    <select value={ano} onChange={e => setAno(e.target.value ? Number(e.target.value) : '')} style={styles.select}>
                        <option value=''>Todos os anos</option>
                        {anos.map(a => <option key={a} value={a}>{a}</option>)}
                    </select>
                    <select value={tipo} onChange={e => setTipo(e.target.value)} style={styles.select}>
                        <option value=''>Todos</option>
                        <option value='despesa'>Despesas</option>
                        <option value='receita'>Receitas</option>
                    </select>
                    <select value={status} onChange={e => setStatus(e.target.value)} style={styles.select}>
                        <option value=''>Todos os status</option>
                        <option value='pendente'>Pendentes</option>
                        <option value='pago'>Pagos</option>
                        <option value='cancelado'>Cancelados</option>
                    </select>
                    {contaImpostos && (
                        <select aria-label="Filtrar por empresa" value={empresa} onChange={e => setEmpresa(e.target.value)} style={styles.select}>
                            <option value="">Todas as empresas</option>
                            {GRUPOS_IMPOSTOS.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
                        </select>
                    )}
                </div>
                {/* Resumo */}
                <div style={{ padding:'10px 24px', background:'var(--accent-indigo-surface)', borderBottom:'1px solid var(--border-subtle)', display:'flex', gap:'24px', alignItems:'center' }}>
                    <div><span style={{ fontSize:'12px', color:'var(--status-neutral)' }}>Despesas </span><strong style={{ color:'var(--status-danger-strong)' }}>{formatCurrency(totalDespesas)}</strong></div>
                    {!isProprio && <div><span style={{ fontSize:'12px', color:'var(--status-neutral)' }}>Receitas </span><strong style={{ color:'var(--module-admin)' }}>{formatCurrency(totalReceitas)}</strong></div>}
                    {!isProprio && <div><span style={{ fontSize:'12px', color:'var(--status-neutral)' }}>Saldo </span><strong style={{ color: saldo >= 0 ? 'var(--module-admin)' : 'var(--status-danger-strong)' }}>{formatCurrency(saldo)}</strong></div>}
                    {isProprio && !contaImpostos && <span style={{ fontSize:'12px', color:'var(--border-strong)', fontStyle:'italic' }}>Imóvel próprio — receitas/saldo não aplicáveis</span>}
                    <div style={{ marginLeft:'auto' }}><span style={{ fontSize:'12px', color:'var(--status-neutral)' }}>{lancamentosVisiveis.length} lançamentos</span></div>
                </div>
                {/* Tabela */}
                <div style={{ overflow:'auto', flex:1 }}>
                    {loading ? <div style={{ textAlign:'center', padding:'40px', color:'var(--status-neutral)' }}>Carregando…</div> :
                     lancamentosVisiveis.length === 0 ? <div style={{ textAlign:'center', padding:'40px', color:'var(--status-neutral)' }}>Nenhum lançamento neste período.</div> : (
                        <table style={styles.table}>
                            <thead>
                                <tr>
                                    {['Data','Categoria','Descrição','Tipo','Status','Valor','Comprovante',''].map(h =>
                                        <th key={h} style={styles.th}>{h}</th>)}
                                </tr>
                            </thead>
                            {grupos.map(grupo => (
                                <tbody key={grupo.id}>
                                {grupo.nome && (
                                    <tr>
                                        <th scope="rowgroup" colSpan={8} style={{ ...styles.th, background: 'var(--surface-muted)' }}>
                                            {grupo.nome} · {formatCurrency(grupo.itens.filter(l => l.tipo === 'despesa' && l.status !== 'cancelado')
                                                .reduce((total, l) => total + l.valor, 0))}
                                        </th>
                                    </tr>
                                )}
                                {grupo.itens.map(l => (
                                    <tr key={l.id} style={styles.tr}>
                                        <td style={styles.td}>{formatDate(l.data_lancamento)}</td>
                                        <td style={styles.td}>{l.categoria_icone} {l.categoria_nome}</td>
                                        <td style={{ ...styles.td, maxWidth:'240px' }}>
                                            {l.descricao}
                                            {l.observacoes && <div style={{ fontSize:'11px', color:'var(--border-strong)' }}>{l.observacoes}</div>}
                                        </td>
                                        <td style={styles.td}>
                                            <span style={{ ...styles.badge, background: l.tipo==='despesa'?'var(--status-danger-bg)':'var(--status-success-bg)', color: l.tipo==='despesa'?'var(--status-danger-text)':'var(--module-admin-dark)' }}>
                                                {l.tipo === 'despesa' ? 'Despesa' : 'Receita'}
                                            </span>
                                        </td>
                                        <td style={styles.td}>
                                            <span style={{ ...styles.badge, background: l.status==='pago'?'var(--status-success-bg)':l.status==='cancelado'?'var(--surface-muted)':'var(--status-warning-bg)', color: l.status==='pago'?'var(--status-success-text)':l.status==='cancelado'?'var(--border-strong)':'var(--status-warning-deep)' }}>
                                                <><i className={`ti ${l.status==='pago'?'ti-check':l.status==='cancelado'?'ti-ban':'ti-clock'}`} aria-hidden="true" /> {l.status==='pago'?'Pago':l.status==='cancelado'?'Cancelado':'Pendente'}</>
                                            </span>
                                        </td>
                                        <td style={{ ...styles.tdRight, color: l.tipo==='despesa'?'var(--status-danger-strong)':'var(--module-admin)', fontWeight:700 }}>
                                            {l.tipo==='despesa'?'-':'+'}{formatCurrency(l.valor)}
                                        </td>
                                        <td style={{ ...styles.td, textAlign:'center' }}>
                                            {l.comprovante_url ? <a href={l.comprovante_url} target='_blank' rel='noreferrer' style={{ fontSize:'18px', textDecoration:'none' }} title="Ver comprovante"><i className="ti ti-paperclip" aria-hidden="true" /></a> : <span style={{ color:'var(--border-default)' }}>—</span>}
                                        </td>
                                        <td style={styles.td}>
                                            <div style={{ display:'flex', gap:'6px' }}>
                                                <button onClick={() => setEditandoLanc(l)} style={{ ...styles.smallButton, color:'var(--status-info-strong)', background:'var(--status-info-surface)', padding:'4px 8px', borderRadius:'6px' }}><i className="ti ti-pencil" aria-hidden="true" /> Editar</button>
                                                <button onClick={() => handleDelete(l.id)} style={{ ...styles.smallButton, color:'var(--status-danger)', background:'var(--status-danger-surface)', padding:'4px 8px', borderRadius:'6px' }} title="Remover" aria-label="Remover"><i className="ti ti-trash" aria-hidden="true" /></button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                </tbody>
                            ))}
                        </table>
                    )}
                </div>
            </div>
        </div>
        {editandoLanc && (
            <EditarLancamentoModal
                lancamento={editandoLanc}
                token={token}
                categorias={categorias}
                onClose={() => setEditandoLanc(null)}
                onSalvo={() => { setEditandoLanc(null); carregar(); }}
            />
        )}
        </>
    );
};

// ===================================================================================
// COMPONENTE: MODAL EDITAR LANÇAMENTO
// ===================================================================================

const EditarLancamentoModal = ({ lancamento, token, categorias, onClose, onSalvo }) => {
    const [form, setForm] = useState({
        descricao: lancamento.descricao || '',
        empresa_imposto: lancamento.empresa_imposto || '',
        valor: lancamento.valor || '',
        tipo: lancamento.tipo || 'despesa',
        status: lancamento.status || 'pendente',
        data_lancamento: lancamento.data_lancamento || '',
        data_vencimento: lancamento.data_vencimento || '',
        data_pagamento: lancamento.data_pagamento || '',
        categoria_id: lancamento.categoria_id || '',
        observacoes: lancamento.observacoes || '',
        pix_chave: lancamento.pix_chave || '',
    });
    const [comprovantePreview, setComprovantePreview] = useState(lancamento.comprovante_url || null);
    const [comprovanteBase64, setComprovanteBase64] = useState(undefined);
    const [salvando, setSalvando] = useState(false);
    const [erro, setErro] = useState('');
    const fileRef = React.useRef();

    const categoriasFiltradas = categorias.filter(c => c.tipo === form.tipo);

    const handleFile = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) { setErro('Arquivo muito grande. Máximo 5MB.'); return; }
        const reader = new FileReader();
        reader.onload = () => { setComprovanteBase64(reader.result); setComprovantePreview(reader.result); };
        reader.readAsDataURL(file);
    };

    const removerComprovante = () => { setComprovanteBase64(null); setComprovantePreview(null); if (fileRef.current) fileRef.current.value = ''; };

    const handleSalvar = async () => {
        if (!form.descricao.trim()) { setErro('Descrição é obrigatória.'); return; }
        if (!form.valor || Number(form.valor) <= 0) { setErro('Valor inválido.'); return; }
        if (lancamento.eh_imposto && !form.empresa_imposto) { setErro('Selecione a empresa.'); return; }
        if (!form.categoria_id) { setErro('Selecione uma categoria.'); return; }
        setSalvando(true); setErro('');
        try {
            const payload = {
                descricao: form.descricao.trim(),
                valor: Number(form.valor),
                tipo: form.tipo,
                status: form.status,
                categoria_id: Number(form.categoria_id),
                observacoes: form.observacoes || null,
                pix_chave: form.pix_chave || null,
                data_lancamento: form.data_lancamento || undefined,
                data_vencimento: form.data_vencimento || undefined,
                data_pagamento: form.data_pagamento || undefined,
            };
            if (lancamento.eh_imposto) payload.empresa_imposto = form.empresa_imposto;
            if (comprovanteBase64 !== undefined) payload.comprovante_base64 = comprovanteBase64;
            const resp = await fetchWithAuthAdmin(`${API_URL_ADMIN}/lancamentos/${lancamento.id}`, {
                method: 'PUT',
                body: JSON.stringify(payload),
            });
            const data = await resp.json();
            if (!resp.ok) { setErro(data.erro || 'Erro ao salvar.'); return; }
            onSalvo(data);
        } catch (e) { setErro('Erro de conexão.'); } finally { setSalvando(false); }
    };

    return (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.65)', zIndex:1100, display:'flex', alignItems:'center', justifyContent:'center', padding:'16px' }}
             onClick={e => e.target === e.currentTarget && onClose()}>
            <div style={{ background:'var(--surface-card)', borderRadius:'16px', width:'100%', maxWidth:'540px', maxHeight:'90vh', display:'flex', flexDirection:'column', boxShadow:'0 24px 64px rgba(0,0,0,0.35)' }}>
                <div style={{ padding:'16px 24px', background:'var(--surface-dark-soft)', borderRadius:'16px 16px 0 0', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                    <h3 style={{ margin:0, color:'var(--surface-card)', fontSize:'16px', fontWeight:700 }}><i className="ti ti-pencil" aria-hidden="true" /> Editar Lançamento #{lancamento.id}</h3>
                    <button onClick={onClose} style={{ background:'rgba(255,255,255,0.15)', border:'none', color:'var(--surface-card)', borderRadius:'8px', width:'32px', height:'32px', cursor:'pointer', fontSize:'16px' }}>×</button>
                </div>
                <div style={{ overflow:'auto', padding:'20px 24px', display:'flex', flexDirection:'column', gap:'14px' }}>
                    {/* Tipo */}
                    <div style={{ display:'flex', gap:'10px' }}>
                        {['despesa','receita'].map(t => (
                            <button key={t} type='button' onClick={() => setForm(f => ({ ...f, tipo:t, categoria_id:'' }))}
                                style={{ flex:1, padding:'10px', borderRadius:'10px', border:'2px solid', cursor:'pointer', fontWeight:700, fontSize:'14px',
                                    borderColor: form.tipo===t ? (t==='despesa'?'var(--status-danger-strong)':'var(--module-admin)') : 'var(--border-subtle)',
                                    background: form.tipo===t ? (t==='despesa'?'var(--status-danger-bg)':'var(--status-success-bg)') : 'var(--surface-card)',
                                    color: form.tipo===t ? (t==='despesa'?'var(--status-danger-text)':'var(--module-admin-dark)') : 'var(--border-strong)' }}>
                                <><i className={`ti ${t==='despesa'?'ti-arrow-down':'ti-arrow-up'}`} aria-hidden="true" /> {t==='despesa'?'Despesa':'Receita'}</>
                            </button>
                        ))}
                    </div>
                    {lancamento.eh_imposto && <EmpresaImpostoSelect value={form.empresa_imposto}
                        onChange={empresa => setForm(f => ({ ...f, empresa_imposto: empresa }))} />}
                    {/* Descrição */}
                    <div>
                        <label style={styles.label}>Descrição *</label>
                        <input value={form.descricao} onChange={e => setForm(f => ({ ...f, descricao:e.target.value }))} style={styles.input} placeholder='Ex: Manutenção da piscina' />
                    </div>
                    {/* Valor + Categoria */}
                    <div style={styles.formRow}>
                        <div style={styles.formGroup}>
                            <label style={styles.label}>Valor (R$) *</label>
                            <input type='number' step='0.01' min='0' value={form.valor} onChange={e => setForm(f => ({ ...f, valor:e.target.value }))} style={styles.input} placeholder='0,00' />
                        </div>
                        <div style={styles.formGroup}>
                            <label style={styles.label}>Categoria *</label>
                            <select value={form.categoria_id} onChange={e => setForm(f => ({ ...f, categoria_id:e.target.value }))} style={styles.select}>
                                <option value=''>Selecione…</option>
                                {categoriasFiltradas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                            </select>
                        </div>
                    </div>
                    {/* Datas */}
                    <div style={styles.formRow}>
                        <div style={styles.formGroup}>
                            <label style={styles.label}>Data do Lançamento</label>
                            <input type='date' value={form.data_lancamento||''} onChange={e => setForm(f => ({ ...f, data_lancamento:e.target.value }))} style={styles.input} />
                        </div>
                        <div style={styles.formGroup}>
                            <label style={styles.label}>Data de Vencimento</label>
                            <input type='date' value={form.data_vencimento||''} onChange={e => setForm(f => ({ ...f, data_vencimento:e.target.value }))} style={styles.input} />
                        </div>
                    </div>
                    {/* Status + Data pagamento */}
                    <div style={styles.formRow}>
                        <div style={styles.formGroup}>
                            <label style={styles.label}>Status</label>
                            <select value={form.status} onChange={e => setForm(f => ({ ...f, status:e.target.value }))} style={styles.select}>
                                <option value='pendente'>Pendente</option>
                                <option value='pago'>Pago</option>
                                <option value='cancelado'>Cancelado</option>
                            </select>
                        </div>
                        {form.status === 'pago' && (
                            <div style={styles.formGroup}>
                                <label style={styles.label}>Data do Pagamento</label>
                                <input type='date' value={form.data_pagamento||''} onChange={e => setForm(f => ({ ...f, data_pagamento:e.target.value }))} style={styles.input} />
                            </div>
                        )}
                    </div>
                    {/* Observações */}
                    <div>
                        <label style={styles.label}>Observações</label>
                        <textarea value={form.observacoes} onChange={e => setForm(f => ({ ...f, observacoes:e.target.value }))} rows={2} style={{ ...styles.input, resize:'vertical' }} placeholder='Informações adicionais…' />
                    </div>
                    {/* PIX */}
                    <div>
                        <label style={styles.label}>Chave PIX</label>
                        <input type='text' value={form.pix_chave} onChange={e => setForm(f => ({ ...f, pix_chave:e.target.value }))} style={styles.input} placeholder='CPF, e-mail, telefone ou chave aleatória' />
                    </div>
                    {/* Comprovante */}
                    <div>
                        <label style={styles.label}>Comprovante</label>
                        {comprovantePreview ? (
                            <div style={{ border:'1px solid var(--border-subtle)', borderRadius:'10px', padding:'12px', display:'flex', alignItems:'center', gap:'12px', background:'var(--surface-subtle)' }}>
                                {comprovantePreview.startsWith('data:image') ? (
                                    <img src={comprovantePreview} alt='Comprovante' style={{ width:'60px', height:'60px', objectFit:'cover', borderRadius:'6px' }} />
                                ) : <div style={{ fontSize:'28px' }}><i className="ti ti-file-description" aria-hidden="true" /></div>}
                                <div style={{ flex:1, fontSize:'13px', color:'var(--text-muted)' }}>
                                    <><i className={`ti ${comprovanteBase64 !== undefined && comprovanteBase64 !== null ? 'ti-circle-check' : 'ti-paperclip'}`} aria-hidden="true" /> {comprovanteBase64 !== undefined && comprovanteBase64 !== null ? 'Novo comprovante selecionado' : 'Comprovante atual'}</>
                                </div>
                                <div style={{ display:'flex', flexDirection:'column', gap:'6px' }}>
                                    <button type='button' onClick={() => fileRef.current?.click()} style={{ ...styles.smallButton, color:'var(--status-info-strong)', background:'var(--status-info-surface)', padding:'5px 10px', borderRadius:'6px' }}><i className="ti ti-refresh" aria-hidden="true" /> Trocar</button>
                                    <button type='button' onClick={removerComprovante} style={{ ...styles.smallButton, color:'var(--status-danger)', background:'var(--status-danger-surface)', padding:'5px 10px', borderRadius:'6px' }}><i className="ti ti-trash" aria-hidden="true" /> Remover</button>
                                </div>
                            </div>
                        ) : (
                            <button type='button' onClick={() => fileRef.current?.click()} style={{ width:'100%', padding:'14px', borderRadius:'10px', border:'2px dashed var(--border-default)', background:'var(--surface-subtle)', color:'var(--status-neutral)', cursor:'pointer', fontSize:'14px' }}>
                                <i className="ti ti-paperclip" aria-hidden="true" /> Clique para anexar comprovante (imagem ou PDF)
                            </button>
                        )}
                        <input ref={fileRef} type='file' accept='image/*,application/pdf' style={{ display:'none' }} onChange={handleFile} />
                    </div>
                    {erro && <div style={{ padding:'10px 14px', borderRadius:'8px', background:'var(--status-danger-bg)', color:'var(--status-danger-text)', fontSize:'13px' }}><i className="ti ti-alert-triangle" aria-hidden="true" /> {erro}</div>}
                </div>
                <div style={{ padding:'14px 24px', borderTop:'1px solid var(--border-subtle)', display:'flex', justifyContent:'flex-end', gap:'10px', background:'var(--surface-subtle)', borderRadius:'0 0 16px 16px' }}>
                    <button type='button' onClick={onClose} style={{ ...styles.cancelButton }}>Cancelar</button>
                    <button type='button' onClick={handleSalvar} disabled={salvando} style={{ ...styles.primaryButton, opacity: salvando ? 0.7 : 1 }}>
                        <><i className={`ti ${salvando ? 'ti-loader-2' : 'ti-device-floppy'}`} aria-hidden="true" /> {salvando ? 'Salvando…' : 'Salvar Alterações'}</>
                    </button>
                </div>
            </div>
        </div>
    );
};

// ===================================================================================
// COMPONENTE: LISTA DE IMÓVEIS
// ===================================================================================

const Imoveis = ({ onNovoImposto }) => {
    const { token } = useAuthAdmin();
    const [imoveis, setImoveis] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editando, setEditando] = useState(null);
    const [imovelLancamentos, setImovelLancamentos] = useState(null); // Para o modal de lançamentos
    // Importar de obra (lista vem do módulo Obras, com a sessão principal)
    const [obrasMain, setObrasMain] = useState([]);
    const [obraImportar, setObraImportar] = useState('');
    const [custoObra, setCustoObra] = useState(0);
    const [form, setForm] = useState({
        nome: '',
        tipo: 'apartamento',
        endereco: '',
        cidade: '',
        estado: '',
        cep: '',
        status: 'proprio',
        valor_aluguel: '',
        valor_mercado: '',
        observacoes: ''
    });

    useEffect(() => {
        fetchImoveis();
        // Obras do módulo principal (token main) — para "puxar" uma obra como imóvel
        fetchWithAuth(`${API_URL}/obras`)
            .then(r => (r.ok ? r.json() : []))
            .then(d => setObrasMain(Array.isArray(d) ? d : []))
            .catch(e => logger.warn('obras do main indisponíveis p/ importação:', e));
    }, []);

    const selecionarObraImportar = async (obraId) => {
        setObraImportar(obraId);
        setCustoObra(0);
        if (!obraId) return;
        const obra = obrasMain.find(o => String(o.id) === String(obraId));
        if (obra) {
            setForm(f => ({
                ...f,
                nome: f.nome || obra.nome,
                observacoes: f.observacoes || `Importado da obra "${obra.nome}"`,
            }));
        }
        try {
            const res = await fetchWithAuth(`${API_URL}/obras/${obraId}`);
            if (res.ok) {
                const data = await res.json();
                setCustoObra(data?.sumarios?.valores_pagos || 0);
            }
        } catch (e) {
            logger.warn('não foi possível buscar custo da obra:', e);
        }
    };

    const fetchImoveis = async () => {
        try {
            const response = await fetchWithAuthAdmin(`${API_URL_ADMIN}/imoveis`);
            const data = await response.json();
            setImoveis(data);
        } catch (err) {
            logger.error('Erro ao carregar imóveis:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            let url, body;
            if (!editando && obraImportar) {
                // Puxa a obra do módulo principal: cria com vínculo obra_id_origem
                // e custo de construção = total pago na obra.
                url = `${API_URL_ADMIN}/importar-obra`;
                body = {
                    obra_id: parseInt(obraImportar, 10),
                    nome: form.nome,
                    tipo: form.tipo,
                    endereco: form.endereco,
                    cidade: form.cidade,
                    estado: form.estado,
                    cep: form.cep,
                    valor_mercado: parseFloat(form.valor_mercado) || 0,
                    custo_total: custoObra || 0,
                };
            } else {
                url = editando
                    ? `${API_URL_ADMIN}/imoveis/${editando.id}`
                    : `${API_URL_ADMIN}/imoveis`;
                body = {
                    ...form,
                    valor_aluguel: parseFloat(form.valor_aluguel) || 0,
                    valor_mercado: parseFloat(form.valor_mercado) || 0
                };
            }

            const response = await fetchWithAuthAdmin(url, {
                method: editando ? 'PUT' : 'POST',
                body: JSON.stringify(body)
            });

            if (response.ok) {
                if (!editando && obraImportar) notify.success('Obra importada como imóvel.');
                fetchImoveis();
                closeModal();
            } else {
                const data = await response.json().catch(() => ({}));
                notify.error(data.erro || 'Erro ao salvar imóvel.');
            }
        } catch (err) {
            logger.error('Erro ao salvar imóvel:', err);
            notify.error('Erro ao salvar imóvel.');
        }
    };

    const handleDelete = async (id) => {
        if (!await confirmDialog('Tem certeza que deseja remover este imóvel?', { danger: true, confirmText: 'Remover' })) return;
        
        try {
            await fetchWithAuthAdmin(`${API_URL_ADMIN}/imoveis/${id}`, {
                method: 'DELETE'
            });
            fetchImoveis();
        } catch (err) {
            logger.error('Erro ao deletar imóvel:', err);
        }
    };

    const openModal = (imovel = null) => {
        if (imovel) {
            setEditando(imovel);
            setForm({
                nome: imovel.nome || '',
                tipo: imovel.tipo || 'apartamento',
                endereco: imovel.endereco || '',
                cidade: imovel.cidade || '',
                estado: imovel.estado || '',
                cep: imovel.cep || '',
                status: imovel.status || 'proprio',
                valor_aluguel: imovel.valor_aluguel || '',
                valor_mercado: imovel.valor_mercado || '',
                observacoes: imovel.observacoes || ''
            });
        } else {
            setEditando(null);
            setForm({
                nome: '',
                tipo: 'apartamento',
                endereco: '',
                cidade: '',
                estado: '',
                cep: '',
                status: 'proprio',
                valor_aluguel: '',
                valor_mercado: '',
                observacoes: ''
            });
        }
        setShowModal(true);
    };

    const closeModal = () => {
        setShowModal(false);
        setEditando(null);
        setObraImportar('');
        setCustoObra(0);
    };

    const tiposImovel = [
        { value: 'apartamento', label: 'Apartamento', icone: 'ti-building-skyscraper' },
        { value: 'casa', label: 'Casa', icone: 'ti-home' },
        { value: 'sala_comercial', label: 'Sala Comercial', icone: 'ti-building-store' },
        { value: 'terreno', label: 'Terreno', icone: 'ti-map-pin' },
        { value: 'escritorio', label: 'Escritório', icone: 'ti-building' },
        { value: 'geral', label: 'Conta geral (empresa) — não é imóvel', icone: 'ti-clipboard-list' },
        { value: 'galpao', label: 'Galpão', icone: 'ti-building-warehouse' },
    ];

    const statusImovel = [
        { value: 'proprio', label: 'Próprio', icon: 'ti-home', cor: 'var(--accent-indigo-bg)', corTexto: 'var(--accent-indigo)' },
        { value: 'alugado', label: 'Alugado', icon: 'ti-cash', cor: 'var(--status-success-bg)', corTexto: 'var(--module-admin-dark)' },
        { value: 'alugado_terceiro', label: 'Alugado (Inquilino)', icon: 'ti-key', cor: 'var(--status-info-bg)', corTexto: 'var(--status-info-strong)' },
        { value: 'a_venda', label: 'À Venda', icon: 'ti-tag', cor: 'var(--status-warning-bg)', corTexto: 'var(--status-warning-strong)' },
        { value: 'vendido', label: 'Vendido', icon: 'ti-circle-check', cor: 'var(--status-success-bg)', corTexto: 'var(--module-admin-dark)' },
        { value: 'em_obra', label: 'Em Obra', icon: 'ti-bricks', cor: 'var(--status-purple-bg)', corTexto: 'var(--chart-13)' },
        { value: 'em_espera', label: 'Em Espera', icon: 'ti-clock', cor: 'var(--surface-muted)', corTexto: 'var(--status-neutral)' },
        { value: 'inativo', label: 'Inativo', icon: 'ti-ban', cor: 'var(--status-danger-bg)', corTexto: 'var(--status-danger)' },
    ];

    if (loading) {
        return <div style={styles.loading}>Carregando...</div>;
    }

    return (
        <div style={styles.content}>
            {/* Header */}
            <div style={styles.pageHeader}>
                <h1 style={styles.pageTitle}><i className="ti ti-building-community" aria-hidden="true" /> Imóveis</h1>
                <button onClick={() => openModal()} style={styles.primaryButton}>
                    + Novo Imóvel
                </button>
            </div>

            {/* Lista de Imóveis */}
            <div style={styles.imoveisGrid}>
                {imoveis.length > 0 ? (
                    imoveis.map(imovel => (
                        <div key={imovel.id} style={styles.imovelCard}>
                            <div style={styles.imovelHeader}>
                                <span style={styles.imovelIcon}>
                                    <i className={`ti ${tiposImovel.find(t => t.value === imovel.tipo)?.icone || 'ti-home'}`} aria-hidden="true" />
                                </span>
                                {(() => {
                                    const statusInfo = statusImovel.find(s => s.value === imovel.status);
                                    return (
                                        <span style={{
                                            ...styles.statusBadge,
                                            backgroundColor: statusInfo?.cor || 'var(--accent-indigo-bg)',
                                            color: statusInfo?.corTexto || 'var(--accent-indigo)'
                                        }}>
                                            <i className={`ti ${statusInfo?.icon || 'ti-building'}`} aria-hidden="true" /> {statusInfo?.label || imovel.status}
                                        </span>
                                    );
                                })()}
                            </div>
                            <h3 style={styles.imovelNome}>{imovel.nome}</h3>
                            <p style={styles.imovelEndereco}>
                                <i className="ti ti-map-pin" aria-hidden="true" /> {imovel.endereco || 'Endereço não informado'}
                                {imovel.cidade && `, ${imovel.cidade}`}
                            </p>
                            
                            <div style={styles.imovelStats}>
                                <div style={styles.imovelStat}>
                                    <span style={styles.statLabel}>Despesas</span>
                                    <span style={{ ...styles.statValue, color: 'var(--status-danger)' }}>
                                        {formatCurrency(imovel.total_despesas || 0)}
                                    </span>
                                </div>
                                {imovel.status !== 'proprio' && (
                                    <div style={styles.imovelStat}>
                                        <span style={styles.statLabel}>Receitas</span>
                                        <span style={{ ...styles.statValue, color: 'var(--module-admin-dark)' }}>
                                            {formatCurrency(imovel.total_receitas || 0)}
                                        </span>
                                    </div>
                                )}
                                {imovel.status !== 'proprio' && (
                                    <div style={styles.imovelStat}>
                                        <span style={styles.statLabel}>Saldo</span>
                                        <span style={{ 
                                            ...styles.statValue, 
                                            color: (imovel.saldo || 0) >= 0 ? 'var(--module-admin-dark)' : 'var(--status-danger)' 
                                        }}>
                                            {formatCurrency(imovel.saldo || 0)}
                                        </span>
                                    </div>
                                )}
                                {imovel.status === 'proprio' && (
                                    <div style={{ ...styles.imovelStat, gridColumn: '2 / span 2' }}>
                                        <span style={{ ...styles.statLabel, fontStyle: 'italic', color: 'var(--border-strong)' }}>sem receita de aluguel</span>
                                    </div>
                                )}
                            </div>

                            <div style={styles.imovelActions}>
                                <button 
                                    onClick={() => setImovelLancamentos(imovel)} 
                                    style={{ ...styles.actionButton, color: 'var(--module-almoxarifado)', background: 'var(--status-info-surface)' }}
                                >
                                    <i className="ti ti-list" aria-hidden="true" /> Lançamentos
                                </button>
                                <button
                                    onClick={() => openModal(imovel)}
                                    style={styles.actionButton}
                                >
                                    <i className="ti ti-pencil" aria-hidden="true" /> Editar
                                </button>
                                <button
                                    onClick={() => handleDelete(imovel.id)}
                                    style={{ ...styles.actionButton, color: 'var(--status-danger)' }}
                                >
                                    <i className="ti ti-trash" aria-hidden="true" /> Remover
                                </button>
                            </div>
                        </div>
                    ))
                ) : (
                    <div style={styles.emptyState}>
                        <div style={styles.emptyIcon}><i className="ti ti-home" aria-hidden="true" /></div>
                        <p>Nenhum imóvel cadastrado</p>
                        <button onClick={() => openModal()} style={styles.primaryButton}>
                            Cadastrar primeiro imóvel
                        </button>
                    </div>
                )}
            </div>

            {/* Modal Lançamentos do Imóvel */}
            {imovelLancamentos && (
                <LancamentosImovelModal
                    imovel={imovelLancamentos}
                    token={token}
                    onNovoImposto={onNovoImposto}
                    onClose={() => setImovelLancamentos(null)}
                />
            )}

            {/* Modal */}
            {showModal && (
                <div style={styles.modalOverlay} onClick={closeModal}>
                    <div style={styles.modal} onClick={e => e.stopPropagation()}>
                        <div style={styles.modalHeader}>
                            <h2 style={styles.modalTitle}>
                                <><i className={`ti ${editando ? 'ti-pencil' : 'ti-home'}`} aria-hidden="true" /> {editando ? 'Editar Imóvel' : 'Novo Imóvel'}</>
                            </h2>
                            <button onClick={closeModal} style={styles.closeButton} aria-label="Fechar">×</button>
                        </div>
                        <form onSubmit={handleSubmit} style={styles.modalBody}>
                            {!editando && (
                                <div style={{
                                    background: 'var(--status-info-bg)', borderRadius: '10px',
                                    padding: '10px 14px', marginBottom: '14px'
                                }}>
                                    <label style={{ ...styles.label, color: 'var(--status-info-text)' }}>
                                        <i className="ti ti-bricks" aria-hidden="true" /> Importar de uma obra (opcional)
                                    </label>
                                    <select
                                        value={obraImportar}
                                        onChange={e => selecionarObraImportar(e.target.value)}
                                        style={styles.select}
                                    >
                                        <option value="">— Não importar (imóvel novo) —</option>
                                        {obrasMain.map(o => (
                                            <option key={o.id} value={o.id}>
                                                {o.nome}{o.concluida ? ' (concluída)' : ''}
                                            </option>
                                        ))}
                                    </select>
                                    {obraImportar && (
                                        <div style={{ fontSize: '12px', color: 'var(--status-info-text)', marginTop: '6px' }}>
                                            Custo de construção puxado da obra: <b>{formatCurrency(custoObra)}</b> (total pago).
                                            O imóvel fica vinculado à obra de origem.
                                        </div>
                                    )}
                                </div>
                            )}
                            <div style={styles.formGroup}>
                                <label style={styles.label}>Nome do Imóvel *</label>
                                <input
                                    type="text"
                                    value={form.nome}
                                    onChange={e => setForm({ ...form, nome: e.target.value })}
                                    style={styles.input}
                                    placeholder="Ex: Apartamento 101 - Ed. Central"
                                    required
                                />
                            </div>

                            <div style={styles.formRow}>
                                <div style={styles.formGroup}>
                                    <label style={styles.label}>Tipo</label>
                                    <select
                                        value={form.tipo}
                                        onChange={e => setForm({ ...form, tipo: e.target.value })}
                                        style={styles.select}
                                    >
                                        {tiposImovel.map(t => (
                                            <option key={t.value} value={t.value}>{t.label}</option>
                                        ))}
                                    </select>
                                </div>
                                <div style={styles.formGroup}>
                                    <label style={styles.label}>Status</label>
                                    <select
                                        value={form.status}
                                        onChange={e => setForm({ ...form, status: e.target.value })}
                                        style={styles.select}
                                    >
                                        {statusImovel.map(s => (
                                            <option key={s.value} value={s.value}>{s.label}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div style={styles.formGroup}>
                                <label style={styles.label}>Endereço</label>
                                <input
                                    type="text"
                                    value={form.endereco}
                                    onChange={e => setForm({ ...form, endereco: e.target.value })}
                                    style={styles.input}
                                    placeholder="Rua, número, complemento"
                                />
                            </div>

                            <div style={styles.formRow}>
                                <div style={styles.formGroup}>
                                    <label style={styles.label}>Cidade</label>
                                    <input
                                        type="text"
                                        value={form.cidade}
                                        onChange={e => setForm({ ...form, cidade: e.target.value })}
                                        style={styles.input}
                                    />
                                </div>
                                <div style={styles.formGroup}>
                                    <label style={styles.label}>Estado</label>
                                    <input
                                        type="text"
                                        value={form.estado}
                                        onChange={e => setForm({ ...form, estado: e.target.value })}
                                        style={styles.input}
                                        maxLength={2}
                                        placeholder="BA"
                                    />
                                </div>
                                <div style={styles.formGroup}>
                                    <label style={styles.label}>CEP</label>
                                    <input
                                        type="text"
                                        value={form.cep}
                                        onChange={e => setForm({ ...form, cep: e.target.value })}
                                        style={styles.input}
                                        placeholder="00000-000"
                                    />
                                </div>
                            </div>

                            <div style={styles.formRow}>
                                <div style={styles.formGroup}>
                                    <label style={styles.label}>Valor Aluguel (R$)</label>
                                    <input
                                        type="number"
                                        value={form.valor_aluguel}
                                        onChange={e => setForm({ ...form, valor_aluguel: e.target.value })}
                                        style={styles.input}
                                        placeholder="0,00"
                                        step="0.01"
                                    />
                                </div>
                                <div style={styles.formGroup}>
                                    <label style={styles.label}>Valor de Mercado (R$)</label>
                                    <input
                                        type="number"
                                        value={form.valor_mercado}
                                        onChange={e => setForm({ ...form, valor_mercado: e.target.value })}
                                        style={styles.input}
                                        placeholder="0,00"
                                        step="0.01"
                                    />
                                </div>
                            </div>

                            <div style={styles.formGroup}>
                                <label style={styles.label}>Observações</label>
                                <textarea
                                    value={form.observacoes}
                                    onChange={e => setForm({ ...form, observacoes: e.target.value })}
                                    style={{ ...styles.input, minHeight: '80px', resize: 'vertical' }}
                                    placeholder="Anotações sobre o imóvel..."
                                />
                            </div>

                            <div style={styles.modalFooter}>
                                <button type="button" onClick={closeModal} style={styles.cancelButton}>
                                    Cancelar
                                </button>
                                <button type="submit" style={styles.primaryButton}>
                                    {editando ? 'Salvar Alterações' : 'Cadastrar Imóvel'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

// ===================================================================================
// COMPONENTE: LANÇAMENTOS
// ===================================================================================

const Lancamentos = ({ imovelInicial }) => {
    const { token } = useAuthAdmin();
    const [lancamentos, setLancamentos] = useState([]);
    const [imoveis, setImoveis] = useState([]);
    const [categorias, setCategorias] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(Boolean(imovelInicial));
    const [showSuperlink, setShowSuperlink] = useState(false);
    const [boletosImovel, setBoletosImovel] = useState([]);
    const [filtros, setFiltros] = useState({
        imovel_id: imovelInicial ? String(imovelInicial) : '',
        tipo: '',
        status: '',
        mes: new Date().getMonth() + 1,
        ano: new Date().getFullYear()
    });
    const [form, setForm] = useState({
        imovel_id: imovelInicial ? String(imovelInicial) : '',
        categoria_id: '',
        empresa_imposto: '',
        descricao: '',
        valor: '',
        tipo: 'despesa',
        data_lancamento: getTodayString(),
        data_vencimento: '',
        data_pagamento: '',
        status: 'pendente',
        recorrente: false,
        recorrencia_meses: '1',
        qtd_parcelas: '12',
        observacoes: '',
        pix_chave: ''
    });

    useEffect(() => {
        fetchDados();
    }, [filtros]);

    // Boletos: busca por imóvel quando filtro ativo; sem filtro = lista vazia
    useEffect(() => {
        if (!filtros.imovel_id) { setBoletosImovel([]); return; }
        fetchWithAuthAdmin(`${API_URL_ADMIN}/imoveis/${filtros.imovel_id}/boletos`)
            .then(r => r.ok ? r.json() : [])
            .then(d => setBoletosImovel(Array.isArray(d) ? d.filter(b => b.status !== 'Pago') : []))
            .catch(() => setBoletosImovel([]));
    }, [filtros.imovel_id]);

    const fetchDados = async () => {
        try {
            // Carregar lançamentos
            let url = `${API_URL_ADMIN}/lancamentos?mes=${filtros.mes}&ano=${filtros.ano}`;
            if (filtros.imovel_id) url += `&imovel_id=${filtros.imovel_id}`;
            if (filtros.tipo) url += `&tipo=${filtros.tipo}`;
            if (filtros.status) url += `&status=${filtros.status}`;

            const [lancRes, imovRes, catRes] = await Promise.all([
                fetchWithAuthAdmin(url),
                fetchWithAuthAdmin(`${API_URL_ADMIN}/imoveis`),
                fetchWithAuthAdmin(`${API_URL_ADMIN}/categorias`)
            ]);

            setLancamentos(await lancRes.json());
            setImoveis(await imovRes.json());
            setCategorias(await catRes.json());
        } catch (err) {
            logger.error('Erro ao carregar dados:', err);
        } finally {
            setLoading(false);
        }
    };

    const contaImpostos = imoveis.some(i => String(i.id) === String(form.imovel_id) && i.eh_impostos);
    const abrirLancamento = () => {
        if (filtros.imovel_id) setForm(f => ({ ...f, imovel_id: filtros.imovel_id, empresa_imposto: '' }));
        setShowModal(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (contaImpostos && !form.empresa_imposto) { notify.error('Selecione a empresa.'); return; }
        try {
            const response = await fetchWithAuthAdmin(`${API_URL_ADMIN}/lancamentos`, {
                method: 'POST',
                body: JSON.stringify({
                    ...form,
                    empresa_imposto: contaImpostos ? form.empresa_imposto : undefined,
                    valor: parseFloat(form.valor) || 0,
                    recorrencia_meses: parseInt(form.recorrencia_meses) || 1,
                    qtd_parcelas: parseInt(form.qtd_parcelas) || 1
                })
            });

            if (response.ok) {
                const data = await response.json();
                const msg = data.message || 'Lançamento criado!';
                notify.success(msg);
                fetchDados();
                setShowModal(false);
                setForm({
                    imovel_id: '',
                    categoria_id: '',
                    empresa_imposto: '',
                    descricao: '',
                    valor: '',
                    tipo: 'despesa',
                    data_lancamento: getTodayString(),
                    data_vencimento: '',
                    data_pagamento: '',
                    status: 'pendente',
                    recorrente: false,
                    recorrencia_meses: '1',
                    qtd_parcelas: '12',
                    observacoes: '',
                    pix_chave: ''
                });
            } else {
                const data = await response.json().catch(() => ({}));
                notify.error(data.erro || 'Erro ao salvar lançamento.');
            }
        } catch (err) {
            logger.error('Erro ao salvar lançamento:', err);
            notify.error('Erro ao salvar lançamento.');
        }
    };

    const [showModalPagar, setShowModalPagar] = useState(false);
    const [lancamentoPagar, setLancamentoPagar] = useState(null);
    const [pagamentoForm, setPagamentoForm] = useState({
        data_pagamento: getTodayString(),
        comprovante_base64: ''
    });

    const abrirModalPagar = (lancamento) => {
        setLancamentoPagar(lancamento);
        setPagamentoForm({
            data_pagamento: getTodayString(),
            comprovante_base64: ''
        });
        setShowModalPagar(true);
    };

    const handleFileChange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        // Validar tipo
        if (!file.type.match(/image\/(jpeg|png|jpg)|application\/pdf/)) {
            notify.warning('Formato inválido. Use JPG, PNG ou PDF.');
            return;
        }

        // Validar tamanho (5MB)
        if (file.size > 5 * 1024 * 1024) {
            notify.warning('Arquivo muito grande. Máximo 5MB.');
            return;
        }

        // Converter para base64
        const reader = new FileReader();
        reader.onload = (event) => {
            setPagamentoForm({ ...pagamentoForm, comprovante_base64: event.target.result });
        };
        reader.readAsDataURL(file);
    };

    const handlePagar = async () => {
        if (!lancamentoPagar) return;
        
        try {
            // Primeiro marcar como pago
            const response = await fetchWithAuthAdmin(`${API_URL_ADMIN}/lancamentos/${lancamentoPagar.id}/pagar`, {
                method: 'POST',
                body: JSON.stringify({
                    data_pagamento: pagamentoForm.data_pagamento,
                    comprovante_url: pagamentoForm.comprovante_base64 || null
                })
            });

            if (response.ok) {
                setShowModalPagar(false);
                setLancamentoPagar(null);
                fetchDados();
            } else {
                const data = await response.json().catch(() => ({}));
                notify.error(data.erro || 'Erro ao marcar como pago.');
            }
        } catch (err) {
            logger.error('Erro ao marcar como pago:', err);
            notify.error('Erro ao marcar como pago.');
        }
    };

    const [showComprovante, setShowComprovante] = useState(null);
    const [editandoLanc, setEditandoLanc] = useState(null);

    const handleDelete = async (id) => {
        if (!await confirmDialog('Tem certeza que deseja remover este lançamento?', { danger: true, confirmText: 'Remover' })) return;

        try {
            await fetchWithAuthAdmin(`${API_URL_ADMIN}/lancamentos/${id}`, {
                method: 'DELETE'
            });
            fetchDados();
        } catch (err) {
            logger.error('Erro ao deletar lançamento:', err);
        }
    };

    const meses = [
        'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];

    const categoriasFiltradas = categorias.filter(c => c.tipo === form.tipo);

    if (loading) {
        return <div style={styles.loading}>Carregando...</div>;
    }

    return (
        <div style={styles.content}>
            {/* Header */}
            <div style={styles.pageHeader}>
                <h1 style={styles.pageTitle}><i className="ti ti-receipt-2" aria-hidden="true" /> Lançamentos</h1>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button
                        onClick={() => setShowSuperlink(true)}
                        disabled={lancamentos.length === 0}
                        style={{ fontFamily: 'inherit', fontSize: 13, fontWeight: 600, background: 'var(--surface-card)', color: 'var(--text-secondary)', border: '1px solid var(--border-default)', borderRadius: 8, padding: '8px 14px', cursor: lancamentos.length === 0 ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, opacity: lancamentos.length === 0 ? 0.5 : 1 }}
                    >
                        <i className="ti ti-share-2" /> Superlink
                    </button>
                    <button onClick={abrirLancamento} style={styles.primaryButton}>
                        + Novo Lançamento
                    </button>
                </div>
            </div>

            {/* Filtros */}
            <div style={styles.filtrosBar}>
                <select
                    value={filtros.imovel_id}
                    onChange={e => setFiltros({ ...filtros, imovel_id: e.target.value })}
                    style={styles.select}
                >
                    <option value="">Todos os imóveis</option>
                    {imoveis.map(i => (
                        <option key={i.id} value={i.id}>{i.nome}</option>
                    ))}
                </select>
                <select
                    value={filtros.tipo}
                    onChange={e => setFiltros({ ...filtros, tipo: e.target.value })}
                    style={styles.select}
                >
                    <option value="">Todos os tipos</option>
                    <option value="despesa">Despesas</option>
                    <option value="receita">Receitas</option>
                </select>
                <select
                    value={filtros.status}
                    onChange={e => setFiltros({ ...filtros, status: e.target.value })}
                    style={styles.select}
                >
                    <option value="">Todos os status</option>
                    <option value="pendente">Pendentes</option>
                    <option value="pago">Pagos</option>
                    <option value="cancelado">Cancelados</option>
                </select>
                <select
                    value={filtros.mes}
                    onChange={e => setFiltros({ ...filtros, mes: parseInt(e.target.value) })}
                    style={styles.select}
                >
                    {meses.map((m, i) => (
                        <option key={i + 1} value={i + 1}>{m}</option>
                    ))}
                </select>
                <select
                    value={filtros.ano}
                    onChange={e => setFiltros({ ...filtros, ano: parseInt(e.target.value) })}
                    style={styles.select}
                >
                    {[2024, 2025, 2026, 2027].map(a => (
                        <option key={a} value={a}>{a}</option>
                    ))}
                </select>
            </div>

            {/* Tabela */}
            <div style={styles.tableContainer}>
                {lancamentos.length > 0 ? (
                    <table style={styles.table}>
                        <thead>
                            <tr>
                                <th style={styles.th}>Data</th>
                                <th style={styles.th}>Imóvel</th>
                                <th style={styles.th}>Categoria</th>
                                <th style={styles.th}>Descrição</th>
                                <th style={styles.th}>Status</th>
                                <th style={styles.thRight}>Valor</th>
                                <th style={styles.th}>Ações</th>
                            </tr>
                        </thead>
                        <tbody>
                            {lancamentos.map(lanc => (
                                <tr key={lanc.id} style={styles.tr}>
                                    <td style={styles.td}>{formatDate(lanc.data_lancamento)}</td>
                                    <td style={styles.td}>{lanc.imovel_nome}
                                        {lanc.eh_imposto && <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                                            {nomeEmpresaImposto(lanc.empresa_imposto)}
                                        </div>}
                                    </td>
                                    <td style={styles.td}>
                                        <span style={styles.lancIcon}>{lanc.categoria_icone}</span>
                                        {lanc.categoria_nome}
                                    </td>
                                    <td style={styles.td}>{lanc.descricao}</td>
                                    <td style={styles.td}>
                                        <span style={{
                                            ...styles.badge,
                                            backgroundColor: lanc.status === 'pago' ? 'var(--status-success-bg)' : 
                                                            lanc.status === 'pendente' ? 'var(--status-warning-bg)' : 'var(--status-danger-bg)',
                                            color: lanc.status === 'pago' ? 'var(--module-admin-dark)' : 
                                                   lanc.status === 'pendente' ? 'var(--status-warning-strong)' : 'var(--status-danger)'
                                        }}>
                                            <><i className={`ti ${lanc.status === 'pago' ? 'ti-check' : lanc.status === 'pendente' ? 'ti-clock' : 'ti-x'}`} aria-hidden="true" />{' '}
                                             {lanc.status === 'pago' ? 'Pago' : lanc.status === 'pendente' ? 'Pendente' : 'Cancelado'}</>
                                        </span>
                                    </td>
                                    <td style={{
                                        ...styles.tdRight,
                                        color: lanc.tipo === 'receita' ? 'var(--module-admin-dark)' : 'var(--status-danger)',
                                        fontWeight: '600'
                                    }}>
                                        {lanc.tipo === 'receita' ? '+' : '-'} {formatCurrency(lanc.valor)}
                                    </td>
                                    <td style={styles.td}>
                                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                            {lanc.status === 'pendente' && (
                                                <button
                                                    onClick={() => abrirModalPagar(lanc)}
                                                    style={{ ...styles.smallButton, color: 'var(--module-admin-dark)', fontWeight: '600' }}
                                                    title="Registrar pagamento"
                                                >
                                                    <i className="ti ti-currency-dollar" aria-hidden="true" /> Pagar
                                                </button>
                                            )}
                                            {lanc.status === 'pago' && lanc.comprovante_url && (
                                                <button
                                                    onClick={() => setShowComprovante(lanc)}
                                                    style={{ ...styles.smallButton, color: 'var(--status-info)' }}
                                                    title="Ver comprovante"
                                                >
                                                    <i className="ti ti-paperclip" aria-hidden="true" />
                                                </button>
                                            )}
                                            <button
                                                onClick={() => setEditandoLanc(lanc)}
                                                style={{ ...styles.smallButton, color: 'var(--status-info-strong)' }}
                                                title="Editar lançamento"
                                            >
                                                <i className="ti ti-pencil" aria-hidden="true" />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(lanc.id)}
                                                style={{ ...styles.smallButton, color: 'var(--status-danger)' }}
                                                title="Remover"
                                            >
                                                <i className="ti ti-trash" aria-hidden="true" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : (
                    <div style={styles.emptyState}>
                        <div style={styles.emptyIcon}><i className="ti ti-cash" aria-hidden="true" /></div>
                        <p>Nenhum lançamento encontrado</p>
                        <button onClick={abrirLancamento} style={styles.primaryButton}>
                            Criar primeiro lançamento
                        </button>
                    </div>
                )}
            </div>

            {/* Modal Registrar Pagamento */}
            {showModalPagar && lancamentoPagar && (
                <div style={styles.modalOverlay} onClick={() => setShowModalPagar(false)}>
                    <div style={{ ...styles.modal, maxWidth: '500px' }} onClick={e => e.stopPropagation()}>
                        <div style={styles.modalHeader}>
                            <h2 style={styles.modalTitle}><i className="ti ti-cash" aria-hidden="true" /> Registrar Pagamento</h2>
                            <button onClick={() => setShowModalPagar(false)} style={styles.closeButton} aria-label="Fechar">×</button>
                        </div>
                        <div style={styles.modalBody}>
                            {/* Info do Lançamento */}
                            <div style={styles.pagamentoInfo}>
                                <div style={styles.pagamentoLinha}>
                                    <span>{lancamentoPagar.categoria_icone}</span>
                                    <strong>{lancamentoPagar.descricao}</strong>
                                </div>
                                <div style={styles.pagamentoLinha}>
                                    <span style={{ color: 'var(--status-neutral)' }}>Imóvel:</span>
                                    <span>{lancamentoPagar.imovel_nome}</span>
                                </div>
                                <div style={styles.pagamentoLinha}>
                                    <span style={{ color: 'var(--status-neutral)' }}>Valor:</span>
                                    <span style={{ fontSize: '20px', fontWeight: '700', color: 'var(--status-danger)' }}>
                                        {formatCurrency(lancamentoPagar.valor)}
                                    </span>
                                </div>
                                {lancamentoPagar.data_vencimento && (
                                    <div style={styles.pagamentoLinha}>
                                        <span style={{ color: 'var(--status-neutral)' }}>Vencimento:</span>
                                        <span>{formatDate(lancamentoPagar.data_vencimento)}</span>
                                    </div>
                                )}
                            </div>

                            {/* Data do Pagamento */}
                            <div style={styles.formGroup}>
                                <label style={styles.label}>Data do Pagamento *</label>
                                <input
                                    type="date"
                                    value={pagamentoForm.data_pagamento}
                                    onChange={e => setPagamentoForm({ ...pagamentoForm, data_pagamento: e.target.value })}
                                    style={styles.input}
                                />
                            </div>

                            {/* Upload de Comprovante */}
                            <div style={styles.formGroup}>
                                <label style={styles.label}>Comprovante (opcional)</label>
                                <div style={styles.uploadArea}>
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/jpg,application/pdf"
                                        onChange={handleFileChange}
                                        style={styles.fileInput}
                                        id="comprovante-input"
                                    />
                                    <label htmlFor="comprovante-input" style={styles.uploadLabel}>
                                        {pagamentoForm.comprovante_base64 ? (
                                            <div style={styles.uploadPreview}>
                                                {pagamentoForm.comprovante_base64.startsWith('data:image') ? (
                                                    <img 
                                                        src={pagamentoForm.comprovante_base64} 
                                                        alt="Preview" 
                                                        style={styles.previewImg}
                                                    />
                                                ) : (
                                                    <div style={styles.pdfIcon}><i className="ti ti-file-description" aria-hidden="true" /> PDF</div>
                                                )}
                                                <span style={styles.uploadedText}><i className="ti ti-check" aria-hidden="true" /> Arquivo selecionado</span>
                                            </div>
                                        ) : (
                                            <>
                                                <span style={{ fontSize: '32px' }}><i className="ti ti-paperclip" aria-hidden="true" /></span>
                                                <span>Clique para anexar comprovante</span>
                                                <span style={{ fontSize: '12px', color: 'var(--border-strong)' }}>JPG, PNG ou PDF (máx. 5MB)</span>
                                            </>
                                        )}
                                    </label>
                                </div>
                                {pagamentoForm.comprovante_base64 && (
                                    <button 
                                        type="button"
                                        onClick={() => setPagamentoForm({ ...pagamentoForm, comprovante_base64: '' })}
                                        style={styles.removeFileButton}
                                    >
                                        <i className="ti ti-x" aria-hidden="true" /> Remover arquivo
                                    </button>
                                )}
                            </div>

                            <div style={styles.modalFooter}>
                                <button type="button" onClick={() => setShowModalPagar(false)} style={styles.cancelButton}>
                                    Cancelar
                                </button>
                                <button type="button" onClick={handlePagar} style={styles.primaryButton}>
                                    <i className="ti ti-check" aria-hidden="true" /> Confirmar Pagamento
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Visualizar Comprovante */}
            {showComprovante && (
                <div style={styles.modalOverlay} onClick={() => setShowComprovante(null)}>
                    <div style={{ ...styles.modal, maxWidth: '600px' }} onClick={e => e.stopPropagation()}>
                        <div style={styles.modalHeader}>
                            <h2 style={styles.modalTitle}><i className="ti ti-paperclip" aria-hidden="true" /> Comprovante</h2>
                            <button onClick={() => setShowComprovante(null)} style={styles.closeButton} aria-label="Fechar">×</button>
                        </div>
                        <div style={{ padding: '24px', textAlign: 'center' }}>
                            <p style={{ marginBottom: '16px', color: 'var(--status-neutral)' }}>
                                {showComprovante.descricao} - {formatCurrency(showComprovante.valor)}
                            </p>
                            {showComprovante.comprovante_url?.startsWith('data:image') ? (
                                <img 
                                    src={showComprovante.comprovante_url} 
                                    alt="Comprovante" 
                                    style={{ maxWidth: '100%', maxHeight: '500px', borderRadius: '8px' }}
                                />
                            ) : showComprovante.comprovante_url?.startsWith('data:application/pdf') ? (
                                <div>
                                    <p style={{ fontSize: '48px', marginBottom: '16px' }}><i className="ti ti-file-type-pdf" aria-hidden="true" /></p>
                                    <a 
                                        href={showComprovante.comprovante_url} 
                                        download={`comprovante_${showComprovante.id}.pdf`}
                                        style={styles.primaryButton}
                                    >
                                        <i className="ti ti-download" aria-hidden="true" /> Baixar PDF
                                    </a>
                                </div>
                            ) : (
                                <p>Formato não suportado</p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Editar Lançamento */}
            {editandoLanc && (
                <EditarLancamentoModal
                    lancamento={editandoLanc}
                    token={token}
                    categorias={categorias}
                    onClose={() => setEditandoLanc(null)}
                    onSalvo={() => { setEditandoLanc(null); fetchDados(); }}
                />
            )}

            {/* Modal Novo Lançamento */}
            {showModal && (
                <div style={styles.modalOverlay} onClick={() => setShowModal(false)}>
                    <div style={styles.modal} onClick={e => e.stopPropagation()}>
                        <div style={styles.modalHeader}>
                            <h2 style={styles.modalTitle}><i className="ti ti-receipt-2" aria-hidden="true" /> Novo Lançamento</h2>
                            <button onClick={() => setShowModal(false)} style={styles.closeButton} aria-label="Fechar">×</button>
                        </div>
                        <form onSubmit={handleSubmit} style={styles.modalBody}>
                            {/* Tipo */}
                            <div style={styles.tipoSelector}>
                                <button
                                    type="button"
                                    onClick={() => setForm({ ...form, tipo: 'despesa', categoria_id: '' })}
                                    style={{
                                        ...styles.tipoButton,
                                        ...(form.tipo === 'despesa' ? styles.tipoButtonActiveDespesa : {})
                                    }}
                                >
                                    <i className="ti ti-arrow-down" aria-hidden="true" /> Despesa
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setForm({ ...form, tipo: 'receita', categoria_id: '' })}
                                    style={{
                                        ...styles.tipoButton,
                                        ...(form.tipo === 'receita' ? styles.tipoButtonActiveReceita : {})
                                    }}
                                >
                                    <i className="ti ti-arrow-up" aria-hidden="true" /> Receita
                                </button>
                            </div>

                            <div style={styles.formRow}>
                                <div style={styles.formGroup}>
                                    <label htmlFor="novo-lancamento-imovel" style={styles.label}>Imóvel / conta *</label>
                                    <select
                                        id="novo-lancamento-imovel"
                                        value={form.imovel_id}
                                        onChange={e => setForm({ ...form, imovel_id: e.target.value, empresa_imposto: '' })}
                                        style={styles.select}
                                        required
                                    >
                                        <option value="">Selecione...</option>
                                        {imoveis.map(i => (
                                            <option key={i.id} value={i.id}>{i.nome}</option>
                                        ))}
                                    </select>
                                </div>
                                <div style={styles.formGroup}>
                                    <label style={styles.label}>Categoria *</label>
                                    <select
                                        value={form.categoria_id}
                                        onChange={e => setForm({ ...form, categoria_id: e.target.value })}
                                        style={styles.select}
                                        required
                                    >
                                        <option value="">Selecione...</option>
                                        {categoriasFiltradas.map(c => (
                                            <option key={c.id} value={c.id}>{c.nome}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {contaImpostos && <EmpresaImpostoSelect value={form.empresa_imposto}
                                onChange={empresa => setForm(f => ({ ...f, empresa_imposto: empresa }))} />}
                            <div style={styles.formGroup}>
                                <label style={styles.label}>Descrição *</label>
                                <input
                                    type="text"
                                    value={form.descricao}
                                    onChange={e => setForm({ ...form, descricao: e.target.value })}
                                    style={styles.input}
                                    placeholder="Ex: Condomínio Fevereiro"
                                    required
                                />
                            </div>

                            <div style={styles.formRow}>
                                <div style={styles.formGroup}>
                                    <label style={styles.label}>Valor (R$) *</label>
                                    <input
                                        type="number"
                                        value={form.valor}
                                        onChange={e => setForm({ ...form, valor: e.target.value })}
                                        style={styles.input}
                                        placeholder="0,00"
                                        step="0.01"
                                        required
                                    />
                                </div>
                                <div style={styles.formGroup}>
                                    <label style={styles.label}>Data de Vencimento</label>
                                    <input
                                        type="date"
                                        value={form.data_vencimento}
                                        onChange={e => setForm({ ...form, data_vencimento: e.target.value })}
                                        style={styles.input}
                                    />
                                </div>
                            </div>

                            {/* Status do Pagamento */}
                            <div style={styles.statusSelector}>
                                <label style={styles.label}>Status do Pagamento</label>
                                <div style={styles.statusOptions}>
                                    <label 
                                        style={{
                                            ...styles.statusOption,
                                            ...(form.status === 'pendente' ? styles.statusOptionActivePendente : {})
                                        }}
                                    >
                                        <input
                                            type="radio"
                                            name="status"
                                            value="pendente"
                                            checked={form.status === 'pendente'}
                                            onChange={e => setForm({ ...form, status: e.target.value, data_pagamento: '' })}
                                            style={{ display: 'none' }}
                                        />
                                        <span style={styles.statusIcon}><i className="ti ti-clock" aria-hidden="true" /></span>
                                        <div>
                                            <div style={styles.statusTitle}>Lançamento Futuro</div>
                                            <div style={styles.statusDesc}>Aguardando pagamento</div>
                                        </div>
                                    </label>
                                    <label 
                                        style={{
                                            ...styles.statusOption,
                                            ...(form.status === 'pago' ? styles.statusOptionActivePago : {})
                                        }}
                                    >
                                        <input
                                            type="radio"
                                            name="status"
                                            value="pago"
                                            checked={form.status === 'pago'}
                                            onChange={e => setForm({ ...form, status: e.target.value, data_pagamento: getTodayString() })}
                                            style={{ display: 'none' }}
                                        />
                                        <span style={styles.statusIcon}><i className="ti ti-circle-check" aria-hidden="true" /></span>
                                        <div>
                                            <div style={styles.statusTitle}>Já Pago</div>
                                            <div style={styles.statusDesc}>Pagamento realizado</div>
                                        </div>
                                    </label>
                                </div>
                                
                                {/* Data de Pagamento se já pago */}
                                {form.status === 'pago' && (
                                    <div style={{ marginTop: '12px' }}>
                                        <label style={styles.label}>Data do Pagamento</label>
                                        <input
                                            type="date"
                                            value={form.data_pagamento || getTodayString()}
                                            onChange={e => setForm({ ...form, data_pagamento: e.target.value })}
                                            style={styles.input}
                                        />
                                    </div>
                                )}
                                
                                {/* Alerta de vencimento */}
                                {form.status === 'pendente' && form.data_vencimento && (
                                    <div style={styles.alertaVencimentoForm}>
                                        <i className="ti ti-clock-exclamation" aria-hidden="true" /> Este lançamento aparecerá nos alertas quando o vencimento estiver próximo
                                    </div>
                                )}
                            </div>

                            {/* PIX */}
                            <div style={styles.formGroup}>
                                <label style={styles.label}>Chave PIX</label>
                                <input
                                    type="text"
                                    value={form.pix_chave}
                                    onChange={e => setForm({ ...form, pix_chave: e.target.value })}
                                    style={styles.input}
                                    placeholder="CPF, e-mail, telefone ou chave aleatória"
                                />
                            </div>

                            {/* Recorrência */}
                            <div style={styles.recorrenciaBox}>
                                <label style={styles.checkboxLabel}>
                                    <input
                                        type="checkbox"
                                        checked={form.recorrente}
                                        onChange={e => setForm({ ...form, recorrente: e.target.checked })}
                                        style={styles.checkbox}
                                    />
                                    <span><i className="ti ti-refresh" aria-hidden="true" /> Lançamento recorrente</span>
                                </label>
                                
                                {form.recorrente && (
                                    <div style={styles.recorrenciaOptions}>
                                        <div style={styles.formGroup}>
                                            <label style={styles.label}>Repetir a cada</label>
                                            <select
                                                value={form.recorrencia_meses}
                                                onChange={e => setForm({ ...form, recorrencia_meses: e.target.value })}
                                                style={styles.select}
                                            >
                                                <option value="1">1 mês</option>
                                                <option value="2">2 meses</option>
                                                <option value="3">3 meses (trimestral)</option>
                                                <option value="6">6 meses (semestral)</option>
                                                <option value="12">12 meses (anual)</option>
                                            </select>
                                        </div>
                                        <div style={styles.formGroup}>
                                            <label style={styles.label}>Quantidade de parcelas</label>
                                            <input
                                                type="number"
                                                value={form.qtd_parcelas}
                                                onChange={e => setForm({ ...form, qtd_parcelas: e.target.value })}
                                                style={styles.input}
                                                min="1"
                                                max="60"
                                                placeholder="12"
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div style={styles.modalFooter}>
                                <button type="button" onClick={() => setShowModal(false)} style={styles.cancelButton}>
                                    Cancelar
                                </button>
                                <button type="submit" style={styles.primaryButton}>
                                    Salvar Lançamento
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showSuperlink && (
                <GerarSuperlinkAdminModal
                    // Superlink é um link de cobrança: só faz sentido levar o que ainda
                    // está pendente (itens já pagos/cancelados ficam de fora). Boletos
                    // (boletosImovel) já vêm filtrados para status != 'Pago'.
                    lancamentos={lancamentos.filter(l => l.status === 'pendente')}
                    boletos={boletosImovel}
                    imovelNome={imoveis.find(i => String(i.id) === String(filtros.imovel_id))?.nome || ''}
                    imovelId={filtros.imovel_id || null}
                    onClose={() => setShowSuperlink(false)}
                />
            )}
        </div>
    );
};

// ===================================================================================
// COMPONENTE: RELATÓRIOS (Placeholder)
// ===================================================================================

// ===================================================================================
// COMPONENTE: GESTÃO DE BOLETOS
// ===================================================================================

const GestaoBoletos = () => {
    const { token } = useAuthAdmin();
    const [imoveis, setImoveis] = useState([]);
    const [imovelSelecionado, setImovelSelecionado] = useState('');
    const [boletos, setBoletos] = useState([]);
    const [resumo, setResumo] = useState(null);
    const [loading, setLoading] = useState(false);
    const [filtroStatus, setFiltroStatus] = useState('todos');
    const [modalCadastro, setModalCadastro] = useState(false);
    const [modalPreview, setModalPreview] = useState(null);
    const [showSuperlink, setShowSuperlink] = useState(false);

    useEffect(() => {
        fetchWithAuthAdmin(`${API_URL_ADMIN}/imoveis`)
            .then(r => r.json()).then(d => { setImoveis(Array.isArray(d) ? d : []); })
            .catch(logger.error);
    }, [token]);

    const fetchBoletos = async (imovelId = imovelSelecionado) => {
        if (!imovelId) return;
        setLoading(true);
        try {
            const url = filtroStatus === 'todos'
                ? `${API_URL_ADMIN}/imoveis/${imovelId}/boletos`
                : `${API_URL_ADMIN}/imoveis/${imovelId}/boletos?status=${filtroStatus}`;
            const [bRes, rRes] = await Promise.all([
                fetchWithAuthAdmin(url),
                fetchWithAuthAdmin(`${API_URL_ADMIN}/imoveis/${imovelId}/boletos/resumo`),
            ]);
            if (bRes.ok) setBoletos(await bRes.json());
            if (rRes.ok) setResumo(await rRes.json());
        } catch (e) { logger.error(e); } finally { setLoading(false); }
    };

    useEffect(() => { if (imovelSelecionado) fetchBoletos(); }, [imovelSelecionado, filtroStatus]);

    const marcarPago = async (boletoId) => {
        if (!await confirmDialog('Confirma que este boleto foi pago?', { confirmText: 'Confirmar pagamento' })) return;
        const r = await fetchWithAuthAdmin(`${API_URL_ADMIN}/imoveis/${imovelSelecionado}/boletos/${boletoId}/pagar`, {
            method: 'POST',
            body: JSON.stringify({ data_pagamento: new Date().toISOString().split('T')[0] })
        });
        if (r.ok) { fetchBoletos(); notify.success('Boleto marcado como pago!'); }
        else { const data = await r.json().catch(() => ({})); notify.error(data.erro || 'Erro ao marcar boleto como pago.'); }
    };

    const deletarBoleto = async (boletoId) => {
        if (!await confirmDialog('Excluir este boleto?', { danger: true, confirmText: 'Excluir' })) return;
        const r = await fetchWithAuthAdmin(`${API_URL_ADMIN}/imoveis/${imovelSelecionado}/boletos/${boletoId}`, {
            method: 'DELETE'
        });
        if (r.ok) fetchBoletos();
        else { const data = await r.json().catch(() => ({})); notify.error(data.erro || 'Erro ao excluir boleto.'); }
    };

    const verPreview = async (boletoId) => {
        const r = await fetchWithAuthAdmin(`${API_URL_ADMIN}/imoveis/${imovelSelecionado}/boletos/${boletoId}/arquivo`);
        if (r.ok) setModalPreview(await r.json());
        else notify.warning('Boleto não possui arquivo anexado');
    };

    const copiarCodigo = (codigo) => { navigator.clipboard.writeText(codigo); notify.info('Código copiado!'); };

    const boletosVencidos = boletos.filter(b => b.urgencia === 'vencido');
    const boletosUrgentes = boletos.filter(b => b.urgencia === 'urgente' || b.urgencia === 'hoje');
    const boletosProximos = boletos.filter(b => b.urgencia === 'atencao');
    const boletosNormais = boletos.filter(b => b.urgencia === 'normal');
    const boletosPagos = boletos.filter(b => b.urgencia === 'pago');

    const renderCard = (boleto, urgencia = 'normal') => {
        const cores = {
            vencido: { bg: 'var(--status-danger-bg)', border: 'var(--status-danger)', badge: 'var(--status-danger-text)' },
            urgente: { bg: 'var(--status-warning-bg)', border: 'var(--status-warning)', badge: 'var(--status-warning-text)' },
            hoje:    { bg: 'var(--status-warning-bg)', border: 'var(--status-warning)', badge: 'var(--status-warning-text)' },
            atencao: { bg: 'var(--status-warning-surface)', border: 'var(--status-warning)', badge: 'var(--status-warning-strong)' },
            normal:  { bg: 'var(--surface-muted)', border: 'var(--border-subtle)', badge: 'var(--status-neutral)' },
            pago:    { bg: 'var(--status-success-bg)', border: 'var(--status-success)', badge: 'var(--status-success-text)' },
        };
        const cor = cores[urgencia] || cores.normal;
        const formatVal = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        const formatDate = (d) => d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR') : '-';

        return (
            <div key={boleto.id} style={{ background: cor.bg, border: `2px solid ${cor.border}`, borderRadius: '10px', padding: '16px', marginBottom: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                    <div>
                        <h4 style={{ margin: '0 0 4px', color: 'var(--text-primary)' }}><i className="ti ti-building" aria-hidden="true" /> {boleto.descricao}</h4>
                        {boleto.beneficiario && <span style={{ fontSize: '0.85em', color: 'var(--text-muted)' }}>Beneficiário: {boleto.beneficiario}</span>}
                    </div>
                    <span style={{ background: cor.badge, color: 'white', padding: '4px 10px', borderRadius: '12px', fontSize: '0.8em', fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                        {boleto.status === 'Pago' ? 'Pago' :
                         boleto.dias_para_vencer < 0 ? `Vencido há ${Math.abs(boleto.dias_para_vencer)}d` :
                         boleto.dias_para_vencer === 0 ? 'Vence HOJE' :
                         `${boleto.dias_para_vencer}d para vencer`}
                    </span>
                </div>

                <div style={{ display: 'flex', gap: '20px', marginBottom: '10px', flexWrap: 'wrap' }}>
                    <div><span style={{ fontSize: '0.8em', color: 'var(--text-muted)' }}>Vencimento</span><div style={{ fontWeight: 'bold' }}>{formatDate(boleto.data_vencimento)}</div></div>
                    <div><span style={{ fontSize: '0.8em', color: 'var(--text-muted)' }}>Valor</span><div style={{ fontWeight: 'bold', color: 'var(--status-info)', fontSize: '1.1em' }}>{formatVal(boleto.valor)}</div></div>
                    {boleto.data_pagamento && <div><span style={{ fontSize: '0.8em', color: 'var(--text-muted)' }}>Pago em</span><div style={{ fontWeight: 'bold', color: 'var(--status-success-text)' }}>{formatDate(boleto.data_pagamento)}</div></div>}
                </div>

                {boleto.codigo_barras && (
                    <div style={{ background: 'white', padding: '10px', borderRadius: '5px', marginBottom: '10px', fontFamily: 'monospace', fontSize: '0.85em', wordBreak: 'break-all' }}>
                        <span style={{ fontSize: '0.75em', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Código de Barras:</span>
                        {boleto.codigo_barras}
                    </div>
                )}

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {boleto.codigo_barras && <button onClick={() => copiarCodigo(boleto.codigo_barras)} style={{ padding: '7px 14px', background: 'var(--status-success)', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer', fontSize: '0.85em' }}><i className="ti ti-copy" aria-hidden="true" /> Copiar Código</button>}
                    {boleto.tem_pdf && <button onClick={() => verPreview(boleto.id)} style={{ padding: '7px 14px', background: 'var(--status-info)', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer', fontSize: '0.85em' }}><i className="ti ti-eye" aria-hidden="true" /> Ver PDF</button>}
                    {boleto.status !== 'Pago' && <button onClick={() => marcarPago(boleto.id)} style={{ padding: '7px 14px', background: 'var(--status-warning)', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer', fontSize: '0.85em' }}><i className="ti ti-circle-check" aria-hidden="true" /> Marcar Pago</button>}
                    <button onClick={() => deletarBoleto(boleto.id)} style={{ padding: '7px 14px', background: 'var(--status-danger)', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer', fontSize: '0.85em' }} title="Excluir boleto" aria-label="Excluir boleto"><i className="ti ti-trash" aria-hidden="true" /></button>
                </div>
            </div>
        );
    };

    return (
        <div style={styles.content}>
            <div style={styles.pageHeader}>
                <h1 style={styles.pageTitle}><i className="ti ti-file-text" aria-hidden="true" /> Boletos</h1>
                <div style={{ display: 'flex', gap: 8 }}>
                    <button
                        onClick={() => setShowSuperlink(true)}
                        disabled={boletos.filter(b => (b.status === 'Pendente' || b.status === 'Vencido') && b.codigo_barras).length === 0}
                        style={{ fontFamily: 'inherit', fontSize: 13, fontWeight: 600, background: 'var(--surface-card)', color: 'var(--text-secondary)', border: '1px solid var(--border-default)', borderRadius: 8, padding: '8px 14px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                        <i className="ti ti-share-2" /> Superlink
                    </button>
                    <button onClick={() => imovelSelecionado ? setModalCadastro(true) : notify.warning('Selecione um imóvel primeiro')} style={styles.primaryButton}>
                        + Novo Boleto
                    </button>
                </div>
            </div>

            {/* Seletor de imóvel */}
            <div style={{ marginBottom: '20px' }}>
                <select value={imovelSelecionado} onChange={e => setImovelSelecionado(e.target.value)} style={{ ...styles.select, minWidth: '260px' }}>
                    <option value="">Selecione um imóvel...</option>
                    {imoveis.map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
                </select>
            </div>

            {!imovelSelecionado ? (
                <div style={styles.emptyState}><div style={styles.emptyIcon}><i className="ti ti-file-description" aria-hidden="true" /></div><p>Selecione um imóvel para ver os boletos</p></div>
            ) : (
                <>
                    {/* Resumo */}
                    {resumo && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '15px', marginBottom: '20px' }}>
                            {[
                                { label: 'Vencidos', val: resumo.total_vencido, qtd: resumo.quantidade_vencido, bg: 'var(--status-danger-surface)', color: 'var(--status-danger-text)' },
                                { label: 'Pendentes', val: resumo.total_pendente, qtd: resumo.quantidade_pendente, bg: 'var(--status-warning-surface)', color: 'var(--status-warning-strong)' },
                                { label: 'Pagos', val: resumo.total_pago, qtd: resumo.quantidade_pago, bg: 'var(--status-success-bg)', color: 'var(--module-admin-dark)' },
                            ].map(k => (
                                <div key={k.label} style={{ background: k.bg, padding: '15px', borderRadius: '10px', textAlign: 'center' }}>
                                    <div style={{ fontSize: '0.85em', color: k.color }}>{k.label}</div>
                                    <div style={{ fontSize: '1.4em', fontWeight: 'bold', color: k.color }}>{(k.val || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</div>
                                    <div style={{ fontSize: '0.8em', color: 'var(--text-muted)' }}>{k.qtd} boletos</div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Filtro */}
                    <div style={{ marginBottom: '20px' }}>
                        <select value={filtroStatus} onChange={e => setFiltroStatus(e.target.value)} style={{ ...styles.select }}>
                            <option value="todos">Todos os boletos</option>
                            <option value="Pendente">Pendentes</option>
                            <option value="Vencido">Vencidos</option>
                            <option value="Pago">Pagos</option>
                        </select>
                    </div>

                    {loading ? <div style={styles.loading}>Carregando...</div> : boletos.length === 0 ? (
                        <div style={styles.emptyState}><div style={styles.emptyIcon}><i className="ti ti-file-description" aria-hidden="true" /></div><p>Nenhum boleto encontrado</p><button onClick={() => setModalCadastro(true)} style={styles.primaryButton}>+ Cadastrar primeiro boleto</button></div>
                    ) : (
                        <>
                            {boletosVencidos.length > 0 && <div style={{ marginBottom: '20px' }}><h3 style={{ color: 'var(--status-danger-text)' }}><i className="ti ti-alert-octagon" aria-hidden="true" /> VENCIDOS ({boletosVencidos.length})</h3>{boletosVencidos.map(b => renderCard(b, 'vencido'))}</div>}
                            {boletosUrgentes.length > 0 && <div style={{ marginBottom: '20px' }}><h3 style={{ color: 'var(--status-warning-strong)' }}><i className="ti ti-alert-triangle" aria-hidden="true" /> URGENTE — Vence em até 3 dias ({boletosUrgentes.length})</h3>{boletosUrgentes.map(b => renderCard(b, 'urgente'))}</div>}
                            {boletosProximos.length > 0 && <div style={{ marginBottom: '20px' }}><h3 style={{ color: 'var(--status-warning-strong)' }}><i className="ti ti-clock-exclamation" aria-hidden="true" /> Vence em até 7 dias ({boletosProximos.length})</h3>{boletosProximos.map(b => renderCard(b, 'atencao'))}</div>}
                            {boletosNormais.length > 0 && <div style={{ marginBottom: '20px' }}><h3 style={{ color: 'var(--text-muted)' }}><i className="ti ti-file-description" aria-hidden="true" /> Próximos vencimentos ({boletosNormais.length})</h3>{boletosNormais.map(b => renderCard(b, 'normal'))}</div>}
                            {boletosPagos.length > 0 && filtroStatus === 'todos' && <div style={{ marginBottom: '20px' }}><h3 style={{ color: 'var(--module-admin-dark)' }}><i className="ti ti-circle-check" aria-hidden="true" /> Pagos ({boletosPagos.length})</h3>{boletosPagos.map(b => renderCard(b, 'pago'))}</div>}
                        </>
                    )}
                </>
            )}

            {/* Modal Superlink */}
            {showSuperlink && (
                <GerarSuperlinkAdminModal
                    lancamentos={[]}
                    boletos={boletos.filter(b => b.status !== 'Pago')}
                    imovelNome={imoveis.find(i => String(i.id) === String(imovelSelecionado))?.nome || ''}
                    imovelId={imovelSelecionado || null}
                    onClose={() => setShowSuperlink(false)}
                />
            )}

            {/* Modal Cadastro */}
            {modalCadastro && (
                <CadastrarBoletoAdminModal
                    imovelId={imovelSelecionado}
                    token={token}
                    onClose={() => setModalCadastro(false)}
                    onSave={() => { setModalCadastro(false); fetchBoletos(); }}
                />
            )}

            {/* Modal Preview PDF */}
            {modalPreview && (
                <div style={styles.modalOverlay} onClick={() => setModalPreview(null)}>
                    <div style={{ ...styles.modal, maxWidth: '700px' }} onClick={e => e.stopPropagation()}>
                        <div style={styles.modalHeader}>
                            <h2 style={styles.modalTitle}><i className="ti ti-file-text" aria-hidden="true" /> {modalPreview.arquivo_nome || 'Boleto'}</h2>
                            <button onClick={() => setModalPreview(null)} style={styles.closeButton}>×</button>
                        </div>
                        <div style={{ padding: '24px', textAlign: 'center' }}>
                            {/* A API devolve `arquivo_url` (PDF no Storage) ou
                                `arquivo_base64` (registros antigos, ainda na coluna do
                                banco). Os dois precisam funcionar: e o que permite
                                migrar o banco depois, sem janela de indisponibilidade. */}
                            {(modalPreview.arquivo_url || modalPreview.arquivo_base64) && (
                                <iframe
                                    src={modalPreview.arquivo_url
                                        || `data:application/pdf;base64,${modalPreview.arquivo_base64}`}
                                    style={{ width: '100%', height: '500px', border: 'none', borderRadius: '8px' }}
                                    title="Boleto PDF"
                                />
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};


// ===================================================================================
// COMPONENTE: MODAL CADASTRAR BOLETO (ADMIN)
// ===================================================================================

const CadastrarBoletoAdminModal = ({ imovelId, token, onClose, onSave }) => {
    const [form, setForm] = useState({ descricao: '', beneficiario: '', valor: '', data_vencimento: getTodayString(), codigo_barras: '', orcamento_item_id: '' });
    const [arquivo, setArquivo] = useState(null);
    const [arquivoBase64, setArquivoBase64] = useState(null);
    const [extraindo, setExtraindo] = useState(false);
    const [salvando, setSalvando] = useState(false);
    const [multiplos, setMultiplos] = useState(null);
    const [salvandoTodos, setSalvandoTodos] = useState(false);
    const [descBaseMultiplos, setDescBaseMultiplos] = useState('Boleto');

    const handleFile = async (e) => {
        const file = e.target.files[0];
        if (!file || file.type !== 'application/pdf') { notify.warning('Selecione um arquivo PDF'); return; }
        setArquivo(file);
        setMultiplos(null);
        const reader = new FileReader();
        reader.onload = async (ev) => {
            const base64 = ev.target.result.split(',')[1];
            setArquivoBase64(base64);
            setExtraindo(true);
            try {
                const r = await fetchWithAuthAdmin(`${API_URL_ADMIN}/imoveis/${imovelId}/boletos/extrair-pdf`, {
                    method: 'POST',
                    body: JSON.stringify({ arquivo_base64: base64 })
                });
                if (r.ok) {
                    const dados = await r.json();
                    if (dados.sucesso) {
                        if (dados.multiplos && dados.quantidade > 1) {
                            setMultiplos(dados.boletos);
                            notify.info(`${dados.quantidade} boletos encontrados! Você pode cadastrar todos de uma vez.`);
                        } else {
                            const campos = [];
                            if (dados.codigo_barras) { setForm(f => ({ ...f, codigo_barras: dados.codigo_barras })); campos.push('Código de barras'); }
                            if (dados.valor) { setForm(f => ({ ...f, valor: dados.valor.toString() })); campos.push('Valor'); }
                            if (dados.data_vencimento) { setForm(f => ({ ...f, data_vencimento: dados.data_vencimento })); campos.push('Vencimento'); }
                            if (dados.beneficiario) { setForm(f => ({ ...f, beneficiario: dados.beneficiario })); campos.push('Beneficiário'); }
                            if (campos.length) notify.success(`Extraídos: ${campos.join(', ')}. Confira e complete.`);
                            else notify.warning('Não foi possível extrair dados. Preencha manualmente.');
                        }
                    } else { notify.warning('Não foi possível extrair dados. Preencha manualmente.'); }
                }
            } catch (e) { logger.error(e); } finally { setExtraindo(false); }
        };
        reader.readAsDataURL(file);
    };

    const cadastrarTodos = async () => {
        if (salvandoTodos || !multiplos) return;
        const descBase = (descBaseMultiplos || '').trim();
        if (!descBase) { notify.warning('Informe a descrição base para os boletos.'); return; }
        setSalvandoTodos(true);
        let sucessos = 0, erros = 0;
        for (let i = 0; i < multiplos.length; i++) {
            const b = multiplos[i];
            const r = await fetchWithAuthAdmin(`${API_URL_ADMIN}/imoveis/${imovelId}/boletos`, {
                method: 'POST',
                body: JSON.stringify({ descricao: `${descBase} - Parcela ${i + 1}/${multiplos.length}`, beneficiario: b.beneficiario || '', codigo_barras: b.codigo_barras || '', valor: b.valor || 0, data_vencimento: b.data_vencimento, arquivo_nome: arquivo?.name, arquivo_base64: arquivoBase64 })
            });
            if (r.ok) sucessos++; else if ((await r.json()).duplicado) {} else erros++;
        }
        notify.success(`${sucessos} boletos cadastrados!${erros > 0 ? ` ${erros} falharam.` : ''}`);
        setSalvandoTodos(false);
        setMultiplos(null);
        onSave();
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.descricao || !form.valor || !form.data_vencimento) { notify.warning('Preencha os campos obrigatórios'); return; }
        setSalvando(true);
        try {
            const r = await fetchWithAuthAdmin(`${API_URL_ADMIN}/imoveis/${imovelId}/boletos`, {
                method: 'POST',
                body: JSON.stringify({ ...form, valor: parseFloat(form.valor), orcamento_item_id: form.orcamento_item_id ? parseInt(form.orcamento_item_id) : null, arquivo_nome: arquivo?.name || null, arquivo_base64: arquivoBase64 })
            });
            if (r.ok) { notify.success('Boleto cadastrado!'); onSave(); }
            else { const err = await r.json(); notify.error(`Erro: ${err.erro}`); }
        } catch (e) { notify.error('Erro ao salvar'); } finally { setSalvando(false); }
    };

    return (
        <div style={styles.modalOverlay} onClick={onClose}>
            <div style={styles.modal} onClick={e => e.stopPropagation()}>
                <div style={styles.modalHeader}>
                    <h2 style={styles.modalTitle}><i className="ti ti-file-text" aria-hidden="true" /> Novo Boleto</h2>
                    <button onClick={onClose} style={styles.closeButton}>×</button>
                </div>
                <form onSubmit={handleSubmit} style={styles.modalBody}>
                    {/* Upload PDF */}
                    <div style={styles.formGroup}>
                        <label style={styles.label}><i className="ti ti-paperclip" aria-hidden="true" /> Anexar PDF do Boleto (extração automática)</label>
                        <input type="file" accept="application/pdf" onChange={handleFile} style={{ width: '100%', padding: '8px 0' }} />
                        {extraindo && <p style={{ color: 'var(--status-info)', fontSize: '0.9em' }}><i className="ti ti-loader" aria-hidden="true" /> Extraindo dados do PDF...</p>}
                    </div>

                    {/* Múltiplos boletos */}
                    {multiplos && (
                        <div style={{ padding: '14px', background: 'var(--status-info-surface)', borderRadius: '10px', marginBottom: '16px' }}>
                            <p style={{ fontWeight: 700, color: 'var(--status-info-text)', marginBottom: '10px' }}><i className="ti ti-file" aria-hidden="true" /> {multiplos.length} boletos encontrados no PDF</p>
                            <div style={{ marginBottom: '10px' }}>
                                <label style={{ ...styles.label, fontSize: '0.85em' }}>Descrição base para os boletos</label>
                                <input type="text" value={descBaseMultiplos} onChange={e => setDescBaseMultiplos(e.target.value)}
                                    placeholder="Ex: Boleto" style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--status-info-border)' }} />
                            </div>
                            <button type="button" onClick={cadastrarTodos} disabled={salvandoTodos}
                                style={{ padding: '10px 20px', background: 'var(--status-info)', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>
                                <><i className={`ti ${salvandoTodos ? 'ti-loader-2' : 'ti-circle-check'}`} aria-hidden="true" /> {salvandoTodos ? 'Cadastrando...' : `Cadastrar todos (${multiplos.length})`}</>
                            </button>
                            <button type="button" onClick={() => setMultiplos(null)} style={{ marginLeft: '10px', padding: '10px 16px', background: 'var(--status-neutral)', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer' }}>
                                Cadastrar um por um
                            </button>
                        </div>
                    )}

                    <div style={styles.formGroup}>
                        <label style={styles.label}>Descrição *</label>
                        <input type="text" value={form.descricao} onChange={e => setForm({ ...form, descricao: e.target.value })} style={styles.input} placeholder="Ex: Condomínio Fevereiro" required />
                    </div>
                    <div style={styles.formGroup}>
                        <label style={styles.label}>Beneficiário</label>
                        <input type="text" value={form.beneficiario} onChange={e => setForm({ ...form, beneficiario: e.target.value })} style={styles.input} placeholder="Nome do beneficiário" />
                    </div>
                    <div style={styles.formGroup}>
                        <label style={styles.label}>Vínculo Orçamento (item_id) <span style={{ fontWeight: 400, color: 'var(--border-strong)' }}>(opcional)</span></label>
                        <input type="number" min="1" value={form.orcamento_item_id} onChange={e => setForm({ ...form, orcamento_item_id: e.target.value })} style={styles.input} placeholder="ID do item de orçamento" />
                    </div>
                    <div style={styles.formRow}>
                        <div style={styles.formGroup}>
                            <label style={styles.label}>Valor (R$) *</label>
                            <input type="number" step="0.01" min="0" value={form.valor} onChange={e => setForm({ ...form, valor: e.target.value })} style={styles.input} placeholder="0,00" required />
                        </div>
                        <div style={styles.formGroup}>
                            <label style={styles.label}>Vencimento *</label>
                            <input type="date" value={form.data_vencimento} onChange={e => setForm({ ...form, data_vencimento: e.target.value })} style={styles.input} required />
                        </div>
                    </div>
                    <div style={styles.formGroup}>
                        <label style={styles.label}>Código de Barras</label>
                        <input type="text" value={form.codigo_barras} onChange={e => setForm({ ...form, codigo_barras: e.target.value })} style={styles.input} placeholder="Ex: 34191.09008 12345.678901..." />
                    </div>
                    <div style={styles.modalFooter}>
                        <button type="button" onClick={onClose} style={styles.cancelButton}>Cancelar</button>
                        <button type="submit" disabled={salvando} style={styles.primaryButton}><><i className={`ti ${salvando ? 'ti-loader-2' : 'ti-check'}`} aria-hidden="true" /> {salvando ? 'Salvando...' : 'Cadastrar Boleto'}</></button>
                    </div>
                </form>
            </div>
        </div>
    );
};


const Relatorios = () => {
    const { token } = useAuthAdmin();
    const [imoveis, setImoveis] = useState([]);
    const [lancamentos, setLancamentos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [abaAtiva, setAbaAtiva] = useState('fluxo'); // 'fluxo' | 'rentabilidade' | 'dre'
    const [filtroImovel, setFiltroImovel] = useState('');
    const [filtroAno, setFiltroAno] = useState(new Date().getFullYear());
    const [filtroMes, setFiltroMes] = useState(0); // 0 = Todos, 1-12 = mês específico
    const [exportando, setExportando] = useState(false);

    const mesesNomes = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
    const anos = [2024, 2025, 2026, 2027];

    useEffect(() => {
        Promise.all([
            fetchWithAuthAdmin(`${API_URL_ADMIN}/imoveis`).then(r => r.json()),
            fetchWithAuthAdmin(`${API_URL_ADMIN}/lancamentos`).then(r => r.json()),
        ]).then(([imov, lanc]) => {
            setImoveis(Array.isArray(imov) ? imov : []);
            setLancamentos(Array.isArray(lanc) ? lanc : []);
        }).catch(logger.error).finally(() => setLoading(false));
    }, [token]);

    const lancamentosFiltrados = lancamentos.filter(l => {
        if (!l.data_lancamento) return false;
        const [ano, mes] = l.data_lancamento.split('-').map(Number);
        const matchAno = ano === filtroAno;
        const matchMes = filtroMes === 0 || mes === filtroMes;
        const matchImovel = !filtroImovel || String(l.imovel_id) === String(filtroImovel);
        return matchAno && matchMes && matchImovel && l.status !== 'cancelado';
    });

    // ─── FLUXO DE CAIXA ────────────────────────────────────────────────────────
    const fluxoPorMes = Array.from({ length: 12 }, (_, i) => {
        const mes = i + 1;
        const lancs = lancamentosFiltrados.filter(l => parseInt(l.data_lancamento?.split('-')[1]) === mes);
        const despesas = lancs.filter(l => l.tipo === 'despesa').reduce((a, l) => a + l.valor, 0);
        const receitas = lancs.filter(l => l.tipo === 'receita').reduce((a, l) => a + l.valor, 0);
        return { mes: mesesNomes[i], despesas, receitas, saldo: receitas - despesas };
    });
    const totalFluxo = fluxoPorMes.reduce((a, m) => ({
        despesas: a.despesas + m.despesas,
        receitas: a.receitas + m.receitas,
        saldo: a.saldo + m.saldo,
    }), { despesas: 0, receitas: 0, saldo: 0 });

    // ─── RENTABILIDADE POR IMÓVEL ───────────────────────────────────────────────
    const rentabilidade = imoveis
        .filter(i => !filtroImovel || String(i.id) === String(filtroImovel))
        .map(imovel => {
            const lancsImovel = lancamentosFiltrados.filter(l => String(l.imovel_id) === String(imovel.id));
            const despesas = lancsImovel.filter(l => l.tipo === 'despesa').reduce((a, l) => a + l.valor, 0);
            const receitas = lancsImovel.filter(l => l.tipo === 'receita').reduce((a, l) => a + l.valor, 0);
            const saldo = receitas - despesas;
            const rentab = receitas > 0 ? ((saldo / receitas) * 100).toFixed(1) : null;
            return { ...imovel, despesas, receitas, saldo, rentabilidade: rentab };
        })
        .filter(i => i.despesas > 0 || i.receitas > 0)
        .sort((a, b) => b.saldo - a.saldo);

    // ─── DRE POR IMÓVEL ────────────────────────────────────────────────────────
    const categoriasDRE = {};
    lancamentosFiltrados
        .filter(l => !filtroImovel || String(l.imovel_id) === String(filtroImovel))
        .forEach(l => {
            const cat = l.categoria_nome || 'Outros';
            const icone = l.categoria_icone || '';
            if (!categoriasDRE[cat]) categoriasDRE[cat] = { nome: cat, icone, tipo: l.tipo, total: 0 };
            categoriasDRE[cat].total += l.valor;
        });
    const dreReceitas = Object.values(categoriasDRE).filter(c => c.tipo === 'receita').sort((a, b) => b.total - a.total);
    const dreDespesas = Object.values(categoriasDRE).filter(c => c.tipo === 'despesa').sort((a, b) => b.total - a.total);
    const totalDREReceitas = dreReceitas.reduce((a, c) => a + c.total, 0);
    const totalDREDespesas = dreDespesas.reduce((a, c) => a + c.total, 0);
    const resultadoDRE = totalDREReceitas - totalDREDespesas;

    // ─── EXPORTAR CSV ──────────────────────────────────────────────────────────
    const periodoLabel = filtroMes === 0 ? `${filtroAno}` : `${mesesNomes[filtroMes - 1]}/${filtroAno}`;
    const periodoFile = filtroMes === 0 ? `${filtroAno}` : `${String(filtroMes).padStart(2, '0')}-${filtroAno}`;

    const exportarCSV = () => {
        setExportando(true);
        let csv = '\uFEFF';
        const imovelNome = filtroImovel ? imoveis.find(i => String(i.id) === String(filtroImovel))?.nome : 'Todos';

        if (abaAtiva === 'fluxo') {
            csv += `Fluxo de Caixa - ${imovelNome} - ${periodoLabel}\n`;
            csv += 'Mês;Despesas;Receitas;Saldo\n';
            fluxoPorMes.forEach(m => csv += `${m.mes};${m.despesas.toFixed(2)};${m.receitas.toFixed(2)};${m.saldo.toFixed(2)}\n`);
            csv += `TOTAL;${totalFluxo.despesas.toFixed(2)};${totalFluxo.receitas.toFixed(2)};${totalFluxo.saldo.toFixed(2)}\n`;
        } else if (abaAtiva === 'rentabilidade') {
            csv += `Rentabilidade por Imóvel - ${periodoLabel}\n`;
            csv += 'Imóvel;Despesas;Receitas;Saldo;Rentabilidade\n';
            rentabilidade.forEach(i => csv += `"${i.nome}";${i.despesas.toFixed(2)};${i.receitas.toFixed(2)};${i.saldo.toFixed(2)};${i.rentabilidade ?? '-'}%\n`);
        } else {
            csv += `DRE - ${imovelNome} - ${periodoLabel}\n\n`;
            csv += 'RECEITAS\nCategoria;Valor\n';
            dreReceitas.forEach(c => csv += `"${c.nome}";${c.total.toFixed(2)}\n`);
            csv += `TOTAL RECEITAS;${totalDREReceitas.toFixed(2)}\n\n`;
            csv += 'DESPESAS\nCategoria;Valor\n';
            dreDespesas.forEach(c => csv += `"${c.nome}";${c.total.toFixed(2)}\n`);
            csv += `TOTAL DESPESAS;${totalDREDespesas.toFixed(2)}\n\n`;
            csv += `RESULTADO;${resultadoDRE.toFixed(2)}\n`;
        }

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `relatorio_${abaAtiva}_${periodoFile}.csv`;
        document.body.appendChild(a); a.click();
        document.body.removeChild(a); URL.revokeObjectURL(url);
        setExportando(false);
    };

    // ─── EXPORTAR PDF (via window.print — usuário escolhe "Salvar como PDF") ───
    const exportarPDF = () => {
        setExportando(true);
        const imovelNome = filtroImovel ? imoveis.find(i => String(i.id) === String(filtroImovel))?.nome : 'Todos os Imóveis';
        const dataGeracao = new Date().toLocaleString('pt-BR');

        const fmtBR = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

        let titulo = '';
        let conteudo = '';

        if (abaAtiva === 'fluxo') {
            titulo = 'Fluxo de Caixa';
            conteudo = `
                <div class="resumo">
                    <div class="kpi red"><span>Total Despesas</span><strong>${fmtBR(totalFluxo.despesas)}</strong></div>
                    <div class="kpi green"><span>Total Receitas</span><strong>${fmtBR(totalFluxo.receitas)}</strong></div>
                    <div class="kpi ${totalFluxo.saldo >= 0 ? 'green' : 'red'}"><span>Saldo</span><strong>${fmtBR(totalFluxo.saldo)}</strong></div>
                </div>
                <table>
                    <thead><tr><th>Mês</th><th class="r">Despesas</th><th class="r">Receitas</th><th class="r">Saldo</th></tr></thead>
                    <tbody>
                        ${fluxoPorMes.map(m => `
                            <tr ${m.despesas === 0 && m.receitas === 0 ? 'class="empty-row"' : ''}>
                                <td><strong>${m.mes}</strong></td>
                                <td class="r red">${m.despesas > 0 ? fmtBR(m.despesas) : '—'}</td>
                                <td class="r green">${m.receitas > 0 ? fmtBR(m.receitas) : '—'}</td>
                                <td class="r ${m.saldo >= 0 ? 'green' : 'red'}">${m.despesas || m.receitas ? fmtBR(m.saldo) : '—'}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                    <tfoot>
                        <tr>
                            <td><strong>TOTAL</strong></td>
                            <td class="r red"><strong>${fmtBR(totalFluxo.despesas)}</strong></td>
                            <td class="r green"><strong>${fmtBR(totalFluxo.receitas)}</strong></td>
                            <td class="r ${totalFluxo.saldo >= 0 ? 'green' : 'red'}"><strong>${fmtBR(totalFluxo.saldo)}</strong></td>
                        </tr>
                    </tfoot>
                </table>
            `;
        } else if (abaAtiva === 'rentabilidade') {
            titulo = 'Rentabilidade por Imóvel';
            const totDesp = rentabilidade.reduce((a, i) => a + i.despesas, 0);
            const totRec = rentabilidade.reduce((a, i) => a + i.receitas, 0);
            const totSaldo = rentabilidade.reduce((a, i) => a + i.saldo, 0);
            if (rentabilidade.length === 0) {
                conteudo = `<p class="empty">Nenhum dado encontrado para o período selecionado.</p>`;
            } else {
                conteudo = `
                    <table>
                        <thead><tr><th>Imóvel</th><th>Status</th><th class="r">Despesas</th><th class="r">Receitas</th><th class="r">Saldo</th><th class="r">Rentab.</th></tr></thead>
                        <tbody>
                            ${rentabilidade.map(i => `
                                <tr>
                                    <td><strong>${escapeHtml(i.nome)}</strong></td>
                                    <td><span class="badge">${i.status === 'proprio' ? 'Próprio' : i.status === 'alugado' ? 'Alugado' : escapeHtml(i.status)}</span></td>
                                    <td class="r red">${fmtBR(i.despesas)}</td>
                                    <td class="r green">${i.receitas > 0 ? fmtBR(i.receitas) : '—'}</td>
                                    <td class="r ${i.saldo >= 0 ? 'green' : 'red'}">${fmtBR(i.saldo)}</td>
                                    <td class="r ${i.rentabilidade >= 0 ? 'green' : 'red'}">${i.rentabilidade != null ? i.rentabilidade + '%' : '—'}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                        <tfoot>
                            <tr>
                                <td colspan="2"><strong>TOTAL</strong></td>
                                <td class="r red"><strong>${fmtBR(totDesp)}</strong></td>
                                <td class="r green"><strong>${fmtBR(totRec)}</strong></td>
                                <td class="r ${totSaldo >= 0 ? 'green' : 'red'}"><strong>${fmtBR(totSaldo)}</strong></td>
                                <td></td>
                            </tr>
                        </tfoot>
                    </table>
                `;
            }
        } else {
            titulo = 'DRE — Demonstração do Resultado';
            const receitasHTML = dreReceitas.length ? `
                <table>
                    <tbody>
                        ${dreReceitas.map(c => `
                            <tr>
                                <td>${escapeHtml(c.nome)}</td>
                                <td class="r green"><strong>${fmtBR(c.total)}</strong></td>
                                <td class="r muted">${totalDREReceitas > 0 ? ((c.total / totalDREReceitas) * 100).toFixed(0) + '%' : '—'}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            ` : '<p class="empty">Nenhuma receita no período.</p>';
            const despesasHTML = dreDespesas.length ? `
                <table>
                    <tbody>
                        ${dreDespesas.map(c => `
                            <tr>
                                <td>${escapeHtml(c.nome)}</td>
                                <td class="r red"><strong>${fmtBR(c.total)}</strong></td>
                                <td class="r muted">${totalDREDespesas > 0 ? ((c.total / totalDREDespesas) * 100).toFixed(0) + '%' : '—'}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            ` : '<p class="empty">Nenhuma despesa no período.</p>';
            conteudo = `
                <div class="dre-grid">
                    <div class="dre-box">
                        <div class="dre-head green-bg"><span>Receitas</span><strong>${fmtBR(totalDREReceitas)}</strong></div>
                        ${receitasHTML}
                    </div>
                    <div class="dre-box">
                        <div class="dre-head red-bg"><span>Despesas</span><strong>${fmtBR(totalDREDespesas)}</strong></div>
                        ${despesasHTML}
                    </div>
                </div>
                <div class="resultado ${resultadoDRE >= 0 ? 'green-box' : 'red-box'}">
                    <div><span>RESULTADO DO PERÍODO</span><small>Receitas − Despesas</small></div>
                    <strong>${resultadoDRE >= 0 ? '+' : ''}${fmtBR(resultadoDRE)}</strong>
                </div>
            `;
        }

        const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(titulo)} — ${escapeHtml(periodoLabel)}</title>
<style>
    /* O documento de impressão abre em window.open(), fora do React e
       fora do styles/tokens.css — então os tokens que ele usa precisam
       ser DEFINIDOS aqui, com valor literal. Isto não é hex solto: é a
       única cópia possível. Mantenha igual ao tokens.css. */
    :root {
        --surface-dark-soft:#1e293b; --text-secondary:#334155; --text-muted:#475569;
        --status-neutral:#64748b; --border-strong:#94a3b8; --border-default:#cbd5e1;
        --border-subtle:#e2e8f0; --surface-muted:#f1f5f9; --surface-subtle:#f8fafc;
        --surface-card:#fff; --status-danger:#dc2626; --status-danger-bg:#fee2e2;
        --status-danger-text:#b91c1c; --status-warning:#f59e0b; --status-warning-bg:#fef3c7;
        --status-success:#10b981; --status-success-bg:#d1fae5; --status-success-text:#047857;
        --status-info:#3b82f6; --status-info-bg:#dbeafe;
        --status-danger-surface:#fef2f2; --status-danger-border:#fecaca;
        --status-danger-deep:#991b1b; --text-on-dark:#ffffff;
        --module-admin-dark:#108c54;
    }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; color: var(--surface-dark-soft); margin: 24px; font-size: 13px; }
    .header { border-bottom: 3px solid var(--surface-dark-soft); padding-bottom: 14px; margin-bottom: 20px; }
    .header h1 { margin: 0; font-size: 22px; color: var(--surface-dark-soft); }
    .header .sub { color: var(--text-muted); margin-top: 6px; font-size: 13px; }
    .header .meta { color: var(--border-strong); font-size: 11px; margin-top: 4px; }
    .resumo { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 20px; }
    .kpi { padding: 14px 16px; border-radius: 8px; border: 1px solid var(--border-subtle); background: var(--surface-card); }
    .kpi span { display: block; font-size: 10px; color: var(--status-neutral); font-weight: 700; text-transform: uppercase; margin-bottom: 4px; letter-spacing: 0.5px; }
    .kpi strong { font-size: 18px; font-weight: 800; }
    .kpi.red strong { color: var(--status-danger); }
    .kpi.green strong { color: var(--module-admin-dark); }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; background: var(--surface-card); border-radius: 8px; overflow: hidden; border: 1px solid var(--border-subtle); }
    th { background: var(--surface-subtle); padding: 10px 12px; text-align: left; font-weight: 700; border-bottom: 2px solid var(--border-subtle); color: var(--text-muted); font-size: 12px; }
    th.r, td.r { text-align: right; }
    td { padding: 8px 12px; border-bottom: 1px solid var(--surface-muted); }
    td.red { color: var(--status-danger); font-weight: 600; }
    td.green { color: var(--module-admin-dark); font-weight: 600; }
    td.muted { color: var(--border-strong); font-size: 11px; }
    tfoot td { background: var(--surface-subtle); border-top: 2px solid var(--border-subtle); padding: 10px 12px; border-bottom: none; }
    .empty-row td { opacity: 0.4; }
    .badge { display: inline-block; font-size: 11px; padding: 2px 8px; border-radius: 999px; background: var(--surface-muted); color: var(--status-neutral); }
    .dre-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px; }
    .dre-box { border: 1px solid var(--border-subtle); border-radius: 8px; overflow: hidden; background: var(--surface-card); }
    .dre-box table { border: none; border-radius: 0; margin: 0; }
    .dre-head { padding: 12px 14px; display: flex; justify-content: space-between; align-items: center; }
    .dre-head span { font-weight: 700; font-size: 14px; }
    .dre-head strong { font-size: 17px; font-weight: 800; }
    .green-bg { background: var(--status-success-bg); color: var(--status-success-text); }
    .red-bg { background: var(--status-danger-bg); color: var(--status-danger-deep); }
    .resultado { padding: 16px 20px; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; }
    .resultado div { display: flex; flex-direction: column; }
    .resultado span { font-weight: 700; color: var(--status-neutral); font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; }
    .resultado small { color: var(--border-strong); font-size: 11px; margin-top: 2px; }
    .resultado strong { font-size: 26px; font-weight: 900; }
    .green-box { background: var(--status-success-bg); border: 2px solid var(--status-success-bg); }
    .green-box strong { color: var(--module-admin-dark); }
    .red-box { background: var(--status-danger-surface); border: 2px solid var(--status-danger-border); }
    .red-box strong { color: var(--status-danger); }
    .empty { text-align: center; color: var(--border-strong); padding: 24px; margin: 0; font-style: italic; }
    .print-btn { position: fixed; top: 16px; right: 16px; padding: 10px 18px; background: var(--module-admin-dark); color: var(--text-on-dark); border: none; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 13px; box-shadow: 0 2px 8px rgba(0,0,0,0.15); }
    @media print {
        body { margin: 14mm; }
        .print-btn { display: none; }
        .resumo { grid-template-columns: repeat(3, 1fr) !important; }
        .dre-grid { grid-template-columns: 1fr 1fr !important; }
    }
</style>
</head>
<body>
    <button class="print-btn" onclick="window.print()">Imprimir / Salvar PDF</button>
    <div class="header">
        <h1>${escapeHtml(titulo)}</h1>
        <div class="sub"><strong>${escapeHtml(imovelNome)}</strong> · Período: <strong>${escapeHtml(periodoLabel)}</strong></div>
        <div class="meta">Gerado em ${dataGeracao} · Obraly Patrimonial</div>
    </div>
    ${conteudo}
    <script>
        window.onload = function() { setTimeout(function() { window.print(); }, 400); };
    </script>
</body>
</html>`;

        const win = window.open('', '_blank', 'width=900,height=700');
        if (!win) {
            notify.warning('O bloqueador de pop-ups impediu a abertura da janela do PDF. Permita pop-ups para este site e tente novamente.');
            setExportando(false);
            return;
        }
        win.document.open();
        win.document.write(html);
        win.document.close();
        setExportando(false);
    };

    const fmtCur = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const maxFluxo = Math.max(...fluxoPorMes.map(m => Math.max(m.despesas, m.receitas)), 1);

    if (loading) return <div style={styles.loading}>Carregando...</div>;

    return (
        <div style={styles.content}>
            {/* Header */}
            <div style={styles.pageHeader}>
                <h1 style={styles.pageTitle}><i className="ti ti-chart-line" aria-hidden="true" /> Relatórios</h1>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button onClick={exportarPDF} disabled={exportando}
                        style={{ ...styles.primaryButton, background: 'var(--status-danger)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <i className="ti ti-printer" aria-hidden="true" /> {exportando ? '...' : 'Exportar PDF'}
                    </button>
                    <button onClick={exportarCSV} disabled={exportando}
                        style={{ ...styles.primaryButton, background: 'var(--module-admin-dark)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <i className="ti ti-download" aria-hidden="true" /> {exportando ? '...' : 'Exportar CSV'}
                    </button>
                </div>
            </div>

            {/* Filtros */}
            <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', flexWrap: 'wrap' }}>
                <select value={filtroAno} onChange={e => setFiltroAno(Number(e.target.value))} style={styles.select}>
                    {anos.map(a => <option key={a} value={a}>{a}</option>)}
                </select>
                <select value={filtroMes} onChange={e => setFiltroMes(Number(e.target.value))} style={styles.select}>
                    <option value={0}>Todos os meses</option>
                    {mesesNomes.map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
                </select>
                <select value={filtroImovel} onChange={e => setFiltroImovel(e.target.value)} style={{ ...styles.select, minWidth: '200px' }}>
                    <option value="">Todos os imóveis</option>
                    {imoveis.map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
                </select>
            </div>

            {/* Abas */}
            <div style={{ display: 'flex', borderBottom: '2px solid var(--border-subtle)', marginBottom: '24px', gap: '4px' }}>
                {[
                    ['fluxo', 'ti-arrows-exchange', 'Fluxo de Caixa'],
                    ['rentabilidade', 'ti-chart-bar', 'Rentabilidade'],
                    ['dre', 'ti-clipboard-list', 'DRE'],
                ].map(([id, icone, label]) => (
                    <button key={id} onClick={() => setAbaAtiva(id)} style={{
                        padding: '10px 20px', border: 'none', cursor: 'pointer', fontWeight: 700,
                        fontSize: '14px', borderRadius: '8px 8px 0 0',
                        background: abaAtiva === id ? 'var(--surface-dark-soft)' : 'transparent',
                        color: abaAtiva === id ? 'var(--surface-card)' : 'var(--status-neutral)',
                        borderBottom: abaAtiva === id ? '2px solid var(--surface-dark-soft)' : 'none',
                        marginBottom: '-2px',
                    }}><i className={`ti ${icone}`} aria-hidden="true" /> {label}</button>
                ))}
            </div>

            {/* ── FLUXO DE CAIXA ── */}
            {abaAtiva === 'fluxo' && (
                <div>
                    {/* Resumo anual */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '24px' }}>
                        {[
                            { label: 'Total Despesas', val: totalFluxo.despesas, color: 'var(--status-danger)', bg: 'var(--status-danger-bg)' },
                            { label: 'Total Receitas', val: totalFluxo.receitas, color: 'var(--module-admin-dark)', bg: 'var(--status-success-bg)' },
                            { label: 'Saldo Anual', val: totalFluxo.saldo, color: totalFluxo.saldo >= 0 ? 'var(--module-admin-dark)' : 'var(--status-danger)', bg: totalFluxo.saldo >= 0 ? 'var(--status-success-bg)' : 'var(--status-danger-bg)' },
                        ].map(k => (
                            <div key={k.label} style={{ background: k.bg, borderRadius: '12px', padding: '18px 20px' }}>
                                <div style={{ fontSize: '12px', color: 'var(--status-neutral)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '6px' }}>{k.label}</div>
                                <div style={{ fontSize: '22px', fontWeight: 800, color: k.color }}>{fmtCur(k.val)}</div>
                            </div>
                        ))}
                    </div>

                    {/* Gráfico de barras */}
                    <div style={{ background: 'var(--surface-card)', borderRadius: '12px', padding: '20px', border: '1px solid var(--border-subtle)', marginBottom: '24px' }}>
                        <h3 style={{ margin: '0 0 16px', fontSize: '15px', color: 'var(--surface-dark-soft)' }}>Despesas × Receitas por Mês</h3>
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'flex-end', height: '160px' }}>
                            {fluxoPorMes.map((m, i) => (
                                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', height: '100%', justifyContent: 'flex-end' }}>
                                    <div style={{ display: 'flex', gap: '2px', alignItems: 'flex-end', width: '100%' }}>
                                        <div title={`Despesas: ${fmtCur(m.despesas)}`} style={{ flex: 1, background: 'var(--status-danger-strong)', borderRadius: '3px 3px 0 0', height: `${(m.despesas / maxFluxo) * 130}px`, minHeight: m.despesas > 0 ? '2px' : 0 }} />
                                        <div title={`Receitas: ${fmtCur(m.receitas)}`} style={{ flex: 1, background: 'var(--module-admin)', borderRadius: '3px 3px 0 0', height: `${(m.receitas / maxFluxo) * 130}px`, minHeight: m.receitas > 0 ? '2px' : 0 }} />
                                    </div>
                                    <div style={{ fontSize: '10px', color: 'var(--border-strong)', marginTop: '4px' }}>{m.mes}</div>
                                </div>
                            ))}
                        </div>
                        <div style={{ display: 'flex', gap: '16px', marginTop: '8px', justifyContent: 'center' }}>
                            <span style={{ fontSize: '12px', color: 'var(--status-neutral)', display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ width: '12px', height: '12px', background: 'var(--status-danger-strong)', borderRadius: '2px', display: 'inline-block' }} /> Despesas</span>
                            <span style={{ fontSize: '12px', color: 'var(--status-neutral)', display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ width: '12px', height: '12px', background: 'var(--module-admin)', borderRadius: '2px', display: 'inline-block' }} /> Receitas</span>
                        </div>
                    </div>

                    {/* Tabela mensal */}
                    <div style={{ background: 'var(--surface-card)', borderRadius: '12px', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                            <thead>
                                <tr style={{ background: 'var(--surface-subtle)' }}>
                                    {['Mês', 'Despesas', 'Receitas', 'Saldo'].map(h => (
                                        <th key={h} style={{ padding: '12px 16px', textAlign: h === 'Mês' ? 'left' : 'right', color: 'var(--text-muted)', fontWeight: 700, borderBottom: '2px solid var(--border-subtle)' }}>{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {fluxoPorMes.map((m, i) => (
                                    <tr key={i} style={{ borderBottom: '1px solid var(--surface-muted)', opacity: m.despesas === 0 && m.receitas === 0 ? 0.4 : 1 }}>
                                        <td style={{ padding: '10px 16px', fontWeight: 600, color: 'var(--surface-dark-soft)' }}>{m.mes}</td>
                                        <td style={{ padding: '10px 16px', textAlign: 'right', color: 'var(--status-danger-strong)', fontWeight: 600 }}>{m.despesas > 0 ? fmtCur(m.despesas) : '—'}</td>
                                        <td style={{ padding: '10px 16px', textAlign: 'right', color: 'var(--module-admin)', fontWeight: 600 }}>{m.receitas > 0 ? fmtCur(m.receitas) : '—'}</td>
                                        <td style={{ padding: '10px 16px', textAlign: 'right', fontWeight: 700, color: m.saldo >= 0 ? 'var(--module-admin)' : 'var(--status-danger-strong)' }}>{m.despesas > 0 || m.receitas > 0 ? fmtCur(m.saldo) : '—'}</td>
                                    </tr>
                                ))}
                                <tr style={{ background: 'var(--surface-subtle)', borderTop: '2px solid var(--border-subtle)' }}>
                                    <td style={{ padding: '12px 16px', fontWeight: 800, color: 'var(--surface-dark-soft)' }}>TOTAL</td>
                                    <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 800, color: 'var(--status-danger-strong)' }}>{fmtCur(totalFluxo.despesas)}</td>
                                    <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 800, color: 'var(--module-admin)' }}>{fmtCur(totalFluxo.receitas)}</td>
                                    <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 800, color: totalFluxo.saldo >= 0 ? 'var(--module-admin)' : 'var(--status-danger-strong)' }}>{fmtCur(totalFluxo.saldo)}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ── RENTABILIDADE ── */}
            {abaAtiva === 'rentabilidade' && (
                <div>
                    {rentabilidade.length === 0 ? (
                        <div style={styles.emptyState}><div style={styles.emptyIcon}><i className="ti ti-chart-bar" aria-hidden="true" /></div><p>Nenhum dado encontrado para o período</p></div>
                    ) : (
                        <div style={{ background: 'var(--surface-card)', borderRadius: '12px', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                                <thead>
                                    <tr style={{ background: 'var(--surface-subtle)' }}>
                                        {['Imóvel', 'Status', 'Despesas', 'Receitas', 'Saldo', 'Rentab.'].map(h => (
                                            <th key={h} style={{ padding: '12px 16px', textAlign: h === 'Imóvel' || h === 'Status' ? 'left' : 'right', color: 'var(--text-muted)', fontWeight: 700, borderBottom: '2px solid var(--border-subtle)' }}>{h}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {rentabilidade.map(i => (
                                        <tr key={i.id} style={{ borderBottom: '1px solid var(--surface-muted)' }}>
                                            <td style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--surface-dark-soft)' }}>{i.nome}</td>
                                            <td style={{ padding: '12px 16px' }}>
                                                <span style={{ fontSize: '12px', padding: '2px 8px', borderRadius: '999px', background: 'var(--surface-muted)', color: 'var(--status-neutral)' }}>
                                                    <><i className={`ti ${i.status === 'proprio' ? 'ti-home' : i.status === 'alugado' ? 'ti-key' : 'ti-building'}`} aria-hidden="true" /> {i.status === 'proprio' ? 'Próprio' : i.status === 'alugado' ? 'Alugado' : i.status}</>
                                                </span>
                                            </td>
                                            <td style={{ padding: '12px 16px', textAlign: 'right', color: 'var(--status-danger-strong)', fontWeight: 600 }}>{fmtCur(i.despesas)}</td>
                                            <td style={{ padding: '12px 16px', textAlign: 'right', color: 'var(--module-admin)', fontWeight: 600 }}>{i.receitas > 0 ? fmtCur(i.receitas) : '—'}</td>
                                            <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 700, color: i.saldo >= 0 ? 'var(--module-admin)' : 'var(--status-danger-strong)' }}>{fmtCur(i.saldo)}</td>
                                            <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 700, color: i.rentabilidade >= 0 ? 'var(--module-admin)' : 'var(--status-danger-strong)' }}>
                                                {i.rentabilidade != null ? `${i.rentabilidade}%` : '—'}
                                            </td>
                                        </tr>
                                    ))}
                                    <tr style={{ background: 'var(--surface-subtle)', borderTop: '2px solid var(--border-subtle)' }}>
                                        <td colSpan={2} style={{ padding: '12px 16px', fontWeight: 800, color: 'var(--surface-dark-soft)' }}>TOTAL</td>
                                        <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 800, color: 'var(--status-danger-strong)' }}>{fmtCur(rentabilidade.reduce((a, i) => a + i.despesas, 0))}</td>
                                        <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 800, color: 'var(--module-admin)' }}>{fmtCur(rentabilidade.reduce((a, i) => a + i.receitas, 0))}</td>
                                        <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 800, color: totalFluxo.saldo >= 0 ? 'var(--module-admin)' : 'var(--status-danger-strong)' }}>{fmtCur(rentabilidade.reduce((a, i) => a + i.saldo, 0))}</td>
                                        <td style={{ padding: '12px 16px' }} />
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {/* ── DRE ── */}
            {abaAtiva === 'dre' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                    {/* Receitas */}
                    <div style={{ background: 'var(--surface-card)', borderRadius: '12px', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
                        <div style={{ background: 'var(--status-success-bg)', padding: '14px 16px', borderBottom: '1px solid var(--status-success-bg)' }}>
                            <h3 style={{ margin: 0, color: 'var(--status-success-text)', fontSize: '15px', fontWeight: 700 }}><i className="ti ti-trending-up" aria-hidden="true" /> Receitas</h3>
                            <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--status-success-text)', marginTop: '4px' }}>{fmtCur(totalDREReceitas)}</div>
                        </div>
                        {dreReceitas.length === 0 ? <p style={{ padding: '16px', color: 'var(--border-strong)', textAlign: 'center' }}>Nenhuma receita</p> : (
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                <tbody>
                                    {dreReceitas.map((c, i) => (
                                        <tr key={i} style={{ borderBottom: '1px solid var(--surface-muted)' }}>
                                            <td style={{ padding: '10px 16px', color: 'var(--text-secondary)' }}><i className={`ti ${iconeCategoria(c.icone)}`} aria-hidden="true" /> {c.nome}</td>
                                            <td style={{ padding: '10px 16px', textAlign: 'right', fontWeight: 700, color: 'var(--module-admin-dark)' }}>{fmtCur(c.total)}</td>
                                            <td style={{ padding: '10px 16px', textAlign: 'right', color: 'var(--border-strong)', fontSize: '12px' }}>{totalDREReceitas > 0 ? ((c.total / totalDREReceitas) * 100).toFixed(0) + '%' : '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {/* Despesas */}
                    <div style={{ background: 'var(--surface-card)', borderRadius: '12px', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
                        <div style={{ background: 'var(--status-danger-bg)', padding: '14px 16px', borderBottom: '1px solid var(--status-danger-border)' }}>
                            <h3 style={{ margin: 0, color: 'var(--status-danger-deep)', fontSize: '15px', fontWeight: 700 }}><i className="ti ti-trending-down" aria-hidden="true" /> Despesas</h3>
                            <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--status-danger-deep)', marginTop: '4px' }}>{fmtCur(totalDREDespesas)}</div>
                        </div>
                        {dreDespesas.length === 0 ? <p style={{ padding: '16px', color: 'var(--border-strong)', textAlign: 'center' }}>Nenhuma despesa</p> : (
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                <tbody>
                                    {dreDespesas.map((c, i) => (
                                        <tr key={i} style={{ borderBottom: '1px solid var(--surface-muted)' }}>
                                            <td style={{ padding: '10px 16px', color: 'var(--text-secondary)' }}><i className={`ti ${iconeCategoria(c.icone)}`} aria-hidden="true" /> {c.nome}</td>
                                            <td style={{ padding: '10px 16px', textAlign: 'right', fontWeight: 700, color: 'var(--status-danger)' }}>{fmtCur(c.total)}</td>
                                            <td style={{ padding: '10px 16px', textAlign: 'right', color: 'var(--border-strong)', fontSize: '12px' }}>{totalDREDespesas > 0 ? ((c.total / totalDREDespesas) * 100).toFixed(0) + '%' : '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {/* Resultado */}
                    <div style={{ gridColumn: '1/-1', background: resultadoDRE >= 0 ? 'var(--status-success-bg)' : 'var(--status-danger-surface)', borderRadius: '12px', border: `2px solid ${resultadoDRE >= 0 ? 'var(--status-success-bg)' : 'var(--status-danger-border)'}`, padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                            <div style={{ fontSize: '13px', color: 'var(--status-neutral)', fontWeight: 600, textTransform: 'uppercase' }}>Resultado do Período</div>
                            <div style={{ fontSize: '13px', color: 'var(--border-strong)', marginTop: '2px' }}>Receitas − Despesas</div>
                        </div>
                        <div style={{ fontSize: '28px', fontWeight: 900, color: resultadoDRE >= 0 ? 'var(--module-admin-dark)' : 'var(--status-danger)' }}>
                            {resultadoDRE >= 0 ? '+' : ''}{fmtCur(resultadoDRE)}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};


// ===================================================================================
// COMPONENTE: DASHBOARD PRINCIPAL (Layout)
// ===================================================================================

const DashboardAdmin = ({ onBackToModules, onGoToDashboard, onNavigateBack }) => {
    const { user, logout } = useAuthAdmin();
    const { tab: activeMenu, setTab: setActiveMenu, goBack: goBackMenu } = useModuleTabHistory('dashboard');
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [imovelNovoLancamento, setImovelNovoLancamento] = useState(null);

    useEffect(() => {
        const handleResize = () => {
            if (window.innerWidth > 768) setSidebarOpen(false);
        };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const handleMenuSelect = (id, imovelInicial = null) => {
        setImovelNovoLancamento(imovelInicial);
        setActiveMenu(id);
        setSidebarOpen(false);
    };

    const handleBack = () => {
        if (!goBackMenu()) (onNavigateBack || onBackToModules)?.();
    };

    const abrirNovoImposto = imovelId => handleMenuSelect('lancamentos', imovelId);

    const renderContent = () => {
        switch (activeMenu) {
            case 'dashboard': return <Dashboard onIrImoveis={() => handleMenuSelect('imoveis')} onNovoImposto={abrirNovoImposto} />;
            case 'imoveis': return <Imoveis onNovoImposto={abrirNovoImposto} />;
            case 'lancamentos': return <Lancamentos imovelInicial={imovelNovoLancamento} />;
            case 'boletos': return <GestaoBoletos />;
            case 'relatorios': return <Relatorios />;
            default: return <Dashboard />;
        }
    };

    return (
        <div style={styles.layout}>
            <AdminMobileStyles />
            <button
                className="admin-hamburger"
                onClick={() => setSidebarOpen(true)}
                aria-label="Abrir menu"
            >
                <i className="ti ti-menu-2" aria-hidden="true" />
            </button>
            {(onNavigateBack || onBackToModules) && (
                <button
                    className="admin-back-modules"
                    onClick={handleBack}
                    aria-label="Voltar para a tela anterior"
                >
                    <i className="ti ti-arrow-left" aria-hidden="true" /> Voltar
                </button>
            )}
            <div
                className={`admin-overlay${sidebarOpen ? ' open' : ''}`}
                onClick={() => setSidebarOpen(false)}
            />
            <Sidebar
                activeMenu={activeMenu}
                setActiveMenu={handleMenuSelect}
                user={user}
                onLogout={logout}
                onBackToModules={onBackToModules}
                onNavigateBack={handleBack}
                onGoToDashboard={onGoToDashboard}
                isOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
            />
            <main className="admin-main" style={styles.main}>
                {renderContent()}
            </main>
        </div>
    );
};

// ===================================================================================
// COMPONENTE PRINCIPAL: APP ADMIN
// ===================================================================================

const AppAdmin = ({ onBack, onGoToDashboard, onNavigateBack }) => {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(null);
    const [loading, setLoading] = useState(true);
    const [ssoError, setSsoError] = useState(null);

    const login = async (data) => {
        setToken(data.access_token);
        setUser(data.user);
        await storeToken('token_admin', data.access_token);
        await storeToken('user_admin', JSON.stringify(data.user));
    };

    const logout = async () => {
        setToken(null);
        setUser(null);
        await deleteToken('token_admin');
        await deleteToken('user_admin');
    };

    // Login único central: troca o token principal por um token_admin no /sso.
    // Quando o token_admin expira, o fetchWithAuthAdmin limpa o storage e
    // recarrega — este boot refaz o SSO de forma transparente.
    const doSso = async () => {
        setLoading(true);
        setSsoError(null);
        try {
            const mainToken = await loadToken('token');
            if (!mainToken) {
                throw new Error('Sessão principal não encontrada. Volte e faça login novamente.');
            }
            const response = await fetch(`${API_URL_ADMIN}/sso`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${mainToken}` }
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(data.erro || 'Não foi possível entrar na Administração.');
            }
            await login(data);
        } catch (err) {
            logger.error("SSO admin falhou:", err);
            setSsoError(err.message || 'Não foi possível entrar na Administração.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const loadAuth = async () => {
            try {
                const savedToken = await loadToken('token_admin');
                const savedUser = await loadToken('user_admin');

                if (savedToken && savedUser) {
                    setToken(savedToken);
                    setUser(JSON.parse(savedUser));
                    setLoading(false);
                    return;
                }
            } catch (error) {
                logger.error("Falha ao carregar dados de autenticação admin:", error);
            }
            await doSso();
        };
        loadAuth();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    if (loading) {
        return <div style={styles.loadingScreen}>Carregando...</div>;
    }

    return (
        <AuthAdminContext.Provider value={{ user, token, login, logout }}>
            {user
                ? <DashboardAdmin
                    onBackToModules={onBack}
                    onGoToDashboard={onGoToDashboard}
                    onNavigateBack={onNavigateBack}
                />
                : <SsoErrorScreen message={ssoError} onRetry={doSso} onBack={onBack} />}
        </AuthAdminContext.Provider>
    );
};

// ===================================================================================
// ESTILOS
// ===================================================================================

const styles = {
    // Layout
    layout: {
        display: 'flex',
        minHeight: '100vh',
        backgroundColor: 'var(--surface-page)',
    },
    main: {
        flex: 1,
        minWidth: 0,
        overflow: 'auto',
    },
    content: {
        padding: '24px',
        maxWidth: '1400px',
        margin: '0 auto',
    },

    // Sidebar
    sidebar: {
        width: '260px',
        background: 'var(--surface-card)', boxShadow: 'inset -1px 0 var(--border-subtle)',
        color: 'var(--text-primary)',
        display: 'flex',
        flexDirection: 'column',
        position: 'sticky',
        top: 0,
        height: '100vh',
    },
    sidebarHeader: {
        padding: '24px',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        borderBottom: '1px solid var(--border-subtle)',
    },
    sidebarLogo: {
        width: '40px',
        height: '40px',
        borderRadius: '12px',
        background: 'var(--brand-tint)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '20px',
        flexShrink: 0,
    },
    sidebarTitle: {
        fontSize: '20px',
        fontWeight: '700',
    },
    sidebarSubtitle: {
        fontSize: '12px',
        color: 'var(--text-muted)',
    },
    sidebarCloseBtn: {
        background: 'transparent',
        border: 'none',
        color: 'var(--text-secondary)',
        fontSize: '20px',
        cursor: 'pointer',
        padding: '4px 8px',
        marginLeft: 'auto',
    },
    sidebarNav: {
        flex: 1,
        padding: '16px 12px',
    },
    menuItem: {
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '12px 16px',
        borderRadius: '10px',
        border: 'none',
        backgroundColor: 'transparent',
        color: 'var(--text-secondary)',
        fontSize: '15px',
        cursor: 'pointer',
        transition: 'all 0.2s',
        textAlign: 'left',
        marginBottom: '4px',
    },
    menuItemActive: {
        backgroundColor: 'var(--brand-surface)',
        color: 'var(--brand-primary)',
    },
    menuIcon: {
        fontSize: '17px',
        width: '20px',
        display: 'inline-flex',
        justifyContent: 'center',
    },
    sidebarFooter: {
        padding: '16px',
        borderTop: '1px solid var(--border-subtle)',
    },
    userInfo: {
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        marginBottom: '12px',
    },
    userAvatar: {
        width: '40px',
        height: '40px',
        borderRadius: '50%',
        backgroundColor: 'var(--brand-tint)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '18px',
    },
    userName: {
        fontSize: '14px',
        fontWeight: '600',
    },
    userRole: {
        fontSize: '12px',
        color: 'var(--text-muted)',
    },
    logoutButton: {
        width: '100%',
        padding: '10px',
        borderRadius: '8px',
        border: '1px solid var(--border-default)',
        backgroundColor: 'transparent',
        color: 'var(--text-primary)',
        cursor: 'pointer',
        fontSize: '14px',
    },

    // Page Header
    pageHeader: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '24px',
    },
    pageTitle: {
        fontSize: '28px',
        fontWeight: '700',
        color: 'var(--surface-dark-soft)',
        margin: 0,
    },

    // Cards
    cardsGrid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '20px',
        marginBottom: '24px',
    },
    card: {
        padding: '24px',
        borderRadius: '16px',
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
        boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
    },
    cardBlue: {
        background: 'linear-gradient(135deg, var(--chart-11) 0%, var(--chart-6) 100%)',
        color: 'var(--surface-card)',
    },
    cardGreen: {
        background: 'linear-gradient(135deg, var(--module-admin) 0%, var(--module-admin-dark) 100%)',
        color: 'var(--surface-card)',
    },
    cardRed: {
        background: 'linear-gradient(135deg, var(--status-danger-strong) 0%, var(--status-danger) 100%)',
        color: 'var(--surface-card)',
    },
    cardIcon: {
        fontSize: '40px',
    },
    cardInfo: {},
    cardValue: {
        fontSize: '24px',
        fontWeight: '700',
    },
    cardLabel: {
        fontSize: '14px',
        opacity: 0.9,
    },

    // Alert
    alertBox: {
        padding: '16px 20px',
        borderRadius: '12px',
        backgroundColor: 'var(--status-warning-bg)',
        border: '1px solid var(--status-warning-border)',
        color: 'var(--status-warning-deep)',
        marginBottom: '24px',
        fontSize: '15px',
    },

    // Section
    section: {
        backgroundColor: 'var(--surface-card)',
        borderRadius: '16px',
        padding: '24px',
        marginBottom: '24px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
    },
    sectionTitle: {
        fontSize: '18px',
        fontWeight: '600',
        color: 'var(--surface-dark-soft)',
        marginTop: 0,
        marginBottom: '20px',
    },

    // Category List
    categoryList: {
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
    },
    categoryItem: {
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
    },
    categoryInfo: {
        width: '150px',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        fontSize: '14px',
        color: 'var(--text-muted)',
    },
    categoryIcon: {
        fontSize: '18px',
    },
    categoryBar: {
        flex: 1,
        height: '8px',
        backgroundColor: 'var(--border-subtle)',
        borderRadius: '4px',
        overflow: 'hidden',
    },
    categoryBarFill: {
        height: '100%',
        borderRadius: '4px',
        transition: 'width 0.3s',
    },
    categoryValue: {
        width: '100px',
        textAlign: 'right',
        fontSize: '14px',
        fontWeight: '600',
        color: 'var(--surface-dark-soft)',
    },

    // Table
    tableContainer: {
        overflowX: 'auto',
    },
    table: {
        width: '100%',
        borderCollapse: 'collapse',
    },
    th: {
        textAlign: 'left',
        padding: '12px 16px',
        borderBottom: '2px solid var(--border-subtle)',
        fontSize: '13px',
        fontWeight: '600',
        color: 'var(--status-neutral)',
        textTransform: 'uppercase',
    },
    thRight: {
        textAlign: 'right',
        padding: '12px 16px',
        borderBottom: '2px solid var(--border-subtle)',
        fontSize: '13px',
        fontWeight: '600',
        color: 'var(--status-neutral)',
        textTransform: 'uppercase',
    },
    tr: {
        borderBottom: '1px solid var(--surface-muted)',
    },
    td: {
        padding: '14px 16px',
        fontSize: '14px',
        color: 'var(--text-secondary)',
    },
    tdRight: {
        padding: '14px 16px',
        fontSize: '14px',
        textAlign: 'right',
    },
    lancIcon: {
        marginRight: '8px',
    },
    badge: {
        padding: '4px 10px',
        borderRadius: '20px',
        fontSize: '12px',
        fontWeight: '600',
    },

    // Imóveis Grid
    imoveisGrid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
        gap: '20px',
    },
    imovelCard: {
        backgroundColor: 'var(--surface-card)',
        borderRadius: '16px',
        padding: '24px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
    },
    imovelHeader: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '12px',
    },
    imovelIcon: {
        fontSize: '32px',
    },
    statusBadge: {
        padding: '4px 12px',
        borderRadius: '20px',
        fontSize: '12px',
        fontWeight: '600',
    },
    imovelNome: {
        fontSize: '18px',
        fontWeight: '600',
        color: 'var(--surface-dark-soft)',
        margin: '0 0 8px 0',
    },
    imovelEndereco: {
        fontSize: '14px',
        color: 'var(--status-neutral)',
        margin: '0 0 16px 0',
    },
    imovelStats: {
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: '12px',
        padding: '16px 0',
        borderTop: '1px solid var(--surface-muted)',
        borderBottom: '1px solid var(--surface-muted)',
    },
    imovelStat: {
        textAlign: 'center',
    },
    statLabel: {
        display: 'block',
        fontSize: '12px',
        color: 'var(--status-neutral)',
        marginBottom: '4px',
    },
    statValue: {
        fontSize: '16px',
        fontWeight: '700',
    },
    imovelActions: {
        display: 'flex',
        gap: '12px',
        marginTop: '16px',
    },
    actionButton: {
        flex: 1,
        padding: '10px',
        borderRadius: '8px',
        border: '1px solid var(--border-subtle)',
        backgroundColor: 'var(--surface-card)',
        color: 'var(--text-muted)',
        fontSize: '14px',
        cursor: 'pointer',
    },

    // Empty State
    emptyState: {
        textAlign: 'center',
        padding: '60px 20px',
        color: 'var(--status-neutral)',
    },
    emptyIcon: {
        fontSize: '64px',
        marginBottom: '16px',
    },
    emptyText: {
        color: 'var(--border-strong)',
        textAlign: 'center',
        padding: '20px',
    },

    // Buttons
    primaryButton: {
        padding: '12px 24px',
        borderRadius: '10px',
        border: 'none',
        background: 'linear-gradient(135deg, var(--module-admin) 0%, var(--module-admin-dark) 100%)',
        color: 'var(--surface-card)',
        fontSize: '15px',
        fontWeight: '600',
        cursor: 'pointer',
    },
    cancelButton: {
        padding: '12px 24px',
        borderRadius: '10px',
        border: '1px solid var(--border-subtle)',
        backgroundColor: 'var(--surface-card)',
        color: 'var(--status-neutral)',
        fontSize: '15px',
        fontWeight: '500',
        cursor: 'pointer',
    },
    smallButton: {
        padding: '6px 10px',
        borderRadius: '6px',
        border: '1px solid var(--border-subtle)',
        backgroundColor: 'var(--surface-card)',
        fontSize: '14px',
        cursor: 'pointer',
    },

    // Filtros
    filtrosBar: {
        display: 'flex',
        gap: '12px',
        marginBottom: '20px',
        flexWrap: 'wrap',
    },

    // Selects
    select: {
        padding: '10px 14px',
        borderRadius: '8px',
        border: '1px solid var(--border-subtle)',
        fontSize: '14px',
        backgroundColor: 'var(--surface-card)',
        minWidth: '150px',
    },
    periodSelector: {
        display: 'flex',
        gap: '8px',
    },

    // Modal
    modalOverlay: {
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '20px',
    },
    modal: {
        backgroundColor: 'var(--surface-card)',
        borderRadius: '20px',
        width: '100%',
        maxWidth: '600px',
        maxHeight: '90vh',
        overflow: 'auto',
    },
    modalHeader: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '20px 24px',
        borderBottom: '1px solid var(--surface-muted)',
    },
    modalTitle: {
        fontSize: '20px',
        fontWeight: '600',
        color: 'var(--surface-dark-soft)',
        margin: 0,
    },
    closeButton: {
        width: '36px',
        height: '36px',
        borderRadius: '50%',
        border: 'none',
        backgroundColor: 'var(--surface-muted)',
        fontSize: '24px',
        cursor: 'pointer',
        color: 'var(--status-neutral)',
    },
    modalBody: {
        padding: '24px',
    },
    modalFooter: {
        display: 'flex',
        justifyContent: 'flex-end',
        gap: '12px',
        marginTop: '24px',
    },

    // Form
    formGroup: {
        marginBottom: '16px',
        flex: 1,
    },
    formRow: {
        display: 'flex',
        gap: '16px',
    },
    label: {
        display: 'block',
        fontSize: '14px',
        fontWeight: '500',
        color: 'var(--text-secondary)',
        marginBottom: '6px',
    },
    input: {
        width: '100%',
        padding: '12px 14px',
        borderRadius: '10px',
        border: '1px solid var(--border-subtle)',
        fontSize: '15px',
        boxSizing: 'border-box',
    },

    // Tipo Selector
    tipoSelector: {
        display: 'flex',
        gap: '12px',
        marginBottom: '20px',
    },
    tipoButton: {
        flex: 1,
        padding: '14px',
        borderRadius: '10px',
        border: '2px solid var(--border-subtle)',
        backgroundColor: 'var(--surface-card)',
        fontSize: '15px',
        fontWeight: '600',
        cursor: 'pointer',
        color: 'var(--status-neutral)',
    },
    tipoButtonActiveDespesa: {
        borderColor: 'var(--status-danger-strong)',
        backgroundColor: 'var(--status-danger-bg)',
        color: 'var(--status-danger)',
    },
    tipoButtonActiveReceita: {
        borderColor: 'var(--module-admin)',
        backgroundColor: 'var(--status-success-bg)',
        color: 'var(--module-admin-dark)',
    },

    // Login
    loginContainer: {
        minHeight: '100vh',
        background: 'var(--surface-page)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        position: 'relative',
    },
    backButton: {
        position: 'absolute',
        top: '30px',
        left: '30px',
        background: 'rgba(255,255,255,0.15)',
        border: 'none',
        color: 'var(--surface-card)',
        padding: '10px 20px',
        borderRadius: '10px',
        cursor: 'pointer',
        fontSize: '14px',
    },
    loginCard: {
        width: '100%',
        maxWidth: '400px',
        padding: '40px',
        borderRadius: '24px',
        backgroundColor: 'rgba(255,255,255,0.95)',
        boxShadow: '0 25px 50px rgba(0,0,0,0.3)',
    },
    loginHeader: {
        textAlign: 'center',
        marginBottom: '32px',
    },
    loginIcon: {
        width: '70px',
        height: '70px',
        borderRadius: '18px',
        background: 'linear-gradient(135deg, var(--module-admin) 0%, var(--module-admin-dark) 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '32px',
        margin: '0 auto 16px',
        boxShadow: 'var(--shadow-card)',
    },
    loginTitle: {
        fontSize: '28px',
        fontWeight: '700',
        color: 'var(--text-primary)',
        margin: '0 0 4px 0',
    },
    loginSubtitle: {
        fontSize: '14px',
        color: 'var(--status-neutral)',
        margin: 0,
    },
    loginForm: {
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
    },
    submitButton: {
        padding: '14px',
        borderRadius: '12px',
        border: 'none',
        background: 'linear-gradient(135deg, var(--module-admin) 0%, var(--module-admin-dark) 100%)',
        color: 'var(--surface-card)',
        fontSize: '16px',
        fontWeight: '600',
        cursor: 'pointer',
    },
    error: {
        color: 'var(--status-danger)',
        fontSize: '14px',
        textAlign: 'center',
        margin: 0,
    },

    // Loading
    loading: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: '400px',
        color: 'var(--status-neutral)',
        fontSize: '16px',
    },
    loadingScreen: {
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'var(--surface-muted)',
        color: 'var(--status-neutral)',
        fontSize: '16px',
    },

    // Alertas de Vencimento
    alertasSection: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))',
        gap: '20px',
        marginBottom: '24px',
    },
    alertaVencido: {
        backgroundColor: 'var(--status-danger-surface)',
        border: '1px solid var(--status-danger-border)',
        borderRadius: '16px',
        padding: '20px',
        borderLeft: '4px solid var(--status-danger)',
    },
    alertaAVencer: {
        backgroundColor: 'var(--status-warning-surface)',
        border: '1px solid var(--status-warning-border)',
        borderRadius: '16px',
        padding: '20px',
        borderLeft: '4px solid var(--status-warning)',
    },
    alertaHeader: {
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        marginBottom: '16px',
        paddingBottom: '12px',
        borderBottom: '1px solid rgba(0,0,0,0.1)',
    },
    alertaIcon: {
        fontSize: '28px',
    },
    alertaTotal: {
        marginLeft: '12px',
        fontSize: '18px',
        fontWeight: '700',
    },
    alertaItems: {
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
    },
    alertaItem: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '10px 12px',
        backgroundColor: 'rgba(255,255,255,0.7)',
        borderRadius: '8px',
        fontSize: '14px',
    },
    alertaCategoria: {
        marginRight: '8px',
    },
    alertaImovel: {
        color: 'var(--status-neutral)',
        fontWeight: 'normal',
    },
    alertaInfo: {
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
    },
    alertaDias: {
        color: 'var(--status-danger)',
        fontWeight: '600',
        fontSize: '12px',
    },
    alertaDiasVencer: {
        color: 'var(--status-warning-strong)',
        fontWeight: '600',
        fontSize: '12px',
    },
    alertaValor: {
        fontWeight: '700',
        fontSize: '15px',
    },

    // Recorrência
    recorrenciaBox: {
        padding: '16px',
        backgroundColor: 'var(--surface-subtle)',
        borderRadius: '12px',
        border: '1px solid var(--border-subtle)',
        marginBottom: '16px',
    },
    checkboxLabel: {
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        cursor: 'pointer',
        fontSize: '15px',
        fontWeight: '500',
        color: 'var(--text-secondary)',
    },
    checkbox: {
        width: '18px',
        height: '18px',
        cursor: 'pointer',
    },
    recorrenciaOptions: {
        display: 'flex',
        gap: '16px',
        marginTop: '16px',
        paddingTop: '16px',
        borderTop: '1px solid var(--border-subtle)',
    },

    // Pagamento e Comprovante
    pagamentoInfo: {
        backgroundColor: 'var(--surface-subtle)',
        borderRadius: '12px',
        padding: '16px',
        marginBottom: '20px',
    },
    pagamentoLinha: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '8px 0',
        borderBottom: '1px solid var(--border-subtle)',
    },
    uploadArea: {
        position: 'relative',
    },
    fileInput: {
        position: 'absolute',
        opacity: 0,
        width: '100%',
        height: '100%',
        cursor: 'pointer',
    },
    uploadLabel: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
        padding: '30px',
        border: '2px dashed var(--border-subtle)',
        borderRadius: '12px',
        backgroundColor: 'var(--surface-subtle)',
        cursor: 'pointer',
        transition: 'all 0.2s',
        textAlign: 'center',
        color: 'var(--status-neutral)',
    },
    uploadPreview: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '8px',
    },
    previewImg: {
        maxWidth: '150px',
        maxHeight: '100px',
        borderRadius: '8px',
        objectFit: 'cover',
    },
    pdfIcon: {
        fontSize: '48px',
        marginBottom: '8px',
    },
    uploadedText: {
        color: 'var(--module-admin-dark)',
        fontWeight: '600',
    },
    removeFileButton: {
        marginTop: '8px',
        padding: '6px 12px',
        border: 'none',
        backgroundColor: 'transparent',
        color: 'var(--status-danger)',
        fontSize: '13px',
        cursor: 'pointer',
    },

    // Status Selector (Já pago / Lançamento futuro)
    statusSelector: {
        marginBottom: '16px',
    },
    statusOptions: {
        display: 'flex',
        gap: '12px',
        marginTop: '8px',
    },
    statusOption: {
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '16px',
        borderRadius: '12px',
        border: '2px solid var(--border-subtle)',
        backgroundColor: 'var(--surface-card)',
        cursor: 'pointer',
        transition: 'all 0.2s',
    },
    statusOptionActivePendente: {
        borderColor: 'var(--status-warning)',
        backgroundColor: 'var(--status-warning-surface)',
    },
    statusOptionActivePago: {
        borderColor: 'var(--module-admin)',
        backgroundColor: 'var(--status-success-bg)',
    },
    statusIcon: {
        fontSize: '28px',
    },
    statusTitle: {
        fontSize: '15px',
        fontWeight: '600',
        color: 'var(--surface-dark-soft)',
    },
    statusDesc: {
        fontSize: '12px',
        color: 'var(--status-neutral)',
    },
    alertaVencimentoForm: {
        marginTop: '12px',
        padding: '12px 16px',
        borderRadius: '8px',
        backgroundColor: 'var(--status-warning-bg)',
        border: '1px solid var(--status-warning-border)',
        color: 'var(--status-warning-deep)',
        fontSize: '13px',
    },

    // Usuários
    avatarSmall: {
        width: '36px',
        height: '36px',
        borderRadius: '50%',
        backgroundColor: 'var(--accent-indigo-bg)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '14px',
        fontWeight: '600',
        color: 'var(--accent-indigo)',
    },
    roleSelector: {
        display: 'flex',
        gap: '12px',
        marginTop: '8px',
    },
    roleOption: {
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '14px',
        borderRadius: '12px',
        border: '2px solid var(--border-subtle)',
        backgroundColor: 'var(--surface-card)',
        cursor: 'pointer',
        transition: 'all 0.2s',
    },
    roleOptionActive: {
        borderColor: 'var(--accent-indigo)',
        backgroundColor: 'var(--accent-indigo-surface)',
    },
    roleOptionActiveAdmin: {
        borderColor: 'var(--status-danger)',
        backgroundColor: 'var(--status-danger-surface)',
    },
};

export default AppAdmin;
