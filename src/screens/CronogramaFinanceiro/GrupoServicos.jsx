import React, { useState } from 'react';
import Modal from '../../components/Modal/Modal';
import { formatCurrency } from '../../utils/format';

export default function GrupoServicos({ grupo, servicos, onClose, onSave, onRemove }) {
    const [nome, setNome] = useState(grupo?.nome ?? '');
    const [busca, setBusca] = useState('');
    const [selecionados, setSelecionados] = useState(() => new Set(grupo?.servico_ids));
    const [salvando, setSalvando] = useState(false);
    const [confirmando, setConfirmando] = useState(false);
    const [erro, setErro] = useState('');
    const total = servicos.reduce((soma, item) => soma + (selecionados.has(item.id) ? item.saldo_centavos : 0), 0);
    const termo = busca.trim().toLocaleLowerCase('pt-BR');
    const exibidos = servicos.filter(item => item.nome.toLocaleLowerCase('pt-BR').includes(termo));

    function marcar(id, checked) {
        setSelecionados(anteriores => {
            const proximos = new Set(anteriores);
            if (checked) proximos.add(id);
            else proximos.delete(id);
            return proximos;
        });
    }

    async function gravar(event) {
        event?.preventDefault();
        if (!confirmando && (!nome.trim() || selecionados.size < 2)) {
            setErro('Informe o nome e selecione ao menos dois itens.');
            return;
        }
        setSalvando(true);
        setErro('');
        try {
            if (confirmando) await onRemove();
            else await onSave({ nome: nome.trim(), servico_ids: [...selecionados] });
        } catch (error) {
            setErro(error.message);
        } finally {
            setSalvando(false);
        }
    }

    return (
        <Modal isOpen id="cfs-grupo" width="large" scrollBody
            title={grupo ? 'Editar grupo' : 'Agrupar itens'}
            onClose={salvando ? () => {} : onClose}
            footer={confirmando ? <>
                <button type="button" className="cfs-btn" disabled={salvando}
                    onClick={() => { setConfirmando(false); setErro(''); }}>Cancelar</button>
                <button type="button" className="cfs-btn cfs-btn--danger" disabled={salvando} onClick={gravar}>
                    {salvando ? 'Desagrupando…' : 'Confirmar desagrupamento'}
                </button>
            </> : <>
                {grupo && <button type="button" className="cfs-btn cfs-btn--danger" disabled={salvando}
                    onClick={() => { setConfirmando(true); setErro(''); }}>Desagrupar</button>}
                <button type="submit" form="cfs-grupo-form" className="cfs-btn cfs-btn--primary" disabled={salvando}>
                    {salvando ? 'Salvando…' : grupo ? 'Salvar grupo' : 'Criar grupo'}
                </button>
            </>}
        >
            {confirmando ? (
                <p>Os itens voltarão à lista de serviços com seus desembolsos individuais.
                    Os desembolsos cadastrados para o grupo serão removidos.</p>
            ) : (
                <form id="cfs-grupo-form" className="cfs-form" onSubmit={gravar}>
                    <label>
                        Nome do grupo
                        <input value={nome} maxLength={100} required disabled={salvando}
                            placeholder="Ex. Pintura do galpão" onChange={event => setNome(event.target.value)} />
                    </label>
                    <label>
                        Buscar item
                        <input type="search" value={busca} onChange={event => setBusca(event.target.value)} />
                    </label>
                    <div className="cfs-form-total" role="status">
                        <span>{selecionados.size} {selecionados.size === 1 ? 'item selecionado' : 'itens selecionados'}</span>
                        <strong>{formatCurrency(total / 100)}</strong>
                    </div>
                    {exibidos.length ? (
                        <ul className="cfs-group-checklist" aria-label="Itens disponíveis">
                            {exibidos.map(item => (
                                <li key={item.id}>
                                    <label>
                                        <input type="checkbox" checked={selecionados.has(item.id)} disabled={salvando}
                                            onChange={event => marcar(item.id, event.target.checked)} />
                                        <span>{item.nome}</span>
                                        <strong>{formatCurrency(item.saldo_centavos / 100)}</strong>
                                    </label>
                                </li>
                            ))}
                        </ul>
                    ) : <p className="cfs-empty">Nenhum item disponível para esta busca.</p>}
                </form>
            )}
            {erro && <p className="cfs-error" role="alert">{erro}</p>}
        </Modal>
    );
}
