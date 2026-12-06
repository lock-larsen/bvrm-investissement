import Link from "next/link";
import { ArrowUpRight, LifeBuoy } from "lucide-react";
import { buttonClass } from "../components/ui/button";

export default function NotFound() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-white px-[28px] py-[60px] text-center">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 size-[420px] -translate-x-1/2 rounded-full bg-[#c9a2270d] blur-[70px]"
      />
      <img
        className="mb-[26px] block size-[74px] rounded-full object-contain shadow-[0_10px_25px_#0a2f5c18]"
        src="/logo-bvrm.jpg"
        alt="Logo BVRM Investissement"
        width="74"
        height="74"
      />
      <p className="mb-2 text-[9px] font-[750] uppercase tracking-[2px] text-[#a4862a]">
        Erreur 404
      </p>
      <div
        aria-hidden="true"
        className="bg-gradient-to-br from-[#0a2f5c] via-[#1c4a80] to-[#c9a227] bg-clip-text text-[110px] font-[850] leading-none tracking-[-0.04em] text-transparent max-[760px]:text-[76px]"
      >
        404
      </div>
      <h1 className="mt-[18px] text-[28px] font-bold leading-[1.2] tracking-[-0.03em] text-[#0a2f5c] max-[760px]:text-[24px]">
        Cette page est introuvable
      </h1>
      <p className="mt-[12px] max-w-[440px] text-[13px] leading-[1.75] text-[#77818f]">
        Le lien que vous avez suivi est peut-être incorrect ou la page a été
        déplacée. Vérifiez l'adresse ou revenez à l'accueil pour poursuivre
        votre navigation.
      </p>
      <div className="mt-[30px] flex flex-wrap items-center justify-center gap-[14px]">
        <Link href="/" className={buttonClass}>
          Retour à l'accueil <ArrowUpRight size={15} />
        </Link>
        <Link
          href="/?vue=Assistance"
          className="inline-flex cursor-pointer items-center justify-center gap-2.5 rounded-md border border-[#e6ebf1] bg-white px-[21px] py-[14px] text-xs font-[750] text-[#0a2f5c] transition duration-200 hover:-translate-y-0.5 hover:border-[#c9a227] focus-ring"
        >
          <LifeBuoy size={15} /> Assistance
        </Link>
      </div>
      <p className="mt-[34px] text-[10px] tracking-[1.5px] text-[#a8b2bf] uppercase">
        BVRM Investissement · Investissez dans votre région
      </p>
    </main>
  );
}
