"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { loadLabor } from './actions';
import type { LaborData } from './types';
function localDay(d: Date) { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(d); }
export const today = () => localDay(new Date());
const Context = createContext<ReturnType<typeof useLaborState> | null>(null);
function useLaborState() {
    const [data, setData] = useState<LaborData | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
    const [from, setFrom] = useState(() => `${today().slice(0, 7)}-01`), [to, setTo] = useState(today);
    const range = useRef({ from, to }), seq = useRef(0), mounted = useRef(true), running = useRef(false);
    range.current = { from, to };
    const refresh = useCallback(async () => { const id = ++seq.current; setBusy(true); try {
        const r = await loadLabor(range.current.from, range.current.to);
        if (mounted.current && id === seq.current) {
            setData(r);
            setError('');
        }
    }
    catch (e) {
        if (mounted.current && id === seq.current)
            setError(e instanceof Error ? e.message : 'No se puede conectar.');
    }
    finally {
        if (mounted.current && id === seq.current)
            setBusy(false);
    } }, []);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    useEffect(() => { void refresh(); }, [from, to, refresh]);
    useEffect(() => { const timer = setInterval(() => { if (!document.hidden && !running.current)
        void refresh(); }, 60000); return () => clearInterval(timer); }, [refresh]);
    useEffect(() => {
        const update = () => { if (!document.hidden && !running.current) void refresh(); };
        window.addEventListener('focus', update);
        document.addEventListener('visibilitychange', update);
        return () => { window.removeEventListener('focus', update); document.removeEventListener('visibilitychange', update); };
    }, [refresh]);
    const run = async (fn: () => Promise<unknown>) => { if (running.current)
        return false; running.current = true; setBusy(true); setError(''); try {
        await fn();
        await refresh();
        return true;
    }
    catch (e) {
        setError(e instanceof Error ? e.message : 'No se ha confirmado el guardado. Reintenta de forma segura.');
        return false;
    }
    finally {
        running.current = false;
        setBusy(false);
    } };
    return { data, error, busy, from, to, setFrom, setTo, refresh, run };
}
export function LaborProvider({ children }: {
    children: React.ReactNode;
}) { const value = useLaborState(); return <Context.Provider value={value}>{children}</Context.Provider>; }
export function useLabor() { const c = useContext(Context); if (!c)
    throw new Error('Missing LaborProvider'); return c; }
