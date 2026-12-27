"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseClient } from "../../lib/supabase/client";
import { Button } from "../../components/ui/Button";
import { Alert } from "../../components/ui/Feedback";
import { Field } from "../../components/ui/Form";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("A nova palavra-passe deve ter pelo menos 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("As palavras-passe não coincidem.");
      return;
    }

    setSubmitting(true);
    try {
      const { error: updateError } = await getSupabaseClient().auth.updateUser({ password });
      if (updateError) {
        setError("Não foi possível actualizar a palavra-passe. A ligação pode ter expirado — pede uma nova recuperação.");
        return;
      }
      setDone(true);
      setTimeout(() => router.push("/login"), 1200);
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
          <h1 style={{ fontSize: 18 }}>Definir nova palavra-passe</h1>
        </div>
      </div>

      {done ? (
        <div className="card stack">
          <Alert tone="success" title="Palavra-passe actualizada">
            A tua palavra-passe foi alterada com sucesso.
          </Alert>
          <div style={{ textAlign: "center" }}>
            <Link href="/login">Ir para iniciar sessão</Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="card" noValidate={false}>
          <Field label="Nova palavra-passe" hint="Mínimo 8 caracteres.">
            <input id="new-password" type="password" className="input" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Confirmar nova palavra-passe">
            <input id="confirm-password" type="password" className="input" autoComplete="new-password" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
          </Field>
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" variant="primary" loading={submitting} style={{ width: "100%", justifyContent: "center" }}>
            {submitting ? "A guardar…" : "Guardar palavra-passe"}
          </Button>
          <p className="subtle" style={{ textAlign: "center", fontSize: 13, marginTop: "var(--np-space-4)", marginBottom: 0 }}>
            <Link href="/login">Voltar a iniciar sessão</Link>
          </p>
        </form>
      )}
    </main>
  );
}
