"use client";
import { useState, useEffect, useRef } from "react";
import SignupForm from "./signup-form";
import LoginForm from "./login-form";
import Dashboard from "./espace/dashboard";
import { motion, useReducedMotion } from "framer-motion";
import { authSession } from "./account-client";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowUpRight,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Search,
  ShieldCheck,
  Smartphone,
  Wallet,
  Globe2,
  Menu,
  X,
  TrendingUp,
  Landmark,
  Check,
  MessageCircle,
  ChartNoAxesCombined,
  Download,
  LockKeyhole,
  Plus,
  ArrowDownLeft,
} from "lucide-react";
import {
  stocks,
  bonds,
  indices,
  sessionDate,
  fmt,
  percent,
  variation,
} from "./data";
import { Button } from "../components/ui/button";
import { CountNumber } from "../components/count-number";
import Link from "next/link";

type Stock = (typeof stocks)[number];
const composite = { ...stocks[0], ...indices[0], name: "BRVM Composite" };
const trend = (change: number) =>
  change > 0 ? "text-[#16a34a]" : change < 0 ? "text-[#dc2626]" : "";
const logoColors = [
  "bg-[#eaf5ee] text-[#3c9c69]",
  "bg-[#fff0e5] text-[#ef8a35]",
  "bg-[#fceced] text-[#bc3548]",
  "bg-[#e8f1fc] text-[#3973b8]",
  "bg-[#faf0db] text-[#b3932e]",
];
const walletColors: Record<string, string> = {
  "wallet-orange": "bg-black",
  "wallet-mtn": "bg-[#ffcc00]",
  "wallet-moov": "bg-[#ef6900]",
  "wallet-airtel": "",
  "wallet-tmoney": "",
  "wallet-wave": "bg-[#1cb3df]",
};
const walletClass = (name: string) =>
  `block h-[52px] w-[72px] shrink-0 rounded-md object-contain transition duration-200 hover:-translate-y-1 hover:scale-[1.06] hover:shadow-[0_7px_14px_#0a2f5c25] max-[480px]:h-12 max-[480px]:w-16 ${walletColors[name] ?? ""}`;
const dot =
  "inline-block size-[5px] rounded-full bg-[#2dd17b] shadow-[0_0_7px_#2dd17b50]";
const revealClass =
  "opacity-0 translate-y-6 [transition:opacity_0.5s_ease_var(--reveal-delay,0ms),translate_0.6s_cubic-bezier(0.2,0.7,0.3,1)_var(--reveal-delay,0ms)] data-[visible=true]:opacity-100 data-[visible=true]:translate-y-0 data-[above=true]:-translate-y-6 focus-within:opacity-100 focus-within:translate-y-0 motion-reduce:opacity-100 motion-reduce:translate-y-0 print:opacity-100 print:translate-y-0";
const eyebrowClass =
  "mb-3 block text-[8px] font-[750] tracking-[1.6px] text-[#a4862a] max-[760px]:mb-[11px] max-[760px]:text-[7px] max-[760px]:tracking-[1.3px]";
const h2Class =
  "text-[32px] font-bold leading-[1.2] tracking-[-0.035em] text-[#0a2f5c] max-[1000px]:text-[28px] max-[760px]:text-[28px] max-[760px]:leading-[1.25]";
const h3Class =
  "text-[19px] font-bold leading-[1.2] tracking-[-0.035em] text-[#0a2f5c]";
const sectionHeadingClass =
  "mb-[29px] flex items-end justify-between gap-6 max-[760px]:mb-[23px] max-[760px]:block";
const sectionHeadingPClass =
  "mt-[11px] text-[11px] text-[#77818f] max-[760px]:mt-3 max-[760px]:leading-[1.8]";
const panelClass =
  "rounded-xl border border-[#e5eaf0] bg-white p-[25px] shadow-[0_4px_25px_#0a2f5c03] print:shadow-none";
const mutedClass = "my-4 text-[11px] leading-[1.8] text-[#8b98a7]";
const linkClass =
  "mt-[23px] flex cursor-pointer items-center gap-[9px] text-[10px] font-bold text-[#0a2f5c] focus-ring disabled:cursor-not-allowed disabled:opacity-40 [&>svg]:shrink-0 [&>svg]:transition-transform [&>svg]:duration-200 hover:[&>svg]:translate-x-[3px] hover:[&>svg]:-translate-y-[2px]";
const labelClass = "my-[15px] block text-[11px] text-[#52677f]";
const fieldClass =
  "mt-[7px] block w-full rounded-md border border-[#e0e7ee] bg-white px-[13px] py-3 text-xs text-[#374151] focus-ring";
const thClass =
  "bg-[#f7f9fb] px-[18px] py-[13px] text-[8px] font-semibold tracking-[0.6px] text-[#929dad] max-[760px]:px-[13px] max-[760px]:py-[11px]";
const thFirstClass = `${thClass} pl-[22px] max-[760px]:pl-[15px]`;
const tdClass =
  "border-b border-[#edf1f5] px-[18px] py-3 text-[10px] max-[760px]:px-[13px] max-[760px]:py-[11px]";
const tdFirstClass = `${tdClass} pl-[22px] max-[760px]:pl-[15px]`;
const numericClass =
  "[font-variant-numeric:tabular-nums] text-[11px] font-[650] text-[#29405b]";
const selectedClass = "bg-[#eef2f7] font-[650] text-[#0a2f5c]";
const faqListClass = "w-full";
const faqItemClass =
  "border-b border-[#e8edf2] first:border-t first:border-[#e8edf2]";
const faqButtonClass =
  "flex w-full cursor-pointer items-center justify-between gap-5 py-[18px] text-left text-[11px] font-semibold text-[#334d6b] focus-ring max-[760px]:py-[17px]";
const faqAnswerClass =
  "animate-answer-reveal pb-[19px] text-[11px] leading-[1.8] text-[#77818f]";
