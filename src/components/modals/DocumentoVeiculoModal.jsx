import React, { useState, useEffect } from 'react';
import Modal from '../Modal/Modal';
import { frotaApi } from '../../screens/Frota/frotaApi';
import { logger } from '../../utils/logger';
import { notify } from '../../utils/notify';
import { placaBR, TIPOS_DOCUMENTO } from '../../screens/Frota/frotaFormat';

const vazio = { tipo: 'crlv', descricao: '', data_vencimento: '', valor: '', observacao: '' };
const formatos = '.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif';
const limiteBytes = 10 * 1024 * 1024;

export default function DocumentoVeiculoModal({ isOpen, veiculo, documento, arquivoObrigatorio = false, onClose, onSaved }) {
    const [form, setForm] = useState(vazio);
    const [arquivo, setArquivo] = useState(null);
    const [salvando, setSalvando] = useState(false);
    const [erro, setErro] = useState('');
    const exigeArquivo = arquivoObrigatorio || Boolean(documento);
    const acao = documento?.arquivo_url ? 'Substituir arquivo' : 'Anexar documento';

    useEffect(() => {
        if (!isOpen) return;
        setForm(vazio);
        setArquivo(null);
        setErro('');
    }, [isOpen, documento]);

    const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

    const salvar = async () => {
        if (exigeArquivo && !arquivo) {
            setErro('Selecione o arquivo do documento.');
            return;
        }
        setErro('');
        setSalvando(true);
        try {
            let resp;
            if (arquivo) {
                const fd = new FormData();
                fd.append('arquivo', arquivo);
                if (documento) {
                    resp = await frotaApi.editarDocumento(documento.id, fd, true);
                } else {
                    Object.entries(form).forEach(([k, v]) => { if (v) fd.append(k, v); });
                    resp = await frotaApi.criarDocumento(veiculo.id, fd, true);
                }
            } else {
                resp = await frotaApi.criarDocumento(veiculo.id, {
                    ...form,
                    descricao: form.descricao.trim() || null,
                    data_vencimento: form.data_vencimento || null,
                    valor: form.valor || null,
                    observacao: form.observacao.trim() || null,
                });
            }
            if (resp?.aviso) throw new Error(resp.aviso);
            notify.success(arquivo ? 'Arquivo anexado ao veículo.' : 'Documento salvo.');
            onSaved?.();
        } catch (e) {
            logger.error('salvar documento', e);
            setErro(e.message || 'Erro ao salvar documento.');
        } finally {
            setSalvando(false);
        }
    };

    const selecionarArquivo = event => {
        const file = event.target.files?.[0] ?? null;
        setErro('');
        if (file && (!file.size || file.size > limiteBytes || !/\.(pdf|jpe?g|png|webp|heic|heif)$/i.test(file.name))) {
            event.target.value = '';
            setArquivo(null);
            setErro('Escolha um PDF, JPG, PNG, WebP ou HEIC/HEIF de até 10 MB.');
            return;
        }
        setArquivo(file);
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={salvando ? () => {} : onClose}
            title={exigeArquivo ? acao : 'Novo documento'}
            subtitle={[veiculo && placaBR(veiculo.placa), documento && TIPOS_DOCUMENTO.find(t => t.value === documento.tipo)?.label]
                .filter(Boolean).join(' · ')}
            footer={<>
                <button className="frota-btn frota-btn-text" onClick={onClose} disabled={salvando}>Cancelar</button>
                <button className="frota-btn frota-btn-primary" onClick={salvar} disabled={salvando}>
                    <i className="ti ti-check" aria-hidden="true" /> {salvando ? 'Salvando…' : exigeArquivo ? 'Salvar anexo' : 'Salvar documento'}
                </button>
            </>}
        >
            <div className="frota-field">
                <label htmlFor="frota-documento-arquivo">Arquivo{exigeArquivo ? '' : ' (opcional)'}</label>
                <input id="frota-documento-arquivo" className="frota-inp" type="file" accept={formatos}
                    aria-describedby="frota-documento-formatos" aria-required={exigeArquivo}
                    disabled={salvando} onChange={selecionarArquivo} />
                <small className="frota-muted" id="frota-documento-formatos">PDF, JPG, PNG, WebP ou HEIC/HEIF de até 10 MB.</small>
            </div>
            {!documento && <>
                <div className="frota-row2">
                    <div className="frota-field"><label htmlFor="frota-documento-tipo">Tipo</label>
                        <select id="frota-documento-tipo" className="frota-inp" value={form.tipo} onChange={e => set('tipo', e.target.value)}>
                            {TIPOS_DOCUMENTO.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                        </select></div>
                    <div className="frota-field"><label htmlFor="frota-documento-vencimento">Vencimento</label>
                        <input id="frota-documento-vencimento" className="frota-inp" type="date" value={form.data_vencimento} onChange={e => set('data_vencimento', e.target.value)} /></div>
                </div>
                <div className="frota-row2">
                    <div className="frota-field"><label htmlFor="frota-documento-descricao">Descrição (opcional)</label>
                        <input id="frota-documento-descricao" className="frota-inp" maxLength={160} value={form.descricao} onChange={e => set('descricao', e.target.value)} /></div>
                    <div className="frota-field"><label htmlFor="frota-documento-valor">Valor (opcional)</label>
                        <input id="frota-documento-valor" className="frota-inp money" inputMode="decimal" placeholder="0,00" value={form.valor} onChange={e => set('valor', e.target.value)} /></div>
                </div>
                <div className="frota-field"><label htmlFor="frota-documento-observacao">Observação (opcional)</label>
                    <input id="frota-documento-observacao" className="frota-inp" maxLength={300} value={form.observacao} onChange={e => set('observacao', e.target.value)} /></div>
            </>}
            {erro && <p role="alert" style={{ color: 'var(--status-danger-text)' }}>{erro}</p>}
        </Modal>
    );
}
