import { useState, type SubmitEvent } from 'react';
import { LogIn } from 'lucide-react';

import { Button } from './ui/Button';
import { Field, Input } from './ui/Input';

export function LoginForm({ next, configurado }: { next: string; configurado: boolean }) {
  const [pin, setPin] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!configurado || enviando) return;
    setErro(null);
    if (!pin) {
      setErro('Informe o PIN.');
      return;
    }

    setEnviando(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin, next }),
      });
      const dados = await res.json().catch(() => null);
      if (!res.ok) throw new Error(dados?.error ?? 'Não foi possível entrar.');
      window.location.assign(typeof dados?.next === 'string' ? dados.next : '/');
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro inesperado.');
      setPin('');
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
      {!configurado ? (
        <p
          role="alert"
          className="rounded-lg border border-warn/25 bg-warn-soft px-3 py-2 text-[13px] leading-relaxed text-warn"
        >
          Acesso não configurado. Defina <code className="font-mono">APP_PIN</code> e{' '}
          <code className="font-mono">SESSION_SECRET</code> no <code className="font-mono">.env</code>{' '}
          (local) ou nas variáveis de ambiente do Netlify.
        </p>
      ) : null}

      {erro ? (
        <p
          role="alert"
          className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] text-danger"
        >
          {erro}
        </p>
      ) : null}

      <Field label="PIN de acesso" htmlFor="pin">
        <Input
          id="pin"
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          maxLength={12}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 12))}
          placeholder="0000"
          disabled={!configurado || enviando}
          autoFocus
          className="h-12 text-center font-mono text-xl tracking-[0.4em] placeholder:tracking-[0.4em]"
        />
      </Field>

      <Button type="submit" size="lg" disabled={!configurado || enviando} className="w-full">
        <LogIn className="h-4 w-4" strokeWidth={1.5} />
        {enviando ? 'Entrando…' : 'Entrar'}
      </Button>
    </form>
  );
}
