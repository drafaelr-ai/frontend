import React, { useState, useEffect, useMemo, useRef, useId } from 'react';
import { compressImages } from '../utils/imageCompression';
import { API_URL } from '../config';
import { notify, confirmDialog } from '../utils/notify';
import { logger } from '../utils/logger';
import { fetchWithAuth, fetchWithAuthTimeout } from '../auth/fetchWithAuth';

// Helper para formatar datas
const formatDate = (dateString) => {
    if (!dateString) return '-';
    const date = new Date(dateString + 'T00:00:00');
    return date.toLocaleDateString('pt-BR');
};

// Componente para carregar imagem sob demanda
const LazyImage = ({ imagemId, arquivoNome, legenda, onDelete, style }) => {
    const [imageData, setImageData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    
    const isPDF = arquivoNome && arquivoNome.toLowerCase().endsWith('.pdf');
    
    const loadImage = async () => {
        if (imageData || loading) return;
        setLoading(true);
        setError(null);
        
        try {
            const response = await fetchWithAuth(`${API_URL}/diario/imagens/${imagemId}`);
            if (!response.ok) throw new Error('Erro ao carregar imagem');
            const data = await response.json();
            setImageData(data.arquivo_base64);
        } catch (err) {
            logger.error('Erro ao carregar imagem:', err);
            setError('Erro ao carregar');
        } finally {
            setLoading(false);
        }
    };
    
    // Carregar automaticamente quando o componente montar
    useEffect(() => {
        loadImage();
    }, [imagemId]);
    
    if (loading) {
        return (
            <div style={{
                width: '100%',
                height: '200px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'var(--surface-muted)',
                borderRadius: '8px'
            }}>
                <span><i className="ti ti-loader-2" aria-hidden="true" /> Carregando...</span>
            </div>
        );
    }

    if (error) {
        return (
            <div style={{
                width: '100%',
                height: '200px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'var(--status-danger-bg)',
                borderRadius: '8px'
            }}>
                <span style={{ color: 'var(--status-danger-text)' }}><i className="ti ti-alert-circle" aria-hidden="true" /> {error}</span>
                <button onClick={loadImage} style={{ marginTop: '10px', padding: '5px 10px', cursor: 'pointer' }}>
                    <i className="ti ti-refresh" aria-hidden="true" /> Tentar novamente
                </button>
            </div>
        );
    }

    if (!imageData) {
        return (
            <div style={{
                width: '100%',
                height: '200px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'var(--surface-muted)',
                borderRadius: '8px',
                cursor: 'pointer'
            }} onClick={loadImage}>
                <span><i className="ti ti-camera" aria-hidden="true" /> Clique para carregar</span>
            </div>
        );
    }
    
    if (isPDF) {
        return (
            <div style={{
                width: '100%',
                height: '200px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'var(--surface-muted)',
                borderRadius: '8px',
                position: 'relative'
            }}>
                <i className="ti ti-file-type-pdf" aria-hidden="true" style={{ fontSize: '48px', marginBottom: '10px', color: 'var(--status-danger)' }} />
                <div style={{ fontSize: '0.9em', fontWeight: 'bold', textAlign: 'center', padding: '0 10px' }}>
                    {arquivoNome || 'Documento PDF'}
                </div>
                <a
                    href={`data:application/pdf;base64,${imageData}`}
                    download={arquivoNome || 'documento.pdf'}
                    style={{
                        marginTop: '10px',
                        padding: '5px 10px',
                        backgroundColor: 'var(--module-obras)',
                        color: 'var(--text-on-dark)',
                        borderRadius: '4px',
                        textDecoration: 'none',
                        fontSize: '0.85em'
                    }}
                >
                    <i className="ti ti-download" aria-hidden="true" /> Baixar
                </a>
                {onDelete && (
                    <button
                        onClick={onDelete}
                        style={{
                            position: 'absolute',
                            top: '5px',
                            right: '5px',
                            background: 'var(--status-danger)',
                            color: 'var(--text-on-dark)',
                            border: 'none',
                            borderRadius: '50%',
                            width: '30px',
                            height: '30px',
                            cursor: 'pointer'
                        }}
                    >
                        <i className="ti ti-trash" aria-hidden="true" />
                    </button>
                )}
            </div>
        );
    }

    return (
        <div style={{ position: 'relative', ...style }}>
            <img
                src={`data:image/jpeg;base64,${imageData}`}
                alt={legenda || arquivoNome || 'Imagem do diário'}
                style={{
                    width: '100%',
                    height: '200px',
                    objectFit: 'cover',
                    borderRadius: '8px'
                }}
            />
            {onDelete && (
                <button
                    onClick={onDelete}
                    style={{
                        position: 'absolute',
                        top: '5px',
                        right: '5px',
                        background: 'var(--status-danger)',
                        color: 'var(--text-on-dark)',
                        border: 'none',
                        borderRadius: '50%',
                        width: '30px',
                        height: '30px',
                        cursor: 'pointer'
                    }}
                >
                    <i className="ti ti-trash" aria-hidden="true" />
                </button>
            )}
            {legenda && (
                <div style={{ padding: '8px', fontSize: '0.9em', backgroundColor: 'var(--surface-card)' }}>
                    {legenda}
                </div>
            )}
        </div>
    );
};

// Limite da coluna legenda em models/diario_imagem.py (String(500)). Cortar
// aqui evita que um comentário longo vire 500 só na hora de enviar.
const MAX_COMENTARIO_FOTO = 500;

let sequenciaAnexo = 0;

// Preview local: o arquivo escolhido só vira URL na memória do navegador,
// nada sobe antes de a pessoa confirmar. Em ambiente sem createObjectURL
// (jsdom, WebView antigo) o anexo continua funcionando, só sem a miniatura.
const criarPreview = (arquivo) => {
    if (!arquivo.type?.startsWith('image/')) return null;
    try {
        return URL.createObjectURL(arquivo);
    } catch {
        return null;
    }
};

const soltarPreview = (preview) => {
    if (!preview) return;
    try { URL.revokeObjectURL(preview); } catch { /* nada a fazer */ }
};

const novoAnexo = (arquivo) => ({
    chave: `anexo-${++sequenciaAnexo}`,
    file: arquivo,
    legenda: '',
    preview: criarPreview(arquivo)
});

const DiarioAnexos = ({ arquivos, setArquivos, disabled }) => {
    const cameraRef = useRef(null);
    const arquivosRef = useRef(null);

    // Cada preview segura o arquivo inteiro na memória do navegador até ser
    // revogado. Num diário de 18 fotos isso é dezenas de MB presos à toa.
    const listaRef = useRef(arquivos);
    listaRef.current = arquivos;
    useEffect(() => () => listaRef.current.forEach(a => soltarPreview(a.preview)), []);

    const adicionarArquivos = (e) => {
        const selecionados = Array.from(e.target.files);
        e.target.value = '';
        if (selecionados.length > 0) {
            setArquivos(prev => [...prev, ...selecionados.map(novoAnexo)]);
        }
    };

    const remover = (chave) => setArquivos(prev => prev.filter(anexo => {
        if (anexo.chave !== chave) return true;
        soltarPreview(anexo.preview);
        return false;
    }));

    const escreverComentario = (chave, texto) => setArquivos(prev => prev.map(
        anexo => anexo.chave === chave ? { ...anexo, legenda: texto } : anexo
    ));

    return (
        <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <button type="button" className="m-btn-secondary" disabled={disabled}
                    onClick={() => cameraRef.current?.click()}>
                    <i className="ti ti-camera" aria-hidden="true" /> Tirar foto
                </button>
                <button type="button" className="m-btn-secondary" disabled={disabled}
                    onClick={() => arquivosRef.current?.click()}>
                    <i className="ti ti-paperclip" aria-hidden="true" /> Escolher fotos ou PDFs
                </button>
                <input ref={cameraRef} type="file" accept="image/*" capture="environment"
                    aria-label="Foto da câmera" hidden disabled={disabled} onChange={adicionarArquivos} />
                <input ref={arquivosRef} type="file" accept="image/*,application/pdf" multiple
                    aria-label="Fotos ou PDFs do celular" hidden disabled={disabled} onChange={adicionarArquivos} />
            </div>
            {arquivos.length > 0 && (
                <ul style={{ display: 'grid', gap: '10px', listStyle: 'none', padding: 0, margin: '10px 0 0' }}>
                    {arquivos.map((anexo) => (
                        <li key={anexo.chave} style={{
                            display: 'flex', alignItems: 'flex-start', gap: '12px',
                            padding: '10px', borderRadius: 'var(--radius-md)',
                            background: 'var(--surface-subtle)', border: '1px solid var(--border-subtle)'
                        }}>
                            {anexo.preview ? (
                                <img src={anexo.preview} alt={`Prévia de ${anexo.file.name}`}
                                    style={{
                                        width: '96px', height: '96px', objectFit: 'cover',
                                        borderRadius: 'var(--radius-md)', flexShrink: 0,
                                        border: '1px solid var(--border-subtle)'
                                    }} />
                            ) : (
                                <div style={{
                                    width: '96px', height: '96px', flexShrink: 0,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    borderRadius: 'var(--radius-md)', background: 'var(--surface-muted)'
                                }}>
                                    <i className="ti ti-file-type-pdf" aria-hidden="true"
                                        style={{ fontSize: '32px', color: 'var(--status-danger)' }} />
                                </div>
                            )}
                            <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: '6px' }}>
                                <span style={{
                                    overflowWrap: 'anywhere', fontSize: 'var(--text-sm)',
                                    color: 'var(--text-secondary)'
                                }}>{anexo.file.name}</span>
                                <input
                                    type="text"
                                    value={anexo.legenda}
                                    maxLength={MAX_COMENTARIO_FOTO}
                                    disabled={disabled}
                                    aria-label={`Comentário de ${anexo.file.name}`}
                                    placeholder="Comentário desta foto (sai no PDF)"
                                    onChange={(e) => escreverComentario(anexo.chave, e.target.value)}
                                    style={{
                                        width: '100%', padding: '8px 10px', boxSizing: 'border-box',
                                        border: '1px solid var(--border-subtle)',
                                        borderRadius: 'var(--radius-md)', fontSize: 'var(--text-sm)',
                                        background: 'var(--surface-card)', color: 'var(--text-primary)'
                                    }}
                                />
                            </div>
                            <button type="button" className="m-btn-cancel" disabled={disabled}
                                aria-label={`Remover ${anexo.file.name}`}
                                onClick={() => remover(anexo.chave)}>
                                Remover
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
};

const enviarAnexos = async (entradaId, anexos) => {
    const pendentes = [];
    for (const anexo of anexos) {
        const arquivo = anexo.file;
        try {
            const [comprimido] = await compressImages([arquivo], {
                maxWidth: 1920, maxHeight: 1920, quality: 0.8
            });
            const base64 = comprimido?.base64?.split(',')[1];
            if (!base64) throw new Error('Arquivo vazio ou ilegível');
            const response = await fetchWithAuth(`${API_URL}/diario/${entradaId}/imagens`, {
                method: 'POST',
                body: JSON.stringify({
                    nome: comprimido.nome,
                    base64,
                    legenda: (anexo.legenda || '').trim()
                })
            });
            if (!response.ok) throw new Error('Erro ao enviar arquivo');
            soltarPreview(anexo.preview);
        } catch (err) {
            pendentes.push(anexo);
            logger.error('Erro ao enviar anexo do diário:', arquivo.name, err);
        }
    }
    return pendentes;
};

// --- MODAL PARA ADICIONAR/EDITAR ENTRADA ---
// O diário é do DIA: em cima ficam os campos do dia e embaixo as atividades,
// uma debaixo da outra. Cada atividade vira uma linha de diario_obra com os
// campos do dia repetidos — é o que permite abrir uma atividade sozinha e
// ainda saber de que dia ela é. O PDF agrupa de volta por data.

// Espelha MIN_DESCRICAO_DIARIO em routes/diario.py. O servidor é quem manda;
// isto aqui só evita a ida até ele para dizer o óbvio.
const MIN_DESCRICAO_DIA = 20;

// Foto é prova de serviço feito. Menos de três não conta história nenhuma —
// regra pedida pelo usuário. Vale só para atividade nova: entrada antiga não
// fica trancada por não ter fotos na época.
const MIN_FOTOS_ATIVIDADE = 3;

// Importação do planejamento desligada a pedido do usuário (10/12/2026). O
// código fica: a coluna diario_obra.planejamento_atividade_id, a rota
// /diario/atividades-planejadas e este campo continuam de pé, e religar é
// trocar este false por true. Entrada que já tem vínculo gravado o mantém ao
// ser editada — bloquear importação nova não é o mesmo que apagar o que já foi
// ligado.
const IMPORTAR_DO_PLANEJAMENTO = false;

let sequenciaAtividade = 0;

const ehFoto = (anexo) => !!anexo.file?.type?.startsWith('image/');

const fotosJaSalvas = (entrada) => (entrada?.fotos || []).filter(
    (foto) => !(foto.arquivo_nome || '').toLowerCase().endsWith('.pdf')
).length;

const novaAtividade = (entrada) => ({
    chave: `atividade-${++sequenciaAtividade}`,
    id: entrada?.id || null,
    titulo: entrada?.titulo || '',
    responsavel: entrada?.responsavel || '',
    observacoes: entrada?.observacoes || '',
    planejamento_atividade_id: entrada?.planejamento_atividade_id || '',
    anexos: [],
    jaTemFotos: fotosJaSalvas(entrada),
    aviso: null
});

// Campo de data com botão para abrir o calendário. O indicador nativo do
// <input type="date"> some ou vira um alvo de poucos pixels no WebView do
// Android, que é onde o diário é preenchido — daí o botão explícito.
const CampoData = ({ valor, aoMudar, rotulo, disabled, style }) => {
    const campoRef = useRef(null);

    const abrirCalendario = () => {
        const campo = campoRef.current;
        if (!campo) return;
        try {
            if (typeof campo.showPicker === 'function') {
                campo.showPicker();
                return;
            }
        } catch {
            // showPicker lança em WebView antigo e em campo fora da tela.
        }
        campo.focus();
        campo.click();
    };

    return (
        <div style={{ display: 'flex', gap: '6px', alignItems: 'stretch' }}>
            <input
                ref={campoRef}
                type="date"
                value={valor}
                aria-label={rotulo}
                disabled={disabled}
                onChange={(e) => aoMudar(e.target.value)}
                style={{ flex: 1, minWidth: 0, ...style }}
            />
            <button
                type="button"
                className="m-btn-secondary"
                disabled={disabled}
                aria-label={`Abrir calendário de ${rotulo}`}
                onClick={abrirCalendario}
                style={{ padding: '0 14px', flexShrink: 0 }}
            >
                <i className="ti ti-calendar" aria-hidden="true" />
            </button>
        </div>
    );
};

const DiarioFormModal = ({ entrada, obraId, onClose, onSave }) => {
    const [dia, setDia] = useState({
        data: entrada?.data || new Date().toISOString().split('T')[0],
        descricao: entrada?.descricao || '',
        clima: entrada?.clima || '',
        temperatura: entrada?.temperatura || '',
        equipe_presente: entrada?.equipe_presente || '',
        equipamentos_utilizados: entrada?.equipamentos_utilizados || ''
    });
    const [atividades, setAtividades] = useState(() => [novaAtividade(entrada)]);
    const [planejadas, setPlanejadas] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState(null);

    // Atividades do planejamento desta obra, para preencher sem digitar. Se a
    // obra não tem planejamento, ou a rota nega, o campo de texto continua
    // sendo o caminho — por isso a falha aqui é silenciosa.
    useEffect(() => {
        // Desligado: não adianta pedir a lista para um campo que não aparece.
        if (!IMPORTAR_DO_PLANEJAMENTO) return undefined;
        let vivo = true;
        (async () => {
            try {
                const resposta = await fetchWithAuth(
                    `${API_URL}/obras/${obraId}/diario/atividades-planejadas`);
                if (!resposta.ok) return;
                const dados = await resposta.json();
                if (vivo) setPlanejadas(Array.isArray(dados.atividades) ? dados.atividades : []);
            } catch (err) {
                logger.debug('Planejamento indisponível para o diário:', err);
            }
        })();
        return () => { vivo = false; };
    }, [obraId]);

    const mudarDia = (campo, valor) => setDia(prev => ({ ...prev, [campo]: valor }));

    const mudarAtividade = (chave, campo, valor) => setAtividades(prev => prev.map(
        atv => atv.chave === chave ? { ...atv, [campo]: valor } : atv));

    const setAnexosDe = (chave) => (atualiza) => setAtividades(prev => prev.map(
        atv => atv.chave !== chave ? atv : {
            ...atv,
            anexos: typeof atualiza === 'function' ? atualiza(atv.anexos) : atualiza
        }));

    // Importar do planejamento preenche, não trava: o título continua
    // editável depois, que é como o usuário pediu ("selecionar ou editar").
    const importarDoPlanejamento = (chave, valorId) => setAtividades(prev => prev.map(atv => {
        if (atv.chave !== chave) return atv;
        if (!valorId) return { ...atv, planejamento_atividade_id: '' };
        const escolhida = planejadas.find(p => String(p.id) === String(valorId));
        if (!escolhida) return atv;
        return {
            ...atv,
            planejamento_atividade_id: escolhida.id,
            titulo: escolhida.titulo || atv.titulo,
            responsavel: escolhida.responsavel || atv.responsavel
        };
    }));

    const adicionarAtividade = () => setAtividades(prev => [...prev, novaAtividade(null)]);

    const removerAtividade = (chave) => setAtividades(prev => {
        if (prev.length <= 1) return prev;
        return prev.filter(atv => {
            if (atv.chave !== chave) return true;
            atv.anexos.forEach(anexo => soltarPreview(anexo.preview));
            return false;
        });
    });

    const primeiroProblema = () => {
        if (!dia.data) return 'Escolha a data do diário.';
        if (dia.descricao.trim().length < MIN_DESCRICAO_DIA) {
            return `Descreva o dia com pelo menos ${MIN_DESCRICAO_DIA} caracteres.`;
        }
        for (let i = 0; i < atividades.length; i += 1) {
            const atv = atividades[i];
            const posicao = atividades.length > 1 ? ` ${i + 1}` : '';
            if (!atv.titulo.trim()) return `Informe a atividade${posicao}.`;
            if (atv.id) continue;   // entrada que já existe não é barrada por foto
            const fotos = atv.jaTemFotos + atv.anexos.filter(ehFoto).length;
            if (fotos < MIN_FOTOS_ATIVIDADE) {
                return `A atividade${posicao} precisa de pelo menos `
                    + `${MIN_FOTOS_ATIVIDADE} fotos — tem ${fotos}.`;
            }
        }
        return null;
    };

    const corpoDaAtividade = (atv) => ({
        ...dia,
        titulo: atv.titulo.trim(),
        responsavel: atv.responsavel.trim(),
        observacoes: atv.observacoes,
        planejamento_atividade_id: atv.planejamento_atividade_id || null
    });

    const handleSubmit = async (e) => {
        e.preventDefault();
        const problema = primeiroProblema();
        if (problema) {
            setError(problema);
            return;
        }

        setIsLoading(true);
        setError(null);

        const pendentes = [];
        let salvas = 0;

        for (const atv of atividades) {
            try {
                // Atividade que já tem id é atualizada. Sem isso, reenviar o
                // formulário depois de uma falha parcial duplicaria tudo que
                // já tinha entrado.
                const resposta = await fetchWithAuth(
                    atv.id ? `${API_URL}/diario/${atv.id}` : `${API_URL}/obras/${obraId}/diario`,
                    { method: atv.id ? 'PUT' : 'POST', body: JSON.stringify(corpoDaAtividade(atv)) }
                );

                if (!resposta.ok) {
                    const erro = await resposta.json().catch(() => ({}));
                    pendentes.push({ ...atv, aviso: erro.erro || 'Não foi possível salvar.' });
                    continue;
                }

                const dados = await resposta.json();
                const id = dados.entrada?.id || dados.id || atv.id;
                const naoEnviados = await enviarAnexos(id, atv.anexos);
                salvas += 1;
                if (naoEnviados.length > 0) {
                    pendentes.push({
                        ...atv, id, anexos: naoEnviados,
                        aviso: 'A atividade foi salva, mas estas fotos não subiram.'
                    });
                }
            } catch (err) {
                logger.error('Erro ao salvar atividade do diário:', err);
                pendentes.push({ ...atv, aviso: 'Não foi possível falar com o servidor.' });
            }
        }

        await onSave({ salvas });

        if (pendentes.length === 0) {
            setIsLoading(false);
            onClose();
            return;
        }

        setAtividades(pendentes);
        setError(
            salvas > 0
                ? `${salvas} atividade(s) salva(s). Revise as que ficaram abaixo e envie de novo.`
                : 'Nada foi salvo. Revise as atividades e tente de novo.'
        );
        setIsLoading(false);
    };

    const modalStyles = {
        overlay: {
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 1000,
            padding: '20px'
        },
        content: {
            background: 'var(--surface-card)',
            borderRadius: '20px',
            padding: '30px',
            maxWidth: '800px',
            width: '100%',
            maxHeight: '90vh',
            overflowY: 'auto',
            border: '1px solid var(--border-subtle)',
            boxShadow: 'var(--shadow-modal)'
        },
        formGroup: {
            marginBottom: '20px'
        },
        label: {
            display: 'block',
            marginBottom: '5px',
            fontWeight: 'bold',
            color: 'var(--text-primary)'
        },
        input: {
            width: '100%',
            padding: '10px',
            border: '1px solid var(--border-subtle)',
            borderRadius: '4px',
            fontSize: '14px',
            boxSizing: 'border-box'
        },
        textarea: {
            width: '100%',
            padding: '10px',
            border: '1px solid var(--border-subtle)',
            borderRadius: '4px',
            fontSize: '14px',
            minHeight: '100px',
            resize: 'vertical',
            boxSizing: 'border-box'
        },
        row: {
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '15px',
            marginBottom: '20px'
        },
        cartaoAtividade: {
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '16px',
            marginBottom: '16px',
            background: 'var(--surface-subtle)'
        },
        cabecalhoAtividade: {
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            marginBottom: '12px'
        },
        dica: {
            margin: '4px 0 0 0',
            fontSize: 'var(--text-xs)',
            color: 'var(--text-muted)'
        },
        buttonGroup: {
            display: 'flex',
            gap: '10px',
            justifyContent: 'flex-end',
            marginTop: '20px'
        }
    };

    const faltamDescricao = MIN_DESCRICAO_DIA - dia.descricao.trim().length;

    return (
        <div style={modalStyles.overlay} onClick={(e) => !isLoading && e.target === e.currentTarget && onClose()}>
            <div style={modalStyles.content}>
                <h2 style={{ marginTop: 0, color: 'var(--text-primary)' }}>
                    {entrada
                        ? <><i className="ti ti-pencil" aria-hidden="true" /> Editar Entrada</>
                        : <><i className="ti ti-plus" aria-hidden="true" /> Nova Entrada no Diário</>}
                </h2>

                <form onSubmit={handleSubmit}>
                    <div style={modalStyles.row}>
                        <div style={modalStyles.formGroup}>
                            <label style={modalStyles.label} htmlFor="diario-data">Data *</label>
                            <CampoData
                                valor={dia.data}
                                aoMudar={(valor) => mudarDia('data', valor)}
                                rotulo="Data do diário"
                                disabled={isLoading}
                                style={modalStyles.input}
                            />
                        </div>
                        <div style={modalStyles.formGroup}>
                            <label style={modalStyles.label} htmlFor="diario-clima">Clima</label>
                            <select
                                id="diario-clima"
                                value={dia.clima}
                                onChange={(e) => mudarDia('clima', e.target.value)}
                                style={modalStyles.input}
                                disabled={isLoading}
                            >
                                <option value="">Selecione...</option>
                                <option value="Ensolarado">Ensolarado</option>
                                <option value="Parcialmente nublado">Parcialmente nublado</option>
                                <option value="Nublado">Nublado</option>
                                <option value="Chuvoso">Chuvoso</option>
                            </select>
                        </div>
                    </div>

                    <div style={modalStyles.formGroup}>
                        <label style={modalStyles.label} htmlFor="diario-descricao">
                            Descrição do dia *
                        </label>
                        <textarea
                            id="diario-descricao"
                            value={dia.descricao}
                            onChange={(e) => mudarDia('descricao', e.target.value)}
                            style={modalStyles.textarea}
                            disabled={isLoading}
                            placeholder="Como foi o dia na obra: frentes abertas, impedimentos, visitas..."
                        />
                        <p style={modalStyles.dica}>
                            {faltamDescricao > 0
                                ? `Faltam ${faltamDescricao} caracteres para o mínimo de ${MIN_DESCRICAO_DIA}.`
                                : 'Descrição no tamanho mínimo.'}
                        </p>
                    </div>

                    <div style={modalStyles.row}>
                        <div style={modalStyles.formGroup}>
                            <label style={modalStyles.label} htmlFor="diario-temperatura">Temperatura</label>
                            <input
                                id="diario-temperatura"
                                type="text"
                                value={dia.temperatura}
                                onChange={(e) => mudarDia('temperatura', e.target.value)}
                                style={modalStyles.input}
                                disabled={isLoading}
                                placeholder="Ex: 28°C"
                            />
                        </div>
                        <div style={modalStyles.formGroup}>
                            <label style={modalStyles.label} htmlFor="diario-equipamentos">
                                Equipamentos Utilizados
                            </label>
                            <input
                                id="diario-equipamentos"
                                type="text"
                                value={dia.equipamentos_utilizados}
                                onChange={(e) => mudarDia('equipamentos_utilizados', e.target.value)}
                                style={modalStyles.input}
                                disabled={isLoading}
                                placeholder="Ex: Betoneira, Furadeira, Andaime"
                            />
                        </div>
                    </div>

                    <div style={modalStyles.formGroup}>
                        <label style={modalStyles.label} htmlFor="diario-equipe">Equipe Presente</label>
                        <textarea
                            id="diario-equipe"
                            value={dia.equipe_presente}
                            onChange={(e) => mudarDia('equipe_presente', e.target.value)}
                            style={{ ...modalStyles.textarea, minHeight: '60px' }}
                            disabled={isLoading}
                            placeholder="Ex: João (Pedreiro), Maria (Servente), Pedro (Eletricista)"
                        />
                    </div>

                    <h3 style={{ color: 'var(--text-primary)', marginBottom: '12px' }}>
                        <i className="ti ti-list-check" aria-hidden="true" /> Atividades do dia
                    </h3>

                    {atividades.map((atv, indice) => (
                        <fieldset key={atv.chave} style={modalStyles.cartaoAtividade}>
                            <div style={modalStyles.cabecalhoAtividade}>
                                <legend style={{ ...modalStyles.label, marginBottom: 0, padding: 0 }}>
                                    Atividade {indice + 1}
                                </legend>
                                {atividades.length > 1 && (
                                    <button
                                        type="button"
                                        className="m-btn-cancel"
                                        disabled={isLoading}
                                        aria-label={`Remover atividade ${indice + 1}`}
                                        onClick={() => removerAtividade(atv.chave)}
                                    >
                                        <i className="ti ti-trash" aria-hidden="true" /> Remover
                                    </button>
                                )}
                            </div>

                            {IMPORTAR_DO_PLANEJAMENTO && planejadas.length > 0 && (
                                <div style={modalStyles.formGroup}>
                                    <label style={modalStyles.label}
                                        htmlFor={`planejamento-${atv.chave}`}>
                                        Importar do planejamento
                                    </label>
                                    <select
                                        id={`planejamento-${atv.chave}`}
                                        value={atv.planejamento_atividade_id || ''}
                                        onChange={(e) => importarDoPlanejamento(atv.chave, e.target.value)}
                                        style={modalStyles.input}
                                        disabled={isLoading}
                                    >
                                        <option value="">Não importar — escrever abaixo</option>
                                        {planejadas.map(p => (
                                            <option key={p.id} value={p.id}>
                                                {p.etapa_nome ? `${p.etapa_nome} · ` : ''}{p.titulo}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div style={modalStyles.formGroup}>
                                <label style={modalStyles.label} htmlFor={`titulo-${atv.chave}`}>
                                    Atividade *
                                </label>
                                <input
                                    id={`titulo-${atv.chave}`}
                                    type="text"
                                    value={atv.titulo}
                                    onChange={(e) => mudarAtividade(atv.chave, 'titulo', e.target.value)}
                                    style={modalStyles.input}
                                    disabled={isLoading}
                                    placeholder="Ex: Concretagem da laje do 2º pavimento"
                                />
                            </div>

                            <div style={modalStyles.formGroup}>
                                <label style={modalStyles.label} htmlFor={`responsavel-${atv.chave}`}>
                                    Responsável
                                </label>
                                <input
                                    id={`responsavel-${atv.chave}`}
                                    type="text"
                                    value={atv.responsavel}
                                    maxLength={160}
                                    onChange={(e) => mudarAtividade(atv.chave, 'responsavel', e.target.value)}
                                    style={modalStyles.input}
                                    disabled={isLoading}
                                    placeholder="Quem tocou esta atividade"
                                />
                            </div>

                            <div style={modalStyles.formGroup}>
                                <label style={modalStyles.label} htmlFor={`observacoes-${atv.chave}`}>
                                    Observações
                                </label>
                                <textarea
                                    id={`observacoes-${atv.chave}`}
                                    value={atv.observacoes}
                                    onChange={(e) => mudarAtividade(atv.chave, 'observacoes', e.target.value)}
                                    style={{ ...modalStyles.textarea, minHeight: '70px' }}
                                    disabled={isLoading}
                                    placeholder="Problemas, retrabalho, material faltando..."
                                />
                            </div>

                            <div style={modalStyles.formGroup}>
                                <div style={modalStyles.label}>
                                    <i className="ti ti-paperclip" aria-hidden="true" /> Fotos desta atividade
                                </div>
                                <DiarioAnexos
                                    arquivos={atv.anexos}
                                    setArquivos={setAnexosDe(atv.chave)}
                                    disabled={isLoading}
                                />
                                <p style={modalStyles.dica}>
                                    {atv.id
                                        ? 'As fotos novas entram junto das que já estão nesta entrada.'
                                        : `Mínimo de ${MIN_FOTOS_ATIVIDADE} fotos — `
                                          + `${atv.anexos.filter(ehFoto).length} escolhida(s).`}
                                </p>
                            </div>

                            {atv.aviso && (
                                <p style={{ margin: 0, color: 'var(--status-danger)', fontSize: 'var(--text-sm)' }}>
                                    {atv.aviso}
                                </p>
                            )}
                        </fieldset>
                    ))}

                    <button
                        type="button"
                        className="m-btn-secondary"
                        onClick={adicionarAtividade}
                        disabled={isLoading}
                    >
                        <i className="ti ti-plus" aria-hidden="true" /> Adicionar atividade
                    </button>

                    {error && (
                        <div style={{ color: 'var(--status-danger)', margin: '15px 0', padding: '10px', backgroundColor: 'var(--status-danger-bg)', borderRadius: 'var(--radius-md)' }}>
                            {error}
                        </div>
                    )}

                    <div style={modalStyles.buttonGroup}>
                        <button
                            type="button"
                            onClick={onClose}
                            className="voltar-btn"
                            disabled={isLoading}
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            className="submit-btn"
                            disabled={isLoading}
                        >
                            {isLoading ? 'Salvando...' : entrada ? 'Atualizar' : 'Salvar diário do dia'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

// --- MODAL PARA VISUALIZAR DETALHES DA ENTRADA ---
const DiarioDetalhesModal = ({ entrada, onClose, onEdit, onDelete, onAddImage }) => {
    const [imageFiles, setImageFiles] = useState([]);
    const [isUploading, setIsUploading] = useState(false);

    const handleImageUpload = async () => {
        setIsUploading(true);
        try {
            const pendentes = await enviarAnexos(entrada.id, imageFiles);
            setImageFiles(pendentes);
            if (pendentes.length < imageFiles.length) {
                await onAddImage();
            }
            if (pendentes.length > 0) {
                notify.error('Alguns anexos não foram enviados. Tente novamente com os arquivos restantes.');
            } else {
                notify.success('Arquivos adicionados com sucesso!');
            }
        } finally {
            setIsUploading(false);
        }
    };

    const handleDeleteImage = async (imagemId) => {
        if (!await confirmDialog('Deseja realmente excluir esta imagem?', { danger: true, confirmText: 'Excluir' })) return;

        try {
            const response = await fetchWithAuth(`${API_URL}/diario/imagens/${imagemId}`, {
                method: 'DELETE'
            });

            if (!response.ok) {
                throw new Error('Erro ao excluir imagem');
            }

            notify.success('Imagem excluída com sucesso!');
            onAddImage(); // Recarrega os dados
        } catch (err) {
            notify.error('Erro ao excluir imagem: ' + err.message);
        }
    };

    const modalStyles = {
        overlay: {
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 1000,
            padding: '20px'
        },
        content: {
            background: 'var(--surface-card)',
            borderRadius: '20px',
            padding: '30px',
            maxWidth: '900px',
            width: '100%',
            maxHeight: '90vh',
            overflowY: 'auto',
            border: '1px solid var(--border-subtle)',
            boxShadow: 'var(--shadow-modal)'
        },
        section: {
            marginBottom: '20px',
            padding: '15px',
            backgroundColor: 'var(--surface-subtle)',
            borderRadius: '4px'
        },
        sectionTitle: {
            fontWeight: 'bold',
            color: 'var(--text-primary)',
            marginBottom: '10px',
            fontSize: '1.1em',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
        },
        imageGrid: {
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
            gap: '15px',
            marginTop: '15px'
        },
        imageCard: {
            position: 'relative',
            borderRadius: '8px',
            overflow: 'hidden',
            boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
        },
        image: {
            width: '100%',
            height: '200px',
            objectFit: 'cover'
        },
        deleteImageBtn: {
            position: 'absolute',
            top: '5px',
            right: '5px',
            backgroundColor: 'var(--status-danger)',
            color: 'var(--text-on-dark)',
            border: 'none',
            borderRadius: '4px',
            padding: '5px 10px',
            cursor: 'pointer',
            fontSize: '12px'
        },
        buttonGroup: {
            display: 'flex',
            gap: '10px',
            justifyContent: 'space-between',
            marginTop: '20px',
            flexWrap: 'wrap'
        }
    };

    return (
        <div style={modalStyles.overlay} onClick={(e) => !isUploading && e.target === e.currentTarget && onClose()}>
            <div style={modalStyles.content}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                    <h2 style={{ margin: 0, color: 'var(--text-primary)' }}>
                        <i className="ti ti-notes" aria-hidden="true" /> {entrada.titulo}
                    </h2>
                    <div style={{ fontSize: '0.9em', color: 'var(--text-muted)' }}>
                        {formatDate(entrada.data)}
                    </div>
                </div>

                {entrada.responsavel && (
                    <div style={modalStyles.section}>
                        <div style={modalStyles.sectionTitle}><i className="ti ti-user" aria-hidden="true" /> Responsável</div>
                        <div>{entrada.responsavel}</div>
                    </div>
                )}

                {entrada.descricao && (
                    <div style={modalStyles.section}>
                        <div style={modalStyles.sectionTitle}><i className="ti ti-file-description" aria-hidden="true" /> Descrição</div>
                        <div>{entrada.descricao}</div>
                    </div>
                )}

                {(entrada.clima || entrada.temperatura) && (
                    <div style={modalStyles.section}>
                        <div style={modalStyles.sectionTitle}><i className="ti ti-cloud" aria-hidden="true" /> Condições Climáticas</div>
                        <div>
                            {entrada.clima && <span><strong>Clima:</strong> {entrada.clima}</span>}
                            {entrada.clima && entrada.temperatura && <span> | </span>}
                            {entrada.temperatura && <span><strong>Temperatura:</strong> {entrada.temperatura}</span>}
                        </div>
                    </div>
                )}

                {entrada.atividades_realizadas && (
                    <div style={modalStyles.section}>
                        <div style={modalStyles.sectionTitle}><i className="ti ti-checklist" aria-hidden="true" /> Atividades Realizadas</div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{entrada.atividades_realizadas}</div>
                    </div>
                )}

                {entrada.equipe_presente && (
                    <div style={modalStyles.section}>
                        <div style={modalStyles.sectionTitle}><i className="ti ti-users" aria-hidden="true" /> Equipe Presente</div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{entrada.equipe_presente}</div>
                    </div>
                )}

                {entrada.materiais_utilizados && (
                    <div style={modalStyles.section}>
                        <div style={modalStyles.sectionTitle}><i className="ti ti-bricks" aria-hidden="true" /> Materiais Utilizados</div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{entrada.materiais_utilizados}</div>
                    </div>
                )}

                {entrada.equipamentos_utilizados && (
                    <div style={modalStyles.section}>
                        <div style={modalStyles.sectionTitle}><i className="ti ti-tool" aria-hidden="true" /> Equipamentos Utilizados</div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{entrada.equipamentos_utilizados}</div>
                    </div>
                )}

                {entrada.observacoes && (
                    <div style={modalStyles.section}>
                        <div style={modalStyles.sectionTitle}><i className="ti ti-message-circle" aria-hidden="true" /> Observações</div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{entrada.observacoes}</div>
                    </div>
                )}

                {/* Seção de Anexos */}
                <div style={modalStyles.section}>
                    <div style={modalStyles.sectionTitle}><i className="ti ti-paperclip" aria-hidden="true" /> Anexos (Fotos e PDFs)</div>

                    <div style={{ marginBottom: '15px', padding: '10px', backgroundColor: 'var(--surface-card)', borderRadius: '4px' }}>
                        <DiarioAnexos arquivos={imageFiles} setArquivos={setImageFiles} disabled={isUploading} />
                        {imageFiles.length > 0 && (
                            <button
                                type="button"
                                onClick={handleImageUpload}
                                disabled={isUploading}
                                className="submit-btn"
                                style={{ marginTop: '10px', padding: '8px 15px', fontSize: '0.9em' }}
                            >
                                {isUploading ? 'Enviando...' : `Enviar ${imageFiles.length} arquivo(s)`}
                            </button>
                        )}
                    </div>

                    {/* Grid de anexos existentes */}
                    {entrada.imagens && entrada.imagens.length > 0 ? (
                        <div style={modalStyles.imageGrid}>
                            {entrada.imagens.map(img => (
                                <div key={img.id} style={modalStyles.imageCard}>
                                    <LazyImage
                                        imagemId={img.id}
                                        arquivoNome={img.arquivo_nome}
                                        legenda={img.legenda}
                                        onDelete={() => handleDeleteImage(img.id)}
                                    />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px' }}>
                            Nenhum anexo adicionado
                        </div>
                    )}
                </div>

                <div style={modalStyles.buttonGroup}>
                    <button onClick={onClose} className="voltar-btn" disabled={isUploading}>
                        Fechar
                    </button>
                    <div style={{ display: 'flex', gap: '10px' }}>
                        <button onClick={() => onEdit(entrada)} disabled={isUploading} className="submit-btn" style={{ backgroundColor: 'var(--status-neutral)' }}>
                            <i className="ti ti-pencil" aria-hidden="true" /> Editar
                        </button>
                        <button onClick={() => onDelete(entrada.id)} disabled={isUploading} className="voltar-btn">
                            <i className="ti ti-trash" aria-hidden="true" /> Excluir
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

// --- COMPONENTE PRINCIPAL DO DIÁRIO ---
const DiarioObras = ({ obra, obraId, obraNome, onClose, embedded }) => {
    // Suporte a ambos formatos de props
    const obraData = obra || { id: obraId, nome: obraNome };
    
    const [entradas, setEntradas] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isFormModalOpen, setIsFormModalOpen] = useState(false);
    const [isDetalhesModalOpen, setIsDetalhesModalOpen] = useState(false);
    const [entradaSelecionada, setEntradaSelecionada] = useState(null);
    const [filtroData, setFiltroData] = useState('');
    const [diasRecolhidos, setDiasRecolhidos] = useState(() => new Set());
    const diarioId = useId();

    const alternarDia = (chave) => {
        setDiasRecolhidos(anteriores => {
            const atualizados = new Set(anteriores);
            if (atualizados.has(chave)) atualizados.delete(chave);
            else atualizados.add(chave);
            return atualizados;
        });
    };

    const carregarEntradas = async () => {
        // Verificar se obra existe antes de carregar
        if (!obraData?.id) {
            logger.debug('Obra não disponível ainda');
            setIsLoading(false);
            return;
        }
        
        try {
            setIsLoading(true);
            logger.debug('Carregando entradas da obra:', obraData.id);
            const response = await fetchWithAuth(`${API_URL}/obras/${obraData.id}/diario`);
            
            if (!response.ok) {
                throw new Error('Erro ao carregar diário');
            }

            const data = await response.json();
            logger.debug('Entradas recebidas:', data);
            
            // Garantir que data seja sempre um array
            // Backend pode retornar array direto ou objeto com propriedade 'entradas'
            let entradasArray = [];
            if (Array.isArray(data)) {
                entradasArray = data;
            } else if (data && Array.isArray(data.entradas)) {
                entradasArray = data.entradas;
            } else if (data && Array.isArray(data.data)) {
                entradasArray = data.data;
            }
            
            logger.debug('Entradas processadas (array):', entradasArray);
            setEntradas(entradasArray);
            setEntradaSelecionada(anterior => entradasArray.find(entrada => entrada.id === anterior?.id) || anterior);
        } catch (err) {
            logger.error('Erro ao carregar entradas:', err);
            notify.error('Erro ao carregar o diário: ' + err.message);
            setEntradas([]); // Garantir que entradas seja um array vazio em caso de erro
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (obraData?.id) {
            carregarEntradas();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [obraData?.id]);

    const handleSaveEntrada = async (novaEntrada) => {
        logger.debug('Entrada salva, recarregando lista...', novaEntrada);
        await carregarEntradas();
    };

    const handleDeleteEntrada = async (entradaId) => {
        if (!await confirmDialog('Deseja realmente excluir esta entrada?', { danger: true, confirmText: 'Excluir' })) return;

        try {
            const response = await fetchWithAuth(`${API_URL}/diario/${entradaId}`, {
                method: 'DELETE'
            });

            if (!response.ok) {
                throw new Error('Erro ao excluir entrada');
            }

            notify.success('Entrada excluída com sucesso!');
            carregarEntradas();
            setIsDetalhesModalOpen(false);
        } catch (err) {
            notify.error('Erro ao excluir entrada: ' + err.message);
        }
    };

    // Qual PDF está sendo gerado: a data do dia, ou 'tudo'. Montar o relatório
    // leva alguns segundos com muitas fotos, e sem este aviso a pessoa clica
    // de novo achando que não pegou.
    const [gerandoPdf, setGerandoPdf] = useState(null);

    const handleGerarRelatorio = async (dia) => {
        const alvo = dia || filtroData || 'tudo';
        if (gerandoPdf) return;
        setGerandoPdf(alvo);
        try {
            let url = `${API_URL}/obras/${obraData.id}/diario/relatorio`;

            const data = dia || filtroData;
            if (data) {
                url += `?data_inicio=${data}&data_fim=${data}`;
            }

            // Teto no cliente abaixo dos 120 s em que o gunicorn mata o worker:
            // assim a pessoa recebe uma frase explicando, em vez de a conexão
            // cair sozinha e virar "sem conexão com o servidor".
            const response = await fetchWithAuthTimeout(url, {}, 90000);

            if (!response.ok) {
                throw new Error('Erro ao gerar relatório');
            }

            const blob = await response.blob();
            const downloadUrl = window.URL.createObjectURL(blob);
            const nomeArquivo = `diario_${obraData.nome || 'obra'}_${data || new Date().toISOString().split('T')[0]}.pdf`;

            // Abrir é o que se espera de um relatório; o download fica como
            // reserva para quando a aba é bloqueada (popup blocker, WebView).
            const aba = window.open(downloadUrl, '_blank');
            if (!aba) {
                const a = document.createElement('a');
                a.href = downloadUrl;
                a.download = nomeArquivo;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            }

            // Revogar na hora fecharia a aba que acabou de abrir.
            setTimeout(() => window.URL.revokeObjectURL(downloadUrl), 60000);
        } catch (err) {
            if (err.name === 'AbortError') {
                notify.error('O relatório demorou demais para ficar pronto. '
                    + 'Gere o PDF de um dia por vez.');
            } else {
                notify.error('Erro ao gerar relatório: ' + err.message);
            }
        } finally {
            setGerandoPdf(null);
        }
    };

    // Um cartão por dia, não por atividade. O diário é do dia: as atividades
    // ("assoalho da piscina", "ferragem da rampa") são o que entra dentro dele,
    // e o relatório que sai é o do dia inteiro.
    const dias = useMemo(() => {
        const lista = Array.isArray(entradas) ? entradas : [];
        const porData = new Map();
        for (const entrada of lista) {
            if (filtroData && entrada.data !== filtroData) continue;
            const data = entrada.data || '';
            if (!porData.has(data)) porData.set(data, []);
            porData.get(data).push(entrada);
        }
        return [...porData.entries()]
            .sort(([a], [b]) => b.localeCompare(a))
            .map(([data, atividades]) => ({
                data,
                atividades,
                // A descrição é do dia e fica gravada igual em todas as
                // atividades dele. Mostrar uma vez no cabeçalho, e não em
                // cada linha, é o mesmo critério que o PDF usa.
                descricao: atividades[0]?.descricao || '',
                fotos: atividades.reduce((total, e) => total + (e.fotos?.length || 0), 0)
            }));
    }, [entradas, filtroData]);

    // Verificar se obra existe antes de renderizar
    if (!obraData?.id) {
        if (embedded) {
            return (
                <div style={{ padding: '30px', textAlign: 'center', background: 'var(--surface-card)' }}>
                    <p>Carregando dados da obra...</p>
                </div>
            );
        }
        return (
            <div style={{
                position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                backgroundColor: 'rgba(0, 0, 0, 0.5)',
                display: 'flex', justifyContent: 'center', alignItems: 'center',
                zIndex: 9999, padding: '20px'
            }}>
                <div style={{ background: 'var(--surface-card)', borderRadius: '20px', padding: '30px', textAlign: 'center' }}>
                    <p>Carregando dados da obra...</p>
                    <button onClick={onClose} className="voltar-btn">Fechar</button>
                </div>
            </div>
        );
    }

    // Conteúdo principal do diário
    const content = (
        <div style={{
            background: 'var(--surface-card)',
            borderRadius: 'var(--radius-xl)',
            padding: '20px',
            maxWidth: embedded ? '100%' : '1200px',
            width: '100%',
            maxHeight: embedded ? '100%' : '90vh',
            overflowY: 'auto',
            boxShadow: embedded ? 'none' : 'var(--shadow-modal)',
            border: embedded ? 'none' : '0.5px solid var(--border-subtle)'
        }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h2 style={{ margin: 0, color: 'var(--text-primary)' }}>
                    <i className="ti ti-notebook" aria-hidden="true" /> Diário de Obras - {obraData.nome}
                </h2>
                {!embedded && (
                    <button onClick={onClose} className="m-btn-cancel"><i className="ti ti-x" aria-hidden="true" /> Fechar</button>
                )}
            </div>

            {/* Barra de ações */}
            <div style={{
                display: 'flex', gap: '10px', marginBottom: '20px',
                flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center'
            }}>
                <button
                    onClick={() => { setEntradaSelecionada(null); setIsFormModalOpen(true); }}
                    className="m-btn-primary"
                >
                    <i className="ti ti-plus" aria-hidden="true" /> Nova Entrada
                </button>

                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    <CampoData
                        valor={filtroData}
                        aoMudar={setFiltroData}
                        rotulo="Filtrar por data"
                        style={{ padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-default)', background: 'var(--surface-card)', color: 'var(--text-primary)', fontSize: 'var(--text-sm)' }}
                    />
                    {filtroData && (
                        <button onClick={() => setFiltroData('')} className="m-btn-cancel">
                            Limpar
                        </button>
                    )}
                    <button onClick={() => handleGerarRelatorio()} className="m-btn-secondary"
                        disabled={!!gerandoPdf}>
                        <i className="ti ti-file-text" aria-hidden="true" />
                        {gerandoPdf ? ' Gerando PDF...' : (filtroData ? ' PDF do dia' : ' PDF de tudo')}
                    </button>
                </div>
            </div>

            {/* Lista de Entradas */}
            {isLoading ? (
                <p style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Carregando...</p>
            ) : dias.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)', background: 'var(--surface-subtle)', borderRadius: 'var(--radius-md)' }}>
                    <i className="ti ti-notes" aria-hidden="true" style={{ fontSize: '32px', display: 'block', marginBottom: '8px' }} />
                    <p style={{ margin: 0 }}>Nenhuma entrada encontrada.</p>
                    <p style={{ margin: '4px 0 0 0', fontSize: 'var(--text-sm)' }}>Clique em "Nova Entrada" para começar.</p>
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                    {dias.map(dia => {
                        const chave = `${obraData.id}-${dia.data || 'sem-data'}`;
                        const painelId = `${diarioId}-${chave}`;
                        const expandido = !diasRecolhidos.has(chave);
                        return (
                            <section key={chave} style={{
                                border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-lg)',
                                overflow: 'hidden', background: 'var(--surface-card)'
                            }}>
                                <div style={{
                                    display: 'flex', alignItems: 'center', flexWrap: 'wrap',
                                    background: 'var(--surface-subtle)'
                                }}>
                                    <button
                                        type="button"
                                        onClick={() => alternarDia(chave)}
                                        aria-expanded={expandido}
                                        aria-controls={painelId}
                                        style={{
                                            flex: '1 1 230px', display: 'flex', alignItems: 'center', gap: '12px',
                                            flexWrap: 'wrap', justifyContent: 'space-between', textAlign: 'left',
                                            padding: '14px 16px', border: 'none', cursor: 'pointer',
                                            background: 'transparent', color: 'var(--text-primary)',
                                            fontFamily: 'inherit', fontSize: 'var(--text-md)'
                                        }}
                                    >
                                        <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                                            <i className={`ti ti-chevron-${expandido ? 'down' : 'right'}`} aria-hidden="true" />
                                            <i className="ti ti-calendar" aria-hidden="true" />
                                            {dia.data ? formatDate(dia.data) : 'Sem data'}
                                        </span>
                                        <span style={{
                                            display: 'flex', alignItems: 'center', gap: '10px',
                                            color: 'var(--text-muted)', fontSize: 'var(--text-sm)'
                                        }}>
                                            <span>{dia.atividades.length} atividade{dia.atividades.length > 1 ? 's' : ''}</span>
                                            {dia.fotos > 0 && (
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                                    <i className="ti ti-camera" aria-hidden="true" /> {dia.fotos}
                                                </span>
                                            )}
                                        </span>
                                    </button>
                                    {dia.data && (
                                        <button
                                            type="button"
                                            onClick={() => handleGerarRelatorio(dia.data)}
                                            disabled={!!gerandoPdf}
                                            aria-label={`Abrir PDF do diário de ${formatDate(dia.data)}`}
                                            style={{
                                                display: 'inline-flex', alignItems: 'center', gap: '4px',
                                                marginLeft: 'auto', padding: '12px 16px', border: 'none',
                                                cursor: gerandoPdf ? 'progress' : 'pointer', background: 'transparent',
                                                color: 'var(--status-info)', fontWeight: 600,
                                                fontFamily: 'inherit', fontSize: 'var(--text-sm)'
                                            }}
                                        >
                                            <i className="ti ti-file-text" aria-hidden="true" />
                                            {gerandoPdf === dia.data ? 'Gerando PDF...' : 'Abrir PDF do dia'}
                                        </button>
                                    )}
                                </div>

                                <div id={painelId} hidden={!expandido}>
                                    {dia.descricao && (
                                        <p style={{
                                            margin: 0, padding: '10px 16px 0',
                                            color: 'var(--text-secondary)', fontSize: 'var(--text-sm)'
                                        }}>
                                            {dia.descricao}
                                        </p>
                                    )}

                                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                                        {dia.atividades.map(entrada => (
                                            <div
                                                key={entrada.id}
                                                onClick={() => { setEntradaSelecionada(entrada); setIsDetalhesModalOpen(true); }}
                                                style={{
                                                    padding: '12px 16px', cursor: 'pointer',
                                                    borderTop: '1px solid var(--border-subtle)',
                                                    transition: 'background var(--transition-fast)'
                                                }}
                                            >
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                                                    <div style={{ minWidth: 0 }}>
                                                        <h4 style={{ margin: '0 0 2px 0', color: 'var(--text-primary)', fontSize: 'var(--text-md)' }}>
                                                            {entrada.titulo || `Entrada de ${formatDate(entrada.data)}`}
                                                        </h4>
                                                        {entrada.responsavel && (
                                                            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                                                                <i className="ti ti-user" aria-hidden="true" /> {entrada.responsavel}
                                                            </p>
                                                        )}
                                                        {(entrada.clima || entrada.temperatura) && (
                                                            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                                                                {entrada.clima}
                                                                {entrada.clima && entrada.temperatura && ' • '}
                                                                {entrada.temperatura}
                                                            </p>
                                                        )}
                                                    </div>
                                                    {entrada.fotos && entrada.fotos.length > 0 && (
                                                        <span style={{
                                                            background: 'var(--status-info-bg)', color: 'var(--status-info)', padding: '3px 8px',
                                                            borderRadius: 'var(--radius-full)', fontSize: 'var(--text-xs)', fontWeight: 600,
                                                            display: 'inline-flex', alignItems: 'center', gap: '3px', flexShrink: 0
                                                        }}>
                                                            <i className="ti ti-camera" aria-hidden="true" /> {entrada.fotos.length}
                                                        </span>
                                                    )}
                                                </div>
                                                {(() => {
                                                    // Observação é da atividade. A descrição só reaparece
                                                    // aqui quando difere da do dia — entradas antigas, de
                                                    // antes do formulário por dia, têm uma em cada.
                                                    const resumo = (entrada.observacoes || '').trim()
                                                        || (entrada.descricao !== dia.descricao ? entrada.descricao : '');
                                                    if (!resumo) return null;
                                                    return (
                                                        <p style={{ margin: '6px 0 0 0', color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                            {resumo.substring(0, 150)}{resumo.length > 150 && '...'}
                                                        </p>
                                                    );
                                                })()}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </section>
                        );
                    })}
                </div>
            )}

            {/* Modais */}
            {isFormModalOpen && (
                <DiarioFormModal
                    entrada={entradaSelecionada}
                    obraId={obraData.id}
                    onClose={() => { setIsFormModalOpen(false); setEntradaSelecionada(null); }}
                    onSave={handleSaveEntrada}
                />
            )}

            {isDetalhesModalOpen && entradaSelecionada && (
                <DiarioDetalhesModal
                    entrada={entradaSelecionada}
                    onClose={() => { setIsDetalhesModalOpen(false); setEntradaSelecionada(null); }}
                    onEdit={(entrada) => { setIsDetalhesModalOpen(false); setEntradaSelecionada(entrada); setIsFormModalOpen(true); }}
                    onDelete={handleDeleteEntrada}
                    onAddImage={carregarEntradas}
                />
            )}
        </div>
    );

    // Renderização
    if (embedded) {
        return content;
    }

    return (
        <div style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex', justifyContent: 'center', alignItems: 'center',
            zIndex: 9999, padding: '20px'
        }}>
            {content}
        </div>
    );
};

export default DiarioObras;
