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
    <main className="flex min-h-screen items-center justify-center p-4 text-ink">
      <div className="w-full max-w-md rounded-[28px] bg-paper shadow-card-lg">
        <div className="flex flex-col items-center gap-2 px-6 pb-2 pt-8 text-center">
          <div className="mascot-float relative h-24 w-24 shrink-0">
            <Image src="/mascot/tamagochi-growing.png" alt="Mascote do Tamagochi Me" fill priority sizes="96px" className="object-contain" />
          </div>
          <div>
            <p className="label-muted">Tamagochi Me · um dia de cada vez</p>
            <h1 className="mt-1 text-3xl font-black leading-none tracking-tight">{isRegistering ? 'Criar conta' : 'Entrar'}</h1>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-6">
          <p className="text-center text-sm font-semibold text-ink-2">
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

          {error && <p className="rounded-xl bg-low-soft px-3 py-2 text-sm font-bold text-low">{error}</p>}

          <button type="submit" className="btn-solid w-full py-3 text-sm">
            {isRegistering ? 'Criar conta' : 'Entrar'}
          </button>

          <p className="text-center text-sm font-medium text-ink-2">
            {isRegistering ? 'Já tem uma conta?' : 'Não tem uma conta?'}{' '}
            <button type="button" onClick={() => { setIsRegistering(!isRegistering); setError(''); }} className="font-extrabold text-done underline underline-offset-4">
              {isRegistering ? 'Fazer login' : 'Criar agora'}
            </button>
          </p>
        </form>
      </div>
    </main>
  );
}
