import React, { useState } from 'react';
import { formatCurrency } from '../../utils/format';
import { MS_DIA, MS_SEMANA, dataBR, dataUTC, fimDaSemana, somarDias } from './datasCronograma';

const SEMANAS_POR_PAGINA = 8;
const moeda = centavos => formatCurrency(centavos / 100);
const chaveDoItem = item => `${item.servico_ids ? 'grupo' : 'servico'}-${item.id}`;

function parcelasAte(plano, instante) {
    const semanasDecorridas = Math.floor((instante - +dataUTC(plano.inicio)) / MS_SEMANA) + 1;
    return Math.max(0, Math.min(plano.semanas, semanasDecorridas));
}

export default function CalendarioSemanal({ planos, periodo, onEditar }) {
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
                                            {onEditar && <button type="button" className="cfs-btn"
                                                aria-label={`Editar previsão de ${linha.nome}`} aria-haspopup="dialog"
                                                onClick={() => onEditar(linha)}>Editar</button>}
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
