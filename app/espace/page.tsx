import { redirect } from "next/navigation";
import Site from "../site";
import {
  accountState,
  DatabaseUnavailableError,
  sessionAccount,
} from "../../lib/db";

export const dynamic = "force-dynamic";

export default async function InvestorPage({
  searchParams,
}: {
  searchParams: Promise<{ titre?: string }>;
}) {
  const account = await sessionAccount();
  if (!account) redirect("/connexion");
  const state = await accountState(account).catch((error) => {
    if (!(error instanceof DatabaseUnavailableError)) throw error;
    console.warn("Espace investisseur : connexion PostgreSQL indisponible.");
    return "unavailable" as const;
  });
  if (state === "unavailable")
    return (
      <main className="subpage">
        <h1>Espace investisseur temporairement indisponible</h1>
        <p>
          Nous ne pouvons pas charger votre espace pour le moment. Réessayez
          dans quelques instants.
        </p>
        <a className="button" href="">
          Réessayer
        </a>
      </main>
    );
  if (state === "admin")
    return (
      <main className="subpage">
        <h1>Accès investisseur non disponible</h1>
        <a href="/">Retour à l’accueil</a>
      </main>
    );
  if (state === "incomplete") redirect("/inscription");
  const { titre } = await searchParams;
  return (
    <Site
      initialPage="Mon espace"
      instrument={typeof titre === "string" ? titre : undefined}
    />
  );
}
