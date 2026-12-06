import { redirect } from "next/navigation";
import { buttonClass } from "../../components/ui/button";
import Site from "../site";
import { AuthUnavailableError } from "../../lib/auth";
import {
  accountState,
  DatabaseUnavailableError,
  sessionAccount,
} from "../../lib/db";

export const dynamic = "force-dynamic";

function renderUnavailable() {
  return (
    <main className="min-h-[70vh] pb-20 pt-[35px] max-[760px]:pb-[45px] max-[760px]:pt-6">
      <h1 className="mb-[18px] text-[42px] font-bold leading-[1.2] tracking-[-0.035em] text-[#0a2f5c] max-[760px]:text-[33px]">
        Espace investisseur temporairement indisponible
      </h1>
      <p className="mb-[30px] text-[#77818f]">
        Nous ne pouvons pas charger votre espace pour le moment. Réessayez
        dans quelques instants.
      </p>
      <a className={buttonClass} href="">
        Réessayer
      </a>
    </main>
  );
}

export default async function InvestorPage({
  searchParams,
}: {
  searchParams: Promise<{ titre?: string }>;
}) {
  let account: Awaited<ReturnType<typeof sessionAccount>>;
  try {
    account = await sessionAccount();
  } catch (error) {
    if (!(error instanceof AuthUnavailableError)) throw error;
    console.warn("Espace investisseur : vérification de session Neon Auth indisponible.");
    return renderUnavailable();
  }
  if (!account) redirect("/connexion");
  const state = await accountState(account).catch((error) => {
    if (!(error instanceof DatabaseUnavailableError)) throw error;
    console.warn("Espace investisseur : connexion PostgreSQL indisponible.");
    return "unavailable" as const;
  });
  if (state === "unavailable") return renderUnavailable();
  const { titre } = await searchParams;
  return (
    <Site
      initialPage="Mon espace"
      instrument={typeof titre === "string" ? titre : undefined}
    />
  );
}
