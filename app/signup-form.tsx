"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Formik, Form, Field, ErrorMessage } from "formik";
import * as Yup from "yup";
import { ArrowRight, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { Button } from "../components/ui/button";
import MobilePaymentLogos from "../components/mobile-payment-logos";
import {
  countries,
  identityTypes,
  maxDocumentSize,
  passwordRequirements,
  phonePrefixes,
} from "../lib/onboarding";
import { authRequest } from "./account-client";

type Identity = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  country: string;
  identity: string;
  consent: boolean;
};
type Step = "identity" | "password" | "code" | "upload" | "done";

export default function SignupForm({
  verifiedEmail,
}: {
  verifiedEmail?: string;
}) {
  const [step, setStep] = useState<Step>("identity");
  const [draft, setDraft] = useState<Identity>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const frontFile = useRef<File | null>(null);
  const backFile = useRef<File | null>(null);
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirmation, setShowPasswordConfirmation] = useState(false);
  const temporaryPassword = useRef("");

  async function upload(values: Identity) {
    const body = new FormData();
    body.set("action", "onboarding");
    body.set("firstName", values.firstName.trim());
    body.set("lastName", values.lastName.trim());
    body.set("phone", values.phone.trim());
    body.set("country", values.country);
    body.set("kind", identityTypes[values.identity] ?? "");
    body.set("consent", String(values.consent));
    const requiresBack = values.identity !== "Passeport";
    if (!frontFile.current || (requiresBack && !backFile.current)) {
      setError(requiresBack ? "Sélectionnez le recto et le verso de votre pièce." : "Sélectionnez la page d’identité de votre passeport.");
      setStep("identity");
      return;
    }
    body.set("frontFile", frontFile.current);
    if (requiresBack && backFile.current) body.set("backFile", backFile.current);
    setStep("upload");
    try {
      const response = await fetch("/api/investisseur/documents", {
        method: "POST",
        body,
        redirect: "error",
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.onboardingComplete !== true) {
        const message = result?.error;
        setError(
          typeof message === "string"
            ? message
            : "La pièce n’a pas pu être déposée. Réessayez.",
        );
        return;
      }
      frontFile.current = null;
      backFile.current = null;
      await authRequest("sign-out", {}).catch(() => null);
      window.location.assign("/connexion");
    } catch {
      setError("Envoi indisponible. Réessayez dans un instant.");
    }
  }

  async function start(values: Identity) {
    setError("");
    const validFile = (file: File | null) =>
      !!file &&
      file.size > 0 &&
      file.size <= maxDocumentSize &&
      ["image/jpeg", "image/png"].includes(file.type);
    const requiresBack = values.identity !== "Passeport";
    if (!validFile(frontFile.current) || (requiresBack && !validFile(backFile.current))) {
      setError(requiresBack ? "Choisissez deux photos JPEG ou PNG de 4 Mio maximum chacune." : "Choisissez une photo JPEG ou PNG du passeport, de 4 Mio maximum.");
      return;
    }
    setDraft(values);
    if (verifiedEmail) {
      setBusy(true);
      try {
        await upload(values);
      } finally {
        setBusy(false);
      }
    } else setStep("password");
  }

  async function secure(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      if (step === "password") {
        const password = String(values.get("password") ?? "");
        if (!passwordRequirements.every((rule) => rule.test(password))) {
          setError(
            "Le mot de passe ne respecte pas encore toutes les exigences.",
          );
          return;
        }
        if (password !== values.get("confirmation")) {
          setError("Les mots de passe ne correspondent pas.");
          return;
        }
        const result = await authRequest("sign-up/email", {
          name: `${draft.firstName.trim()} ${draft.lastName.trim()}`,
          email: draft.email.trim(),
          password,
        });
        if (
          !result.ok &&
          ![
            "USER_ALREADY_EXISTS",
            "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
          ].includes(result.code)
        ) {
          setError(
            result.status === 429
              ? "Patientez avant de réessayer."
              : "Impossible de poursuivre. Vérifiez votre adresse et le mot de passe.",
          );
          return;
        }
        temporaryPassword.current = password;
        setStep("code");
      } else if (step === "code") {
        const email = draft.email.trim();
        const result = await authRequest("email-otp/verify-email", {
          email,
          otp: values.get("otp"),
        });
        if (!result.ok) {
          setError("Ce code est incorrect ou expiré.");
          return;
        }
        const password = temporaryPassword.current;
        temporaryPassword.current = "";
        const login = await authRequest("sign-in/email", {
          email,
          password,
        }).catch(() => null);
        if (!login?.ok) {
          window.location.assign("/connexion");
          return;
        }
        await upload(draft);
      }
    } catch {
      setError("Service indisponible. Réessayez dans un instant.");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!draft || busy) return;
    setBusy(true);
    try {
      const result = await authRequest("email-otp/send-verification-otp", {
        email: draft.email.trim(),
        type: "email-verification",
      });
      setError(
        result.status === 429
          ? "Patientez avant de demander un autre code."
          : "Utilisez le dernier code reçu.",
      );
    } catch {
      setError("Impossible de demander un autre code pour le moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="form-layout">
      <div>
        <span className="eyebrow">BIENVENUE CHEZ BVRM INVESTISSEMENT</span>
        <h1>
          Votre premier pas
          <br />
          vers les marchés.
        </h1>
        <p>Un compte titres, une région d’opportunités.</p>
        <div className="onboarding-points">
          <p>
            <ShieldCheck /> Une pièce d’identité valide dès l’ouverture.
          </p>
        </div>
        <MobilePaymentLogos />
      </div>
      <div className="panel form-panel">
        {step === "identity" ? (
          <Formik
            initialValues={
              draft ?? {
                firstName: "",
                lastName: "",
                phone: phonePrefixes.CI,
                email: verifiedEmail ?? "",
                country: "CI",
                identity: "",
                consent: false,
              }
            }
            validationSchema={Yup.object({
              firstName: Yup.string()
                .trim()
                .min(1)
                .max(80)
                .required("Indiquez vos prénoms."),
              lastName: Yup.string()
                .trim()
                .min(1)
                .max(80)
                .required("Indiquez votre nom."),
              phone: Yup.string()
                .matches(
                  /^\+[1-9][0-9]{7,14}$/,
                  "Utilisez le format international, par exemple +2250102030405.",
                )
                .required("Le numéro de téléphone est requis."),
              email: Yup.string()
                .trim()
                .max(254)
                .email("Adresse e-mail invalide.")
                .required("E-mail requis."),
              identity: Yup.string().required(
                "Sélectionnez votre pièce d’identité.",
              ),
              consent: Yup.boolean().oneOf(
                [true],
                "Votre accord est nécessaire.",
              ),
            }).test(
              "full-name-length",
              "Le nom complet ne doit pas dépasser 120 caractères.",
              (v) =>
                !v ||
                `${v.firstName ?? ""} ${v.lastName ?? ""}`.trim().length <= 120,
            )}
            onSubmit={start}
          >
            {({ values, setFieldValue }) => (
              <Form>
                <h2>Ouvrir mon compte titres</h2>
                <span className="form-badge">ÉTAPE 1 / 2 · VOTRE IDENTITÉ</span>
                
                <label>
                  Prénoms
                  <Field
                    name="firstName"
                    autoComplete="given-name"
                    placeholder="Vos prénoms"
                  />
                  <ErrorMessage
                    name="firstName"
                    component="small"
                    className="negative"
                  />
                </label>
                <label>
                  Nom
                  <Field
                    name="lastName"
                    autoComplete="family-name"
                    placeholder="Votre nom de famille"
                  />
                  <ErrorMessage
                    name="lastName"
                    component="small"
                    className="negative"
                  />
                </label>
                <label>
                  Pays de résidence
                  <Field
                    as="select"
                    name="country"
                    onChange={(event: ChangeEvent<HTMLSelectElement>) => {
                      const next = event.target.value as keyof typeof countries;
                      const previousPrefix =
                        phonePrefixes[
                          values.country as keyof typeof countries
                        ] ?? "";
                      const nextPrefix = phonePrefixes[next];
                      const current = values.phone;
                      setFieldValue("country", next);
                      setFieldValue(
                        "phone",
                        previousPrefix && current.startsWith(previousPrefix)
                          ? nextPrefix
                            ? nextPrefix + current.slice(previousPrefix.length)
                            : ""
                          : nextPrefix || current,
                      );
                    }}
                  >
                    {Object.entries(countries).map(([code, label]) => (
                      <option key={code} value={code}>
                        {label}
                      </option>
                    ))}
                  </Field>
                </label>
                <label>
                  Numéro de téléphone
                  <div className="phone-input-row">
                    {phonePrefixes[values.country as keyof typeof countries] && (
                      <span className="phone-prefix" aria-label={`Indicatif ${phonePrefixes[values.country as keyof typeof countries]}`}>
                        {phonePrefixes[values.country as keyof typeof countries]}
                      </span>
                    )}
                    <input
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      value={(() => {
                        const prefix = phonePrefixes[values.country as keyof typeof countries];
                        return prefix && values.phone.startsWith(prefix)
                          ? values.phone.slice(prefix.length)
                          : values.phone;
                      })()}
                      placeholder={phonePrefixes[values.country as keyof typeof countries] ? "Numéro local" : "Indicatif + numéro"}
                      onChange={(event: ChangeEvent<HTMLInputElement>) => {
                        const prefix = phonePrefixes[values.country as keyof typeof countries];
                        setFieldValue("phone", prefix ? `${prefix}${event.target.value.replace(/\D/g, "")}` : event.target.value);
                      }}
                    />
                  </div>
                  <ErrorMessage
                    name="phone"
                    component="small"
                    className="negative"
                  />
                </label>
                <label>
                  Adresse e-mail
                  <Field
                    name="email"
                    type="email"
                    placeholder="vous@exemple.com"
                    readOnly={!!verifiedEmail}
                  />
                  <ErrorMessage
                    name="email"
                    component="small"
                    className="negative"
                  />
                </label>
                <label>
                  Pièce d’identité valide · obligatoire
                  <Field as="select" name="identity" onChange={(event: ChangeEvent<HTMLSelectElement>) => { setFieldValue("identity", event.target.value); if (event.target.value === "Passeport") backFile.current = null; }}>
                    <option value="">Choisir un document</option>
                    <option>CNI</option>
                    <option>Passeport</option>
                    <option>Carte de séjour</option>
                  </Field>
                  <ErrorMessage
                    name="identity"
                    component="small"
                    className="negative"
                  />
                </label>
                <label className="file-label">
                  Photo du recto
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    required
                    onChange={(e) => {
                      frontFile.current = e.target.files?.[0] ?? null;
                    }}
                  />
                </label>
                {values.identity !== "Passeport" && <label className="file-label">
                  Photo du verso
                  <input type="file" accept="image/jpeg,image/png" required onChange={(e) => { backFile.current = e.target.files?.[0] ?? null; }} />
                </label>}
                <small className="muted">
                  Un selfie de contrôle peut être demandé. N’utilisez pas de
                  document réel dans cette démonstration.
                </small>
                <label className="checkbox">
                  <Field name="consent" type="checkbox" /> J’accepte les
                  conditions et reconnais le risque de perte en capital.
                </label>
                <ErrorMessage
                  name="consent"
                  component="small"
                  className="negative"
                />
                {error && (
                  <small role="alert" className="negative">
                    {error}
                  </small>
                )}
                <Button type="submit" disabled={busy}>
                  Continuer <ArrowRight size={16} />
                </Button>
              </Form>
            )}
          </Formik>
        ) : step === "done" ? (
          <>
            <ShieldCheck size={40} className="positive" />
            <h2>Compte créé.</h2>
            <p>
              Votre adresse e-mail est confirmée. Votre dossier de démonstration
              a été déposé et reste en attente de contrôle.
            </p>
            <Button onClick={() => window.location.assign("/espace")}>
              Explorer mon espace <ArrowRight size={16} />
            </Button>
          </>
        ) : step === "upload" ? (
          <>
            <h2>Adresse e-mail confirmée</h2>
            <span className="form-badge">ÉTAPE 2 / 2 · VOTRE COMPTE</span>
            <p role="status">
              {busy ? "Envoi sécurisé de vos pièces…" : error}
            </p>
            {!busy && draft && (
              <Button
                type="button"
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await upload(draft);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Réessayer l’envoi <ArrowRight size={16} />
              </Button>
            )}
            {!busy && (
              <a className="link" href="/inscription">
                Sélectionner une autre pièce
              </a>
            )}
          </>
        ) : (
          <>
            <form key={step} onSubmit={secure}>
              <h2>
                {step === "password"
                  ? "Sécuriser mon compte"
                  : "Vérifier mon adresse"}
              </h2>
              <span className="form-badge">ÉTAPE 2 / 2 · VOTRE COMPTE</span>
              {step === "password" ? (
                <>
                  <label>
                    Mot de passe
                    <div className="password-input-row">
                      <input
                        type={showPassword ? "text" : "password"}
                        name="password"
                        minLength={8}
                        maxLength={128}
                        required
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        aria-describedby="password-requirements"
                      />
                      <button type="button" className="password-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}>
                        {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </label>
                  <div
                    id="password-requirements"
                    className="password-requirements"
                    aria-live="polite"
                  >
                    <div className="password-strength">
                      <span>Force du mot de passe</span>
                      <b>
                        {passwordRequirements.filter((rule) =>
                          rule.test(password),
                        ).length < 3
                          ? "Faible"
                          : passwordRequirements.every((rule) =>
                                rule.test(password),
                              )
                            ? "Forte"
                            : "Moyenne"}
                      </b>
                    </div>
                    {passwordRequirements.map((rule) => (
                      <small
                        key={rule.label}
                        className={
                          rule.test(password)
                            ? "requirement met"
                            : "requirement"
                        }
                      >
                        {rule.test(password) ? "✓" : "○"} {rule.label}
                      </small>
                    ))}
                  </div>
                  <label>
                    Confirmer le mot de passe
                    <div className="password-input-row">
                      <input
                        type={showPasswordConfirmation ? "text" : "password"}
                        name="confirmation"
                        minLength={8}
                        maxLength={128}
                        required
                        autoComplete="new-password"
                        value={passwordConfirmation}
                        onChange={(e) => setPasswordConfirmation(e.target.value)}
                      />
                      <button type="button" className="password-toggle" onClick={() => setShowPasswordConfirmation((visible) => !visible)} aria-label={showPasswordConfirmation ? "Masquer la confirmation" : "Afficher la confirmation"}>
                        {showPasswordConfirmation ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                    {passwordConfirmation && <small role="status" className={password === passwordConfirmation ? "password-match" : "password-mismatch"}>{password === passwordConfirmation ? "Les mots de passe correspondent." : "Les mots de passe ne correspondent pas."}</small>}
                  </label>
                </>
              ) : (
                <>
                  <p>
                    Si un code a été envoyé à {draft?.email}, saisissez-le
                    ci-dessous.
                  </p>
                  <label>
                    Code reçu par e-mail
                    <input
                      name="otp"
                      required
                      pattern="[0-9]{6}"
                      maxLength={6}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                    />
                  </label>
                </>
              )}
              {error && (
                <small role="status" className="negative">
                  {error}
                </small>
              )}
              <Button type="submit" disabled={busy}>
                {step === "password" ? "Envoyer le code" : "Vérifier le code"}{" "}
                <ArrowRight size={16} />
              </Button>
            </form>
            {step === "code" && (
              <button
                type="button"
                className="link"
                onClick={resend}
                disabled={busy}
              >
                Renvoyer le code
              </button>
            )}
            <a className="link" href="/connexion">
              J’ai déjà un compte
            </a>
          </>
        )}
      </div>
    </div>
  );
}
