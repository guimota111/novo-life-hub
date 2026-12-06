'use client';

import { useAuth } from '@/contexts/AuthContext';
import Image from 'next/image';
import { useState } from 'react';

export default function LoginPage() {
  const { loginWithEmail, registerWithEmail } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Preencha todos os campos.');
      return;
    }

    try {
      if (isRegistering) {
        await registerWithEmail(email, password);
      } else {
        await loginWithEmail(email, password);
      }
    } catch (err: any) {
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
        setError('E-mail ou senha incorretos.');
      } else if (err.code === 'auth/email-already-in-use') {
        setError('Este e-mail já está em uso.');
      } else if (err.code === 'auth/weak-password') {
        setError('A senha deve ter pelo menos 6 caracteres.');
      } else if (err.code === 'auth/operation-not-allowed') {
        setError('O login por E-mail e Senha não foi ativado no painel do Firebase.');
      } else if (err.code === 'auth/unauthorized-domain') {
        setError('Este domínio não está autorizado no painel do Firebase Authentication.');
      } else if (err.code === 'auth/invalid-email') {
        setError('O formato do e-mail é inválido.');
      } else {
        // Mostra o erro real do Firebase para ajudar a descobrir o problema
        setError(`Erro inesperado: ${err.message || err.code}`);
      }
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper p-4 text-ink">
      <div className="dialog w-full max-w-md">
        <div className="flex items-center gap-4 border-b-3 border-ink px-6 py-5">
          <div className="relative h-14 w-14 shrink-0 overflow-hidden border-2 border-ink">
            <Image src="/icons/icon-192.png?v=20261016-logo2" alt="Logo Tamagochi Me" fill priority sizes="56px" className="object-cover" />
          </div>
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-brand">Tamagochi Me</p>
            <h1 className="mt-1 text-2xl font-bold leading-none tracking-tight">{isRegistering ? 'Criar conta' : 'Entrar'}</h1>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-6">
          <p className="text-sm font-medium text-ink-2">
            Seu painel pessoal de hábitos e saúde, com evolução Tamagochi.
          </p>
          <div>
            <label className="field-label" htmlFor="email">E-mail</label>
            <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@exemplo.com" className="input py-3" autoComplete="email" />
          </div>
          <div>
            <label className="field-label" htmlFor="password">Senha</label>
            <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="input py-3" autoComplete={isRegistering ? 'new-password' : 'current-password'} />
          </div>

          {error && <p className="border-2 border-low px-3 py-2 text-sm font-semibold text-low">{error}</p>}

          <button type="submit" className="btn-solid w-full py-3 text-xs">
            {isRegistering ? 'Criar conta' : 'Entrar'}
          </button>

          <p className="text-center text-sm font-medium text-ink-2">
            {isRegistering ? 'Já tem uma conta?' : 'Não tem uma conta?'}{' '}
            <button type="button" onClick={() => { setIsRegistering(!isRegistering); setError(''); }} className="font-bold text-ink underline underline-offset-4">
              {isRegistering ? 'Fazer login' : 'Criar agora'}
            </button>
          </p>
        </form>
      </div>
    </main>
  );
}
