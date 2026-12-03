import React, { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { fetchWithAuth } from '../../auth/fetchWithAuth';
import { API_URL } from '../../config';
import Modal from '../../components/Modal/Modal';
import { formatCurrency } from '../../utils/format';
import { notify } from '../../utils/notify';
import DashboardHeader from '../Dashboard/components/DashboardHeader';
import CompartilharCronograma from './CompartilharCronograma';
import GrupoServicos from './GrupoServicos';
import CalendarioSemanal from './CalendarioSemanal';
import LancamentosPrevisao from './LancamentosPrevisao';
import { DATA_LIMITE, agruparDesembolsos, dataBR, dataValida } from './datasCronograma';
import './Semanal.css';

const moeda = centavos => formatCurrency(centavos / 100);
const emReais = centavos => (centavos / 100).toFixed(2).replace('.', ',');

function lerCentavos(texto) {
    let valor = texto.trim();
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(valor)) valor = valor.replaceAll('.', '');
    const partes = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(valor);
    if (!partes) return null;
    const centavos = Number(partes[1]) * 100 + Number((partes[2] ?? '').padEnd(2, '0'));
    return Number.isSafeInteger(centavos) ? centavos : null;
}

const rota = obraId => `${API_URL}/obras/${obraId}/cronograma-financeiro/semanal`;
const chaveDoItem = item => `${item.servico_ids ? 'grupo' : 'servico'}-${item.id}`;

async function lerResposta(res, mensagem) {
    const dados = await res.json().catch(() => null);
    if (!res.ok || !dados) throw new Error(dados?.erro || mensagem);
    return dados;
}

function EditorDesembolso({ item, desembolso, limite, endpoint, onClose, onSaved }) {
    const [data, setData] = useState(desembolso?.data ?? '');
    const [valor, setValor] = useState(desembolso ? emReais(desembolso.valor_centavos) : '');
    const [salvando, setSalvando] = useState(false);
    const [confirmarRemocao, setConfirmarRemocao] = useState(false);
    const [erro, setErro] = useState('');
    const centavos = lerCentavos(valor);
    const disponivel = limite + (desembolso?.valor_centavos ?? 0);
    const valorValido = centavos > 0 && centavos <= disponivel;

    async function salvar(method) {
        setSalvando(true);
        setErro('');
        try {
            const options = { method };
            if (method !== 'DELETE') {
                options.body = JSON.stringify({
                    tipo: item.servico_ids ? 'grupo' : 'servico',
                    item_id: item.id,
                    data,
                    valor_centavos: centavos,
                });
            }
            const url = desembolso ? `${endpoint}/${desembolso.id}` : endpoint;
            const res = await fetchWithAuth(url, options);
            onSaved(await lerResposta(res, 'Não foi possível atualizar o desembolso.'));
            notify.success(method === 'DELETE' ? 'Desembolso removido.' : 'Desembolso salvo.');
        } catch (error) {
            setErro(error.message);
        } finally {
            setSalvando(false);
        }
    }

    function enviar(event) {
        event.preventDefault();
        if (!dataValida(data)) return setErro('Informe a data do desembolso.');
        if (!valorValido) return setErro('Informe um valor positivo até o saldo disponível.');
        return salvar(desembolso ? 'PUT' : 'POST');
    }

    return (
        <Modal isOpen id="previsao-semanal" width="small" title={desembolso ? 'Editar desembolso' : 'Programar desembolso'}
            subtitle={item.nome} onClose={salvando ? () => {} : onClose}
            footer={confirmarRemocao ? <>
                <button type="button" className="cfs-btn" disabled={salvando}
                    onClick={() => { setConfirmarRemocao(false); setErro(''); }}>Cancelar</button>
                <button type="button" className="cfs-btn cfs-btn--danger" disabled={salvando} onClick={() => salvar('DELETE')}>
                    {salvando ? 'Removendo…' : 'Confirmar remoção'}
                </button>
            </> : <>
                {desembolso && (
                    <button type="button" className="cfs-btn cfs-btn--danger" disabled={salvando}
                        onClick={() => { setConfirmarRemocao(true); setErro(''); }}>
                        Remover desembolso
                    </button>
                )}
                <button type="submit" className="cfs-btn cfs-btn--primary" form="cfs-form" disabled={salvando}>
                    {salvando ? 'Salvando…' : 'Salvar desembolso'}
                </button>
            </>}
        >
            {confirmarRemocao ? <p>Remover o desembolso de {dataBR(desembolso.data)}?</p> : (
                <form id="cfs-form" className="cfs-form" onSubmit={enviar}>
                    <div className="cfs-form-total">
                        <span>{desembolso ? 'Limite para este desembolso' : 'Saldo disponível para programar'}</span>
                        <strong>{moeda(disponivel)}</strong>
                    </div>
                    <label>
                        Data do desembolso
                        <input type="date" min="0001-01-01" max={DATA_LIMITE} required
                            value={data} disabled={salvando} onChange={event => setData(event.target.value)} />
                    </label>
                    <label>
                        Valor do desembolso (R$)
                        <input type="text" inputMode="decimal" required maxLength={24} placeholder="0,00"
                            value={valor} disabled={salvando} onChange={event => setValor(event.target.value)} />
                    </label>
                    {valorValido && <p className="cfs-preview" role="status">
                        Saldo após este desembolso <strong>{moeda(disponivel - centavos)}</strong>
                    </p>}
                </form>
            )}
            {erro && <p className="cfs-error" role="alert">{erro}</p>}
        </Modal>
    );
}

