'use client';

import { useAuth } from '@/contexts/AuthContext';
import Image from 'next/image';
import { useEffect, useState } from 'react';

export default function LoginPage() {
  const { loginWithEmail, registerWithEmail } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [invite, setInvite] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Link de convite: /login?convite=CODIGO já abre o cadastro preenchido.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('convite');
    if (code) {
      setInvite(code.toUpperCase());
      setIsRegistering(true);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Preencha todos os campos.');
      return;
    }

    if (isRegistering && (!displayName.trim() || !invite.trim())) {
      setError('Preencha o apelido e o código de convite.');
      return;
    }

    setSubmitting(true);
    try {
      if (isRegistering) {
        await registerWithEmail(email, password, displayName, invite);
      } else {
        await loginWithEmail(email, password);
      }
    } catch (err: any) {
      if (err.code === 'app/register-failed') {
        setError(err.message);
      } else if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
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
    } finally {
      setSubmitting(false);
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
          {isRegistering && (
            <>
              <div>
                <label className="field-label" htmlFor="invite">Código de convite</label>
                <input id="invite" type="text" value={invite} onChange={(e) => setInvite(e.target.value.toUpperCase())} placeholder="ABCD2345" className="input py-3 font-mono tracking-widest" autoComplete="off" maxLength={12} />
                <p className="mt-1 text-xs font-medium text-ink-3">O Tamagochi é só para convidados. Peça um código para quem te chamou.</p>
              </div>
              <div>
                <label className="field-label" htmlFor="displayName">Apelido</label>
                <input id="displayName" type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Como seus rivais vão te ver" className="input py-3" autoComplete="nickname" maxLength={30} />
              </div>
            </>
          )}
          <div>
            <label className="field-label" htmlFor="email">E-mail</label>
            <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@exemplo.com" className="input py-3" autoComplete="email" />
          </div>
          <div>
            <label className="field-label" htmlFor="password">Senha</label>
            <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="input py-3" autoComplete={isRegistering ? 'new-password' : 'current-password'} />
          </div>

          {error && <p className="break-words rounded-xl bg-low-soft px-3 py-2 text-sm font-bold text-low">{error}</p>}

          <button type="submit" disabled={submitting} className="btn-solid w-full py-3 text-sm">
            {submitting ? 'Aguarde…' : isRegistering ? 'Criar conta' : 'Entrar'}
          </button>

          <p className="text-center text-sm font-medium text-ink-2">
            {isRegistering ? 'Já tem uma conta?' : 'Recebeu um convite?'}{' '}
            <button type="button" onClick={() => { setIsRegistering(!isRegistering); setError(''); }} className="font-extrabold text-done underline underline-offset-4">
              {isRegistering ? 'Fazer login' : 'Criar agora'}
            </button>
          </p>
        </form>
      </div>
    </main>
  );
}
