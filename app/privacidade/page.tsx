import Link from "next/link";

export const metadata = {
  title: "Política de Privacidade · Na Pista",
};

export default function PrivacyPage() {
  return (
    <main className="container" style={{ maxWidth: 780, paddingTop: 48, paddingBottom: 64 }}>
      <div className="stack">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <Link href="/" className="subtle" style={{ fontSize: 13 }}>
            ← Voltar ao Na Pista
          </Link>
          <span className="badge badge-gold">Versão 1.0 · Lei n.º 22/11 (Angola)</span>
        </div>

        <header className="stack-sm">
          <h1 style={{ fontSize: 26, margin: 0 }}>Política de Privacidade — Na Pista</h1>
          <p className="subtle" style={{ margin: 0, fontSize: 13 }}>
            Última actualização: Dezembro de 2026 · Operado por Airton Alexandre, Lda - Prestação de Serviços · Alinhada à Lei n.º 22/11 (Angola)
          </p>
        </header>

        <div className="card stack" style={{ fontSize: 14, lineHeight: 1.65 }}>
          <section className="stack-sm">
            <h2 style={{ fontSize: 17, margin: 0 }}>1. Dados Recolhidos e Finalidade</h2>
            <p className="muted" style={{ margin: 0 }}>
              Recolhemos apenas os dados estritamente necessários à operação da plataforma: identificação e autenticação de Comerciantes, dados das
              Organizações, registos de subscrições e pagamentos, bem como dados de pedidos, contacto e localização dos Consumidores Finais que
              compram nas Lojas Online alojadas no Na Pista. Não vendemos nem cedemos dados pessoais para fins publicitários.
            </p>
          </section>

          <section className="stack-sm">
            <h2 style={{ fontSize: 17, margin: 0 }}>2. Segurança e Pagamentos EMIS GPO</h2>
            <p className="muted" style={{ margin: 0 }}>
              Os dados de cada Organização são isolados por controlo multi-tenant e encriptados em trânsito (HTTPS/TLS). Palavras-passe nunca são
              armazenadas em texto claro. Nos pagamentos online via EMIS GPO, o Na Pista <strong>nunca armazena dados de cartões bancários ou PINs</strong> — toda a autenticação decorre directamente no terminal seguro da EMIS.
            </p>
          </section>

          <section className="stack-sm">
            <h2 style={{ fontSize: 17, margin: 0 }}>3. Infraestrutura e Subcontratantes Técnicos</h2>
            <p className="muted" style={{ margin: 0 }}>
              Para operar o serviço com fiabilidade, utilizamos prestadores tecnológicos essenciais: <strong>Supabase</strong> (base de dados,
              autenticação e armazenamento de imagens em <code>eu-central-1</code>), <strong>Vercel</strong> (alojamento de aplicações e APIs) e{" "}
              <strong>EMIS</strong> (processamento oficial de pagamentos Multicaixa Express / QR).
            </p>
          </section>

          <section className="stack-sm">
            <h2 style={{ fontSize: 17, margin: 0 }}>4. Direitos dos Titulares</h2>
            <p className="muted" style={{ margin: 0 }}>
              Nos termos da Lei n.º 22/11, os utilizadores têm direito de acesso, rectificação, oposição e eliminação dos seus dados pessoais, sem
              prejuízo dos prazos legais de conservação de registos financeiros e fiscais.
            </p>
          </section>
        </div>

        <div className="row" style={{ gap: 16, fontSize: 13 }}>
          <Link href="/termos">Consultar Termos de Utilização →</Link>
        </div>
      </div>
    </main>
  );
}
