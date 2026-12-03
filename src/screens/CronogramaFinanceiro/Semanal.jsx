import React, { useEffect, useState } from 'react';
import { fetchWithAuth } from '../../auth/fetchWithAuth';
import { API_URL } from '../../config';
import Modal from '../../components/Modal/Modal';
import { formatCurrency } from '../../utils/format';
import { notify } from '../../utils/notify';
import DashboardHeader from '../Dashboard/components/DashboardHeader';
import './Semanal.css';

const MS_DIA = 86400000;
const SEMANAS_POR_PAGINA = 8;
const dataUTC = iso => new Date(`${iso}T00:00:00Z`);
const somarDias = (iso, dias) => new Date(+dataUTC(iso) + dias * MS_DIA).toISOString().slice(0, 10);
const segunda = iso => somarDias(iso, -((dataUTC(iso).getUTCDay() + 6) % 7));
const moeda = centavos => formatCurrency(centavos / 100);
const emReais = centavos => (centavos / 100).toFixed(2).replace('.', ',');
const dataBR = iso => iso.split('-').reverse().join('/');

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

function centavosAte(plano, semana) {
    const semanasDecorridas = (semana - +dataUTC(plano.inicio)) / (7 * MS_DIA) + 1;
    return Math.min(plano.total, Math.max(0, semanasDecorridas) * plano.semanal);
}

const rota = obraId => `${API_URL}/obras/${obraId}/cronograma-financeiro/semanal`;

async function lerResposta(res, mensagem) {
    const dados = await res.json().catch(() => null);
    if (!res.ok || !dados) throw new Error(dados?.erro || mensagem);
    return dados;
}

function EditorPrevisao({ servico, obraId, onClose, onSaved }) {
    const [inicio, setInicio] = useState(() => servico.previsao?.semana_inicio ||
        new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza' }).format(new Date()));
    const [valor, setValor] = useState(() => servico.previsao
        ? emReais(servico.previsao.valor_semanal_centavos) : '');
    const [salvando, setSalvando] = useState(false);
    const [confirmarRemocao, setConfirmarRemocao] = useState(false);
    const [erro, setErro] = useState('');
    const semanal = lerCentavos(valor);
    const semanaInicio = /^\d{4}-\d{2}-\d{2}$/.test(inicio) && Number.isFinite(+dataUTC(inicio))
        ? segunda(inicio) : null;
    const ultimaData = +dataUTC('9999-12-26');
    const podePrever = semanaInicio && semanal > 0 && semanal <= servico.total_centavos;
    const cabemSemanas = podePrever &&
        (+dataUTC(semanaInicio) + (Math.ceil(servico.total_centavos / semanal) - 1) * 7 * MS_DIA <= ultimaData);
    const previa = cabemSemanas ? dadosDoPlano(servico.total_centavos, semanaInicio, semanal) : null;

    async function salvar(method) {
        setSalvando(true);
        setErro('');
        try {
            const options = { method };
            if (method === 'PUT') {
                options.body = JSON.stringify({ semana_inicio: semanaInicio, valor_semanal_centavos: semanal });
            }
            const res = await fetchWithAuth(`${rota(obraId)}/servicos/${servico.id}`, options);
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
        if (!semanaInicio) return setErro('Informe uma data válida para o início.');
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
            {confirmarRemocao ? <p>Remover a previsão semanal deste serviço?</p> : (
            <form id="cfs-form" className="cfs-form" onSubmit={enviar}>
                <div className="cfs-form-total">
                    <span>Total do serviço</span><strong>{moeda(servico.total_centavos)}</strong>
                </div>
                <label>
                    Início da previsão
                    <input type="date" min="0001-01-01" max="9999-12-26" required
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
                        <span>De {dataBR(previa.inicio)} a {dataBR(somarDias(previa.fim, 6))}</span>
                        <span>Valor na última semana <strong>{moeda(previa.ultima)}</strong></span>
                    </div>
                )}
            </form>
            )}
            {erro && <p className="cfs-error" role="alert">{erro}</p>}
        </Modal>
    );
}

