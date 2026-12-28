import Link from "next/link";

export const metadata = {
  title: "Termos de Utilização · Na Pista",
};

export default function TermsPage() {
  return (
    <main className="container" style={{ maxWidth: 780, paddingTop: 48, paddingBottom: 64 }}>
      <div className="stack">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <Link href="/" className="subtle" style={{ fontSize: 13 }}>
            ← Voltar ao Na Pista
          </Link>
          <span className="badge badge-gold">Versão 1.0 · Fase Piloto (Em validação jurídica)</span>
        </div>

        <header className="stack-sm">
          <h1 style={{ fontSize: 26, margin: 0 }}>Termos e Condições de Utilização — Na Pista</h1>
          <p className="subtle" style={{ margin: 0, fontSize: 13 }}>
            Última actualização: Dezembro de 2026 · Jurisdição: República de Angola · Operado por Airton Alexandre, Lda - Prestação de Serviços
          </p>
        </header>

        <div className="card stack" style={{ fontSize: 14, lineHeight: 1.65 }}>
          <section className="stack-sm">
            <h2 style={{ fontSize: 17, margin: 0 }}>1. Objecto e Papel da Plataforma</h2>
            <p className="muted" style={{ margin: 0 }}>
              O <strong>Na Pista</strong> é uma plataforma tecnológica em modelo <em>Software as a Service</em> (SaaS) operada comercialmente por{" "}
              <strong>Airton Alexandre, Lda - Prestação de Serviços</strong> para gestão comercial, operações de produtos/serviços e disponibilização
              de Loja Online. A <strong>Airton Alexandre, Lda - Prestação de Serviços</strong> actua estritamente como fornecedora de software e
              infraestrutura técnica, não sendo vendedora, produtora nem transportadora dos artigos comercializados pelos Comerciantes.
            </p>
          </section>

          <section className="stack-sm">
            <h2 style={{ fontSize: 17, margin: 0 }}>2. Contas, Organizações e Equipa</h2>
            <p className="muted" style={{ margin: 0 }}>
              Cada Comerciante é responsável pela veracidade dos seus dados, segurança das suas credenciais e gestão das permissões atribuídas aos
              membros da sua Organização (Proprietário, Administrador, Gestor e Colaborador). Cada Organização opera em ambiente isolado.
            </p>
          </section>

          <section className="stack-sm">
            <h2 style={{ fontSize: 17, margin: 0 }}>3. Planos de Gestão, Prazos e Renovações</h2>
            <p className="muted" style={{ margin: 0 }}>
              O acesso aos módulos do Na Pista depende do pacote subscrito (Trial, Pró ou Enterprise). Os prazos de validade e datas limite de
              pagamento são apresentados na área <strong>Plano e Subscrição</strong>. Em caso de vencimento sem renovação, os módulos pagos podem ser
              restritos até regularização, sem eliminação imediata dos dados históricos.
            </p>
          </section>

          <section className="stack-sm">
            <h2 style={{ fontSize: 17, margin: 0 }}>4. Módulo Opcional de Pagamentos (EMIS GPO) e GPO Próprio</h2>
            <p className="muted" style={{ margin: 0 }}>
              A utilização de pagamentos online via <strong>EMIS GPO</strong> é opcional — empresas que prefiram não activar o módulo GPO podem receber
              encomendas directas na Loja Online e acertar o pagamento directamente com o cliente. Para lojas com GPO gerido pelo Na Pista, aplicam-se
              os escalões <strong>Grátis 20%</strong>, <strong>10.000 Kz · 15%</strong>, <strong>20.000 Kz · 10%</strong> ou{" "}
              <strong>50.000 Kz · 5%</strong>. Alternativamente, o Comerciante pode contratar a <strong>Integração do seu Próprio GPO</strong> por uma
              taxa única de <strong>100.000,00 Kz</strong> (<strong>0% comissão por venda</strong>), garantindo previamente possuir autorização oficial
              da EMIS para conclusão em até <strong>15 dias</strong> — sem direito a reembolso caso o prazo expire por falha da empresa contratante, sendo
              necessário pagar novamente o serviço.
            </p>
          </section>

          <section className="stack-sm">
            <h2 style={{ fontSize: 17, margin: 0 }}>5. Responsabilidades do Comerciante</h2>
            <p className="muted" style={{ margin: 0 }}>
              O Comerciante é integralmente responsável pela licitude dos produtos e serviços, transparência de preços em Kwanzas (AOA), cumprimento
              das obrigações fiscais e emissão de facturação perante a AGT, bem como entregas, trocas, devoluções e atendimento ao consumidor final.
            </p>
          </section>

          <section className="stack-sm">
            <h2 style={{ fontSize: 17, margin: 0 }}>6. Propriedade Intelectual e Foro</h2>
            <p className="muted" style={{ margin: 0 }}>
              O software, marca e arquitectura do Na Pista pertencem à <strong>Airton Alexandre, Lda - Prestação de Serviços</strong>; os dados de
              catálogo, clientes e operações pertencem ao respectivo Comerciante. Estes Termos regem-se pela legislação da República de Angola, com foro
              eleito na Comarca de Luanda.
            </p>
          </section>
        </div>

        <div className="row" style={{ gap: 16, fontSize: 13 }}>
          <Link href="/privacidade">Consultar Política de Privacidade →</Link>
        </div>
      </div>
    </main>
  );
}
