import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { AuthContext } from '../../auth/AuthContext';
import RecargaPostos from './RecargaPostos';
import { frotaApi } from './frotaApi';

jest.mock('./frotaApi', () => ({
    frotaApi: { saldosPostos: jest.fn(), recargasPostos: jest.fn(), extratoPosto: jest.fn() },
}));
jest.mock('../../utils/logger', () => ({ logger: { error: jest.fn() } }));

const recarga = consumido => ({
    postos: [{
        posto_id: 9, posto_nome: 'Posto Variante (Jacareí)', unidade: 'reais',
        total_recarregado: 1000, total_consumido: consumido, saldo: 1000 - consumido,
        recargas: 1, abastecimentos: 1, ultima_recarga: '2026-12-07',
    }],
});

let consultaVisibilidade;

beforeEach(() => {
    jest.useFakeTimers();
    consultaVisibilidade = jest.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    frotaApi.recargasPostos.mockResolvedValue([]);
});

afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
    jest.clearAllMocks();
});

const abrirRecarga = () => render(
    <AuthContext.Provider value={{ user: { role: 'master' } }}>
        <RecargaPostos />
    </AuthContext.Provider>,
);

it('atualiza o saldo com a tela aberta sem remover a tabela durante a consulta', async () => {
    let concluir;
    frotaApi.saldosPostos.mockResolvedValueOnce(recarga(0))
        .mockImplementationOnce(() => new Promise(resolve => { concluir = resolve; }));
    abrirRecarga();
    await screen.findByText('Posto Variante (Jacareí)');

    act(() => jest.advanceTimersByTime(30000));
    expect(frotaApi.saldosPostos).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Posto Variante (Jacareí)')).toBeVisible();

    await act(async () => concluir(recarga(294.04)));
    expect(screen.getByText(/R\$\s*705,96/)).toBeVisible();
});

it('busca novamente ao retornar à tela e permite atualizar sem esperar o intervalo', async () => {
    frotaApi.saldosPostos.mockResolvedValueOnce(recarga(0))
        .mockResolvedValueOnce(recarga(190))
        .mockResolvedValueOnce(recarga(294.04));
    abrirRecarga();
    await screen.findByText('Posto Variante (Jacareí)');

    consultaVisibilidade.mockReturnValue(true);
    await act(async () => jest.advanceTimersByTime(30000));
    expect(frotaApi.saldosPostos).toHaveBeenCalledTimes(1);

    consultaVisibilidade.mockReturnValue(false);
    fireEvent(document, new Event('visibilitychange'));
    expect(await screen.findByText(/R\$\s*810,00/)).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Atualizar saldos' }));
    expect(await screen.findByText(/R\$\s*705,96/)).toBeVisible();
});

it('inclui no extrato aberto o abastecimento recebido depois da consulta inicial', async () => {
    frotaApi.saldosPostos.mockResolvedValue(recarga(294.04));
    const mov = {
        tipo: 'abastecimento', id: 88, data: '2026-12-09',
        valor: -294.04, saldo_acumulado: 705.96, descricao: 'Abastecimento pelo link',
    };
    frotaApi.extratoPosto.mockResolvedValueOnce({ movimentos: [] })
        .mockResolvedValueOnce({ movimentos: [mov] });

    abrirRecarga();
    await screen.findByText('Posto Variante (Jacareí)');
    fireEvent.click(screen.getByTitle('Ver extrato do posto'));
    await screen.findByText('Nenhum movimento no período.');

    await act(async () => jest.advanceTimersByTime(30000));
    expect(screen.getByText(mov.descricao)).toBeVisible();
    expect(frotaApi.extratoPosto).toHaveBeenCalledTimes(2);
});
