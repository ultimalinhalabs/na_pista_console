"use client";

import Link from "next/link";
import { useState } from "react";
import { getSupabaseClient } from "../../lib/supabase/client";
import { Button } from "../../components/ui/Button";
import { Alert } from "../../components/ui/Feedback";
import { Field } from "../../components/ui/Form";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const redirectTo = typeof window !== "undefined" ? `${window.location.origin}/reset-password` : undefined;
      const { error: resetError } = await getSupabaseClient().auth.resetPasswordForEmail(email.trim(), { redirectTo });
      if (resetError) {
        if (/rate limit|too many/i.test(resetError.message)) {
          setError("Demasiadas tentativas seguidas. Aguarda alguns minutos antes de tentar de novo.");
          return;
        }
        if (resetError.status === 401 || resetError.status === 403 || (resetError.status && resetError.status >= 500)) {
          setError("Serviço de autenticação temporariamente indisponível ou mal configurado. Tenta mais tarde.");
          return;
        }
      }
      // Always show a neutral confirmation message so account existence cannot be enumerated.
      setSent(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="container" style={{ maxWidth: 400, paddingTop: 96 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, marginBottom: 28 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/mark.png" alt="Na Pista" width={56} height={66} />
        <div style={{ textAlign: "center" }}>
          <h1 style={{ fontSize: 18 }}>Recuperar palavra-passe</h1>
          <p className="subtle" style={{ fontSize: 13, margin: "4px 0 0" }}>
            Indica o teu email para receber uma ligação de redefinição.
          </p>
        </div>
      </div>

      {sent ? (
        <div className="card stack">
          <Alert tone="success" title="Pedido enviado">
            Se existir uma conta associada a <strong>{email}</strong>, enviámos uma ligação para redefinir a palavra-passe.
          </Alert>
          <div style={{ textAlign: "center" }}>
            <Link href="/login">Voltar a iniciar sessão</Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="card" noValidate={false}>
          <Field label="Email">
            <input id="email" type="email" className="input" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" variant="primary" loading={submitting} style={{ width: "100%", justifyContent: "center" }}>
            {submitting ? "A enviar…" : "Enviar ligação de recuperação"}
          </Button>
          <p className="subtle" style={{ textAlign: "center", fontSize: 13, marginTop: "var(--np-space-4)", marginBottom: 0 }}>
            <Link href="/login">Voltar a iniciar sessão</Link>
          </p>
        </form>
      )}
    </main>
  );
}
