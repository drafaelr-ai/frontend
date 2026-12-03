import React, { useState, useEffect, useRef } from 'react';
import { fetchWithAuth } from '../auth/fetchWithAuth';
import { API_URL } from '../config';
import { logger } from '../utils/logger';
import { notify } from '../utils/notify';
import PwaInstallButton from '../components/PwaInstallButton';
import NotificacoesDropdown from './NotificacoesDropdown';
import alertIcon from './module-selector-icons/alert-triangle.svg';
import bellIcon from './module-selector-icons/bell.svg';
import buildingIcon from './module-selector-icons/building-skyscraper.svg';
import calendarIcon from './module-selector-icons/calendar-stats.svg';
import financeIcon from './module-selector-icons/cash-banknote.svg';
import chevronIcon from './module-selector-icons/chevron-right.svg';
import homeIcon from './module-selector-icons/home-2.svg';
import stockIcon from './module-selector-icons/package.svg';
import cartIcon from './module-selector-icons/shopping-cart.svg';
import truckIcon from './module-selector-icons/truck.svg';
import peopleIcon from './module-selector-icons/users-group.svg';
import './ModuleSelectorScreen.css';

const MODULES = [
    { id: 'obras', icon: buildingIcon, title: 'Obras', description: 'Acompanhe as obras, os orçamentos e os pagamentos.' },
    { id: 'financeiro', icon: financeIcon, title: 'Financeiro', description: 'Pagamentos e caixa' },
    { id: 'previsao-financeira', icon: calendarIcon, title: 'Previsão financeira', description: 'Desembolsos por semana' },
    { id: 'planejamento', icon: calendarIcon, title: 'Planejamento', description: 'Cronograma e atividades' },
    { id: 'admin', icon: homeIcon, title: 'Administração', description: 'Patrimônio e despesas' },
    { id: 'rh', icon: peopleIcon, title: 'Pessoal / RH', description: 'Equipe e encargos' },
    { id: 'frota', icon: truckIcon, title: 'Frota', description: 'Veículos e manutenções' },
    { id: 'solicitacoes', icon: cartIcon, title: 'Solicitações', description: 'Pedidos e aprovações' },
    { id: 'almoxarifado', icon: stockIcon, title: 'Almoxarifado', description: 'Estoque e equipamentos' },
];

const SHORTCUT_ORDER = ['financeiro', 'previsao-financeira', 'planejamento', 'solicitacoes', 'almoxarifado', 'frota', 'rh', 'admin'];
const MOD_LABEL = { obras: 'OBRAS', financeiro: 'FIN.', planejamento: 'PLAN.', admin: 'ADM', rh: 'RH', frota: 'FROTA', solicitacoes: 'COMPRAS', almoxarifado: 'ALMOX.' };

function Vencidos({ total }) {
    if (!total) return null;
    return <span className="ms-overdue">{total} {total === 1 ? 'vencido' : 'vencidos'}</span>;
}

function ModuleIcon({ module, hero = false }) {
    // The building artwork has its own 28 px slot in the Figma frame. Other
    // modules keep their 20 px artwork when featured for restricted accounts.
    return (
        <span className={`ms-icon${hero ? ' ms-icon--hero' : ''}`}>
            <img src={module.icon} alt="" />
        </span>
    );
}

function dataBR(iso) {
    if (!iso) return '';
    const [y, m, d] = String(iso).slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
}

