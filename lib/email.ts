import "server-only";

const RESEND_ENDPOINT = "https://api.resend.com/emails";

export type DepositCreditedEmail = {
  to: string;
  name: string;
  amount: number;
  serial: string;
  activation: boolean;
};

const fmt = (amount: number) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(amount);

export async function sendDepositCreditedEmail(input: DepositCreditedEmail) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("[email] RESEND_API_KEY absente : notification de créditure non envoyée.");
    return false;
  }
  const from = process.env.RESEND_FROM ?? "BVRM Investissement <onboarding@resend.dev>";
  const subject = input.activation
    ? "BVRM — Compte activé : dépôt d'activation crédité"
    : "BVRM — Votre compte a été crédité";
  const html = `
    <p>Bonjour ${input.name},</p>
    <p>Votre dépôt <strong>${fmt(input.amount)} FCFA</strong> (numéro de série
    <strong>${input.serial}</strong>) a été confirmé par votre agent.</p>
    <p>${input.activation
      ? "Votre compte est désormais <strong>activé</strong> : vous pouvez investir sur la BRVM."
      : "Votre solde disponible vient d'être augmenté."}</p>
    <p>L'équipe BVRM Investissement</p>`;
  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [input.to], subject, html }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      console.error("[email] Refus Resend pour la notification de créditure :", response.status);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[email] Envoi de la notification de créditure impossible.", error);
    return false;
  }
}
