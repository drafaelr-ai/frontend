import React, { useEffect, useState } from 'react';
import { fetchWithAuthTimeout } from '../../auth/fetchWithAuth';
import Modal from '../../components/Modal/Modal';
import { DATA_LIMITE, dataBR, dataValida, fimDaSemana, somarDias } from './datasCronograma';

export default function CompartilharCronograma({ endpoint, obraId, periodo, onClose }) {
    const [modo, setModo] = useState('semanas');
    const [semanaInicial, setSemanaInicial] = useState('1');
    const [semanaFinal, setSemanaFinal] = useState('1');
    const [dataInicial, setDataInicial] = useState(periodo.inicio);
    const [dataFinal, setDataFinal] = useState(() => fimDaSemana(periodo.inicio));
    const [gerando, setGerando] = useState(false);
    const [pdf, setPdf] = useState(null);
    const [erro, setErro] = useState('');

    useEffect(() => () => {
        if (pdf) URL.revokeObjectURL(pdf.url);
    }, [pdf]);

    const porSemanas = modo === 'semanas';
    const primeira = Number(semanaInicial);
    const ultima = Number(semanaFinal);
    const semanasValidas = Number.isInteger(primeira) && Number.isInteger(ultima) &&
        primeira >= 1 && ultima >= primeira && ultima <= periodo.quantidade;
    const de = porSemanas && semanasValidas ? somarDias(periodo.inicio, (primeira - 1) * 7) : dataInicial;
    const ate = porSemanas && semanasValidas
        ? fimDaSemana(somarDias(periodo.inicio, (ultima - 1) * 7))
        : dataFinal;
    const periodoValido = porSemanas ? semanasValidas : dataValida(de) && dataValida(ate) && de <= ate;

    function alterar(setter, valor) {
        setter(valor);
        setPdf(null);
        setErro('');
    }

    async function gerar(event) {
        event.preventDefault();
        if (!periodoValido) {
            setErro('Informe um período válido, com início igual ou anterior ao fim.');
            return;
        }
        setGerando(true);
        setErro('');
        try {
            const url = new URL(endpoint, window.location.origin);
            url.searchParams.set('de', de);
            url.searchParams.set('ate', ate);
            const resposta = await fetchWithAuthTimeout(url.href, { cache: 'no-store' });
            if (!resposta.ok) {
                const dados = await resposta.json().catch(() => ({}));
                throw new Error(dados.erro || 'Não foi possível gerar o PDF.');
            }
            if (!resposta.headers.get('Content-Type')?.includes('application/pdf')) {
                throw new Error('O arquivo do cronograma não foi recebido.');
            }
            const arquivo = new File([await resposta.blob()], `cronograma-financeiro-${obraId}-${de}-${ate}.pdf`,
                { type: 'application/pdf' });
            setPdf({ arquivo, url: URL.createObjectURL(arquivo) });
        } catch (error) {
            setErro(error.name === 'AbortError' ? 'O PDF demorou a ser gerado. Tente um intervalo menor.' : error.message);
        } finally {
            setGerando(false);
        }
    }

    const permiteCompartilhar = pdf && typeof navigator.share === 'function' && navigator.canShare?.({ files: [pdf.arquivo] });

    async function compartilhar() {
        try {
            await navigator.share({ title: 'Cronograma financeiro', files: [pdf.arquivo] });
        } catch (error) {
            if (error.name !== 'AbortError') setErro('Não foi possível compartilhar. Use Baixar PDF para salvar o arquivo.');
        }
    }

    return (
        <Modal isOpen id="cfs-compartilhar" width="small" title="Compartilhar PDF"
            onClose={gerando ? () => {} : onClose}
            footer={pdf ? <>
                <a className="cfs-btn" href={pdf.url} download={pdf.arquivo.name}>Baixar PDF</a>
                {permiteCompartilhar && <button type="button" className="cfs-btn cfs-btn--primary"
                    onClick={compartilhar}>Compartilhar PDF</button>}
            </> : (
                <button type="submit" form="cfs-form-pdf" className="cfs-btn cfs-btn--primary" disabled={gerando}>
                    {gerando ? 'Gerando PDF…' : 'Gerar PDF'}
                </button>
            )}
        >
            <form className="cfs-form" id="cfs-form-pdf" onSubmit={gerar}>
                <label>
                    Selecionar período
                    <select value={modo} disabled={gerando} onChange={event => alterar(setModo, event.target.value)}>
                        <option value="semanas">Por semanas</option>
                        <option value="datas">Por datas</option>
                    </select>
                </label>
                <div className="cfs-periodo">
                    {porSemanas ? <>
                        <label>
                            Semana inicial
                            <input type="number" min="1" max={periodo.quantidade} required value={semanaInicial} disabled={gerando}
                                onChange={event => {
                                    alterar(setSemanaInicial, event.target.value);
                                    if (Number(event.target.value) > ultima) setSemanaFinal(event.target.value);
                                }} />
                        </label>
                        <label>
                            Semana final
                            <input type="number" min={primeira || 1} max={periodo.quantidade} required value={semanaFinal} disabled={gerando}
                                onChange={event => alterar(setSemanaFinal, event.target.value)} />
                        </label>
                    </> : <>
                        <label>
                            Data inicial
                            <input type="date" min="0001-01-01" max={DATA_LIMITE} required value={dataInicial} disabled={gerando}
                                onChange={event => {
                                    alterar(setDataInicial, event.target.value);
                                    if (event.target.value > dataFinal) setDataFinal(event.target.value);
                                }} />
                        </label>
                        <label>
                            Data final
                            <input type="date" min={dataInicial || '0001-01-01'} max={DATA_LIMITE} required value={dataFinal} disabled={gerando}
                                onChange={event => alterar(setDataFinal, event.target.value)} />
                        </label>
                    </>}
                </div>
                {periodoValido && <p className="cfs-preview" role="status">
                    {pdf ? 'PDF pronto' : 'Período selecionado'}: {dataBR(de)} a {dataBR(ate)}
                </p>}
                {erro && <p className="cfs-error" role="alert">{erro}</p>}
            </form>
        </Modal>
    );
}