const faqs = [
  [
    "Quel montant faut-il pour commencer ?",
    "Le dépôt initial est de 100 000 FCFA minimum. Une fois crédité, il suffit pour passer vos ordres. Les recharges ultérieures, facultatives, commencent à 10 000 FCFA.",
  ],
  [
    "Quels documents faut-il pour ouvrir un compte ?",
    "Une CNI, un passeport ou une carte de séjour en cours de validité est obligatoire. Un selfie de contrôle peut être demandé. Vous disposez de 14 jours pour fournir le justificatif de domicile dans Mes documents, sans blocage du compte. Tout refus est motivé.",
  ],
  [
    "Comment sont calculés les frais ?",
    "Chaque achat ou vente comporte 1 % de courtage et 0,30 % de commissions de marché, soit 1,30 % au total. Le détail est présenté avant validation.",
  ],
  [
    "Puis-je investir depuis un autre pays de l’UEMOA ?",
    "La plateforme s’adresse aux investisseurs de Côte d’Ivoire, du Sénégal, du Burkina Faso, du Mali, du Bénin, du Togo, du Niger et de Guinée-Bissau, ainsi qu’à la diaspora selon éligibilité.",
  ],
  [
    "Un relevé bancaire est-il obligatoire ?",
    "Seulement pour un virement bancaire ou le versement de dividendes par virement. Les dividendes par Mobile Money ne nécessitent pas de relevé bancaire.",
  ],
  [
    "Puis-je retirer mon argent ?",
    "Les retraits portent uniquement sur votre solde non investi. Votre demande est vérifiée et traitée sous 24 heures ouvrées.",
  ],
  [
    "Mes investissements sont-ils garantis ?",
    "Non. Les actions et obligations comportent un risque de perte en capital. Les performances passées ne préjugent pas des performances futures.",
  ],
];
function Spark({
  up = true,
  className = "h-[30px] w-[75px]",
}: {
  up?: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 100 35" className={className} aria-hidden="true">
      <path
        d={
          up
            ? "M0 29L8 26L15 28L23 20L32 24L40 16L48 19L56 9L63 14L70 8L78 10L85 3L91 7L100 1"
            : "M0 3L10 7L18 4L26 13L34 10L43 20L53 15L61 24L70 21L78 29L87 25L100 33"
        }
        fill="none"
        stroke={up ? "#16A34A" : "#DC2626"}
        strokeWidth="2"
      />
    </svg>
  );
}
function Chart({
  line = false,
  seed = 0,
  price = composite.price,
  change = composite.change,
  className = "mt-[11px] block h-auto w-full",
}: {
  line?: boolean;
  seed?: number;
  price?: number;
  change?: number;
  className?: string;
}) {
  const step = price * 0.005;
  const end = 90;
  const start = end + ((price - price / (1 + change / 100)) / step) * 40;
  const vals = Array.from({ length: 52 }, (_, i) => {
    const t = i / 51;
    return (
      start +
      (end - start) * t +
      Math.sin(Math.PI * t) *
        (Math.sin(i * 0.65 + seed) * 17 + Math.cos(i * 1.3) * 8)
    );
  });
  const top = 30 + 40 * Math.floor((Math.min(30, ...vals) - 30) / 40);
  const bottom = 30 + 40 * Math.ceil((Math.max(190, ...vals) - 30) / 40);
  /* Keep SVG coordinates identical across server and browser math engines. */ const scale =
    (y: number) =>
      Math.round((30 + ((y - top) * 160) / (bottom - top)) * 1000) / 1000;
  return (
    <svg
      className={className}
      viewBox="0 0 640 220"
      role="img"
      aria-label="Graphique illustratif du marché"
    >
      <defs>
        <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#16a34a" stopOpacity=".18" />
          <stop offset="1" stopColor="#16a34a" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[30, 70, 110, 150, 190].map((y, i) => (
        <g key={y}>
          <line
            x1="10"
            y1={y}
            x2="585"
            y2={y}
            stroke="#e7edf2"
            strokeDasharray="3 4"
          />
          <text x="596" y={y + 4} fill="#8b98a8" fontSize="10">
            {fmt(
              price + ((end - (top + (i * (bottom - top)) / 4)) * step) / 40,
            )}
          </text>
        </g>
      ))}
      {line ? (
        <>
          <path
            d={
              "M10 200 " +
              vals.map((v, i) => `L${10 + i * 11} ${scale(v)}`).join(" ") +
              " L571 200Z"
            }
            fill="url(#area)"
          />
          <polyline
            points={vals.map((v, i) => `${10 + i * 11},${scale(v)}`).join(" ")}
            fill="none"
            stroke="#16a34a"
            strokeWidth="2.5"
          />
        </>
      ) : (
        vals.map((v, i) => (
          <g key={i} stroke={i % 3 ? "#16a34a" : "#dc2626"}>
            <line
              x1={12 + i * 11}
              x2={12 + i * 11}
              y1={scale(v) - 12}
              y2={scale(v) + 16}
            />
            <rect
              x={9 + i * 11}
              y={scale(v) - (i % 3 ? 12 : 0)}
              width="6"
              height={i % 3 ? 12 : 8}
              fill={i % 3 ? "#16a34a" : "#dc2626"}
            />
            <rect
              x={9 + i * 11}
              y={197 - (i % 5) * 3}
              width="6"
              height={8 + (i % 5) * 3}
              opacity=".15"
              fill={i % 3 ? "#16a34a" : "#dc2626"}
            />
          </g>
        ))
      )}
      {["09:00", "10:00", "11:00", "12:00", "13:00", "14:00"].map((x, i) => (
        <text key={x} x={12 + i * 108} y="219" fill="#8b98a8" fontSize="10">
          {x}
        </text>
      ))}
    </svg>
  );
}
export default function Site({
  initialPage = "Accueil",
  instrument,
}: {
  initialPage?: string;
  instrument?: string;
}) {
  const reduceMotion = useReducedMotion();
  const [page, setPage] = useState(initialPage),
    [menu, setMenu] = useState(false),
    [time, setTime] = useState(""),
    [tick, setTick] = useState(0),
    [query, setQuery] = useState(""),
    [sector, setSector] = useState("Tous les secteurs"),
    [country, setCountry] = useState("Tous les pays"),
    [all, setAll] = useState(false),
    [selected, setSelected] = useState<Stock>(composite),
    [line, setLine] = useState(false),
    [period, setPeriod] = useState("1 jour"),
    [modal, setModal] = useState(false),
    [action, setAction] = useState("Acheter"),
    [qty, setQty] = useState(1),
    [orderType, setOrderType] = useState("Au marché"),
    [limit, setLimit] = useState(0),
    [orderBusy, setOrderBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [faq, setFaq] = useState(-1),
    [sessionName, setSessionName] = useState("");
  useEffect(() => {
    const clock = () =>
      setTime(
        new Date().toLocaleTimeString("fr-FR", { timeZone: "Africa/Abidjan" }),
      );
    clock();
    const a = setInterval(clock, 1000),
      b = setInterval(() => setTick((t) => t + 1), 2500);
    return () => {
      clearInterval(a);
      clearInterval(b);
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const a = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(a);
  }, [notice]);
  useEffect(() => {
    let active = true;
    authSession()
      .then(({ user }) => {
        if (active && user?.name) setSessionName(String(user.name));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (reduceMotion || !("IntersectionObserver" in window)) return;
    // Observe every block marked data-reveal on every route, without hiding navigation.
    const targets = new Set<HTMLElement>();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const target = entry.target as HTMLElement;
          target.dataset.above =
            entry.boundingClientRect.bottom <= 0 ? "true" : "false";
          target.dataset.visible = entry.isIntersecting ? "true" : "false";
        });
      },
      { threshold: 0, rootMargin: "-24px 0px -24px 0px" },
    );
    const registerTargets = () =>
      document
        .querySelectorAll<HTMLElement>("[data-reveal]")
        .forEach((target, index) => {
          if (targets.has(target)) return;
          targets.add(target);
          target.style.setProperty("--reveal-delay", `${(index % 3) * 60}ms`);
          observer.observe(target);
        });
    registerTargets();
    // Newly rendered panels also receive entry and exit animations.
    const mutations = new MutationObserver((records) => {
      if (
        !records.some((record) =>
          [...record.addedNodes, ...record.removedNodes].some(
            (node) => node.nodeType === 1,
          ),
        )
      )
        return;
      targets.forEach((target) => {
        if (!target.isConnected) {
          observer.unobserve(target);
          targets.delete(target);
        }
      });
      registerTargets();
    });
    mutations.observe(document.querySelector("main") || document.body, {
      childList: true,
      subtree: true,
    });
    return () => {
      mutations.disconnect();
      observer.disconnect();
      targets.forEach((target) => {
        delete target.dataset.visible;
        delete target.dataset.above;
        target.style.removeProperty("--reveal-delay");
      });
    };
  }, [page, reduceMotion]);
  function nav(p: string) {
    const route = {
      "Ouverture de compte": "/inscription",
      Connexion: "/connexion",
      "Mon espace": "/espace",
    }[p];
    if (route) {
      window.location.assign(route);
      return;
    }
    if (
      ["Ouverture de compte", "Connexion", "Mon espace"].includes(initialPage)
    ) {
      window.location.assign(
        p === "Accueil" ? "/" : "/?vue=" + encodeURIComponent(p),
      );
      return;
    }
    setPage(p);
    setMenu(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  const filtered = stocks.filter(
    (s) =>
      (s.code + " " + s.name).toLowerCase().includes(query.toLowerCase()) &&
      (sector === "Tous les secteurs" || s.sector === sector) &&
      (country === "Tous les pays" || s.country === country),
  );
  const orderRequest = useRef<{ signature: string; id: string }>(null);
  function trade(s: Stock) {
    orderRequest.current = null;
    setSelected(s);
    setQty(1);
    setModal(true);
  }
  const total =
      (orderType === "À cours limité" && limit ? limit : selected.price) * qty,
    fees = total * 0.013;
  async function submitOrder() {
    if (orderBusy) return;
    const order = {
      action: "order",
      code: selected.code,
      side: action === "Acheter" ? "buy" : "sell",
      orderType: orderType === "Au marché" ? "market" : "limit",
      quantity: qty,
      limit,
    };
    const signature = JSON.stringify(order);
    if (orderRequest.current?.signature !== signature)
      orderRequest.current = { signature, id: crypto.randomUUID() };
    setOrderBusy(true);
    try {
      const response = await fetch("/api/investisseur", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...order, requestId: orderRequest.current.id }),
      });
      if (response.status === 401) {
        window.location.assign(
          "/espace?titre=" + encodeURIComponent(selected.code),
        );
        return;
      }
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setNotice(data.error || "Ordre indisponible.");
        return;
      }
      orderRequest.current = null;
      setModal(false);
      if (page === "Mon espace")
        window.location.assign(
          "/espace?titre=" + encodeURIComponent(selected.code),
        );
      else setNotice("Ordre enregistré. Consultez 'Mon espace' → Ordres.");
    } catch {
      setNotice(
        "Impossible de confirmer l’ordre. Réessayez sans modifier les paramètres.",
      );
    } finally {
      setOrderBusy(false);
    }
  }
  const table = (topClass: string) => (
    <section className={topClass} id="cotations">
      <div data-reveal className={`${revealClass} ${sectionHeadingClass}`}>
        <div>
          <span className={eyebrowClass}>LE MARCHÉ À PORTÉE DE MAIN</span>
          <h2 className={h2Class}>Les opportunités de notre région.</h2>
          <p className={sectionHeadingPClass}>
            Explorez les entreprises qui font avancer l’Afrique de l’Ouest.
          </p>
        </div>
        <span className="flex items-center gap-2 whitespace-nowrap rounded-[30px] border border-[#dbede2] bg-[#eff8f2] px-[11px] py-1.5 text-[9px] text-[#36865a] max-[760px]:mt-[15px] max-[760px]:inline-flex max-[760px]:text-[8px]">
          <i className={dot} /> Marché en mouvement
        </span>
      </div>
      <div
        data-reveal
        className={`${revealClass} overflow-hidden rounded-xl border border-[#e4eaf1] shadow-[0_4px_25px_#0a2f5c03]`}
      >
        <div className="flex h-[53px] items-stretch gap-[26px] border-b border-[#e8edf2] px-[23px] max-[760px]:h-12 max-[760px]:gap-[22px] max-[760px]:px-[15px]">
          <button className="relative flex cursor-pointer items-center gap-2 text-[11px] font-bold text-[#0a2f5c] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#c9a227] after:content-[''] focus-ring">
            Actions{" "}
            <span className="rounded bg-[#edf1f6] px-[5px] py-px text-[8px]">
              48
            </span>
          </button>
          <button
            className="relative flex cursor-pointer items-center gap-2 text-[11px] text-[#96a0ad] focus-ring"
            onClick={() => nav("Obligations")}
          >
            Obligations <ArrowUpRight size={14} />
          </button>
          <small className="ml-auto self-center text-[8px] text-[#9aa4b0] max-[760px]:hidden">
            Clôture du {sessionDate}
          </small>
        </div>
        <div className="flex gap-3 bg-[#fdfefe] px-[22px] py-[18px] max-[760px]:flex-wrap max-[760px]:gap-[9px] max-[760px]:p-[14px]">
          <label className="flex max-w-[375px] flex-1 items-center gap-[9px] rounded-md border border-[#e5eaf0] bg-white px-3 text-[#9aa5b1] max-[760px]:w-full max-[760px]:max-w-none max-[760px]:flex-none max-[760px]:basis-full">
            <Search size={17} />
            <input
              placeholder="Rechercher une valeur, un code…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full border-0 py-[9px] text-[10px] outline-none max-[760px]:text-[11px]"
              suppressHydrationWarning
            />
          </label>
          <select
            aria-label="Secteur"
            value={sector}
            onChange={(e) => setSector(e.target.value)}
            className="ml-auto cursor-pointer rounded-md border border-[#e5eaf0] bg-white px-3 py-2 text-[10px] text-[#637185] focus-ring max-[760px]:ml-0 max-[760px]:w-[45%] max-[760px]:flex-1 max-[760px]:p-2 max-[760px]:text-[9px]"
          >
            {["Tous les secteurs", ...new Set(stocks.map((s) => s.sector))].map(
              (s) => (
                <option key={s}>{s}</option>
              ),
            )}
          </select>
          <select
            aria-label="Pays"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="cursor-pointer rounded-md border border-[#e5eaf0] bg-white px-3 py-2 text-[10px] text-[#637185] focus-ring max-[760px]:w-[45%] max-[760px]:flex-1 max-[760px]:p-2 max-[760px]:text-[9px]"
          >
            {["Tous les pays", ...new Set(stocks.map((s) => s.country))].map(
              (s) => (
                <option key={s}>{s}</option>
              ),
            )}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse whitespace-nowrap text-left">
            <thead>
              <tr>
                <th className={thFirstClass}>VALEUR</th>
                <th className={thClass}>SECTEUR</th>
                <th className={thClass}>DERNIER COURS</th>
                <th className={thClass}>VARIATION</th>
                <th className={thClass}>POINTS</th>
                <th className={thClass}>7 DERNIERS JOURS</th>
                <th className={thClass} />
              </tr>
            </thead>
            <tbody>
              {filtered
                .slice(0, page === "Cotations" || all ? 48 : 6)
                .map((s) => (
                  <tr key={s.code}>
                    <td className={tdFirstClass}>
                      <button
                        className="flex cursor-pointer items-center gap-[11px] text-left focus-ring"
                        onClick={() => {
                          setSelected(s);
                          document
                            .getElementById("graphiques")
                            ?.scrollIntoView({ behavior: "smooth" });
                        }}
                      >
                        <span
                          className={`flex size-[30px] items-center justify-center rounded-[7px] text-[10px] font-bold ${logoColors[s.id % 5]}`}
                        >
                          {s.code.slice(0, 2)}
                        </span>
                        <span>
                          <b className="block text-[11px] font-[650] text-[#263f5b]">
                            {s.name}
                          </b>
                          <small className="mt-[3px] block text-[8px] text-[#98a3b2]">
                            {s.code}{" "}
                            <span className="text-[7px]">· {s.country}</span>
                          </small>
                        </span>
                      </button>
                    </td>
                    <td className={tdClass}>
                      <span className="rounded bg-[#f3f5f8] px-[7px] py-1 text-[8px] text-[#8290a0]">
                        {s.sector}
                      </span>
                    </td>
                    <td
                      className={`${tdClass} ${numericClass} ${
                        tick > 0 && s.id % 4 === tick % 4 && s.change !== 0
                          ? s.change > 0
                            ? "animate-flash"
                            : "animate-flash-red"
                          : ""
                      }`}
                      key={s.code}
                    >
                      <CountNumber text={fmt(s.price)} />{" "}
                      <small className="ml-[3px] text-[7px] font-normal text-[#9aa4b0]">
                        FCFA
                      </small>
                    </td>
                    <td className={tdClass}>
                      <span
                        className={`${trend(s.change)} ${s.change !== 0 ? "text-[9px]" : ""}`}
                      >
                        <CountNumber text={variation(s.change)} />
                      </span>
                    </td>
                    <td className={`${tdClass} ${trend(s.change)}`}>
                      {s.change > 0 ? "+" : ""}
                      <CountNumber
                        text={fmt(s.price - s.price / (1 + s.change / 100))}
                      />
                    </td>
                    <td className={tdClass}>
                      <Spark up={s.change >= 0} className="h-[25px] w-[75px]" />
                    </td>
                    <td className={tdClass}>
                      <button
                        className="flex size-[25px] cursor-pointer items-center justify-center rounded-[5px] border border-[#e4eaf0] text-[#8b9bad] hover:bg-[#0a2f5c] hover:text-white focus-ring"
                        onClick={() => trade(s)}
                        aria-label={"Acheter " + s.name}
                      >
                        <Plus size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <p className="p-[35px] text-center text-xs text-[#8d9aac] max-[760px]:px-[3px] max-[760px]:py-[25px]">
              Aucune valeur ne correspond à votre recherche.
            </p>
          )}
        </div>
        <div className="flex items-center justify-between px-[22px] py-[15px] max-[760px]:gap-2.5 max-[760px]:p-[14px]">
          <small className="text-[8px] text-[#9da7b3] max-[760px]:max-w-[150px] max-[760px]:text-[7px]">
            {Math.min(filtered.length, page === "Cotations" || all ? 48 : 6)}{" "}
            sur {filtered.length} entrées
          </small>
          <button
            className="flex cursor-pointer items-center gap-2.5 text-[9px] font-bold text-[#0a2f5c] focus-ring max-[760px]:whitespace-nowrap max-[760px]:gap-[5px]"
            onClick={() => {
              if (page === "Cotations") setAll(!all);
              else setAll(!all);
            }}
          >
            {all ? "Réduire la liste" : "Voir toutes les valeurs"}{" "}
            <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </section>
  );
  const charts = (
    <section className="pt-[76px] max-[760px]:pt-12" id="graphiques">
      <div data-reveal className={`${revealClass} ${sectionHeadingClass}`}>
        <div>
          <span className={eyebrowClass}>PRENEZ DU RECUL</span>
          <h2 className={h2Class}>Une vision claire du marché.</h2>
          <p className={sectionHeadingPClass}>
            Analysez les tendances, prenez vos décisions en toute autonomie.
          </p>
        </div>
        <span className="rounded border border-[#e2e8ef] px-[9px] py-1.5 text-[7px] tracking-[1px] text-[#94a0ae] max-[760px]:hidden">
          GRAPHIQUES INTERACTIFS
        </span>
      </div>
      <div className="grid grid-cols-[1fr_310px] gap-[25px] max-[1000px]:grid-cols-[1fr_270px] max-[760px]:grid-cols-1 max-[760px]:gap-[17px]">
        <div
          data-reveal
          className={`${revealClass} ${panelClass} max-[760px]:p-4`}
        >
          <div className="flex items-start justify-between max-[760px]:gap-2.5">
            <div>
              <select
                value={selected.code}
                onChange={(e) =>
                  setSelected(
                    stocks.find((s) => s.code === e.target.value) || composite,
                  )
                }
                aria-label="Valeur du graphique"
                className="max-w-[210px] cursor-pointer border-0 p-0 text-xs font-semibold text-[#0a2f5c] focus-ring max-[760px]:max-w-[180px] max-[760px]:text-[11px]"
              >
                <option value="COMPOSITE">BRVM Composite</option>
                {stocks.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
              <h3 className="mt-2.5 flex items-center gap-3 text-[27px] font-bold leading-[1.2] tracking-[-0.035em] text-[#0a2f5c] max-[760px]:text-[26px]">
                <CountNumber text={fmt(selected.price)} />{" "}
                <span
                  className={`${trend(selected.change)} text-[9px] tracking-normal`}
                >
                  <CountNumber text={variation(selected.change)} />
                </span>
              </h3>
            </div>
            <div className="flex rounded-[5px] border border-[#e5eaf0] p-0.5 max-[760px]:p-px">
              <button
                className={`cursor-pointer rounded-[3px] px-2 py-[5px] text-[8px] text-[#8d9baa] focus-ring max-[760px]:p-[5px] max-[760px]:text-[7px] ${!line ? selectedClass : ""}`}
                onClick={() => setLine(false)}
              >
                Chandeliers
              </button>
              <button
                className={`cursor-pointer rounded-[3px] px-2 py-[5px] text-[8px] text-[#8d9baa] focus-ring max-[760px]:p-[5px] max-[760px]:text-[7px] ${line ? selectedClass : ""}`}
                onClick={() => setLine(true)}
              >
                Courbe
              </button>
            </div>
          </div>
          <div className="mt-[15px] flex gap-[7px] max-[760px]:gap-[5px]">
            {["1 jour", "1 semaine", "1 mois", "3 mois", "1 an"].map((p) => (
              <button
                className={`cursor-pointer rounded px-[9px] py-1 text-[8px] text-[#919eae] focus-ring max-[760px]:px-[7px] ${period === p ? selectedClass : ""}`}
                key={p}
                onClick={() => setPeriod(p)}
              >
                {p}
              </button>
            ))}
          </div>
          <Chart
            line={line}
            price={selected.price}
            change={selected.change}
            seed={
              ["1 jour", "1 semaine", "1 mois", "3 mois", "1 an"].indexOf(
                period,
              ) + selected.id
            }
          />
          <div className="mt-2.5 flex justify-between text-[7px] text-[#a6afbb] max-[760px]:text-[6px]">
            Données de démonstration · {period}{" "}
            <span>Heure d’Abidjan (GMT)</span>
          </div>
        </div>
        <aside
          data-reveal
          className={`${revealClass} relative overflow-hidden rounded-xl border border-[#e6ebf1] bg-[#f4f6fa] p-[28px] max-[760px]:p-6`}
        >
          <div className="mb-5 inline-flex rounded-[10px] border border-[#e4d9b7] bg-[#faf6e9] p-[9px] text-[#ab8b2b] max-[760px]:mb-[15px]">
            <ChartNoAxesCombined />
          </div>
          <h3 className="text-[20px] font-bold leading-[1.35] tracking-[-0.035em] text-[#0a2f5c]">
            Votre prochaine décision
            <br className="max-[760px]:hidden" />
            commence ici.
          </h3>
          <p className="mb-5 mt-3 text-[10px] leading-[1.9] text-[#77818f] max-[760px]:mb-4 max-[760px]:max-w-[320px] max-[760px]:text-[11px]">
            Des outils simples pour comprendre les marchés et investir à votre
            rythme.
          </p>
          <div className="mt-2.5 flex items-center gap-[9px] text-[9px] text-[#7a899a] max-[760px]:text-[10px]">
            <Check size={16} className="text-[#b29847]" /> Actions et
            obligations UEMOA
          </div>
          <div className="mt-2.5 flex items-center gap-[9px] text-[9px] text-[#7a899a] max-[760px]:text-[10px]">
            <Check size={16} className="text-[#b29847]" /> Frais transparents :{" "}
            <CountNumber text="1,30 %" />
          </div>
          <div className="mt-2.5 flex items-center gap-[9px] text-[9px] text-[#7a899a] max-[760px]:text-[10px]">
            <Check size={16} className="text-[#b29847]" /> Vous gardez le
            contrôle
          </div>
          <Link
            href="/connexion"
            className="bg-[#002e6a] flex  text-white rounded-lg py-2 px-2.5 mt-8 p-3! text-[9px]!"
          >
            Commencer à investir
            <ArrowUpRight size={17} />
          </Link>
        </aside>
      </div>
    </section>
  );
  return (
    <>
      {page !== "Mon espace" && (
        <header className="fixed inset-x-0 top-0 z-50 h-[88px] border-b border-[#edf0f4] bg-white max-[760px]:h-[70px] print:hidden">
          <div className="mx-auto flex h-full max-w-[1240px] items-center gap-9 px-[28px] max-[1250px]:gap-6 max-[1000px]:gap-5 max-[760px]:gap-2.5 max-[760px]:px-5">
            <button
              className="flex cursor-pointer items-center gap-2.5 text-left text-[29px] font-[850] leading-none tracking-[2px] text-[#0a2f5c] focus-ring max-[1000px]:text-2xl max-[760px]:gap-2 max-[760px]:text-[20px]"
              onClick={() => nav("Accueil")}
              aria-label="BVRM Investissement accueil"
              suppressHydrationWarning
            >
              <img
                className="block size-16 shrink-0 rounded-full object-contain max-[760px]:size-12"
                src="/logo-bvrm.jpg"
                alt="Logo BVRM Investissement"
                width="64"
                height="64"
              />
              <span className="max-[380px]:hidden">
                BVRM
                <small className="mt-[7px] block text-[8px] tracking-[2.3px] max-[760px]:text-[6px] max-[760px]:tracking-[1.7px]">
                  INVESTISSEMENT
                </small>
              </span>
            </button>
            <nav
              className={`ml-auto flex h-full items-center gap-[29px] max-[1250px]:gap-[23px] max-[1000px]:gap-[15px] max-[760px]:absolute max-[760px]:left-0 max-[760px]:right-0 max-[760px]:top-[70px] max-[760px]:h-auto max-[760px]:flex-col max-[760px]:items-stretch max-[760px]:gap-0 max-[760px]:bg-white max-[760px]:px-[22px] max-[760px]:py-[15px] max-[760px]:shadow-[0_15px_25px_#0a2f5c15] ${menu ? "max-[760px]:flex" : "max-[760px]:hidden"}`}
            >
              {[
                "Accueil",
                "Cotations",
                "Obligations",
                "Assistance",
                "Mon espace",
              ].map((p) => (
                <button
                  key={p}
                  title={p}
                  aria-label={p}
                  className={`relative h-full cursor-pointer text-xs font-semibold focus-ring max-[1000px]:text-[10px] max-[760px]:p-[14px] max-[760px]:text-left max-[760px]:text-[13px] ${page === p ? "text-[#0a2f5c] after:absolute after:inset-x-0 after:bottom-4 after:h-[3px] after:bg-[#c9a227] after:content-[''] max-[760px]:after:hidden" : ""}`}
                  onClick={() => nav(p)}
                  suppressHydrationWarning
                >
                  {p === "Mon espace" && sessionName
                    ? [
                        sessionName
                          .split(/[\s'’\-()]+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((word) => word[0])
                          .join("")
                          .toUpperCase(),
                      ].map((initials) => (
                        <span
                          key={initials}
                          className="relative inline-flex items-center justify-center"
                        >
                          <span
                            aria-hidden="true"
                            className="animate-avatar-ring relative flex size-8 items-center justify-center overflow-hidden rounded-full border-2 border-[#0a2f5c] bg-gradient-to-br from-[#ecd27a] via-[#c9a227] to-[#9c7d1e] text-[11px] font-bold tracking-[0.5px] text-[#0a2f5c] shadow-[0_2px_10px_#c9a22766] transition-transform duration-200 hover:scale-110 motion-reduce:animate-none max-[760px]:size-9"
                          >
                            {initials}
                            <span className="animate-avatar-shine pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/70 to-transparent motion-reduce:hidden" />
                          </span>
                          <span className="absolute -bottom-0.5 -right-0.5 size-[9px] rounded-full bg-[#2dd17b] shadow-[0_0_7px_#2dd17b90] ring-2 ring-white" />
                        </span>
                      ))
                    : p}
                </button>
              ))}
            </nav>
            <Button
              className="max-[1000px]:text-[10px] max-[760px]:ml-auto max-[760px]:text-[9px] max-[760px]:px-3 max-[760px]:py-2.5 max-[760px]:gap-2 px-[17px]! py-3! gap-3.5!"
              onClick={() => nav("Ouverture de compte")}
              suppressHydrationWarning
            >
              Ouvrir un compte <ArrowUpRight size={15} />
            </Button>
            <button
              className="hidden cursor-pointer p-[7px] focus-ring max-[760px]:block"
              aria-label="Ouvrir le menu"
              onClick={() => setMenu(!menu)}
              suppressHydrationWarning
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </header>
      )}
      <div
        className={`sticky z-40 flex h-[43px] items-center overflow-hidden border-b border-[#ffffff15] bg-[#08284d] text-[10px] text-white max-[760px]:h-9 print:hidden ${
          page === "Mon espace"
            ? "top-0"
            : "top-[88px] mt-[88px] max-[760px]:top-[70px] max-[760px]:mt-[70px]"
        }`}
      >
        <div className="z-[2] flex items-center gap-2 whitespace-nowrap border-r border-[#ffffff20] bg-[#08284d] px-[22px] [font-variant-numeric:tabular-nums] max-[760px]:gap-[5px] max-[760px]:px-3 max-[760px]:text-[9px]">
          <span className={dot} />
          {time || "--:--:--"}{" "}
          <small className="text-[8px] text-[#8299b1] max-[760px]:hidden">
            ABIDJAN
          </small>
        </div>
        <div className="flex h-full flex-1 items-center overflow-hidden">
          <div className="flex w-max animate-marquee">
            {[0, 1].map((copy) => (
              <div
                className="flex shrink-0 items-center gap-[35px] pr-[35px] max-[760px]:gap-6"
                key={copy}
              >
                {indices.map((s) => (
                  <span
                    key={s.code}
                    className="flex items-center gap-2.5 whitespace-nowrap max-[760px]:text-[9px]"
                  >
                    <b className="text-[10px] max-[760px]:text-[9px]">
                      {s.name}
                    </b>{" "}
                    {fmt(s.price)}{" "}
                    <em className="not-italic text-[#53db94]">
                      {variation(s.change)}
                    </em>
                  </span>
                ))}
                {stocks.map((s) => (
                  <span
                    key={s.code}
                    className="flex items-center gap-2.5 whitespace-nowrap max-[760px]:text-[9px]"
                  >
                    <b className="text-[10px] max-[760px]:text-[9px]">
                      {s.code}
                    </b>{" "}
                    {fmt(s.price)}{" "}
                    <em
                      className={`not-italic ${s.change < 0 ? "text-[#ff6e79]" : s.change === 0 ? "" : "text-[#53db94]"}`}
                    >
                      {variation(s.change)}
                    </em>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="flex h-full items-center gap-[7px] bg-[#08284d] px-5 text-[8px] tracking-[1px] max-[760px]:hidden">
          <i className={dot} /> CLÔTURE
        </div>
      </div>
      {page === "Accueil" ? (
        <>
          <section className="relative overflow-hidden bg-[linear-gradient(112deg,#082544_0%,#0a2f5c_60%,#0c3c6d_100%)] text-white">
            <div className="absolute inset-0 bg-[linear-gradient(#ffffff03_1px,transparent_1px),linear-gradient(90deg,#ffffff03_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:linear-gradient(to_right,transparent,#000)]" />
            <div
              aria-hidden
              className="pointer-events-none absolute right-[-140px] top-[-250px] h-[900px] w-[700px] rotate-[28deg] rounded-[45%] border border-[#ffffff06]"
            />
            <div
              data-reveal
              className={`${revealClass} relative z-[1] mx-auto grid max-w-[1240px] grid-cols-[1.12fr_1fr] gap-[75px] px-[28px] pb-[65px] pt-[73px] min-[1450px]:pb-20 min-[1450px]:pt-[88px] max-[1250px]:gap-[50px] max-[1000px]:gap-[35px] max-[760px]:grid-cols-1 max-[760px]:gap-10 max-[760px]:px-[23px] max-[760px]:pb-[61px] max-[760px]:pt-[43px]`}
            >
              <motion.div
                initial={reduceMotion ? false : { opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
              >
                <div className="mb-6 flex items-center gap-[9px] text-[9px] font-bold tracking-[2px] text-[#e0c46c] max-[760px]:mb-[21px] max-[760px]:text-[8px]">
                  <span className="size-[5px] rounded-full bg-[#c9a227]" />{" "}
                  INVESTIR ICI. CONSTRUIRE DEMAIN.
                </div>
                <h1 className="text-[46px] font-bold leading-[1.17] tracking-[-1.8px] text-white min-[1450px]:text-[52px] max-[1000px]:text-[38px] max-[760px]:text-[40px] max-[760px]:tracking-[-1.6px]">
                  La Bourse régionale
                  <br />
                  des valeurs mobilières,
                  <br />
                  <span className="text-[#dfbf60]">
                    accessible depuis
                    <br />
                    votre mobile.
                  </span>
                </h1>
                <p className="mt-[23px] max-w-[430px] text-xs leading-[1.95] text-[#b3c2d3] max-[1000px]:text-[11px] max-[760px]:mt-[21px] max-[760px]:max-w-none max-[760px]:leading-[1.9]">
                  BVRM INVESTISSEMENT vous permet d’investir sur les actions et
                  obligations cotées à la BRVM, avec un dépôt initial de{" "}
                  <strong className="font-semibold text-[#e1e8ef]">
                    <CountNumber text="100 000 FCFA" />
                  </strong>{" "}
                  et des recharges possibles dès{" "}
                  <strong className="font-semibold text-[#e1e8ef]">
                    <CountNumber text="10 000 FCFA" />.
                  </strong>
                </p>
                <div className="mt-[29px] flex items-center gap-[26px] max-[1000px]:gap-4 max-[760px]:mt-6 max-[760px]:gap-[22px]">
                  <Button
                    className="max-[760px]:px-[19px] max-[760px]:text-[11px]"
                    onClick={() => nav("Ouverture de compte")}
                  >
                    Ouvrir un compte <ArrowUpRight size={18} />
                  </Button>
                  <button
                    className="flex cursor-pointer items-center gap-3 text-[11px] text-[#f0f4f8] focus-ring max-[760px]:text-[10px] [&>svg]:shrink-0 [&>svg]:transition-transform [&>svg]:duration-200 hover:[&>svg]:translate-x-[3px] hover:[&>svg]:-translate-y-[2px]"
                    onClick={() =>
                      document
                        .getElementById("cotations")
                        ?.scrollIntoView({ behavior: "smooth" })
                    }
                  >
                    Explorer le marché <ArrowRight size={17} />
                  </button>
                </div>
                <div className="mt-[15px] flex items-center gap-[7px] text-[9px] text-[#91a7be] max-[760px]:items-start max-[760px]:text-[8px]">
                  <ShieldCheck size={15} /> Votre dépôt initial suffit pour
                  investir. Recharges facultatives.
                </div>
                <div className="mt-[31px] flex gap-[26px] text-[9px] text-[#bdcbd9] max-[760px]:mt-[23px] max-[760px]:gap-5 max-[760px]:text-[8px]">
                  <span className="flex items-center gap-[7px]">
                    <LockKeyhole size={15} className="text-[#c9a227]" />{" "}
                    Ouverture 100 % digitale
                  </span>
                  <span className="flex items-center gap-[7px]">
                    <Globe2 size={15} className="text-[#c9a227]" /> 8 pays, un
                    même marché
                  </span>
                </div>
              </motion.div>
              <motion.div
                className="relative mt-[7px] -rotate-1 self-center rounded-xl border border-[#ffffff36] bg-white text-[#374151] shadow-[0_25px_80px_#0003] max-[1000px]:mr-2.5 max-[760px]:mx-auto max-[760px]:w-[95%] max-[760px]:max-w-[480px]"
                initial={reduceMotion ? false : { opacity: 0, y: 25 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.15 }}
              >
                <div className="flex justify-between border-b border-[#e9eef3] px-5 py-4 text-[9px] tracking-[1px] text-[#8593a3]">
                  <span className="flex items-center gap-[7px]">
                    <i className={dot} /> APERÇU DU MARCHÉ
                  </span>
                  <span className="flex items-center gap-[7px] font-bold text-[#0a2f5c]">
                    BRVM <ArrowUpRight size={14} />
                  </span>
                </div>
                <div className="px-[21px] pt-[18px]">
                  <div className="flex items-center justify-between">
                    <small className="text-xs text-[#53657b]">
                      BRVM Composite
                    </small>
                    <span className="text-[7px] tracking-[1px] text-[#97a2af]">
                      INDICE RÉGIONAL
                    </span>
                  </div>
                  <h2 className="mt-[9px] flex items-center gap-3.5 text-[34px] font-bold leading-[1.2] tracking-[-0.035em] text-[#0a2f5c] [font-variant-numeric:tabular-nums] max-[760px]:text-[30px]">
                    <CountNumber text={fmt(composite.price)} />
                    <span className="rounded bg-[#ecf8f0] px-2 py-[5px] text-[10px] font-bold tracking-normal text-[#16a34a]">
                      <CountNumber text={variation(composite.change)} />
                    </span>
                  </h2>
                  <div className="max-[760px]:[&_text]:text-[9px]">
                    <Chart
                      line
                      seed={0}
                      className="mt-1 h-[143px] w-full [&_text]:text-[8px] max-[760px]:h-[140px]"
                    />
                  </div>
                </div>
                <div className="mx-5 border-t border-[#edf1f5]">
                  {stocks.slice(0, 3).map((s) => (
                    <div
                      key={s.code}
                      className="flex items-center gap-2.5 border-b border-[#edf1f5] py-3"
                    >
                      <span className="flex h-[29px] w-[29px] items-center justify-center rounded-[7px] bg-[#eef3f8] text-xs font-extrabold text-[#0a2f5c]">
                        {s.code.slice(0, 1)}
                      </span>
                      <span>
                        <b className="text-[11px] text-[#0a2f5c]">{s.name}</b>
                        <small className="block text-[8px] text-[#99a3af]">
                          {s.code}
                        </small>
                      </span>
                      <span
                        className="ml-auto text-right text-xs font-bold text-[#0a2f5c]"
                        key={s.code}
                      >
                        <CountNumber text={fmt(s.price)} />
                        <small className={`block ${trend(s.change)}`}>
                          {variation(s.change)}
                        </small>
                      </span>
                      <Spark
                        up={s.change >= 0}
                        className="ml-3 h-[30px] w-[55px]"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 px-5 py-3 text-[8px] text-[#94a1b0]">
                  <i className={dot} /> Clôture du {sessionDate}{" "}
                  <span className="ml-auto">FCFA · XOF</span>
                </div>
                <div className="absolute bottom-[-24px] right-[-23px] flex rotate-1 items-center gap-3 rounded-[9px] border border-[#e8edf2] bg-white px-[18px] py-[13px] text-[10px] font-bold text-[#0a2f5c] shadow-[0_10px_25px_#0002] max-[760px]:bottom-[-20px] max-[760px]:right-[-11px] max-[760px]:px-[13px] max-[760px]:py-[11px] max-[760px]:text-[9px]">
                  <span className="rounded-full bg-[#faf6e8] p-2 text-[#c9a227]">
                    <ShieldCheck size={22} />
                  </span>
                  <div>
                    Votre avenir prend de la valeur.
                    <small className="mt-0.5 block text-[8px] font-normal text-[#94a1b0]">
                      Investissez dans votre région.
                    </small>
                  </div>
                </div>
              </motion.div>
            </div>
            <div
              data-reveal
              className={`${revealClass} relative mx-auto flex max-w-[1184px] justify-between border-t border-[#ffffff16] py-[19px] text-[8px] tracking-[0.8px] text-[#8fa6bd] max-[1250px]:mx-[35px] max-[760px]:mx-6 max-[760px]:block max-[760px]:py-[18px]`}
            >
              <span className="max-[760px]:block max-[760px]:text-[7px] max-[760px]:tracking-[0.8px]">
                UN MARCHÉ RÉGIONAL. DES AMBITIONS SANS FRONTIÈRES.
              </span>
              <span className="flex items-center gap-[13px] text-[9px] tracking-normal max-[760px]:mt-2.5 max-[760px]:gap-2 max-[760px]:text-[8px]">
                Côte d’Ivoire{" "}
                <i className="size-[3px] rounded-full bg-[#c9a227]" /> Sénégal{" "}
                <i className="size-[3px] rounded-full bg-[#c9a227]" /> Bénin{" "}
                <i className="size-[3px] rounded-full bg-[#c9a227]" /> Burkina
                Faso <i className="size-[3px] rounded-full bg-[#c9a227]" /> + 4
                pays
              </span>
            </div>
          </section>
          <main className="mx-auto max-w-[1184px] max-[1250px]:mx-[35px] max-[760px]:mx-5">
            <section
              data-reveal
              className={`${revealClass} mt-[27px] grid grid-cols-[repeat(3,minmax(0,1fr))] items-center gap-[25px] rounded-[10px] border border-[#e6ebf0] bg-white px-5 py-[21px] shadow-[0_4px_20px_#0a2f5c03] max-[1250px]:gap-[15px] max-[760px]:mt-[21px] max-[760px]:grid-cols-1 max-[760px]:gap-[18px] max-[760px]:px-4 max-[760px]:py-[18px]`}
            >
              <div className="col-span-full flex min-w-[230px] items-center gap-[11px] max-[1250px]:min-w-[210px] max-[760px]:min-w-0 max-[760px]:border-b max-[760px]:border-[#edf1f5] max-[760px]:pb-[14px]">
                <span
                  aria-hidden
                  className="rounded-[7px] bg-[#f0f4f8] px-[9px] py-1 text-[23px] text-[#0a2f5c]"
                >
                  ▦
                </span>
                <b className="text-[11px] text-[#0a2f5c] max-[760px]:text-xs">
                  Cours de clôture officielle du {sessionDate}
                </b>
              </div>
              {indices.map((s) => (
                <div
                  className="block border-l border-[#e9edf2] pl-[22px] max-[1250px]:pl-[15px]"
                  key={s.code}
                >
                  <small className="block text-[8px] tracking-[0.5px] text-[#8c98a6]">
                    {s.name}
                  </small>
                  <b className="mt-[3px] flex items-center gap-2.5 whitespace-nowrap text-[15px] text-[#0a2f5c] max-[1250px]:gap-1.5 max-[1250px]:text-[13px] max-[760px]:mt-[5px] max-[760px]:gap-[11px] max-[760px]:text-[19px]">
                    <CountNumber text={fmt(s.price) + " points"} />
                    <span
                      className={`inline-block animate-closing-pulse text-[8px] max-[760px]:text-[9px] ${s.change < 0 ? "text-[#dc2626]" : "text-[#16a34a]"}`}
                    >
                      {variation(s.change)}
                    </span>
                  </b>
                </div>
              ))}
            </section>
            <section className="pt-[76px] max-[760px]:pt-12">
              <div
                data-reveal
                className={`${revealClass} ${sectionHeadingClass}`}
              >
                <div>
                  <span className={eyebrowClass}>
                    VOTRE PREMIER INVESTISSEMENT, SIMPLEMENT
                  </span>
                  <h2 className={h2Class}>
                    Trois étapes. De nouvelles perspectives.
                  </h2>
                </div>
                <p className="mt-[11px] text-right text-[10px] text-[#77818f] max-[760px]:hidden">
                  Un parcours pensé pour vous,
                  <br />
                  de l’ouverture à votre premier ordre.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-6 max-[760px]:grid-cols-1 max-[760px]:gap-[13px]">
                {[
                  {
                    icon: Smartphone,
                    n: "01",
                    title: "Ouvrez votre compte",
                    text: "Quelques minutes, une pièce d’identité valide et un parcours entièrement digital.",
                  },
                  {
                    icon: Wallet,
                    n: "02",
                    title: "Alimentez à votre rythme",
                    text: "Déposez 100 000 FCFA par Mobile Money ou virement bancaire pour commencer.",
                  },
                  {
                    icon: TrendingUp,
                    n: "03",
                    title: "Faites votre premier pas",
                    text: "Dès votre solde crédité, achetez et vendez vos titres en toute autonomie.",
                  },
                ].map((s) => (
                  <div
                    data-reveal
                    className={`${revealClass} rounded-xl border border-[#e5ebf1] bg-[linear-gradient(130deg,#fff,#fbfcfd)] px-[26px] py-[25px] hover:-translate-y-[5px]! hover:border-[#afc4db] hover:shadow-[0_14px_32px_#0a2f5c12] max-[760px]:grid max-[760px]:grid-cols-[48px_1fr] max-[760px]:gap-x-[18px] max-[760px]:px-[21px] max-[760px]:py-[21px]`}
                    key={s.n}
                  >
                    <div className="mb-[23px] flex items-center justify-between max-[760px]:col-start-1 max-[760px]:row-start-1 max-[760px]:row-span-2 max-[760px]:mb-0 max-[760px]:block">
                      <span className="flex rounded-[10px] bg-[#edf2f7] p-[11px] text-[#0a2f5c] max-[760px]:w-[43px] max-[760px]:p-2.5">
                        <s.icon size={25} />
                      </span>
                      <small className="text-[28px] font-bold tracking-[-1px] text-[#e5eaf0] max-[760px]:hidden">
                        {s.n}
                      </small>
                    </div>
                    <h3 className="mb-[11px] text-base font-bold leading-[1.2] tracking-[-0.035em] text-[#0a2f5c] max-[760px]:mb-2 max-[760px]:text-[15px]">
                      {s.title}
                    </h3>
                    <p className="max-w-[265px] text-[11px] leading-[1.9] text-[#77818f] max-[760px]:max-w-none max-[760px]:leading-[1.8]">
                      {s.text}
                    </p>
                  </div>
                ))}
              </div>
            </section>
            <section className="mt-8 grid grid-cols-3 gap-[26px] border-y border-[#eaf0f4] px-2.5 py-[23px] max-[1000px]:gap-[15px] max-[760px]:mt-[25px] max-[760px]:grid-cols-1 max-[760px]:gap-5 max-[760px]:px-[7px]">
              <div
                data-reveal
                className={`${revealClass} flex items-center gap-[13px] max-[760px]:gap-[15px]`}
              >
                <ShieldCheck className="w-[23px] text-[#ac8d30]" />
                <span>
                  <b className="block text-[10px] text-[#0a2f5c] max-[760px]:text-[11px]">
                    La confiance, par conception.
                  </b>
                  <small className="mt-[3px] block text-[9px] text-[#97a1ad] max-[760px]:text-[10px]">
                    Identité vérifiée et opérations contrôlées.
                  </small>
                </span>
              </div>
              <div
                data-reveal
                className={`${revealClass} flex items-center gap-[13px] max-[760px]:gap-[15px]`}
              >
                <Smartphone className="w-[23px] text-[#ac8d30]" />
                <span>
                  <b className="block text-[10px] text-[#0a2f5c] max-[760px]:text-[11px]">
                    Votre marché, dans votre poche.
                  </b>
                  <small className="mt-[3px] block text-[9px] text-[#97a1ad] max-[760px]:text-[10px]">
                    Une interface simple, pensée pour le mobile.
                  </small>
                </span>
              </div>
              <div
                data-reveal
                className={`${revealClass} flex items-center gap-[13px] max-[760px]:gap-[15px]`}
              >
                <Globe2 className="w-[23px] text-[#ac8d30]" />
                <span>
                  <b className="block text-[10px] text-[#0a2f5c] max-[760px]:text-[11px]">
                    Investissez près de vos convictions.
                  </b>
                  <small className="mt-[3px] block text-[9px] text-[#97a1ad] max-[760px]:text-[10px]">
                    Les entreprises de votre région, accessibles.
                  </small>
                </span>
              </div>
            </section>
            {table("pt-[76px] max-[760px]:pt-12")}
            {charts}
            <section className="pt-[75px] max-[760px]:pt-12">
              <div
                data-reveal
                className={`${revealClass} ${sectionHeadingClass}`}
              >
                <div>
                  <span className={eyebrowClass}>
                    VOS HABITUDES, VOTRE LIBERTÉ
                  </span>
                  <h2 className={h2Class}>
                    Investir commence avec vos moyens.
                  </h2>
                  <p className={sectionHeadingPClass}>
                    Deux façons simples d’alimenter votre compte.
                  </p>
                </div>
                <span className="flex items-center gap-[7px] text-[9px] text-[#a2aab5] max-[760px]:hidden">
                  <ShieldCheck size={17} className="text-[#a88b37]" /> Sécurité
                  à chaque étape
                </span>
              </div>
              <div className="grid grid-cols-[minmax(0,1.75fr)_minmax(240px,0.65fr)] gap-6 max-[900px]:grid-cols-1 max-[760px]:gap-[15px]">
                <div
                  data-reveal
                  className={`${revealClass} flex items-start gap-[17px] rounded-xl border border-[#e6ebf1] p-[27px] hover:-translate-y-[5px]! hover:border-[#afc4db] hover:shadow-[0_14px_32px_#0a2f5c12] max-[1000px]:gap-3 max-[1000px]:p-5 max-[760px]:min-h-[146px] max-[760px]:gap-[14px] max-[760px]:px-[18px] max-[760px]:py-[23px]`}
                >
                  <span className="flex rounded-[9px] bg-[#f1f4f8] p-[11px] text-[#0a2f5c] max-[760px]:p-[9px]">
                    <Smartphone />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold leading-[1.2] tracking-[-0.4px] text-[#0a2f5c] max-[760px]:text-[13px]">
                      Paiement marchand mobile{" "}
                      <small className="ml-2 inline-block rounded bg-[#f4eed7] px-1.5 py-1 align-middle text-[6px] tracking-normal text-[#a78c30] max-[760px]:ml-1">
                        Nouveau
                      </small>
                    </h3>
                    <p className="mt-2 text-[10px] text-[#77818f]">
                      Votre Mobile Money, au service de vos projets.
                    </p>
                    <div
                      className="mt-5 flex flex-wrap items-center gap-2.5 max-[1000px]:gap-1 max-[760px]:gap-2"
                      aria-label="Moyens de paiement Mobile Money"
                    >
                      <img
                        className={walletClass("wallet-orange")}
                        src="/images/payments/orange-money.png"
                        alt="Orange Money"
                        width="440"
                        height="440"
                        loading="lazy"
                      />
                      <img
                        className={walletClass("wallet-mtn")}
                        src="/images/payments/mtn-momo.jpg"
                        alt="MTN MoMo"
                        width="512"
                        height="270"
                        loading="lazy"
                      />
                      <img
                        className={walletClass("wallet-moov")}
                        src="/images/payments/moov-money.webp"
                        alt="Moov Money"
                        width="512"
                        height="512"
                        loading="lazy"
                      />
                      <img
                        className={walletClass("wallet-airtel")}
                        src="/images/payments/airtel-money.jpg"
                        alt="Airtel Money"
                        width="512"
                        height="512"
                        loading="lazy"
                      />
                      <img
                        className={walletClass("wallet-tmoney")}
                        src="/images/payments/t-money.jpg"
                        alt="T-Money"
                        width="512"
                        height="512"
                        loading="lazy"
                      />
                      <img
                        className={walletClass("wallet-wave")}
                        src="/images/payments/wave.png"
                        alt="Wave"
                        width="800"
                        height="499"
                        loading="lazy"
                      />
                    </div>
                  </div>
                  <ArrowUpRight className="ml-auto w-4 text-[#a6b0bd]" />
                </div>
                <div
                  data-reveal
                  className={`${revealClass} flex items-start gap-[17px] rounded-xl border border-[#e6ebf1] p-[27px] hover:-translate-y-[5px]! hover:border-[#afc4db] hover:shadow-[0_14px_32px_#0a2f5c12] max-[1000px]:gap-3 max-[1000px]:p-5 max-[760px]:min-h-[146px] max-[760px]:gap-[14px] max-[760px]:px-[18px] max-[760px]:py-[23px]`}
                >
                  <span className="flex rounded-[9px] bg-[#f1f4f8] p-[11px] text-[#0a2f5c] max-[760px]:p-[9px]">
                    <Landmark />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold leading-[1.2] tracking-[-0.4px] text-[#0a2f5c] max-[760px]:text-[13px]">
                      Virement bancaire
                    </h3>
                    <p className="mt-2 text-[10px] text-[#77818f]">
                      Depuis votre banque en zone UEMOA.
                    </p>
                    <span className="mt-[23px] inline-block rounded border border-[#e6ebf1] px-2 py-[3px] text-[9px] text-[#8897a8]">
                      8 pays · Une monnaie · Le FCFA
                    </span>
                  </div>
                  <ArrowUpRight className="ml-auto w-4 text-[#a6b0bd]" />
                </div>
              </div>
            </section>
            <section className="grid grid-cols-[1fr_1.55fr] gap-[70px] pb-[76px] pt-[76px] max-[760px]:grid-cols-1 max-[760px]:gap-[26px] max-[760px]:pb-[45px] max-[760px]:pt-12">
              <div data-reveal className={revealClass}>
                <span className={eyebrowClass}>ON RÉPOND À VOS QUESTIONS</span>
                <h2 className={h2Class}>Avant de vous lancer.</h2>
                <p className="mt-[15px] text-[11px] leading-[1.8] text-[#77818f]">
                  Des réponses claires, pour avancer
                  <br className="max-[760px]:hidden" />
                  en confiance.
                </p>
                <button className={linkClass} onClick={() => nav("Assistance")}>
                  Parlons de votre projet <ArrowUpRight size={16} />
                </button>
              </div>
              <div data-reveal className={`${revealClass} ${faqListClass}`}>
                {faqs.map(([q, a], i) => (
                  <div key={q} className={faqItemClass}>
                    <button
                      className={faqButtonClass}
                      onClick={() => setFaq(faq === i ? -1 : i)}
                      aria-expanded={faq === i}
                    >
                      {q}
                      <span className="text-[18px] text-[#9aa7b5]">
                        {faq === i ? "−" : "+"}
                      </span>
                    </button>
                    {faq === i && <p className={faqAnswerClass}>{a}</p>}
                  </div>
                ))}
              </div>
            </section>
            <section
              data-reveal
              className={`${revealClass} relative mb-14 overflow-hidden rounded-xl bg-[#0a2f5c] p-12 text-center text-white max-[760px]:mb-[38px] max-[760px]:px-[19px] max-[760px]:py-9`}
            >
              <div className="pointer-events-none absolute inset-[-160px_-100px] rotate-[-20deg] rounded-[50%] border border-[#ffffff0c]" />
              <span className="mb-3 block text-[8px] font-[750] tracking-[1.6px] text-[#d0b45e] max-[760px]:mb-[11px] max-[760px]:text-[7px] max-[760px]:tracking-[1.3px]">
                VOTRE AVENIR PREND DE LA VALEUR
              </span>
              <h2 className="text-[37px] font-bold leading-[1.2] tracking-[-0.035em] text-white max-[760px]:text-[31px]">
                Votre région a du potentiel.
                <br />
                Vous aussi.
              </h2>
              <p className="mb-[22px] mt-[17px] text-[11px] text-[#b2c2d3] max-[760px]:leading-[1.8]">
                Commencez à investir avec 100 000 FCFA. Le prochain pas vous
                appartient.
              </p>
              <Button onClick={() => nav("Ouverture de compte")}>
                Ouvrir mon compte <ArrowUpRight size={17} />
              </Button>
              <small className="mt-[15px] block text-[8px] text-[#91a7bf] max-[760px]:text-[7px]">
                100 % digital · Sans recharge obligatoire · Frais transparents
              </small>
            </section>
          </main>
        </>
      ) : (
        <main
          className={
            page === "Mon espace"
              ? "p-0"
              : "mx-auto min-h-[70vh] max-w-[1184px] pb-20 pt-[35px] max-[1250px]:mx-[35px] max-[760px]:mx-5 max-[760px]:pb-[45px] max-[760px]:pt-6"
          }
        >
          {page !== "Mon espace" && (
            <div
              data-reveal
              className={`${revealClass} mb-[35px] flex items-center gap-2.5 text-[10px] text-[#97a4b2] max-[760px]:mb-[26px] print:hidden`}
            >
              <button
                className="cursor-pointer focus-ring"
                onClick={() => nav("Accueil")}
                suppressHydrationWarning
              >
                Accueil
              </button>
              <ChevronRight size={14} />
              {page}
            </div>
          )}
          {page === "Cotations" ? (
            <>
              {table("pt-0")}
              {charts}
            </>
          ) : page === "Obligations" ? (
            <>
              <span data-reveal className={`${revealClass} ${eyebrowClass}`}>
                INVESTIR SUR LA DURÉE
              </span>
              <h1
                data-reveal
                className={`${revealClass} mb-[18px] text-[42px] font-bold leading-[1.2] tracking-[-0.035em] text-[#0a2f5c] max-[760px]:text-[33px]`}
              >
                Les obligations, une autre perspective.
              </h1>
              <p
                data-reveal
                className={`${revealClass} mb-[30px] text-[#77818f]`}
              >
                Explorez la dette des États et entreprises de la région. Les
                rendements affichés sont illustratifs et ne sont pas garantis.
              </p>
              <div className="mt-[30px] overflow-x-auto rounded-xl border border-[#e4eaf1] shadow-[0_4px_25px_#0a2f5c03]">
                <table className="w-full border-collapse whitespace-nowrap text-left">
                  <thead>
                    <tr>
                      {[
                        "ÉMETTEUR",
                        "MATURITÉ",
                        "TAUX NOMINAL",
                        "PRIX",
                        "RENDEMENT INDICATIF",
                        "",
                      ].map((x, i) => (
                        <th
                          key={i}
                          className={i === 0 ? thFirstClass : thClass}
                        >
                          {x}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bonds.map((b) => (
                      <tr key={b.code}>
                        <td className={tdFirstClass}>
                          <b>{b.name}</b>
                          <small className="block text-[9px] text-[#9aa6b4]">
                            {b.code}
                          </small>
                        </td>
                        <td className={tdClass}>{b.maturity}</td>
                        <td className={tdClass}>{percent(b.coupon)}</td>
                        <td className={tdClass}>{fmt(b.price)} FCFA</td>
                        <td className={tdClass}>—</td>
                        <td className={tdClass}>
                          <Button
                            onClick={() =>
                              trade({ ...stocks[0], ...b, change: 0 })
                            }
                          >
                            Investir <ArrowUpRight size={15} />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className={mutedClass}>
                Achat et vente autonomes dès le solde crédité · Frais totaux :
                1,30 % · Risque de crédit et de perte en capital.
              </p>
            </>
          ) : page === "Ouverture de compte" ? (
            <SignupForm />
          ) : page === "Connexion" ? (
            <LoginForm />
          ) : page === "Mon espace" ? (
            <Dashboard instrument={instrument} />
          ) : page === "À propos" ? (
            <>
              <span data-reveal className={`${revealClass} ${eyebrowClass}`}>
                INVESTIR ICI. CONSTRUIRE DEMAIN.
              </span>
              <h1
                data-reveal
                className={`${revealClass} mb-[18px] text-[42px] font-bold leading-[1.2] tracking-[-0.035em] text-[#0a2f5c] max-[760px]:text-[33px]`}
              >
                Votre avenir prend de la valeur.
              </h1>
              <div
                data-reveal
                className={`${revealClass} ${panelClass} mt-[35px] max-w-[800px]`}
              >
                <h2 className={h2Class}>
                  Un pont entre vos projets et votre région.
                </h2>
                <p className="my-5 leading-[1.9] text-[#77818f]">
                  BVRM INVESTISSEMENT a pour vocation de rendre les actions et
                  obligations de la BRVM accessibles aux particuliers de la zone
                  UEMOA et à la diaspora. Une expérience digitale, des moyens de
                  paiement locaux et des frais lisibles accompagnent chaque
                  étape.
                </p>
                <p className="my-5 leading-[1.9] text-[#77818f]">
                  Notre approche : simplicité, accessibilité et sécurité. Vous
                  décidez de vos investissements, avec une information claire
                  sur les risques.
                </p>
                <p className={`${mutedClass} leading-[1.9]`}>
                  Prototype de présentation. Le statut de SGI, l’agrément et
                  l’adhésion à la BRVM doivent être documentés et vérifiés avant
                  mise en service.
                </p>
                <h3 className={h3Class}>
                  Le marché régional, dans votre poche.
                </h3>
                <p className="my-5 leading-[1.9] text-[#77818f]">
                  Découvrez les valeurs, suivez votre portefeuille et préparez
                  vos ordres depuis votre mobile. Une interface web adaptée à
                  votre écran, sans installation.
                </p>
                <Button onClick={() => nav("Ouverture de compte")}>
                  Commencer <ArrowRight size={16} />
                </Button>
              </div>
            </>
          ) : (
            <>
              <span data-reveal className={`${revealClass} ${eyebrowClass}`}>
                NOUS SOMMES À VOS CÔTÉS
              </span>
              <h1
                data-reveal
                className={`${revealClass} mb-[18px] text-[42px] font-bold leading-[1.2] tracking-[-0.035em] text-[#0a2f5c] max-[760px]:text-[33px]`}
              >
                Une question ? Parlons-en.
              </h1>
              <p
                data-reveal
                className={`${revealClass} mb-[30px] text-[#77818f]`}
              >
                Une équipe à votre écoute, une réponse sous 24 heures ouvrées.
              </p>
              <div className="mt-[35px] mb-[50px] grid grid-cols-2 gap-[30px] max-[760px]:grid-cols-1 max-[760px]:gap-[18px]">
                <div data-reveal className={`${revealClass} ${panelClass}`}>
                  <MessageCircle size={35} className="text-[#c9a227]" />
                  <h2 className="my-5 text-[25px] font-bold leading-[1.2] tracking-[-0.035em] text-[#0a2f5c]">
                    Assistance WhatsApp
                  </h2>
                  <p className="mb-[25px] text-[#77818f]">
                    Le canal officiel vous accompagne pour votre compte, vos
                    documents et vos opérations.
                  </p>
                  <Button
                    onClick={() =>
                      setNotice(
                        "Le numéro WhatsApp officiel n’a pas été fourni. Aucun contact non vérifié n’est utilisé.",
                      )
                    }
                  >
                    Contacter l’assistance <ArrowUpRight size={16} />
                  </Button>
                </div>
                <div data-reveal className={`${revealClass} ${panelClass}`}>
                  <h2 className="my-5 text-[25px] font-bold leading-[1.2] tracking-[-0.035em] text-[#0a2f5c]">
                    Écrivez-nous
                  </h2>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setNotice(
                        "Message préparé. L’envoi sera disponible après connexion de la messagerie officielle.",
                      );
                    }}
                  >
                    <label className={labelClass}>
                      Votre e-mail
                      <input
                        type="email"
                        required
                        placeholder="vous@exemple.com"
                        className={fieldClass}
                        suppressHydrationWarning
                      />
                    </label>
                    <label className={labelClass}>
                      Votre question
                      <textarea
                        required
                        placeholder="Comment pouvons-nous vous aider ?"
                        className={fieldClass}
                      />
                    </label>
                    <Button>
                      Préparer mon message <ArrowRight size={16} />
                    </Button>
                  </form>
                </div>
              </div>
              <div data-reveal className={`${revealClass} ${faqListClass}`}>
                {faqs.map(([q, a], i) => (
                  <div key={q} className={faqItemClass}>
                    <button
                      className={faqButtonClass}
                      onClick={() => setFaq(faq === i ? -1 : i)}
                    >
                      {q}
                      <ChevronDown size={17} className="text-[#9aa7b5]" />
                    </button>
                    {faq === i && <p className={faqAnswerClass}>{a}</p>}
                  </div>
                ))}
              </div>
            </>
          )}
        </main>
      )}
      {page !== "Mon espace" && (
        <footer className="mx-auto max-w-[1184px] border-t border-[#e8edf3] pb-[23px] pt-[30px] max-[1250px]:mx-[35px] max-[760px]:mx-5 print:hidden">
          <div
            data-reveal
            className={`${revealClass} flex items-center gap-[29px] max-[760px]:flex-wrap max-[760px]:gap-5`}
          >
            <button
              className="flex cursor-pointer items-center gap-2.5 text-left text-[23px] font-[850] leading-none tracking-[2px] text-[#0a2f5c] focus-ring"
              onClick={() => nav("Accueil")}
              suppressHydrationWarning
            >
              <img
                className="block size-[58px] shrink-0 rounded-full object-contain max-[760px]:size-[52px]"
                src="/logo-bvrm.jpg"
                alt="Logo BVRM Investissement"
                width="64"
                height="64"
              />
              <span>
                BVRM
                <small className="mt-[7px] block text-[6px] tracking-[2.3px]">
                  INVESTISSEMENT
                </small>
              </span>
            </button>
            <p className="text-[10px] text-[#77818f] max-[760px]:text-[9px]">
              Investir ici. Construire demain.
            </p>
            <div className="ml-auto flex gap-[25px] text-[9px] text-[#6d7b8f] max-[760px]:ml-0 max-[760px]:w-full max-[760px]:gap-5 max-[760px]:text-[8px]">
              <button
                className="cursor-pointer focus-ring"
                onClick={() => nav("À propos")}
                suppressHydrationWarning
              >
                À propos
              </button>
              <button
                className="cursor-pointer focus-ring"
                onClick={() => window.location.assign("/espace#releves")}
                suppressHydrationWarning
              >
                Relevés et attestations
              </button>
              <button
                className="cursor-pointer focus-ring"
                onClick={() => nav("Assistance")}
                suppressHydrationWarning
              >
                Assistance
              </button>
              <button
                className="cursor-pointer focus-ring"
                onClick={() => window.location.assign("/back-office")}
                suppressHydrationWarning
              >
                Espace administrateur
              </button>
            </div>
          </div>
          <div
            data-reveal
            className={`${revealClass} mt-[30px] flex justify-between border-t border-[#edf1f5] pt-[17px] text-[7px] text-[#a3adba] max-[760px]:mt-[23px] max-[760px]:flex-col max-[760px]:gap-[9px]`}
          >
            <span>© {new Date().getFullYear()} BVRM INVESTISSEMENT</span>
            <span>
              Les investissements comportent un risque de perte en capital.
            </span>
            <span>Prototype · Données illustratives</span>
          </div>
        </footer>
      )}
      <button
        className="fixed bottom-[25px] right-[25px] z-[45] flex size-12 cursor-pointer items-center justify-center rounded-full border border-[#ffffff50] bg-[#0a2f5c] text-white shadow-[0_5px_20px_#0a2f5c30] focus-ring max-[760px]:bottom-[17px] max-[760px]:right-[17px] max-[760px]:size-[43px] print:hidden"
        aria-label="Assistance"
        onClick={() => nav("Assistance")}
        suppressHydrationWarning
      >
        <MessageCircle size={23} />
      </button>
      {notice && (
        <div
          role="status"
          className="fixed bottom-[25px] left-1/2 z-[100] flex w-[90%] max-w-[620px] -translate-x-1/2 items-center gap-3 rounded-[10px] border border-[#dbe5ee] bg-white px-[22px] py-[19px] text-xs text-[#0a2f5c] shadow-[0_10px_50px_#0a2f5c30] max-[760px]:bottom-5 max-[760px]:p-4 max-[760px]:text-[11px]"
        >
          <ShieldCheck size={20} />
          {notice}
          <button
            className="ml-auto cursor-pointer focus-ring"
            onClick={() => setNotice("")}
            aria-label="Fermer"
          >
            <X size={17} />
          </button>
        </div>
      )}
      <Dialog.Root open={modal} onOpenChange={setModal}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[90] bg-[#062344aa] backdrop-blur-[5px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-[95] max-h-[92vh] w-[460px] max-w-[94vw] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-[14px] bg-white p-8 shadow-[0_20px_100px_#0003] max-[760px]:px-[23px] max-[760px]:py-[28px]">
            <Dialog.Close
              className="absolute right-4 top-4 cursor-pointer text-[#8e9bad] focus-ring"
              aria-label="Fermer"
            >
              <X />
            </Dialog.Close>
            <span className={eyebrowClass}>ORDRE DE DÉMONSTRATION</span>
            <Dialog.Title className="mb-2 text-[25px] font-bold leading-[1.2] tracking-[-0.035em] text-[#0a2f5c] max-[760px]:text-[23px]">
              {selected.name}
            </Dialog.Title>
            <Dialog.Description className="text-[11px] text-[#77818f]">
              {selected.code} · <CountNumber text={fmt(selected.price)} /> FCFA
              par titre
            </Dialog.Description>
            <div className="my-[25px] flex gap-2.5">
              {["Acheter", "Vendre"].map((x) => (
                <button
                  className={`w-1/2 cursor-pointer rounded-md border border-[#e5eaf0] p-2.5 focus-ring ${action === x ? selectedClass : ""}`}
                  onClick={() => setAction(x)}
                  key={x}
                >
                  {x}
                </button>
              ))}
            </div>
            <label className={labelClass}>
              Quantité
              <input
                type="number"
                min="1"
                value={qty}
                className={fieldClass}
                suppressHydrationWarning
                onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
              />
            </label>
            <label className={labelClass}>
              Type d’ordre
              <select
                value={orderType}
                onChange={(e) => setOrderType(e.target.value)}
                className={fieldClass}
              >
                <option>Au marché</option>
                <option>À cours limité</option>
              </select>
            </label>
            {orderType === "À cours limité" && (
              <label className={labelClass}>
                Cours limite (FCFA)
                <input
                  type="number"
                  min="1"
                  required
                  className={fieldClass}
                  suppressHydrationWarning
                  value={limit}
                  onChange={(e) => setLimit(Number(e.target.value))}
                />
              </label>
            )}
            <div className="rounded-lg bg-[#f5f7fa] p-[18px] text-[11px]">
              <div className="my-2 flex justify-between gap-[15px]">
                Montant brut <b>{fmt(total)} FCFA</b>
              </div>
              <div className="my-2 flex justify-between gap-[15px]">
                Courtage · 1 % <span>{fmt(total * 0.01)} FCFA</span>
              </div>
              <div className="my-2 flex justify-between gap-[15px]">
                Commissions de marché · 0,30 %{" "}
                <span>{fmt(total * 0.003)} FCFA</span>
              </div>
              <div className="my-2 flex justify-between gap-[15px] border-t border-[#dce4ed] pt-3 text-[#0a2f5c]">
                Total {action === "Acheter" ? "à débiter" : "net estimé"}{" "}
                <b>
                  {fmt(action === "Acheter" ? total + fees : total - fees)} FCFA
                </b>
              </div>
            </div>
            <p className={mutedClass}>
              Frais totaux : 1,30 %. Aucun ordre réel n’est transmis.
            </p>
            <Button
              className="mt-[14px] w-full"
              disabled={
                orderBusy ||
                !qty ||
                (orderType === "À cours limité" && limit <= 0)
              }
              onClick={submitOrder}
            >
              Confirmer {action === "Acheter" ? "l’achat" : "la vente"}{" "}
              <ArrowRight size={16} />
            </Button>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
