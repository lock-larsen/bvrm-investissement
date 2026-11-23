"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { Formik, Form, Field, ErrorMessage } from "formik";
import * as Yup from "yup";
import { ArrowRight, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { Button } from "../components/ui/button";
import MobilePaymentLogos from "../components/mobile-payment-logos";
import {
  countries,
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
};
type Step = "identity" | "password" | "code" | "verifie";

export default function SignupForm() {
  const [step, setStep] = useState<Step>("identity");
  const [draft, setDraft] = useState<Identity>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirmation, setShowPasswordConfirmation] = useState(false);

  async function start(values: Identity) {
    setDraft(values);
    setStep("password");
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
          firstName: draft.firstName.trim(),
          lastName: draft.lastName.trim(),
          phone: draft.phone.trim(),
          country: draft.country,
        });
        if (!result.ok) {
          setError(
            ["USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"].includes(result.code)
              ? "Un compte existe déjà avec cette adresse. Connectez-vous avec son mot de passe."
              : result.status === 429
                ? "Patientez avant de réessayer."
                : result.status === 400
                  ? "Impossible de poursuivre : vérifiez vos informations et le mot de passe."
                  : "Impossible de poursuivre. Vérifiez votre adresse et le mot de passe.",
          );
          return;
        }
        setStep("code");
      } else if (step === "code") {
        const email = draft.email.trim();
        const result = await authRequest("email-otp/verify-email", {
          email,
          otp: values.get("otp"),
        });
        if (!result.ok) {
          setError(result.status === 429 ? "Patientez avant de réessayer." : "Ce code est incorrect ou expiré.");
          return;
        }
        window.setTimeout(() => window.location.assign("/connexion"), 5000);
        setStep("verifie");
        return;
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
            <ShieldCheck /> Une pièce d’identité à déposer dès votre première connexion.
          </p>
        </div>
        <MobilePaymentLogos />
      </div>
      <div className="panel form-panel">
        {step === "verifie" ? (
          <div>
            <ShieldCheck size={40} className="positive" />
            <h2>Adresse e-mail confirmée</h2>
            <span className="form-badge">ÉTAPE 2 / 2 · VOTRE COMPTE</span>
            <p role="status">
              Votre compte est créé et votre adresse e-mail est confirmée.
              Dernière étape : connectez-vous pour déposer votre pièce
              d’identité et finaliser l’ouverture de votre compte.
            </p>
            <Button
              type="button"
              suppressHydrationWarning
              onClick={() => window.location.assign("/connexion")}
            >
              Aller à la connexion <ArrowRight size={16} />
            </Button>
          </div>
        ) : (
          <Formik
            initialValues={
              draft ?? {
                firstName: "",
                lastName: "",
                phone: phonePrefixes.CI,
                email: "",
                country: "CI",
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
            }).test(
              "full-name-length",
              "Le nom complet ne doit pas dépasser 120 caractères.",
              (v) =>
                !v ||
                `${v.firstName ?? ""} ${v.lastName ?? ""}`.trim().length <= 120,
            )}
            onSubmit={start}
          >
            {({ values, setFieldValue }) =>
              step === "identity" ? (
                <Form>
                  <h2>Ouvrir mon compte titres</h2>
                  <span className="form-badge">ÉTAPE 1 / 2 · VOTRE IDENTITÉ</span>

                  <label>
                    Prénoms
                    <Field
                      name="firstName"
                      autoComplete="given-name"
                      placeholder="Vos prénoms"
                      suppressHydrationWarning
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
                      suppressHydrationWarning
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
                      suppressHydrationWarning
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
                        suppressHydrationWarning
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
                      suppressHydrationWarning
                    />
                    <ErrorMessage
                      name="email"
                      component="small"
                      className="negative"
                    />
                  </label>
                  {error && (
                    <small role="alert" className="negative">
                      {error}
                    </small>
                  )}
                  <Button type="submit" disabled={busy} suppressHydrationWarning>
                    Continuer <ArrowRight size={16} />
                  </Button>
                </Form>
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
                              suppressHydrationWarning
                            />
                            <button type="button" className="password-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"} suppressHydrationWarning>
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
                              suppressHydrationWarning
                            />
                            <button type="button" className="password-toggle" onClick={() => setShowPasswordConfirmation((visible) => !visible)} aria-label={showPasswordConfirmation ? "Masquer la confirmation" : "Afficher la confirmation"} suppressHydrationWarning>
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
                            suppressHydrationWarning
                          />
                        </label>
                      </>
                    )}
                    {error && (
                      <small role="status" className="negative">
                        {error}
                      </small>
                    )}
                    <Button type="submit" disabled={busy} suppressHydrationWarning>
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
                      suppressHydrationWarning
                    >
                      Renvoyer le code
                    </button>
                  )}
                  <a className="link" href="/connexion" suppressHydrationWarning>
                    J’ai déjà un compte
                  </a>
                </>
              )
            }
          </Formik>
        )}
      </div>
    </div>
  );
}
