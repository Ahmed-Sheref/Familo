import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useEffect } from 'react';
import { t as tr } from '../i18n/translations';
import { api, ApiError, send } from '../services/api';
import type { User } from '../types/app-types';
const AuthContext = createContext<{
    user?: User;
    loading: boolean;
    login: (data: { email: string; password: string; }) => Promise<void>;
    register: (data: { name: string; email: string; password: string; }) => Promise<void>;
    logout: () => Promise<void>;
}>(
    {
        loading: true,
        login: async () =>
        {},
        register: async () =>
        {},
        logout: async () =>
        {},
    },
);
export function AuthProvider({ children }: { children: ReactNode; })
{
    const client = useQueryClient();
    const query = useQuery(
        {
            queryKey: ['auth'],
            queryFn: async () => (await api<User>('/auth/me')).data,
            retry: false,
            staleTime: 60000,
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
        },
    );
    useEffect(() =>
    {
        const expire = () =>
        {
            client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
            client.setQueryData(['auth'], null);
        };
        window.addEventListener('session-expired', expire);
        return () => window.removeEventListener('session-expired', expire);
    }, [client]);
    const login = async (data: { email: string; password: string; }) =>
    {
        await client.cancelQueries({ queryKey: ['auth'] });
        await send<User>('/auth/login', 'POST', data);
        const user = await verifySession();
        client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
        client.setQueryData(['auth'], user);
    };
    const logout = async () =>
    {
        await send('/auth/logout', 'POST');
        client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
        client.setQueryData(['auth'], null);
    };
    const register = async (data: { name: string; email: string; password: string; }) =>
    {
        await client.cancelQueries({ queryKey: ['auth'] });
        await send<User>('/auth/register', 'POST', data);
        const user = await verifySession();
        client.removeQueries({ predicate: q => q.queryKey[0] !== 'auth' });
        client.setQueryData(['auth'], user);
    };
    return (
        <AuthContext.Provider
            value={{ user: query.data ?? undefined, loading: query.isPending, login, register, logout }}
        >
            {children}
        </AuthContext.Provider>
    );
}
export const useAuth = () => useContext(AuthContext);
async function verifySession()
{
    try
    {
        return (await api<User>('/auth/me')).data;
    }
    catch (error)
    {
        if (error instanceof ApiError && error.status === 401)
        {
            throw new Error(tr('المتصفح لم يحفظ جلسة الدخول. حدّث المعاينة وحاول مرة أخرى.'));
        }
        throw error;
    }
}
