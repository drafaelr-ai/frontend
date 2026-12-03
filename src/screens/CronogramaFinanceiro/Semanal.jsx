import React, { useEffect, useState } from 'react';
import { fetchWithAuth } from '../../auth/fetchWithAuth';
import { API_URL } from '../../config';
import Modal from '../../components/Modal/Modal';
import { formatCurrency } from '../../utils/format';
import { notify } from '../../utils/notify';
import DashboardHeader from '../Dashboard/components/DashboardHeader';
import CompartilharCronograma from './CompartilharCronograma';
import GrupoServicos from './GrupoServicos';
import { DATA_LIMITE, MS_DIA, MS_SEMANA, dataBR, dataUTC, dataValida, fimDaSemana, periodoCronograma, somarDias } from './datasCronograma';
import './Semanal.css';

const SEMANAS_POR_PAGINA = 8;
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

function dadosDoPlano(total, inicio, semanal) {
    const semanas = Math.ceil(total / semanal);
    return {
        inicio,
        fim: somarDias(inicio, (semanas - 1) * 7),
        semanas,
        ultima: total - (semanas - 1) * semanal,
        total,
        semanal,
    };
}

function parcelasAte(plano, instante) {
    const semanasDecorridas = Math.floor((instante - +dataUTC(plano.inicio)) / MS_SEMANA) + 1;
    return Math.max(0, Math.min(plano.semanas, semanasDecorridas));
}

const rota = obraId => `${API_URL}/obras/${obraId}/cronograma-financeiro/semanal`;
const chaveDoItem = item => `${item.servico_ids ? 'grupo' : 'servico'}-${item.id}`;

async function lerResposta(res, mensagem) {
    const dados = await res.json().catch(() => null);
    if (!res.ok || !dados) throw new Error(dados?.erro || mensagem);
    return dados;
}

