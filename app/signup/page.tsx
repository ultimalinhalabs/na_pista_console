"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseClient } from "../../lib/supabase/client";
import { useSession } from "../../lib/session/SessionContext";
import { Button } from "../../components/ui/Button";
import { Alert } from "../../components/ui/Feedback";
import { Field } from "../../components/ui/Form";

function describeSignUpError(message: string): string {
  if (/already registered|already exists/i.test(message)) return "Já existe uma conta associada a este email. Tenta iniciar sessão.";
  if (/password/i.test(message)) return "A palavra-passe não cumpre os requisitos mínimos de segurança (mínimo 8 caracteres).";
  if (/rate limit|too many/i.test(message)) return "Demasiadas tentativas seguidas. Aguarda alguns minutos e tenta novamente.";
  return "Não foi possível criar a conta. Verifica os dados e tenta de novo.";
}

export default function SignUpPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const router = useRouter();
  const { loading, authenticated, refreshIdentity } = useSession();

  useEffect(() => {
    if (!loading && authenticated) router.replace("/");
  }, [loading, authenticated, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("A palavra-passe deve ter pelo menos 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("As palavras-passe não coincidem.");
      return;
    }

    setSubmitting(true);
    try {
      const emailRedirectTo = typeof window !== "undefined" ? `${window.location.origin}/login` : undefined;
      const { data, error: signUpError } = await getSupabaseClient().auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo,
          ...(fullName.trim() ? { data: { full_name: fullName.trim() } } : {}),
        },
      });

      if (signUpError) {
        setError(describeSignUpError(signUpError.message));
        return;
      }

      if (data.session) {
        await refreshIdentity();
        router.push("/?new=1");
        return;
      }

      setAwaitingConfirmation(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="container" style={{ maxWidth: 420, paddingTop: 72 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, marginBottom: 28 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/mark.png" alt="Na Pista" width={56} height={66} />
        <div style={{ textAlign: "center" }}>
          <h1 style={{ fontSize: 18 }}>Criar conta no Na Pista</h1>
          <p className="subtle" style={{ fontSize: 13, margin: "4px 0 0" }}>
            Cria a tua conta de comerciante para configurar a tua empresa.
          </p>
        </div>
      </div>

      {awaitingConfirmation ? (
        <div className="card stack">
          <Alert tone="success" title="Verifica o teu email">
            Enviámos uma ligação de confirmação para <strong>{email}</strong>. Confirma o teu email e depois inicia sessão para criar a tua organização e escolher um plano.
          </Alert>
          <div style={{ textAlign: "center" }}>
            <Link href="/login">Ir para iniciar sessão</Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="card" noValidate={false}>
          <Field label="Nome completo (opcional)">
            <input id="full-name" type="text" className="input" autoComplete="name" maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Ex.: Maria Santos" />
          </Field>
          <Field label="Email">
            <input id="email" type="email" className="input" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@empresa.ao" />
          </Field>
          <Field label="Palavra-passe" hint="Mínimo 8 caracteres.">
            <input id="password" type="password" className="input" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Confirmar palavra-passe">
            <input id="confirm-password" type="password" className="input" autoComplete="new-password" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
          </Field>
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" variant="primary" loading={submitting} style={{ width: "100%", justifyContent: "center" }}>
            {submitting ? "A criar conta…" : "Criar conta"}
          </Button>
          <p className="subtle" style={{ textAlign: "center", fontSize: 12, marginTop: "var(--np-space-3)", marginBottom: 0 }}>
            Ao criar conta, concordas com os{" "}
            <Link href="/termos" target="_blank">
              Termos de Utilização
            </Link>{" "}
            e a{" "}
            <Link href="/privacidade" target="_blank">
              Política de Privacidade
            </Link>{" "}
            do Na Pista.
          </p>
          <p className="subtle" style={{ textAlign: "center", fontSize: 13, marginTop: "var(--np-space-4)", marginBottom: 0 }}>
            Já tens conta? <Link href="/login">Entrar</Link>
          </p>
        </form>
      )}
    </main>
  );
}
