export const MS_DIA = 86400000;
export const DATA_LIMITE = '9999-12-31';

export const dataUTC = iso => new Date(`${iso}T00:00:00Z`);
export const somarDias = (iso, dias) => new Date(+dataUTC(iso) + dias * MS_DIA).toISOString().slice(0, 10);
export const dataBR = iso => iso.split('-').reverse().join('/');
export const inicioDaSemana = iso => somarDias(iso, -((dataUTC(iso).getUTCDay() + 6) % 7));
export const fimDaSemana = inicio => somarDias(inicio, Math.min(6, (+dataUTC(DATA_LIMITE) - +dataUTC(inicio)) / MS_DIA));

export function dataValida(iso) {
    const data = dataUTC(iso);
    return /^\d{4}-\d{2}-\d{2}$/.test(iso) && iso >= '0001-01-01' &&
        Number.isFinite(+data) && data.toISOString().slice(0, 10) === iso;
}

export function agruparDesembolsos(desembolsos) {
    const porSemana = new Map();
    const ordenados = [...desembolsos].sort((a, b) => a.data.localeCompare(b.data) || a.nome.localeCompare(b.nome));
    for (const linha of ordenados) {
        const inicio = inicioDaSemana(linha.data);
        if (!porSemana.has(inicio)) porSemana.set(inicio, []);
        porSemana.get(inicio).push(linha);
    }
    let acumulado = 0;
    return Array.from(porSemana, ([inicio, linhas], indice) => {
        const total = linhas.reduce((soma, linha) => soma + linha.valor_centavos, 0);
        acumulado += total;
        return { numero: indice + 1, inicio, fim: fimDaSemana(inicio), total, acumulado, linhas };
    });
}