function brl(v) {
    return (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function situacaoLabel(p) {
    if (p.situacao === 'vencido') return `vencido há ${Math.abs(p.dias)} dia${Math.abs(p.dias) !== 1 ? 's' : ''}`;
    if (p.situacao === 'vence_hoje') return 'vence hoje';
    if (p.dias === 1) return 'vence amanhã';
    return `vence ${dataBR(p.data_vencimento)}`;
}

const ModuleSelectorScreen = ({ onSelectModule, user, allowedModules, onLogout, onManageAccess, onChangePassword }) => {
    const [alertas, setAlertas] = useState(null);
    const [pendenciasExpandidas, setPendenciasExpandidas] = useState(false);
    const [exportMenuOpen, setExportMenuOpen] = useState(false);
    const [exportando, setExportando] = useState(false);
    const accountRef = useRef(null);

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

    useEffect(() => {
        if (!user) return;
        fetchWithAuth(`${API_URL}/home/alertas`)
            .then(res => (res.ok ? res.json() : null))
            .then(data => { if (data) setAlertas(data); })
            .catch(e => logger.warn('alertas da home indisponíveis:', e));
    }, [user]);

    const visibleModules = allowedModules
        ? MODULES.filter(m => allowedModules.includes(m.id))
        : MODULES;

    const vencidosPorModulo = {
        obras: alertas?.resumo?.obras?.vencidos || 0,
        admin: alertas?.resumo?.admin?.vencidos || 0,
    };

    // Mesmo mapeamento de tipo → aba usado na Obras Home, pra abrir direto
    // na ocorrência em vez da home genérica. 'lancamento' fica de fora: não
    // existe na Cronograma Financeiro, mora na lista "a pagar" da home da
    // obra — usa ?foco= pra pré-filtrar em vez de mudar de página.
    const PAGINA_POR_TIPO = { parcela: 'financeiro', pagamento_futuro: 'financeiro', boleto: 'boletos' };

    const abrirPendencia = async (p) => {
        const pagina = PAGINA_POR_TIPO[p.tipo];
        const moduloDestino = p.modulo === 'admin'
            ? 'admin'
            : (pagina || p.tipo === 'lancamento' ? 'financeiro' : 'obras');
        await onSelectModule(moduloDestino);
        if (p.modulo === 'obras' && p.origem_id) {
            if (pagina) {
                window.location.href = `?obra=${p.origem_id}&page=${pagina}`;
            } else if (p.tipo === 'lancamento' && p.descricao) {
                const foco = p.descricao.split(' — ')[0];
                window.location.href = `?obra=${p.origem_id}&foco=${encodeURIComponent(foco)}`;
            } else {
                window.location.href = `?obra=${p.origem_id}`;
            }
        }
    };

    const pendencias = alertas?.pendencias || [];
    const [heroModule, ...demaisModulos] = visibleModules;
    const atalhos = SHORTCUT_ORDER.map(id => demaisModulos.find(module => module.id === id)).filter(Boolean);
    const qtdObras = alertas?.resumo?.obras?.qtd || 0;
    const qtdAdmin = alertas?.resumo?.admin?.qtd || 0;
    const totalPendencias = qtdObras + qtdAdmin || pendencias.length;
    const somenteObras = qtdObras === totalPendencias && qtdObras > 0;
    const pendenciaLabel = totalPendencias === 1 ? 'pendência' : 'pendências';
    const resumoPendencias = somenteObras && qtdObras === vencidosPorModulo.obras
        ? `${totalPendencias} ${pendenciaLabel} ${totalPendencias === 1 ? 'vencida' : 'vencidas'} em Obras`
        : `${totalPendencias} ${pendenciaLabel} ${totalPendencias === 1 ? 'vencida ou vencendo' : 'vencidas ou vencendo'}`;

    const selecionarAcaoConta = (action) => {
        accountRef.current.open = false;
        action();
    };

    return (
        <main className="ms-screen">
            <div className="ms-shell">
                <header className="ms-header">
                    <span className="ms-wordmark">
                        <img src="/obraly-mark.png" alt="" width="26" height="26" /> Obraly
                    </span>
                    <div className="ms-header-actions">
                        <div className="ms-notif">
                            <NotificacoesDropdown user={user} triggerIcon={<img src={bellIcon} alt="" />} />
                        </div>
                        <details
                            className="ms-account"
                            ref={accountRef}
                            onBlur={(event) => {
                                if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
                            }}
                            onKeyDown={(event) => {
                                if (event.key === 'Escape' && event.currentTarget.open) {
                                    event.currentTarget.open = false;
                                    event.currentTarget.querySelector('summary').focus();
                                }
                            }}
                        >
                            <summary aria-label={user?.username ? `Conta de ${user.username}` : 'Conta'}>
                                {user?.username || 'Conta'}
                            </summary>
                            <div className="ms-popover">
                                <PwaInstallButton variant="header" desktopOnly />
                                {onManageAccess && (
                                    <button type="button" onClick={() => selecionarAcaoConta(onManageAccess)}>
                                        <i className="ti ti-users-plus" aria-hidden="true" /> Gerenciar acessos
                                    </button>
                                )}
                                {onChangePassword && (
                                    <button type="button" onClick={() => selecionarAcaoConta(onChangePassword)}>
                                        <i className="ti ti-key" aria-hidden="true" /> Alterar senha
                                    </button>
                                )}
                                {onLogout && (
                                    <button type="button" onClick={() => selecionarAcaoConta(onLogout)}>
                                        <i className="ti ti-logout" aria-hidden="true" /> Sair
                                    </button>
                                )}
                            </div>
                        </details>
                    </div>
                </header>

                <div className="ms-welcome">
                    <h1>Olá{user?.username && `, ${user.username}`}</h1>
                    <p>{heroModule
                        ? 'Escolha um módulo para continuar.'
                        : 'Seu usuário não tem acesso a nenhum módulo — fale com o administrador.'}</p>
                </div>

                {heroModule && (
                    <section className={`ms-body${atalhos.length ? '' : ' ms-body--solo'}`} aria-label="Módulos">
                        <article className="ms-hero-card">
                            <div className="ms-hero-top">
                                <ModuleIcon module={heroModule} hero />
                                <Vencidos total={vencidosPorModulo[heroModule.id]} />
                            </div>
                            <div className="ms-hero-copy">
                                <h2>{heroModule.title}</h2>
                                <p>{heroModule.description}</p>
                            </div>
                            <button type="button" className="ms-primary" onClick={() => onSelectModule(heroModule.id)}>
                                Entrar em {heroModule.title}
                            </button>
                        </article>
                        {atalhos.length > 0 && (
                            <div className="ms-shortcuts">
                                {atalhos.map(module => (
                                    <button
                                        key={module.id}
                                        type="button"
                                        className="ms-shortcut"
                                        onClick={() => onSelectModule(module.id)}
                                    >
                                        <ModuleIcon module={module} />
                                        <span className="ms-shortcut-copy">
                                            <strong>{module.title}</strong>
                                            <span>{module.description}</span>
                                            <Vencidos total={vencidosPorModulo[module.id]} />
                                        </span>
                                        <img className="ms-chevron" src={chevronIcon} alt="" />
                                    </button>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {pendencias.length > 0 && (
                    <section className="ms-attention" aria-labelledby="ms-attention-title">
                        <div className="ms-attention-head">
                            <span className="ms-icon"><img src={alertIcon} alt="" /></span>
                            <div className="ms-attention-copy">
                                <h2 id="ms-attention-title">Atenção hoje</h2>
                                <p>{resumoPendencias}</p>
                            </div>
                            <button
                                type="button"
                                className="ms-text-action"
                                aria-expanded={pendenciasExpandidas}
                                aria-controls="ms-pendencias"
                                onClick={() => {
                                    setPendenciasExpandidas(open => !open);
                                    setExportMenuOpen(false);
                                }}
                            >
                                {pendenciasExpandidas ? 'Ocultar pendências' : 'Ver pendências'}
                            </button>
                        </div>
                        <div id="ms-pendencias" className="ms-attention-details" hidden={!pendenciasExpandidas}>
                            <div className="ms-attention-toolbar">
                                <p>{[
                                    qtdObras ? `${qtdObras} em Obras` : null,
                                    qtdAdmin ? `${qtdAdmin} em Administração` : null,
                                ].filter(Boolean).join(' · ')}</p>
                                <div className="ms-export">
                                    <button
                                        type="button"
                                        className="ms-text-action"
                                        onClick={() => setExportMenuOpen(open => !open)}
                                        aria-expanded={exportMenuOpen}
                                        disabled={exportando}
                                    >
                                        <i className="ti ti-file-type-pdf" aria-hidden="true" />
                                        {exportando ? 'Gerando…' : 'Exportar pendências'}
                                    </button>
                                    {exportMenuOpen && (
                                        <div className="ms-popover">
                                            <button type="button" onClick={() => exportarPendenciasPdf('vencidas')}>Só vencidas</button>
                                            <button type="button" onClick={() => exportarPendenciasPdf('todas')}>Vencidas + a vencer no mês</button>
                                        </div>
                                    )}
                                </div>
                            </div>
                            <ul className="ms-pending-list">
                                {pendencias.map((p, i) => (
                                    <li key={i}>
                                        <button type="button" className="ms-pending" onClick={() => abrirPendencia(p)}>
                                            <span className="ms-pending-module">{MOD_LABEL[p.modulo] || p.modulo}</span>
                                            <span className="ms-pending-copy">
                                                <strong>{p.descricao} — {brl(p.valor)}</strong>
                                                <span>em {p.origem || '—'}</span>
                                            </span>
                                            <span className={`ms-pending-status${p.situacao === 'vencido' ? ' ms-pending-status--late' : ''}`}>
                                                {situacaoLabel(p)}
                                            </span>
                                            <img className="ms-chevron" src={chevronIcon} alt="" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            {alertas?.aviso_admin && <p className="ms-attention-note">{alertas.aviso_admin}</p>}
                        </div>
                    </section>
                )}
            </div>
        </main>
    );
};

export default ModuleSelectorScreen;
