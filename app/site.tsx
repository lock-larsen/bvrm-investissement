"use client";
import { useState, useEffect, useRef } from "react";
import SignupForm from "./signup-form";
import LoginForm from "./login-form";
import Dashboard from "./espace/dashboard";
import { motion, useReducedMotion } from "framer-motion";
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
type Stock = (typeof stocks)[number];
const composite = { ...stocks[0], ...indices[0], name: "BRVM Composite" };
const trend = (change: number) =>
  change > 0 ? "positive" : change < 0 ? "negative" : "";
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
function Spark({ up = true }: { up?: boolean }) {
  return (
    <svg viewBox="0 0 100 35" className="spark" aria-hidden="true">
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
}: {
  line?: boolean;
  seed?: number;
  price?: number;
  change?: number;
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
      className="chart"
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
    [faq, setFaq] = useState(-1);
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
    if (reduceMotion || !("IntersectionObserver" in window)) return;
    // Observe individual content blocks on every route, without hiding navigation.
    const selector =
      ".hero-inner,.hero-bottom,main:not(.subpage)>section>.section-heading,.closing,.steps>.step,.advantages>div,.market-box,.chart-layout>div,.payment-grid>.payment-card,.faq-section>div,.final-cta,.subpage>.breadcrumb,.subpage>.eyebrow,.subpage>h1,.subpage>p,.subpage>.section-heading,.subpage>section,.subpage>.panel,.form-layout>div,.account-stats>div,.account-tabs,.account-content,.support-grid>div,.subpage>.faq-list,footer>.footer-top,footer>.footer-bottom";
    const targets = new Set<HTMLElement>();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const target = entry.target as HTMLElement;
          target.classList.toggle(
            "is-above",
            entry.boundingClientRect.bottom <= 0,
          );
          target.classList.toggle("is-visible", entry.isIntersecting);
        });
      },
      { threshold: 0, rootMargin: "-24px 0px -24px 0px" },
    );
    const registerTargets = () =>
      document
        .querySelectorAll<HTMLElement>(selector)
        .forEach((target, index) => {
          if (targets.has(target)) return;
          targets.add(target);
          target.style.setProperty("--reveal-delay", `${(index % 3) * 60}ms`);
          target.classList.add("scroll-reveal");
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
        target.classList.remove("scroll-reveal", "is-visible", "is-above");
        target.style.removeProperty("--reveal-delay");
      });
    };
  }, [page, reduceMotion]);
  function nav(p: string) {
    const route = {
      "Ouverture de compte": "/inscription",
      Connexion: "/connexion",
      "Mon espace": "/connexion",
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
      else
        setNotice(
          "Ordre de démonstration enregistré. Consultez Mon espace → Ordres.",
        );
    } catch {
      setNotice(
        "Impossible de confirmer l’ordre. Réessayez sans modifier les paramètres.",
      );
    } finally {
      setOrderBusy(false);
    }
  }
  const table = (
    <section className="market section" id="cotations">
      <div className="section-heading">
        <div>
          <span className="eyebrow">LE MARCHÉ À PORTÉE DE MAIN</span>
          <h2>Les opportunités de notre région.</h2>
          <p>Explorez les entreprises qui font avancer l’Afrique de l’Ouest.</p>
        </div>
        <span className="live-pill">
          <i /> Marché en mouvement
        </span>
      </div>
      <div className="market-box">
        <div className="market-tabs">
          <button className="active">
            Actions <span>48</span>
          </button>
          <button onClick={() => nav("Obligations")}>
            Obligations <ArrowUpRight size={14} />
          </button>
          <small>Clôture du {sessionDate}</small>
        </div>
        <div className="filters">
          <label className="search">
            <Search size={17} />
            <input
              placeholder="Rechercher une valeur, un code…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              suppressHydrationWarning
            />
          </label>
          <select
            aria-label="Secteur"
            value={sector}
            onChange={(e) => setSector(e.target.value)}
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
          >
            {["Tous les pays", ...new Set(stocks.map((s) => s.country))].map(
              (s) => (
                <option key={s}>{s}</option>
              ),
            )}
          </select>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>VALEUR</th>
                <th>SECTEUR</th>
                <th>DERNIER COURS</th>
                <th>VARIATION</th>
                <th>POINTS</th>
                <th>7 DERNIERS JOURS</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered
                .slice(0, page === "Cotations" || all ? 48 : 6)
                .map((s) => (
                  <tr key={s.code}>
                    <td>
                      <button
                        className="value-name"
                        onClick={() => {
                          setSelected(s);
                          document
                            .getElementById("graphiques")
                            ?.scrollIntoView({ behavior: "smooth" });
                        }}
                      >
                        <span className={"stock-logo logo-" + (s.id % 5)}>
                          {s.code.slice(0, 2)}
                        </span>
                        <span>
                          <b>{s.name}</b>
                          <small>
                            {s.code} <span>· {s.country}</span>
                          </small>
                        </span>
                      </button>
                    </td>
                    <td>
                      <span className="sector">{s.sector}</span>
                    </td>
                    <td
                      className={
                        "numeric " +
                        (tick > 0 && s.id % 4 === tick % 4 && s.change !== 0
                          ? s.change > 0
                            ? "flash"
                            : "flash-red"
                          : "")
                      }
                      key={s.code}
                    >
                      <CountNumber text={fmt(s.price)} /> <small>FCFA</small>
                    </td>
                    <td>
                      <span className={trend(s.change)}>
                        <CountNumber text={variation(s.change)} />
                      </span>
                    </td>
                    <td className={trend(s.change)}>
                      {s.change > 0 ? "+" : ""}
                      <CountNumber
                        text={fmt(s.price - s.price / (1 + s.change / 100))}
                      />
                    </td>
                    <td>
                      <Spark up={s.change >= 0} />
                    </td>
                    <td>
                      <button
                        className="trade"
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
            <p className="empty">
              Aucune valeur ne correspond à votre recherche.
            </p>
          )}
        </div>
        <div className="table-footer">
          <small>
            {Math.min(filtered.length, page === "Cotations" || all ? 48 : 6)}{" "}
            sur {filtered.length} entrées
          </small>
          <button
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
    <section className="section charts-section" id="graphiques">
      <div className="section-heading">
        <div>
          <span className="eyebrow">PRENEZ DU RECUL</span>
          <h2>Une vision claire du marché.</h2>
          <p>
            Analysez les tendances, prenez vos décisions en toute autonomie.
          </p>
        </div>
        <span className="outline-label">GRAPHIQUES INTERACTIFS</span>
      </div>
      <div className="chart-layout">
        <div className="main-chart panel">
          <div className="chart-title">
            <div>
              <select
                value={selected.code}
                onChange={(e) =>
                  setSelected(
                    stocks.find((s) => s.code === e.target.value) || composite,
                  )
                }
                aria-label="Valeur du graphique"
              >
                <option value="COMPOSITE">BRVM Composite</option>
                {stocks.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
              <h3>
                <CountNumber text={fmt(selected.price)} />{" "}
                <span className={trend(selected.change)}>
                  <CountNumber text={variation(selected.change)} />
                </span>
              </h3>
            </div>
            <div className="chart-switch">
              <button
                className={!line ? "selected" : ""}
                onClick={() => setLine(false)}
              >
                Chandeliers
              </button>
              <button
                className={line ? "selected" : ""}
                onClick={() => setLine(true)}
              >
                Courbe
              </button>
            </div>
          </div>
          <div className="periods">
            {["1 jour", "1 semaine", "1 mois", "3 mois", "1 an"].map((p) => (
              <button
                className={period === p ? "selected" : ""}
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
          <div className="chart-caption">
            Données de démonstration · {period}{" "}
            <span>Heure d’Abidjan (GMT)</span>
          </div>
        </div>
        <aside className="insight">
          <div className="gold-icon">
            <ChartNoAxesCombined />
          </div>
          <h3>
            Votre prochaine décision
            <br />
            commence ici.
          </h3>
          <p>
            Des outils simples pour comprendre les marchés et investir à votre
            rythme.
          </p>
          <div>
            <Check size={16} /> Actions et obligations UEMOA
          </div>
          <div>
            <Check size={16} /> Frais transparents :{" "}
            <CountNumber text="1,30 %" />
          </div>
          <div>
            <Check size={16} /> Vous gardez le contrôle
          </div>
          <Button onClick={() => nav("Ouverture de compte")}>
            Commencer à investir <ArrowUpRight size={17} />
          </Button>
        </aside>
      </div>
    </section>
  );
  return (
    <>
      <header>
        <div className="nav-inner">
          <button
            className="brand"
            onClick={() => nav("Accueil")}
            aria-label="BVRM Investissement accueil"
            suppressHydrationWarning
          >
            <img
              className="brand-logo"
              src="/logo-bvrm.jpg"
              alt="Logo BVRM Investissement"
              width="64"
              height="64"
            />
            <span>
              BVRM<small>INVESTISSEMENT</small>
            </span>
          </button>
          <nav className={menu ? "open" : ""}>
            {[
              "Accueil",
              "Cotations",
              "Obligations",
              "Mon espace",
              "Assistance",
            ].map((p) => (
              <button
                key={p}
                className={page === p ? "nav-active" : ""}
                onClick={() => nav(p)}
                suppressHydrationWarning
              >
                {p}
              </button>
            ))}
          </nav>
          <Button
            className="nav-cta"
            onClick={() => nav("Ouverture de compte")}
            suppressHydrationWarning
          >
            Ouvrir un compte <ArrowUpRight size={15} />
          </Button>
          <button
            className="hamburger"
            aria-label="Ouvrir le menu"
            onClick={() => setMenu(!menu)}
            suppressHydrationWarning
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <div className="ticker">
        <div className="clock">
          <span className="pulse-dot" />
          {time || "--:--:--"} <small>ABIDJAN</small>
        </div>
        <div className="ticker-window">
          <div className="ticker-track">
            {[0, 1].map((copy) => (
              <div className="ticker-group" key={copy}>
                {indices.map((s) => (
                  <span key={s.code}>
                    <b>{s.name}</b> {fmt(s.price)}{" "}
                    <em>{variation(s.change)}</em>
                  </span>
                ))}
                {stocks.map((s) => (
                  <span key={s.code}>
                    <b>{s.code}</b> {fmt(s.price)}{" "}
                    <em
                      className={
                        s.change < 0 ? "down" : s.change === 0 ? "flat" : ""
                      }
                    >
                      {variation(s.change)}
                    </em>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="ticker-status">
          <i /> CLÔTURE
        </div>
      </div>
      {page === "Accueil" ? (
        <>
          <section className="hero">
            <div className="hero-grid" />
            <div className="hero-inner">
              <motion.div
                initial={reduceMotion ? false : { opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
                className="hero-copy"
              >
                <div className="hero-kicker">
                  <span /> INVESTIR ICI. CONSTRUIRE DEMAIN.
                </div>
                <h1>
                  La Bourse régionale
                  <br />
                  des valeurs mobilières,
                  <br />
                  <span>
                    accessible depuis
                    <br />
                    votre mobile.
                  </span>
                </h1>
                <p>
                  BVRM INVESTISSEMENT vous permet d’investir sur les actions et
                  obligations cotées à la BRVM, avec un dépôt initial de{" "}
                  <strong>
                    <CountNumber text="100 000 FCFA" />
                  </strong>{" "}
                  et des recharges possibles dès{" "}
                  <strong>
                    <CountNumber text="10 000 FCFA" />.
                  </strong>
                </p>
                <div className="hero-buttons">
                  <Button onClick={() => nav("Ouverture de compte")}>
                    Ouvrir un compte <ArrowUpRight size={18} />
                  </Button>
                  <button
                    className="text-button"
                    onClick={() =>
                      document
                        .getElementById("cotations")
                        ?.scrollIntoView({ behavior: "smooth" })
                    }
                  >
                    Explorer le marché <ArrowRight size={17} />
                  </button>
                </div>
                <div className="hero-note">
                  <ShieldCheck size={15} /> Votre dépôt initial suffit pour
                  investir. Recharges facultatives.
                </div>
                <div className="hero-trust">
                  <span>
                    <LockKeyhole size={15} /> Ouverture 100 % digitale
                  </span>
                  <span>
                    <Globe2 size={15} /> 8 pays, un même marché
                  </span>
                </div>
              </motion.div>
              <motion.div
                className="hero-terminal"
                initial={reduceMotion ? false : { opacity: 0, y: 25 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.15 }}
              >
                <div className="terminal-head">
                  <span>
                    <i /> APERÇU DU MARCHÉ
                  </span>
                  <span>
                    BRVM <ArrowUpRight size={14} />
                  </span>
                </div>
                <div className="terminal-main">
                  <div>
                    <small>BRVM Composite</small>
                    <span className="terminal-date">INDICE RÉGIONAL</span>
                  </div>
                  <h2>
                    <CountNumber text={fmt(composite.price)} />
                    <span>
                      <CountNumber text={variation(composite.change)} />
                    </span>
                  </h2>
                  <div className="terminal-chart">
                    <Chart line seed={0} />
                  </div>
                </div>
                <div className="terminal-list">
                  {stocks.slice(0, 3).map((s) => (
                    <div key={s.code}>
                      <span className="terminal-symbol">
                        {s.code.slice(0, 1)}
                      </span>
                      <span>
                        <b>{s.name}</b>
                        <small>{s.code}</small>
                      </span>
                      <span className="terminal-price" key={s.code}>
                        <CountNumber text={fmt(s.price)} />
                        <small className={trend(s.change)}>
                          {variation(s.change)}
                        </small>
                      </span>
                      <Spark up={s.change >= 0} />
                    </div>
                  ))}
                </div>
                <div className="terminal-footer">
                  <i /> Clôture du {sessionDate} <span>FCFA · XOF</span>
                </div>
                <div className="floating-tag">
                  <span>
                    <ShieldCheck size={22} />
                  </span>
                  <div>
                    Votre avenir prend de la valeur.
                    <small>Investissez dans votre région.</small>
                  </div>
                </div>
              </motion.div>
            </div>
            <div className="hero-bottom">
              <span>UN MARCHÉ RÉGIONAL. DES AMBITIONS SANS FRONTIÈRES.</span>
              <span>
                Côte d’Ivoire <i /> Sénégal <i /> Bénin <i /> Burkina Faso <i />{" "}
                + 4 pays
              </span>
            </div>
          </section>
          <main>
            <section className="closing">
              <div className="closing-label">
                <span className="calendar-icon" aria-hidden="true">
                  ▦
                </span>
                <b>Cours de clôture officielle du {sessionDate}</b>
              </div>
              {indices.map((s) => (
                <div className="closing-stat" key={s.code}>
                  <small>{s.name}</small>
                  <b>
                    <CountNumber text={fmt(s.price) + " points"} />
                    <span className={"closing-change " + trend(s.change)}>
                      {variation(s.change)}
                    </span>
                  </b>
                </div>
              ))}
            </section>
            <section className="section steps-section">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">
                    VOTRE PREMIER INVESTISSEMENT, SIMPLEMENT
                  </span>
                  <h2>Trois étapes. De nouvelles perspectives.</h2>
                </div>
                <p className="heading-aside">
                  Un parcours pensé pour vous,
                  <br />
                  de l’ouverture à votre premier ordre.
                </p>
              </div>
              <div className="steps">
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
                  <div className="step" key={s.n}>
                    <div className="step-top">
                      <span>
                        <s.icon size={25} />
                      </span>
                      <small>{s.n}</small>
                    </div>
                    <h3>{s.title}</h3>
                    <p>{s.text}</p>
                  </div>
                ))}
              </div>
            </section>
            <section className="advantages">
              <div>
                <ShieldCheck />
                <span>
                  <b>La confiance, par conception.</b>
                  <small>Identité vérifiée et opérations contrôlées.</small>
                </span>
              </div>
              <div>
                <Smartphone />
                <span>
                  <b>Votre marché, dans votre poche.</b>
                  <small>Une interface simple, pensée pour le mobile.</small>
                </span>
              </div>
              <div>
                <Globe2 />
                <span>
                  <b>Investissez près de vos convictions.</b>
                  <small>Les entreprises de votre région, accessibles.</small>
                </span>
              </div>
            </section>
            {table}
            {charts}
            <section className="section payments">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">VOS HABITUDES, VOTRE LIBERTÉ</span>
                  <h2>Investir commence avec vos moyens.</h2>
                  <p>Deux façons simples d’alimenter votre compte.</p>
                </div>
                <span className="payment-note">
                  <ShieldCheck size={17} /> Sécurité à chaque étape
                </span>
              </div>
              <div className="payment-grid">
                <div className="payment-card">
                  <span className="payment-icon">
                    <Smartphone />
                  </span>
                  <div>
                    <h3>
                      Paiement marchand mobile <small>Nouveau</small>
                    </h3>
                    <p>Votre Mobile Money, au service de vos projets.</p>
                    <div
                      className="wallets "
                      aria-label="Moyens de paiement Mobile Money"
                    >
                      <img
                        className="wallet-orange"
                        src="/images/payments/orange-money.png"
                        alt="Orange Money"
                        width="440"
                        height="440"
                        loading="lazy"
                      />
                      <img
                        className="wallet-mtn"
                        src="/images/payments/mtn-momo.jpg"
                        alt="MTN MoMo"
                        width="512"
                        height="270"
                        loading="lazy"
                      />
                      <img
                        className="wallet-moov"
                        src="/images/payments/moov-money.webp"
                        alt="Moov Money"
                        width="512"
                        height="512"
                        loading="lazy"
                      />

                      <img
                        className="wallet-airtel"
                        src="/images/payments/airtel-money.jpg"
                        alt="Airtel Money"
                        width="512"
                        height="512"
                        loading="lazy"
                      />
                      <img
                        className="wallet-tmoney"
                        src="/images/payments/t-money.jpg"
                        alt="T-Money"
                        width="512"
                        height="512"
                        loading="lazy"
                      />
                      <img
                        className="wallet-wave"
                        src="/images/payments/wave.png"
                        alt="Wave"
                        width="800"
                        height="499"
                        loading="lazy"
                      />
                    </div>
                  </div>
                  <ArrowUpRight />
                </div>
                <div className="payment-card">
                  <span className="payment-icon">
                    <Landmark />
                  </span>
                  <div>
                    <h3>Virement bancaire</h3>
                    <p>Depuis votre banque en zone UEMOA.</p>
                    <span className="bank-tag">
                      8 pays · Une monnaie · Le FCFA
                    </span>
                  </div>
                  <ArrowUpRight />
                </div>
              </div>
            </section>
            <section className="section faq-section">
              <div>
                <span className="eyebrow">ON RÉPOND À VOS QUESTIONS</span>
                <h2>Avant de vous lancer.</h2>
                <p>
                  Des réponses claires, pour avancer
                  <br />
                  en confiance.
                </p>
                <button className="link" onClick={() => nav("Assistance")}>
                  Parlons de votre projet <ArrowUpRight size={16} />
                </button>
              </div>
              <div className="faq-list">
                {faqs.map(([q, a], i) => (
                  <div key={q}>
                    <button
                      onClick={() => setFaq(faq === i ? -1 : i)}
                      aria-expanded={faq === i}
                    >
                      {q}
                      <span>{faq === i ? "−" : "+"}</span>
                    </button>
                    {faq === i && <p>{a}</p>}
                  </div>
                ))}
              </div>
            </section>
            <section className="final-cta">
              <div className="cta-orbit" />
              <span className="eyebrow">VOTRE AVENIR PREND DE LA VALEUR</span>
              <h2>
                Votre région a du potentiel.
                <br />
                Vous aussi.
              </h2>
              <p>
                Commencez à investir avec 100 000 FCFA. Le prochain pas vous
                appartient.
              </p>
              <Button onClick={() => nav("Ouverture de compte")}>
                Ouvrir mon compte <ArrowUpRight size={17} />
              </Button>
              <small>
                100 % digital · Sans recharge obligatoire · Frais transparents
              </small>
            </section>
          </main>
        </>
      ) : (
        <main className={page === "Mon espace" ? "max-w-none p-0" : "subpage"}>
          {page !== "Mon espace" && <div className="breadcrumb">
            <button onClick={() => nav("Accueil")} suppressHydrationWarning>Accueil</button>
            <ChevronRight size={14} />
            {page}
          </div>}
          {page === "Cotations" ? (
            <>
              {table}
              {charts}
            </>
          ) : page === "Obligations" ? (
            <>
              <span className="eyebrow">INVESTIR SUR LA DURÉE</span>
              <h1>Les obligations, une autre perspective.</h1>
              <p>
                Explorez la dette des États et entreprises de la région. Les
                rendements affichés sont illustratifs et ne sont pas garantis.
              </p>
              <div className="market-box table-scroll">
                <table>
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
                        <th key={i}>{x}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bonds.map((b) => (
                      <tr key={b.code}>
                        <td>
                          <b>{b.name}</b>
                          <small className="block">{b.code}</small>
                        </td>
                        <td>{b.maturity}</td>
                        <td>{percent(b.coupon)}</td>
                        <td>{fmt(b.price)} FCFA</td>
                        <td>—</td>
                        <td>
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
              <p className="muted">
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
              <span className="eyebrow">INVESTIR ICI. CONSTRUIRE DEMAIN.</span>
              <h1>Votre avenir prend de la valeur.</h1>
              <div className="prose panel">
                <h2>Un pont entre vos projets et votre région.</h2>
                <p>
                  BVRM INVESTISSEMENT a pour vocation de rendre les actions et
                  obligations de la BRVM accessibles aux particuliers de la zone
                  UEMOA et à la diaspora. Une expérience digitale, des moyens de
                  paiement locaux et des frais lisibles accompagnent chaque
                  étape.
                </p>
                <p>
                  Notre approche : simplicité, accessibilité et sécurité. Vous
                  décidez de vos investissements, avec une information claire
                  sur les risques.
                </p>
                <p className="muted">
                  Prototype de présentation. Le statut de SGI, l’agrément et
                  l’adhésion à la BRVM doivent être documentés et vérifiés avant
                  mise en service.
                </p>
                <h3>Le marché régional, dans votre poche.</h3>
                <p>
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
              <span className="eyebrow">NOUS SOMMES À VOS CÔTÉS</span>
              <h1>Une question ? Parlons-en.</h1>
              <p>
                Une équipe à votre écoute, une réponse sous 24 heures ouvrées.
              </p>
              <div className="support-grid">
                <div className="panel">
                  <MessageCircle size={35} />
                  <h2>Assistance WhatsApp</h2>
                  <p>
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
                <div className="panel">
                  <h2>Écrivez-nous</h2>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setNotice(
                        "Message préparé. L’envoi sera disponible après connexion de la messagerie officielle.",
                      );
                    }}
                  >
                    <label>
                      Votre e-mail
                      <input
                        type="email"
                        required
                        placeholder="vous@exemple.com"
                        suppressHydrationWarning
                      />
                    </label>
                    <label>
                      Votre question
                      <textarea
                        required
                        placeholder="Comment pouvons-nous vous aider ?"
                      />
                    </label>
                    <Button>
                      Préparer mon message <ArrowRight size={16} />
                    </Button>
                  </form>
                </div>
              </div>
              <div className="faq-list">
                {faqs.map(([q, a], i) => (
                  <div key={q}>
                    <button onClick={() => setFaq(faq === i ? -1 : i)}>
                      {q}
                      <ChevronDown size={17} />
                    </button>
                    {faq === i && <p>{a}</p>}
                  </div>
                ))}
              </div>
            </>
          )}
        </main>
      )}
      <footer>
        <div className="footer-top">
          <button className="brand" onClick={() => nav("Accueil")} suppressHydrationWarning>
            <img
              className="brand-logo"
              src="/logo-bvrm.jpg"
              alt="Logo BVRM Investissement"
              width="64"
              height="64"
            />
            <span>
              BVRM<small>INVESTISSEMENT</small>
            </span>
          </button>
          <p>Investir ici. Construire demain.</p>
          <div>
            <button onClick={() => nav("À propos")} suppressHydrationWarning>À propos</button>
            <button onClick={() => window.location.assign("/espace#releves")} suppressHydrationWarning>
              Relevés et attestations
            </button>
            <button onClick={() => nav("Assistance")} suppressHydrationWarning>Assistance</button>
            <button onClick={() => window.location.assign("/back-office")} suppressHydrationWarning>
              Espace administrateur
            </button>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} BVRM INVESTISSEMENT</span>
          <span>
            Les investissements comportent un risque de perte en capital.
          </span>
          <span>Prototype · Données illustratives</span>
        </div>
      </footer>
      <button
        className="floating-support"
        aria-label="Assistance"
        onClick={() => nav("Assistance")}
        suppressHydrationWarning
      >
        <MessageCircle size={23} />
      </button>
      {notice && (
        <div className="toast" role="status">
          <ShieldCheck size={20} />
          {notice}
          <button onClick={() => setNotice("")} aria-label="Fermer">
            <X size={17} />
          </button>
        </div>
      )}
      <Dialog.Root open={modal} onOpenChange={setModal}>
        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay" />
          <Dialog.Content className="dialog-content">
            <Dialog.Close className="dialog-close" aria-label="Fermer">
              <X />
            </Dialog.Close>
            <span className="eyebrow">ORDRE DE DÉMONSTRATION</span>
            <Dialog.Title>{selected.name}</Dialog.Title>
            <Dialog.Description>
              {selected.code} · <CountNumber text={fmt(selected.price)} /> FCFA
              par titre
            </Dialog.Description>
            <div className="order-side">
              {["Acheter", "Vendre"].map((x) => (
                <button
                  className={action === x ? "selected" : ""}
                  onClick={() => setAction(x)}
                  key={x}
                >
                  {x}
                </button>
              ))}
            </div>
            <label>
              Quantité
              <input
                type="number"
                min="1"
                value={qty}
                suppressHydrationWarning
                onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
              />
            </label>
            <label>
              Type d’ordre
              <select
                value={orderType}
                onChange={(e) => setOrderType(e.target.value)}
              >
                <option>Au marché</option>
                <option>À cours limité</option>
              </select>
            </label>
            {orderType === "À cours limité" && (
              <label>
                Cours limite (FCFA)
                <input
                  type="number"
                  min="1"
                  required
                  suppressHydrationWarning
                  value={limit}
                  onChange={(e) => setLimit(Number(e.target.value))}
                />
              </label>
            )}
            <div className="order-summary">
              <div>
                Montant brut <b>{fmt(total)} FCFA</b>
              </div>
              <div>
                Courtage · 1 % <span>{fmt(total * 0.01)} FCFA</span>
              </div>
              <div>
                Commissions de marché · 0,30 %{" "}
                <span>{fmt(total * 0.003)} FCFA</span>
              </div>
              <div className="order-total">
                Total {action === "Acheter" ? "à débiter" : "net estimé"}{" "}
                <b>
                  {fmt(action === "Acheter" ? total + fees : total - fees)} FCFA
                </b>
              </div>
            </div>
            <p className="muted">
              Frais totaux : 1,30 %. Aucun ordre réel n’est transmis.
            </p>
            <Button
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