function ListaServicos({ itens, nomesDosServicos, onProgramar, onEditarGrupo }) {
    const [busca, setBusca] = useState('');
    const termo = busca.trim().toLocaleLowerCase('pt-BR');
    const exibidos = itens.filter(item => item.nome.toLocaleLowerCase('pt-BR').includes(termo));
    return (
        <>
            <div className="cfs-panel-header">
                <input type="search" aria-label="Buscar serviço ou grupo" placeholder="Buscar serviço ou grupo"
                    value={busca} onChange={event => setBusca(event.target.value)} />
            </div>
            {exibidos.length ? (
                <ul className="cfs-services">
                    {exibidos.map(item => (
                        <li key={chaveDoItem(item)}>
                            <div className="cfs-service">
                                <div>
                                    <strong>{item.nome}</strong>
                                    {item.pago_centavos > 0 && <small>{moeda(item.pago_centavos)} já pagos</small>}
                                </div>
                                <div><small>Saldo a programar</small><strong>{moeda(item.residual_centavos)}</strong></div>
                                <div><small>Programado</small>
                                    <strong>{moeda(item.programado_centavos + (item.programado_nos_servicos_centavos ?? 0))}</strong>
                                </div>
                                <button type="button" className="cfs-btn" aria-haspopup="dialog"
                                    aria-label={`Programar ${item.nome}`}
                                    disabled={item.residual_centavos <= 0} onClick={() => onProgramar(item)}>
                                    Programar
                                </button>
                            </div>
                            {item.desembolsos.length > 0 && (
                                <div className="cfs-group-actions">
                                    <details className="cfs-desembolsos-do-item">
                                        <summary>Desembolsos de {item.nome}</summary>
                                        <ul>
                                            {item.desembolsos.map(desembolso => (
                                                <li key={desembolso.id}>
                                                    <span>{dataBR(desembolso.data)} · {moeda(desembolso.valor_centavos)}</span>
                                                    <button type="button" className="cfs-btn" aria-haspopup="dialog"
                                                        aria-label={`Editar desembolso de ${item.nome} em ${dataBR(desembolso.data)}`}
                                                        onClick={() => onProgramar(item, desembolso)}>Editar</button>
                                                </li>
                                            ))}
                                        </ul>
                                    </details>
                                </div>
                            )}
                            {item.servico_ids && (
                                <div className="cfs-group-actions">
                                    <details>
                                        <summary>{item.servico_ids.length} itens agrupados</summary>
                                        <ul>
                                            {item.servico_ids.map(id => <li key={id}>{nomesDosServicos.get(id)}</li>)}
                                        </ul>
                                    </details>
                                    <button type="button" className="cfs-btn" aria-label={`Editar grupo ${item.nome}`}
                                        aria-haspopup="dialog" onClick={() => onEditarGrupo(item)}>Editar grupo</button>
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            ) : <p className="cfs-empty">Nenhum serviço ou grupo encontrado.</p>}
        </>
    );
}

function PrevisaoDaObra({ obraId }) {
    const [resultado, setResultado] = useState(null);
    const [tentativa, setTentativa] = useState(0);
    const [dialogo, setDialogo] = useState(null);
    const [aba, setAba] = useState('servicos');

    useEffect(() => {
        const ctrl = new AbortController();
        fetchWithAuth(rota(obraId), { signal: ctrl.signal })
            .then(res => lerResposta(res, 'Não foi possível carregar os serviços desta obra.'))
            .then(dados => {
                if (!Array.isArray(dados.servicos)) throw new Error('Resposta inválida ao carregar serviços.');
                if (!ctrl.signal.aborted) setResultado({ servicos: dados.servicos, grupos: dados.grupos ?? [] });
            })
            .catch(erro => {
                if (!ctrl.signal.aborted) setResultado({ erro: erro.message });
            });
        return () => ctrl.abort();
    }, [obraId, tentativa]);

    if (!resultado) return <p className="cfs-empty" role="status">Carregando serviços…</p>;
    if (resultado.erro) return <div className="cfs-empty">
        <p className="cfs-error" role="alert">{resultado.erro}</p>
        <button type="button" className="cfs-btn" onClick={() => {
            setResultado(null);
            setTentativa(v => v + 1);
        }}>Tentar novamente</button>
    </div>;

    const { servicos, grupos } = resultado;
    if (!servicos.length) return <p className="cfs-empty">Esta obra ainda não tem serviços cadastrados.</p>;

    const idsAgrupados = new Set(grupos.flatMap(grupo => grupo.servico_ids));
    const itens = [...grupos, ...servicos.filter(servico => !idsAgrupados.has(servico.id))];
    const nomesDosServicos = new Map(servicos.map(servico => [servico.id, servico.nome]));
    const linhas = [...servicos, ...grupos].flatMap(item => item.desembolsos
        .filter(desembolso => desembolso.valor_centavos > 0)
        .map(desembolso => ({ ...desembolso, nome: item.nome, item })));
    const total = servicos.reduce((soma, servico) => soma + servico.saldo_centavos, 0);
    const programado = linhas.reduce((soma, desembolso) => soma + desembolso.valor_centavos, 0);
    const semanas = agruparDesembolsos(linhas);
    const temSemanas = semanas.length > 0;
    const item = dialogo?.item;
    const grupoDoItem = item && !item.servico_ids && grupos.find(grupo => grupo.servico_ids.includes(item.id));
    const limite = grupoDoItem ? Math.min(item.residual_centavos, grupoDoItem.residual_centavos) : item?.residual_centavos;
    const abrirPrevisao = (item, desembolso) => setDialogo({ tipo: 'previsao', item, desembolso });
    const abrirGrupo = item => setDialogo({ tipo: 'grupo', item });
    const fechar = () => setDialogo(null);

    function atualizarGrupo(atualizado) {
        const lista = atualizado.servico_ids ? 'grupos' : 'servicos';
        setResultado(atual => ({
            ...atual,
            [lista]: atual[lista].some(registro => registro.id === atualizado.id)
                ? atual[lista].map(registro => registro.id === atualizado.id ? atualizado : registro)
                : [...atual[lista], atualizado],
        }));
        fechar();
    }

    async function salvarGrupo(dados) {
        const url = `${rota(obraId)}/grupos${item ? `/${item.id}` : ''}`;
        const res = await fetchWithAuth(url, { method: item ? 'PUT' : 'POST', body: JSON.stringify(dados) });
        atualizarGrupo(await lerResposta(res, 'Não foi possível salvar o grupo.'));
        notify.success(item ? 'Grupo atualizado.' : 'Grupo criado.');
    }

    async function desagrupar() {
        const res = await fetchWithAuth(`${rota(obraId)}/grupos/${item.id}`, { method: 'DELETE' });
        if (!res.ok) await lerResposta(res, 'Não foi possível desagrupar os itens.');
        setResultado(atual => ({ ...atual, grupos: atual.grupos.filter(grupo => grupo.id !== item.id) }));
        fechar();
        notify.success('Itens desagrupados.');
    }

    return (
        <>
            <dl className="cfs-totais">
                <div><dt>Saldo dos serviços</dt><dd>{moeda(total)}</dd></div>
                <div><dt>Total programado</dt><dd>{moeda(programado)}</dd></div>
                <div><dt>A programar</dt><dd>{moeda(total - programado)}</dd></div>
            </dl>
            <div className="cfs-toolbar">
                <div className="cfs-tabs" role="group" aria-label="Visualização do cronograma">
                    <button type="button" aria-pressed={aba === 'servicos'} onClick={() => setAba('servicos')}>Serviços</button>
                    <button type="button" aria-pressed={aba === 'semanal'} onClick={() => setAba('semanal')}>Previsão semanal</button>
                </div>
                <div className="cfs-toolbar-actions">
                    {temSemanas && <button type="button" className="cfs-btn" aria-haspopup="dialog"
                        onClick={() => setDialogo({ tipo: 'pdf' })}>
                        <i className="ti ti-file-type-pdf" aria-hidden="true" /> Compartilhar PDF
                    </button>}
                    <button type="button" className="cfs-btn" aria-haspopup="dialog" onClick={() => abrirGrupo()}>
                        <i className="ti ti-layers-intersect" aria-hidden="true" /> Agrupar itens
                    </button>
                    {aba === 'semanal' && (
                        <button type="button" className="cfs-btn cfs-btn--primary" aria-haspopup="dialog"
                            onClick={() => setDialogo({ tipo: 'seletor' })}>
                            <i className="ti ti-plus" aria-hidden="true" /> Programar desembolso
                        </button>
                    )}
                </div>
            </div>
            {aba === 'semanal' ? (
                temSemanas ? <CalendarioSemanal semanas={semanas}
                    onEditar={linha => abrirPrevisao(linha.item, linha)} />
                    : <p className="cfs-empty">Escolha um serviço ou grupo para programar o primeiro desembolso.</p>
            ) : (
                <section className="cfs-panel" aria-label="Serviços da obra">
                    <ListaServicos itens={itens} nomesDosServicos={nomesDosServicos}
                        onProgramar={abrirPrevisao} onEditarGrupo={abrirGrupo} />
                </section>
            )}
            {dialogo?.tipo === 'seletor' && (
                <Modal isOpen id="cfs-seletor" width="large" scrollBody
                    title="Escolher serviço ou grupo" onClose={fechar}>
                    <ListaServicos itens={itens} nomesDosServicos={nomesDosServicos}
                        onProgramar={abrirPrevisao} onEditarGrupo={abrirGrupo} />
                </Modal>
            )}
            {dialogo?.tipo === 'pdf' && temSemanas && (
                <CompartilharCronograma endpoint={`${rota(obraId)}/pdf`} obraId={obraId} semanas={semanas} onClose={fechar} />
            )}
            {dialogo?.tipo === 'grupo' && (
                <GrupoServicos grupo={item} onClose={fechar} onSave={salvarGrupo} onRemove={desagrupar}
                    servicos={servicos.filter(servico => !idsAgrupados.has(servico.id) || item?.servico_ids.includes(servico.id))} />
            )}
            {dialogo?.tipo === 'previsao' && (
                <EditorDesembolso item={item} desembolso={dialogo.desembolso} limite={limite}
                    endpoint={`${rota(obraId)}/desembolsos`} onClose={fechar} onSaved={dados => {
                        setResultado(dados);
                        setAba('semanal');
                        fechar();
                    }} />
            )}
        </>
    );
}

export default function CronogramaFinanceiroSemanal() {
    const { onBackToSelector } = useAuth();
    const [resultado, setResultado] = useState(null);
    const [tentativa, setTentativa] = useState(0);
    const [obraId, setObraId] = useState(() => new URLSearchParams(window.location.search).get('projeto') || '');
    const [fonte, setFonte] = useState(() => {
        const params = new URLSearchParams(window.location.search);
        return params.get('fonte') || (params.has('page') ? 'servicos' : 'financeiro');
    });
    const financeira = fonte === 'financeiro';

    useEffect(() => {
        const ctrl = new AbortController();
        fetchWithAuth(`${API_URL}/obras?mostrar_concluidas=true&incluir_arquivadas=true`, { signal: ctrl.signal })
            .then(res => lerResposta(res, 'Não foi possível carregar as obras.'))
            .then(dados => {
                const obras = Array.isArray(dados) ? dados : dados.obras;
                if (!Array.isArray(obras)) throw new Error('Resposta inválida ao carregar obras.');
                if (!ctrl.signal.aborted) setResultado({ obras });
            })
            .catch(erro => {
                if (!ctrl.signal.aborted) setResultado({ erro: erro.message });
            });
        return () => ctrl.abort();
    }, [tentativa]);

    const obras = resultado?.obras ?? [];
    const obraSelecionada = obras.find(obra => String(obra.id) === obraId);

    function atualizarFiltro(origem, id) {
        const url = new URL(window.location.href);
        url.searchParams.set('page', 'cronograma-financeiro');
        url.searchParams.set('fonte', origem);
        if (id) url.searchParams.set('projeto', id);
        else url.searchParams.delete('projeto');
        window.history.replaceState(window.history.state, '', url);
        setFonte(origem);
        setObraId(id);
    }

    return (
        <div className="db-root">
            <DashboardHeader />
            <main className="cfs-root">
                <button type="button" onClick={onBackToSelector} className="cfs-back">
                    <i className="ti ti-arrow-left" aria-hidden="true" /> Painel principal
                </button>
                <div className="cfs-header ob-pagehead">
                    <div>
                        <h1>Previsão financeira</h1>
                        <p>Organize os desembolsos da semana com os lançamentos do Financeiro ou os serviços das obras.</p>
                    </div>
                    <label>
                        Obra
                        <select value={obraSelecionada ? obraId : ''} disabled={!obras.length}
                            onChange={event => atualizarFiltro(fonte, event.target.value)}>
                            <option value="">{financeira ? 'Todas as obras' : 'Selecione uma obra'}</option>
                            {obras.map(obra => (
                                <option key={obra.id} value={obra.id}>
                                    {obra.nome}{obra.arquivada ? ' (arquivada)' : obra.concluida ? ' (concluída)' : ''}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>
                <nav className="cfs-tabs cfs-fontes" aria-label="Fonte da previsão financeira">
                    <button type="button" aria-pressed={financeira}
                        onClick={() => atualizarFiltro('financeiro', obraId)}>Lançamentos do Financeiro</button>
                    <button type="button" aria-pressed={!financeira}
                        onClick={() => atualizarFiltro('servicos', obraId)}>Serviços das obras</button>
                </nav>
                {!resultado && <p className="cfs-empty" role="status">Carregando obras…</p>}
                {resultado?.erro && <div className="cfs-empty">
                    <p className="cfs-error" role="alert">{resultado.erro}</p>
                    <button type="button" className="cfs-btn" onClick={() => {
                        setResultado(null);
                        setTentativa(v => v + 1);
                    }}>Tentar novamente</button>
                </div>}
                {resultado?.obras && !obras.length && <p className="cfs-empty">Nenhuma obra disponível.</p>}
                {financeira && obras.length > 0 && <LancamentosPrevisao
                    key={obraSelecionada?.id ?? 'todas'} obraId={obraSelecionada?.id} />}
                {!financeira && obras.length > 0 && !obraSelecionada &&
                    <p className="cfs-empty">Selecione a obra para montar o cronograma financeiro dos serviços.</p>}
                {!financeira && obraSelecionada && <PrevisaoDaObra key={obraId} obraId={obraId} />}
            </main>
        </div>
    );
}
