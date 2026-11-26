import React, { useState, useEffect, useContext, useCallback, useRef } from 'react';
import '../../styles/tokens.css';
import '../../styles/components.css';
import './solicitacoes.css';

import { AuthContext } from '../../auth/AuthContext';
import ModuleBackButton from '../../layout/ModuleBackButton';
import useModuleTabHistory from '../../hooks/useModuleTabHistory';
import { logger } from '../../utils/logger';
import { notify } from '../../utils/notify';
import NotificacoesDropdown from '../../layout/NotificacoesDropdown';
import { solicitacoesApi } from './solicitacoesApi';
import { iniciais } from './solicitacoesFormat';

import SolicitacoesList from './SolicitacoesList';
import HistoricoCompras from './HistoricoCompras';
import ConfigSolicitacoes from './ConfigSolicitacoes';

export default function SolicitacoesModule() {
    const { user, onBackToSelector, onGoToDashboard, onNavigateBack } = useContext(AuthContext);
    const { tab, setTab, goBack: goBackTab } = useModuleTabHistory('lista');
    const [obras, setObras] = useState([]);
    const contentBackRef = useRef(null);
    const isMaster = user?.role === 'master';

    const loadRefs = async () => {
        try {
            const data = await solicitacoesApi.obras();  // GET /obras — só ativas
            setObras(Array.isArray(data) ? data : []);
        } catch (e) {
            logger.error('Solicitações loadRefs', e);
            notify.error('Não foi possível carregar a lista de obras. Tente novamente.');
        }
    };

    useEffect(() => { loadRefs(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const nomeUser = user?.username || 'Usuário';
    const registerContentBack = useCallback((handler) => {
        contentBackRef.current = handler;
    }, []);
    const shared = { obras, user, reloadRefs: loadRefs, registerContentBack };
    const handleBack = () => {
        if (contentBackRef.current) {
            contentBackRef.current();
            return;
        }
        if (!goBackTab()) (onNavigateBack || onBackToSelector)();
    };

    const TABS = [
        { id: 'lista', icon: 'ti-list-details', label: 'Solicitações' },
        { id: 'historico', icon: 'ti-history', label: 'Histórico de compras' },
        ...(isMaster ? [{ id: 'config', icon: 'ti-settings', label: 'Configurações' }] : []),
    ];

    return (
        <div className="solc-shell">
            <div className="solc-navbar">
                <button type="button" className="solc-logo" onClick={onGoToDashboard} title="Ir para o dashboard principal">
                    <img src="/obraly-mark.png" alt="" className="solc-logo-dot" /> Obraly
                </button>
                <div className="solc-crumbs">
                    <i className="ti ti-chevron-right" style={{ fontSize: 13 }} /> <b>Solicitações</b>
                </div>
                <div className="solc-spacer" />
                <NotificacoesDropdown user={user} />
                <ModuleBackButton onClick={handleBack} tone="light" />
                <button className="solc-back module-selector-button" onClick={onBackToSelector}>
                    <i className="ti ti-layout-grid" /> <span className="module-action-label">Módulos</span>
                </button>
                <div className="solc-user">
                    <span>{nomeUser}</span>
                    <span className="solc-user-av">{iniciais(nomeUser)}</span>
                </div>
            </div>

            <div className="solc-container">
                <div className="solc-pagehead ob-pagehead">
                    <div>
                        <h1><i className="ti ti-shopping-cart" /> Solicitações</h1>
                        <div className="solc-sub">
                            Pedidos de compra de materiais, insumos e equipamentos — pesquisa de preços, aprovação e lançamento no financeiro
                        </div>
                    </div>
                </div>

                <div className="solc-tabs">
                    {TABS.map(t => (
                        <button
                            key={t.id}
                            className={`solc-tab${tab === t.id ? ' active' : ''}`}
                            onClick={() => setTab(t.id)}
                        >
                            <i className={`ti ${t.icon}`} /> {t.label}
                        </button>
                    ))}
                </div>

                {tab === 'lista' && <SolicitacoesList {...shared} />}
                {tab === 'historico' && <HistoricoCompras {...shared} />}
                {tab === 'config' && isMaster && <ConfigSolicitacoes {...shared} />}
            </div>
        </div>
    );
}
