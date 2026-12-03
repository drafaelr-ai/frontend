export const MS_DIA = 86400000;
export const MS_SEMANA = 7 * MS_DIA;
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

export function periodoCronograma(planos) {
    if (!planos.length) return null;
    const primeiro = planos.reduce((menor, plano) => menor < plano.inicio ? menor : plano.inicio, planos[0].inicio);
    const ultimo = planos.reduce((maior, plano) => maior > plano.fim ? maior : plano.fim, planos[0].fim);
    const inicio = inicioDaSemana(primeiro);
    const fim = inicioDaSemana(ultimo);
    return { inicio, quantidade: (+dataUTC(fim) - +dataUTC(inicio)) / MS_SEMANA + 1 };
}

export function dadosDoPlano(total, inicio, semanal) {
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
