import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import NotificacoesDropdown from './NotificacoesDropdown';
import { fetchWithAuth } from '../auth/fetchWithAuth';
import { isNativePushAvailable } from '../pwa/nativePush';

jest.mock('../auth/fetchWithAuth', () => ({ fetchWithAuth: jest.fn() }));
jest.mock('../auth/tokenStorage', () => ({ setToken: jest.fn() }));
jest.mock('../utils/notify', () => ({ confirmDialog: jest.fn() }));
jest.mock('../utils/logger', () => ({ logger: { error: jest.fn(), warn: jest.fn(), debug: jest.fn() } }));
// O Capacitor não roda no jsdom; o que importa aqui é o galho web vs APK.
jest.mock('../pwa/nativePush', () => ({ isNativePushAvailable: jest.fn(() => false) }));

const resp = (data, ok = true) => Promise.resolve({ ok, json: () => Promise.resolve(data) });

const apiFake = (url) => {
    if (url.includes('/telegram/status')) {
        return resp({
            configurado: true, vinculado: false, bot: 'Obraly_bot',
            tipos: null, categorias: { mencoes: 'Menções e comentários' },
        });
    }
    if (url.includes('/telegram/vincular')) {
        return resp({ link: 'https://t.me/Obraly_bot?start=ABC123', bot: 'Obraly_bot' });
    }
    if (url.includes('/notificacoes/count')) return resp({ count: 0 });
    return resp([]);
};

describe('NotificacoesDropdown — vínculo do Telegram', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        fetchWithAuth.mockImplementation(apiFake);
        window.open = jest.fn();
    });

    it('no desktop oferece Telegram Web, app e comando manual (sem tg:// automático)', async () => {
        render(<NotificacoesDropdown user={{ id: 1, username: 'Diego' }} />);

        fireEvent.click(screen.getByRole('button', { name: 'Notificações' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Conectar' }));

        // jsdom não é mobile: nada de window.open automático (o tg:// sem
        // handler era exatamente o erro visto no desktop sem o app).
        const web = await screen.findByRole('link', { name: 'Telegram Web' });
        expect(window.open).not.toHaveBeenCalled();

        expect(web).toHaveAttribute('href',
            `https://web.telegram.org/k/#?tgaddr=${encodeURIComponent('tg://resolve?domain=Obraly_bot&start=ABC123')}`);
        expect(screen.getByRole('link', { name: 'Tenho o app instalado' }))
            .toHaveAttribute('href', 'https://t.me/Obraly_bot?start=ABC123');
        expect(screen.getByText('/start ABC123')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Já dei Start — confirmar' })).toBeInTheDocument();
    });
});

describe('NotificacoesDropdown — teste de push do celular', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        fetchWithAuth.mockImplementation(apiFake);
        window.open = jest.fn();
    });

    const abrirSino = async () => {
        render(<NotificacoesDropdown user={{ id: 1, username: 'Diego' }} />);
        fireEvent.click(screen.getByRole('button', { name: 'Notificações' }));
        await screen.findByRole('button', { name: 'Conectar' });
    };

    it('no navegador não oferece teste de push — ali não existe bandeja do sistema', async () => {
        isNativePushAvailable.mockReturnValue(false);
        await abrirSino();

        expect(screen.queryByRole('button', { name: 'Testar notificação' })).not.toBeInTheDocument();
    });

    it('no APK, teste bem-sucedido diz que deve chegar na bandeja', async () => {
        isNativePushAvailable.mockReturnValue(true);
        await abrirSino();

        fetchWithAuth.mockImplementationOnce((url, init) => {
            expect(url).toContain('/notificacoes/push/teste');
            expect(init.method).toBe('POST');
            return resp({ ok: true, enviados: 1, detalhe: 'Enviado para 1 aparelho(s). Deve chegar na bandeja em alguns segundos.' });
        });
        fireEvent.click(screen.getByRole('button', { name: 'Testar notificação' }));

        expect(await screen.findByText(/Deve chegar na bandeja/)).toBeVisible();
    });

    it('quando falta a chave do Firebase, mostra o motivo em vez de só "não chegou"', async () => {
        isNativePushAvailable.mockReturnValue(true);
        await abrirSino();

        fetchWithAuth.mockImplementationOnce(() => resp({
            ok: false, motivo: 'sem_credencial',
            detalhe: 'O servidor não tem a chave do Firebase. Falta definir FCM_CREDENTIALS_JSON no obraly-api.',
        }));
        fireEvent.click(screen.getByRole('button', { name: 'Testar notificação' }));

        expect(await screen.findByText(/chave do Firebase/)).toBeVisible();
    });

    it('servidor fora do ar não deixa o botão travado em "Enviando…"', async () => {
        isNativePushAvailable.mockReturnValue(true);
        await abrirSino();

        fetchWithAuth.mockImplementationOnce(() => Promise.reject(new Error('rede')));
        fireEvent.click(screen.getByRole('button', { name: 'Testar notificação' }));

        expect(await screen.findByText(/Não foi possível falar com o servidor/)).toBeVisible();
        expect(screen.getByRole('button', { name: 'Testar notificação' })).toBeEnabled();
    });
});
