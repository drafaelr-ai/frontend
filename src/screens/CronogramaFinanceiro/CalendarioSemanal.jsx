import React, { useState } from 'react';
import { formatCurrency } from '../../utils/format';
import { dataBR } from './datasCronograma';

const SEMANAS_POR_PAGINA = 8;
const moeda = centavos => formatCurrency(centavos / 100);

export default function CalendarioSemanal({ semanas, onEditar }) {
    const [deslocamento, setDeslocamento] = useState(0);
    const quantidade = semanas.length;
    const pagina = Math.min(deslocamento, Math.floor((quantidade - 1) / SEMANAS_POR_PAGINA) * SEMANAS_POR_PAGINA);
    const visiveis = semanas.slice(pagina, pagina + SEMANAS_POR_PAGINA);
    return (
        <>
            <div className="cfs-weeks">
                {visiveis.map(semana => (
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
                        <ul>
                            {semana.linhas.map(linha => (
                                <li key={linha.id}>
                                    <span>{linha.nome}<small>{dataBR(linha.data)}</small></span>
                                    <div className="cfs-week-actions">
                                        <strong>{moeda(linha.valor_centavos)}</strong>
                                        {onEditar && <button type="button" className="cfs-btn"
                                            aria-label={`Editar desembolso de ${linha.nome} em ${dataBR(linha.data)}`} aria-haspopup="dialog"
                                            onClick={() => onEditar(linha)}>Editar</button>}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </details>
                ))}
            </div>
            {quantidade > SEMANAS_POR_PAGINA && (
                <nav className="cfs-pagination" aria-label="Semanas da previsão">
                    <button className="cfs-btn" type="button" disabled={pagina === 0}
                        onClick={() => setDeslocamento(pagina - SEMANAS_POR_PAGINA)}>Anteriores</button>
                    <span>Semanas {pagina + 1}–{pagina + visiveis.length} de {quantidade}</span>
                    <button className="cfs-btn" type="button" disabled={pagina + visiveis.length >= quantidade}
                        onClick={() => setDeslocamento(pagina + SEMANAS_POR_PAGINA)}>Próximas</button>
                </nav>
            )}
        </>
    );
}
