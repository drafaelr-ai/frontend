import { useEffect } from 'react';

const INTERVALO_ATUALIZACAO = 30000;

export default function useAtualizarAbastecimento(carregar, ativo = true) {
    useEffect(() => {
        if (!ativo) return undefined;
        let atualizando = false;

        const atualizar = async () => {
            if (document.hidden || atualizando) return;
            atualizando = true;
            try {
                await carregar({ silencioso: true });
            } finally {
                atualizando = false;
            }
        };

        const intervalo = window.setInterval(atualizar, INTERVALO_ATUALIZACAO);
        document.addEventListener('visibilitychange', atualizar);
        window.addEventListener('focus', atualizar);
        return () => {
            window.clearInterval(intervalo);
            document.removeEventListener('visibilitychange', atualizar);
            window.removeEventListener('focus', atualizar);
        };
    }, [carregar, ativo]);
}