function CalendarioSemanal({ planos }) {
    const [deslocamento, setDeslocamento] = useState(0);
    if (!planos.length) return <p className="cfs-empty">Programe um serviço para gerar a previsão semanal.</p>;

    const inicio = planos.reduce((menor, plano) => menor < plano.inicio ? menor : plano.inicio, planos[0].inicio);
    const fim = planos.reduce((maior, plano) => maior > plano.fim ? maior : plano.fim, planos[0].fim);
    const quantidade = (+dataUTC(fim) - +dataUTC(inicio)) / (MS_DIA * 7) + 1;
    const pagina = Math.min(deslocamento, Math.floor((quantidade - 1) / SEMANAS_POR_PAGINA) * SEMANAS_POR_PAGINA);
    const semanas = Array.from({ length: Math.min(SEMANAS_POR_PAGINA, quantidade - pagina) }, (_, i) => {
        const inicioSemana = somarDias(inicio, (pagina + i) * 7);
        const instante = +dataUTC(inicioSemana);
        const valores = planos.map(plano => {
            const acumulado = centavosAte(plano, instante);
            return { id: plano.id, nome: plano.nome, acumulado, valor: acumulado - centavosAte(plano, instante - 7 * MS_DIA) };
        });
        return {
            inicio: inicioSemana,
            total: valores.reduce((soma, linha) => soma + linha.valor, 0),
            acumulado: valores.reduce((soma, linha) => soma + linha.acumulado, 0),
            servicos: valores.filter(linha => linha.valor > 0),
        };
    });
    return (
        <>
            <div className="cfs-weeks">
                {semanas.map(semana => (
                    <details key={semana.inicio} className="cfs-week">
                        <summary>
                            <i className="ti ti-chevron-right" aria-hidden="true" />
                            <span className="cfs-week-date">{dataBR(semana.inicio)} a {dataBR(somarDias(semana.inicio, 6))}</span>
                            <span><small>Na semana</small><strong>{moeda(semana.total)}</strong></span>
                            <span><small>Acumulado</small><strong>{moeda(semana.acumulado)}</strong></span>
                        </summary>
                        {semana.servicos.length ? (
                            <ul>
                                {semana.servicos.map(linha => (
                                    <li key={linha.id}><span>{linha.nome}</span><strong>{moeda(linha.valor)}</strong></li>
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

function PrevisaoDaObra({ obraId }) {
    const [resultado, setResultado] = useState(null);
    const [tentativa, setTentativa] = useState(0);
    const [edicao, setEdicao] = useState(null);
    const [aba, setAba] = useState('servicos');
    const [busca, setBusca] = useState('');

    useEffect(() => {
        const ctrl = new AbortController();
        fetchWithAuth(rota(obraId), { signal: ctrl.signal })
            .then(res => lerResposta(res, 'Não foi possível carregar os serviços desta obra.'))
            .then(dados => {
                if (!Array.isArray(dados.servicos)) throw new Error('Resposta inválida ao carregar serviços.');
                if (!ctrl.signal.aborted) setResultado({ servicos: dados.servicos });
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

    const { servicos } = resultado;
    if (!servicos.length) return <p className="cfs-empty">Esta obra ainda não tem serviços cadastrados.</p>;

    const planos = servicos.filter(s => s.previsao && s.total_centavos > 0).map(servico => ({
        id: servico.id,
        nome: servico.nome,
        ...dadosDoPlano(servico.total_centavos, servico.previsao.semana_inicio, servico.previsao.valor_semanal_centavos),
    }));
    const total = servicos.reduce((soma, servico) => soma + servico.total_centavos, 0);
    const programado = planos.reduce((soma, plano) => soma + plano.total, 0);
    const planoPorServico = new Map(planos.map(plano => [plano.id, plano]));
    const termo = busca.trim().toLocaleLowerCase('pt-BR');
    const exibidos = servicos.filter(s => s.nome.toLocaleLowerCase('pt-BR').includes(termo));

    function atualizar(servico) {
        setResultado({ servicos: servicos.map(item => item.id === servico.id ? servico : item) });
        setEdicao(null);
    }

    return (
        <>
            <dl className="cfs-totais">
                <div><dt>Total dos serviços</dt><dd>{moeda(total)}</dd></div>
                <div><dt>Total programado</dt><dd>{moeda(programado)}</dd></div>
                <div><dt>A programar</dt><dd>{moeda(total - programado)}</dd></div>
            </dl>
            <div className="cfs-tabs" aria-label="Visualização do cronograma">
                <button type="button" aria-pressed={aba === 'servicos'} onClick={() => setAba('servicos')}>Serviços</button>
                <button type="button" aria-pressed={aba === 'semanal'} onClick={() => setAba('semanal')}>Previsão semanal</button>
            </div>
            {aba === 'semanal' ? <CalendarioSemanal planos={planos} /> : (
                <section className="cfs-panel" aria-label="Serviços da obra">
                    <div className="cfs-panel-header">
                        <p>Valores de mão de obra e material cadastrados em cada serviço.</p>
                        <input type="search" aria-label="Buscar serviço" placeholder="Buscar serviço"
                            value={busca} onChange={e => setBusca(e.target.value)} />
                    </div>
                    {exibidos.length ? (
                        <ul className="cfs-services">
                            {exibidos.map(servico => {
                                const plano = planoPorServico.get(servico.id);
                                return (
                                    <li className="cfs-service" key={servico.id}>
                                        <div><strong>{servico.nome}</strong>
                                            <small>{plano ? `Início em ${dataBR(plano.inicio)}`
                                                : servico.total_centavos > 0 ? 'A programar' : 'Sem valor cadastrado'}</small>
                                        </div>
                                        <div><small>Valor total</small><strong>{moeda(servico.total_centavos)}</strong></div>
                                        <div><small>Valor semanal</small>
                                            <strong>{plano ? moeda(Math.min(plano.total, plano.semanal)) : '—'}</strong>
                                        </div>
                                        <button type="button" className="cfs-btn"
                                            aria-label={`${servico.previsao ? 'Editar' : 'Programar'} ${servico.nome}`}
                                            disabled={!servico.previsao && servico.total_centavos <= 0}
                                            onClick={() => setEdicao(servico)}>
                                            {servico.previsao ? 'Editar' : 'Programar'}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    ) : <p className="cfs-empty">Nenhum serviço encontrado.</p>}
                </section>
            )}
            {edicao && <EditorPrevisao servico={edicao} obraId={obraId}
                onClose={() => setEdicao(null)} onSaved={atualizar} />}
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