function EditorPrevisao({ servico, endpoint, temPrevisoesIndividuais, onClose, onSaved }) {
    const [inicio, setInicio] = useState(() => servico.previsao?.semana_inicio ||
        new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza' }).format(new Date()));
    const [valor, setValor] = useState(() => servico.previsao
        ? emReais(Math.min(servico.total_centavos, servico.previsao.valor_semanal_centavos)) : '');
    const [salvando, setSalvando] = useState(false);
    const [confirmarRemocao, setConfirmarRemocao] = useState(false);
    const [erro, setErro] = useState('');
    const semanal = lerCentavos(valor);
    const inicioValido = dataValida(inicio);
    const podePrever = inicioValido && semanal > 0 && semanal <= servico.total_centavos;
    const cabemSemanas = podePrever &&
        (+dataUTC(inicio) + (Math.ceil(servico.total_centavos / semanal) - 1) * MS_SEMANA <= +dataUTC(DATA_LIMITE));
    const previa = cabemSemanas ? dadosDoPlano(servico.total_centavos, inicio, semanal) : null;

    async function salvar(method) {
        setSalvando(true);
        setErro('');
        try {
            const options = { method };
            if (method === 'PUT') {
                options.body = JSON.stringify({ semana_inicio: inicio, valor_semanal_centavos: semanal });
            }
            const res = await fetchWithAuth(endpoint, options);
            const atualizado = await lerResposta(res, 'Não foi possível atualizar a previsão.');
            onSaved(atualizado);
            notify.success(method === 'DELETE' ? 'Previsão removida.' : 'Previsão salva.');
        } catch (error) {
            setErro(error.message);
        } finally {
            setSalvando(false);
        }
    }

    function enviar(event) {
        event.preventDefault();
        if (!inicioValido) return setErro('Informe uma data válida para o início.');
        if (!podePrever) return setErro('Informe um valor semanal positivo até o total do serviço.');
        if (!previa) return setErro('A previsão ultrapassa o limite de datas. Aumente o valor semanal.');
        return salvar('PUT');
    }

    return (
        <Modal isOpen id="previsao-semanal" width="small" title="Programar desembolso"
            subtitle={servico.nome} onClose={salvando ? () => {} : onClose}
            footer={confirmarRemocao ? <>
                <button type="button" className="cfs-btn" disabled={salvando} onClick={() => {
                    setConfirmarRemocao(false);
                    setErro('');
                }}>Cancelar</button>
                <button type="button" className="cfs-btn cfs-btn--danger" disabled={salvando} onClick={() => salvar('DELETE')}>
                    {salvando ? 'Removendo…' : 'Confirmar remoção'}
                </button>
            </> : <>
                {servico.previsao && (
                    <button type="button" className="cfs-btn cfs-btn--danger" disabled={salvando}
                        onClick={() => { setConfirmarRemocao(true); setErro(''); }}>
                        Remover previsão
                    </button>
                )}
                <button type="submit" className="cfs-btn cfs-btn--primary" form="cfs-form" disabled={salvando}>
                    {salvando ? 'Salvando…' : 'Salvar previsão'}
                </button>
            </>}
        >
            {confirmarRemocao ? (
                <p>{temPrevisoesIndividuais
                    ? 'Remover a previsão do grupo e retomar as previsões individuais salvas?'
                    : 'Remover esta previsão semanal?'}</p>
            ) : (
            <form id="cfs-form" className="cfs-form" onSubmit={enviar}>
                <div className="cfs-form-total">
                    <span>{servico.servico_ids ? 'Total do grupo' : 'Total do serviço'}</span><strong>{moeda(servico.total_centavos)}</strong>
                </div>
                {temPrevisoesIndividuais && <small>A previsão do grupo terá prioridade sobre as previsões individuais dos itens.</small>}
                <label>
                    Início da previsão
                    <input type="date" min="0001-01-01" max={DATA_LIMITE} required
                        value={inicio} disabled={salvando} onChange={e => setInicio(e.target.value)} />
                </label>
                <label>
                    Valor semanal (R$)
                    <input type="text" inputMode="decimal" required maxLength={24} placeholder="0,00"
                        value={valor} disabled={salvando} onChange={e => setValor(e.target.value)} />
                </label>
                {previa && (
                    <div className="cfs-preview" role="status">
                        <strong>{previa.semanas} {previa.semanas === 1 ? 'semana' : 'semanas'} de desembolso</strong>
                        <span>Primeiro desembolso em {dataBR(previa.inicio)}</span>
                        <span>Último desembolso em {dataBR(previa.fim)} de <strong>{moeda(previa.ultima)}</strong></span>
                    </div>
                )}
            </form>
            )}
            {erro && <p className="cfs-error" role="alert">{erro}</p>}
        </Modal>
    );
}

function CalendarioSemanal({ planos, periodo, onEditar }) {
    const [deslocamento, setDeslocamento] = useState(0);
    const { inicio, quantidade } = periodo;
    const pagina = Math.min(deslocamento, Math.floor((quantidade - 1) / SEMANAS_POR_PAGINA) * SEMANAS_POR_PAGINA);
    const semanas = Array.from({ length: Math.min(SEMANAS_POR_PAGINA, quantidade - pagina) }, (_, i) => {
        const inicioSemana = somarDias(inicio, (pagina + i) * 7);
        const fimSemana = fimDaSemana(inicioSemana);
        const antesDaSemana = +dataUTC(inicioSemana) - MS_DIA;
        const ateDomingo = +dataUTC(fimSemana);
        const valores = planos.map(plano => {
            const parcelas = parcelasAte(plano, ateDomingo);
            const acumulado = Math.min(plano.total, parcelas * plano.semanal);
            const anterior = Math.min(plano.total, parcelasAte(plano, antesDaSemana) * plano.semanal);
            const valor = acumulado - anterior;
            return { ...plano, acumulado, valor, data: valor > 0 ? somarDias(plano.inicio, (parcelas - 1) * 7) : null };
        });
        return {
            numero: pagina + i + 1,
            inicio: inicioSemana,
            fim: fimSemana,
            total: valores.reduce((soma, linha) => soma + linha.valor, 0),
            acumulado: valores.reduce((soma, linha) => soma + linha.acumulado, 0),
            servicos: valores.filter(linha => linha.valor > 0).sort((a, b) => a.data.localeCompare(b.data) || a.nome.localeCompare(b.nome)),
        };
    });
    return (
        <>
            <div className="cfs-weeks">
                {semanas.map(semana => (
                    <details key={semana.inicio} className="cfs-week">
                        <summary>
                            <i className="ti ti-chevron-right" aria-hidden="true" />
                            <span className="cfs-week-date">
                                <strong>Semana {semana.numero}</strong>
                                <small>{dataBR(semana.inicio)} a {dataBR(semana.fim)}</small>
                            </span>
                            <span><small>Na semana</small><strong>{moeda(semana.total)}</strong></span>
                            <span><small>Acumulado</small><strong>{moeda(semana.acumulado)}</strong></span>
                        </summary>
                        {semana.servicos.length ? (
                            <ul>
                                {semana.servicos.map(linha => (
                                    <li key={chaveDoItem(linha)}>
                                        <span>{linha.nome}<small>{dataBR(linha.data)}</small></span>
                                        <div className="cfs-week-actions">
                                            <strong>{moeda(linha.valor)}</strong>
                                            <button type="button" className="cfs-btn"
                                                aria-label={`Editar previsão de ${linha.nome}`} aria-haspopup="dialog"
                                                onClick={() => onEditar(linha)}>Editar</button>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        ) : <p className="cfs-empty">Sem desembolsos nesta semana.</p>}
                    </details>
                ))}
            </div>
            {quantidade > SEMANAS_POR_PAGINA && (
                <nav className="cfs-pagination" aria-label="Semanas da previsão">
                    <button className="cfs-btn" type="button" disabled={pagina === 0}
                        onClick={() => setDeslocamento(pagina - SEMANAS_POR_PAGINA)}>Anteriores</button>
                    <span>Semanas {pagina + 1}–{pagina + semanas.length} de {quantidade}</span>
                    <button className="cfs-btn" type="button" disabled={pagina + semanas.length >= quantidade}
                        onClick={() => setDeslocamento(pagina + SEMANAS_POR_PAGINA)}>Próximas</button>
                </nav>
            )}
        </>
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
                                    <small>{item.previsao ? `Início em ${dataBR(item.previsao.semana_inicio)}`
                                        : item.total_centavos > 0 ? 'A programar' : 'Sem valor cadastrado'}</small>
                                </div>
                                <div><small>Valor total</small><strong>{moeda(item.total_centavos)}</strong></div>
                                <div><small>Valor semanal</small>
                                    <strong>{item.previsao ? moeda(Math.min(item.total_centavos, item.previsao.valor_semanal_centavos)) : '—'}</strong>
                                </div>
                                <button type="button" className="cfs-btn" aria-haspopup="dialog"
                                    aria-label={`${item.previsao ? 'Editar' : 'Programar'} ${item.nome}`}
                                    disabled={!item.previsao && item.total_centavos <= 0} onClick={() => onProgramar(item)}>
                                    {item.previsao ? 'Editar' : 'Programar'}
                                </button>
                            </div>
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
    const idsComPrevisaoDeGrupo = new Set(grupos.filter(grupo => grupo.previsao).flatMap(grupo => grupo.servico_ids));
    const itens = [...grupos, ...servicos.filter(servico => !idsAgrupados.has(servico.id))];
    const nomesDosServicos = new Map(servicos.map(s => [s.id, s.nome]));
    const itensComPrevisao = [...grupos, ...servicos.filter(s => !idsComPrevisaoDeGrupo.has(s.id))];
    const planos = itensComPrevisao.filter(item => item.previsao && item.total_centavos > 0).map(item => ({
        ...item,
        ...dadosDoPlano(item.total_centavos, item.previsao.semana_inicio, item.previsao.valor_semanal_centavos),
    }));
    const total = servicos.reduce((soma, servico) => soma + servico.total_centavos, 0);
    const programado = planos.reduce((soma, plano) => soma + plano.total, 0);
    const periodo = periodoCronograma(planos);
    const item = dialogo?.item;
    const abrirPrevisao = item => setDialogo({ tipo: 'previsao', item });
    const abrirGrupo = item => setDialogo({ tipo: 'grupo', item });
    const fechar = () => setDialogo(null);

    function atualizar(atualizado) {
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
        atualizar(await lerResposta(res, 'Não foi possível salvar o grupo.'));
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
                <div><dt>Total dos serviços</dt><dd>{moeda(total)}</dd></div>
                <div><dt>Total programado</dt><dd>{moeda(programado)}</dd></div>
                <div><dt>A programar</dt><dd>{moeda(total - programado)}</dd></div>
            </dl>
            <div className="cfs-toolbar">
                <div className="cfs-tabs" role="group" aria-label="Visualização do cronograma">
                    <button type="button" aria-pressed={aba === 'servicos'} onClick={() => setAba('servicos')}>Serviços</button>
                    <button type="button" aria-pressed={aba === 'semanal'} onClick={() => setAba('semanal')}>Previsão semanal</button>
                </div>
                <div className="cfs-toolbar-actions">
                    {periodo && <button type="button" className="cfs-btn" aria-haspopup="dialog"
                        onClick={() => setDialogo({ tipo: 'pdf' })}>
                        <i className="ti ti-file-type-pdf" aria-hidden="true" /> Compartilhar PDF
                    </button>}
                    <button type="button" className="cfs-btn" aria-haspopup="dialog" onClick={() => abrirGrupo()}>
                        <i className="ti ti-layers-intersect" aria-hidden="true" /> Agrupar itens
                    </button>
                    {aba === 'semanal' && (
                        <button type="button" className="cfs-btn cfs-btn--primary" aria-haspopup="dialog"
                            onClick={() => setDialogo({ tipo: 'seletor' })}>
                            <i className="ti ti-plus" aria-hidden="true" /> {planos.length ? 'Programar desembolso' : 'Montar cronograma'}
                        </button>
                    )}
                </div>
            </div>
            {aba === 'semanal' ? (
                periodo ? <CalendarioSemanal planos={planos} periodo={periodo} onEditar={abrirPrevisao} />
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
            {dialogo?.tipo === 'pdf' && periodo && (
                <CompartilharCronograma endpoint={`${rota(obraId)}/pdf`} obraId={obraId} periodo={periodo} onClose={fechar} />
            )}
            {dialogo?.tipo === 'grupo' && (
                <GrupoServicos grupo={item} onClose={fechar} onSave={salvarGrupo} onRemove={desagrupar}
                    servicos={servicos.filter(servico => !idsAgrupados.has(servico.id) || item?.servico_ids.includes(servico.id))} />
            )}
            {dialogo?.tipo === 'previsao' && (
                <EditorPrevisao servico={item} onClose={fechar} onSaved={atualizar}
                    endpoint={`${rota(obraId)}${item.servico_ids ? `/grupos/${item.id}/previsao` : `/servicos/${item.id}`}`}
                    temPrevisoesIndividuais={item.servico_ids?.some(id => servicos.some(s => s.id === id && s.previsao))} />
            )}
        </>
    );
}

export default function CronogramaFinanceiroSemanal() {
    const [resultado, setResultado] = useState(null);
    const [tentativa, setTentativa] = useState(0);
    const [obraId, setObraId] = useState(() => new URLSearchParams(window.location.search).get('projeto') || '');

    useEffect(() => {
        const ctrl = new AbortController();
        fetchWithAuth(`${API_URL}/obras?incluir_arquivadas=true`, { signal: ctrl.signal })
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

    function escolherObra(event) {
        const id = event.target.value;
        const url = new URL(window.location.href);
        if (id) url.searchParams.set('projeto', id);
        else url.searchParams.delete('projeto');
        window.history.replaceState(window.history.state, '', url);
        setObraId(id);
    }

    return (
        <div className="db-root">
            <DashboardHeader />
            <main className="cfs-root">
                <a href={window.location.pathname} className="cfs-back">
                    <i className="ti ti-arrow-left" aria-hidden="true" /> Obras
                </a>
                <div className="cfs-header ob-pagehead">
                    <div>
                        <h1>Cronograma financeiro</h1>
                        <p>Planeje os desembolsos semanais dos serviços da obra.</p>
                    </div>
                    <label>
                        Obra
                        <select value={obraSelecionada ? obraId : ''} disabled={!obras.length} onChange={escolherObra}>
                            <option value="">Selecione uma obra</option>
                            {obras.map(obra => (
                                <option key={obra.id} value={obra.id}>
                                    {obra.nome}{obra.arquivada ? ' (arquivada)' : obra.concluida ? ' (concluída)' : ''}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>
                {!resultado && <p className="cfs-empty" role="status">Carregando obras…</p>}
                {resultado?.erro && <div className="cfs-empty">
                    <p className="cfs-error" role="alert">{resultado.erro}</p>
                    <button type="button" className="cfs-btn" onClick={() => {
                        setResultado(null);
                        setTentativa(v => v + 1);
                    }}>Tentar novamente</button>
                </div>}
                {resultado?.obras && !obras.length && <p className="cfs-empty">Nenhuma obra disponível.</p>}
                {obras.length > 0 && !obraSelecionada && <p className="cfs-empty">Selecione a obra para carregar seus serviços.</p>}
                {obraSelecionada && <PrevisaoDaObra key={obraId} obraId={obraId} />}
            </main>
        </div>
    );
}
