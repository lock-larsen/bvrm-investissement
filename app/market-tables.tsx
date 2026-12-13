"use client";
import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, ArrowUpRight, Check, Plus, Search, X } from "lucide-react";
import {
  bonds,
  indices,
  stocks,
  sessionDate,
  fmt,
  percent,
  variation,
} from "./data";
import { Button } from "../components/ui/button";
import { CountNumber } from "../components/count-number";

export type MarketTab = "Actions" | "Obligations" | "Indices";
export type TradeTarget = { name: string; code: string; price: number };
export type QuoteInput = {
  kind: "stock" | "bond" | "index";
  code: string;
  price: number;
  change?: number;
};
type Stock = (typeof stocks)[number];
type Bond = (typeof bonds)[number];
type Index = (typeof indices)[number];
export type MarketSnapshot = {
  stocks: Stock[];
  bonds: Bond[];
  indices: Index[];
  sessionDate?: string;
};

const thClass =
  "bg-[#f7f9fb] px-[18px] py-[13px] text-[8px] font-semibold tracking-[0.6px] text-[#929dad] max-[760px]:px-[13px] max-[760px]:py-[11px]";
const thFirstClass = `${thClass} pl-[22px] max-[760px]:pl-[15px]`;
const tdClass =
  "border-b border-[#edf1f5] px-[18px] py-3 text-[10px] max-[760px]:px-[13px] max-[760px]:py-[11px]";
const tdFirstClass = `${tdClass} pl-[22px] max-[760px]:pl-[15px]`;
const numericClass =
  "[font-variant-numeric:tabular-nums] text-[11px] font-[650] text-[#29405b]";
const selectedClass = "bg-[#eef2f7] font-[650] text-[#0a2f5c]";
const eyebrowClass =
  "mb-3 block text-[8px] font-[750] tracking-[1.6px] text-[#a4862a] max-[760px]:mb-[11px] max-[760px]:text-[7px] max-[760px]:tracking-[1.3px]";
const labelClass = "my-[15px] block text-[11px] text-[#52677f]";
const fieldClass =
  "mt-[7px] block w-full rounded-md border border-[#e0e7ee] bg-white px-[13px] py-3 text-xs text-[#374151] focus-ring";
const mutedClass = "my-4 text-[11px] leading-[1.8] text-[#8b98a7]";
const cardClass =
  "overflow-hidden rounded-xl border border-[#e4eaf1] shadow-[0_4px_25px_#0a2f5c03]";
const logoColors = [
  "bg-[#eaf5ee] text-[#3c9c69]",
  "bg-[#fff0e5] text-[#ef8a35]",
  "bg-[#fceced] text-[#bc3548]",
  "bg-[#e8f1fc] text-[#3973b8]",
  "bg-[#faf0db] text-[#b3932e]",
];
export const trend = (change: number) =>
  change > 0 ? "text-[#16a34a]" : change < 0 ? "text-[#dc2626]" : "";

export function Spark({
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

export function MarketTabs({
  active,
  onTab,
  showIndices = false,
}: {
  active: MarketTab;
  onTab: (t: MarketTab) => void;
  showIndices?: boolean;
}) {
  const tabs = showIndices
    ? (["Actions", "Obligations", "Indices"] as const)
    : (["Actions", "Obligations"] as const);
  return (
    <div className="flex h-[53px] items-stretch gap-[26px] border-b border-[#e8edf2] px-[23px] max-[760px]:h-12 max-[760px]:gap-[22px] max-[760px]:px-[15px]">
      {tabs.map((tab) =>
        tab === active ? (
          <button
            key={tab}
            className="relative flex cursor-pointer items-center gap-2 text-[11px] font-bold text-[#0a2f5c] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#c9a227] after:content-[''] focus-ring"
          >
            {tab}
            {tab === "Actions" && (
              <span className="rounded bg-[#edf1f6] px-[5px] py-px text-[8px]">
                48
              </span>
            )}
          </button>
        ) : (
          <button
            key={tab}
            className="relative flex cursor-pointer items-center gap-2 text-[11px] text-[#96a0ad] focus-ring"
            onClick={() => onTab(tab)}
          >
            {tab} <ArrowUpRight size={14} />
          </button>
        ),
      )}
      <small className="ml-auto self-center text-[8px] text-[#9aa4b0] max-[760px]:hidden">
        Clôture du {sessionDate}
      </small>
    </div>
  );
}

function EditablePrice({
  value,
  suffix,
  onSave,
}: {
  value: number;
  suffix?: string;
  onSave: (n: number) => Promise<void>;
}) {
  const [draft, setDraft] = useState(String(value));
  const [state, setState] = useState<"idle" | "busy" | "ok">("idle");
  useEffect(() => setDraft(String(value)), [value]);
  async function save() {
    const n = Number(draft);
    if (!Number.isFinite(n) || n <= 0 || n > 100000000) return;
    setState("busy");
    try {
      await onSave(n);
      setState("ok");
      setTimeout(() => setState("idle"), 1500);
    } catch {
      setState("idle");
    }
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <input
        type="number"
        step="0.01"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setState("idle");
        }}
        className="w-[76px] rounded border border-[#e0e7ee] bg-white px-1.5 py-1 text-[10px] text-[#29405b] outline-none focus:border-[#c9a227]"
        aria-label={suffix || "Valeur"}
      />
      {suffix && (
        <small className="text-[7px] font-normal text-[#9aa4b0]">
          {suffix}
        </small>
      )}
      <button
        onClick={save}
        disabled={state === "busy"}
        title="Enregistrer la modification"
        className={`flex h-[26px] shrink-0 cursor-pointer items-center gap-1 rounded-[6px] px-2.5 text-[9px] font-bold uppercase tracking-[0.5px] text-white shadow-[0_2px_6px_#0a2f5c33] focus-ring disabled:cursor-not-allowed disabled:opacity-40 ${state === "ok" ? "bg-[#157347]" : "bg-[#c9a227] hover:bg-[#0a2f5c]"}`}
        aria-label="Enregistrer la modification"
      >
        {state === "ok" ? <Check size={13} /> : <ArrowRight size={13} />}
        {state === "ok" ? "Enregistré" : "OK"}
      </button>
    </span>
  );
}

function StocksPanel({
  onTrade,
  onSelectStock,
  expandable,
  stockList,
  editable = false,
  onSaveQuote,
  showTrade = true,
}: {
  onTrade?: (t: TradeTarget) => void;
  onSelectStock?: (s: Stock) => void;
  expandable: boolean;
  stockList?: Stock[];
  editable?: boolean;
  onSaveQuote?: (input: QuoteInput) => Promise<void>;
  showTrade?: boolean;
}) {
  const [tick, setTick] = useState(0);
  const [query, setQuery] = useState("");
  const [sector, setSector] = useState("Tous les secteurs");
  const [country, setCountry] = useState("Tous les pays");
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const a = setInterval(() => setTick((t) => t + 1), 2500);
    return () => clearInterval(a);
  }, []);
  const list = stockList ?? stocks;
  const filtered = list.filter(
    (s) =>
      (s.code + " " + s.name).toLowerCase().includes(query.toLowerCase()) &&
      (sector === "Tous les secteurs" || s.sector === sector) &&
      (country === "Tous les pays" || s.country === country),
  );
  const pageSize = expandable && !expanded ? 6 : 48;
  return (
    <>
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
          {["Tous les secteurs", ...new Set(list.map((s) => s.sector))].map(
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
          {["Tous les pays", ...new Set(list.map((s) => s.country))].map(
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
              {showTrade && <th className={thClass} />}
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, pageSize).map((s) => (
              <tr key={s.code}>
                <td className={tdFirstClass}>
                  <button
                    className="flex cursor-pointer items-center gap-[11px] text-left focus-ring"
                    onClick={() => onSelectStock?.(s)}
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
                    !editable &&
                    tick > 0 &&
                    s.id % 4 === tick % 4 &&
                    s.change !== 0
                      ? s.change > 0
                        ? "animate-flash"
                        : "animate-flash-red"
                      : ""
                  }`}
                  key={s.code}
                >
                  {editable && onSaveQuote ? (
                    <EditablePrice
                      value={s.price}
                      suffix="FCFA"
                      onSave={(n) =>
                        onSaveQuote({
                          kind: "stock",
                          code: s.code,
                          price: n,
                          change: s.change,
                        })
                      }
                    />
                  ) : (
                    <>
                      <CountNumber text={fmt(s.price)} />{" "}
                      <small className="ml-[3px] text-[7px] font-normal text-[#9aa4b0]">
                        FCFA
                      </small>
                    </>
                  )}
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
                {showTrade && onTrade && (
                  <td className={tdClass}>
                    <button
                      className="flex size-[25px] cursor-pointer items-center justify-center rounded-[5px] border border-[#e4eaf0] text-[#8b9bad] hover:bg-[#0a2f5c] hover:text-white focus-ring"
                      onClick={() => onTrade(s)}
                      aria-label={"Acheter " + s.name}
                    >
                      <Plus size={16} />
                    </button>
                  </td>
                )}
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
          {Math.min(filtered.length, pageSize)} sur {filtered.length} entrées
        </small>
        {expandable && (
          <button
            className="flex cursor-pointer items-center gap-2.5 rounded-md bg-green-700 px-2.5 py-1.5 text-[9px] font-bold text-white focus-ring max-[760px]:whitespace-nowrap max-[760px]:gap-[5px]"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Réduire la liste" : "Voir toutes les valeurs"}{" "}
            <ArrowRight size={15} />
          </button>
        )}
      </div>
    </>
  );
}

function BondsPanel({
  onTrade,
  bondList,
  editable = false,
  onSaveQuote,
  showTrade = true,
}: {
  onTrade?: (t: TradeTarget) => void;
  bondList?: Bond[];
  editable?: boolean;
  onSaveQuote?: (input: QuoteInput) => Promise<void>;
  showTrade?: boolean;
}) {
  const list = bondList ?? bonds;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse whitespace-nowrap text-left">
        <thead>
          <tr>
            {[
              "ÉMETTEUR",
              "MATURITÉ",
              "TAUX NOMINAL",
              "PRIX",
              "RENDEMENT INDICATIF",
              ...(showTrade ? [""] : []),
            ].map((x, i) => (
              <th key={i} className={i === 0 ? thFirstClass : thClass}>
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.map((b) => (
            <tr key={b.code}>
              <td className={tdFirstClass}>
                <b>{b.name}</b>
                <small className="block text-[9px] text-[#9aa6b4]">
                  {b.code}
                </small>
              </td>
              <td className={tdClass}>{b.maturity}</td>
              <td className={tdClass}>{percent(b.coupon)}</td>
              <td className={tdClass}>
                {editable && onSaveQuote ? (
                  <EditablePrice
                    value={b.price}
                    suffix="FCFA"
                    onSave={(n) =>
                      onSaveQuote({ kind: "bond", code: b.code, price: n })
                    }
                  />
                ) : (
                  `${fmt(b.price)} FCFA`
                )}
              </td>
              <td className={tdClass}>—</td>
              {showTrade && onTrade && (
                <td className={tdClass}>
                  <Button
                    onClick={() =>
                      onTrade({ name: b.name, code: b.code, price: b.price })
                    }
                  >
                    Investir <ArrowUpRight size={15} />
                  </Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function IndicesPanel({
  indexList,
  headerDate,
  editable = false,
  onSaveQuote,
}: {
  indexList?: Index[];
  headerDate?: string;
  editable?: boolean;
  onSaveQuote?: (input: QuoteInput) => Promise<void>;
}) {
  const list = indexList ?? indices;
  return (
    <div className="bg-[#fdfefe] px-5 py-[21px] max-[760px]:px-4 max-[760px]:py-[18px]">
      <div className="mb-[18px] flex min-w-[230px] items-center gap-[11px] max-[760px]:min-w-0 max-[760px]:border-b max-[760px]:border-[#edf1f5] max-[760px]:pb-[14px]">
        <span
          aria-hidden
          className="rounded-[7px] bg-[#f0f4f8] px-[9px] py-1 text-[23px] text-[#0a2f5c]"
        >
          {"▦"}
        </span>
        <b className="text-[11px] text-[#0a2f5c] max-[760px]:text-xs">
          Cours de clôture officielle du {headerDate ?? sessionDate}
        </b>
      </div>
      <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] items-center gap-[25px] max-[1250px]:gap-[15px] max-[760px]:grid-cols-1 max-[760px]:gap-[18px]">
        {list.map((s) => (
          <div
            className="block border-l border-[#e9edf2] pl-[22px] max-[1250px]:pl-[15px]"
            key={s.code}
          >
            <small className="block text-[8px] tracking-[0.5px] text-[#8c98a6]">
              {s.name}
            </small>
            {editable && onSaveQuote ? (
              <div className="mt-[7px] flex flex-col gap-1.5">
                <EditablePrice
                  value={s.price}
                  suffix="points"
                  onSave={(n) =>
                    onSaveQuote({ kind: "index", code: s.code, price: n })
                  }
                />
                <small className="text-[8px] text-[#8c98a6]">
                  Variation recalculée automatiquement d'après le cours
                  précédent :{" "}
                  <span
                    className={
                      s.change < 0 ? "text-[#dc2626]" : "text-[#16a34a]"
                    }
                  >
                    {variation(s.change)}
                  </span>
                </small>
              </div>
            ) : (
              <b className="mt-[3px] flex items-center gap-2.5 whitespace-nowrap text-[15px] text-[#0a2f5c] max-[1250px]:gap-1.5 max-[1250px]:text-[13px]">
                <CountNumber text={fmt(s.price) + " points"} />
                <span
                  className={`text-[8px] ${s.change < 0 ? "text-[#dc2626]" : "text-[#16a34a]"}`}
                >
                  {variation(s.change)}
                </span>
              </b>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function MarketCard({
  tab,
  onTab,
  onTrade,
  onSelectStock,
  expandable = false,
  className = cardClass,
  dataReveal = false,
  showIndices = false,
  editable = false,
  showTrade = true,
  data,
  onSaveQuote,
}: {
  tab: MarketTab;
  onTab: (t: MarketTab) => void;
  onTrade?: (t: TradeTarget) => void;
  onSelectStock?: (s: Stock) => void;
  expandable?: boolean;
  className?: string;
  dataReveal?: boolean;
  showIndices?: boolean;
  editable?: boolean;
  showTrade?: boolean;
  data?: MarketSnapshot;
  onSaveQuote?: (input: QuoteInput) => Promise<void>;
}) {
  return (
    <div data-reveal={dataReveal || undefined} className={className}>
      <MarketTabs active={tab} onTab={onTab} showIndices={showIndices} />
      {tab === "Actions" ? (
        <StocksPanel
          onTrade={onTrade}
          onSelectStock={onSelectStock}
          expandable={expandable}
          stockList={data?.stocks}
          editable={editable}
          onSaveQuote={onSaveQuote}
          showTrade={showTrade}
        />
      ) : tab === "Indices" ? (
        <IndicesPanel
          indexList={data?.indices}
          headerDate={data?.sessionDate}
          editable={editable}
          onSaveQuote={onSaveQuote}
        />
      ) : (
        <BondsPanel
          onTrade={onTrade}
          bondList={data?.bonds}
          editable={editable}
          onSaveQuote={onSaveQuote}
          showTrade={showTrade}
        />
      )}
    </div>
  );
}

export function TradeDialog({
  open,
  instrument,
  onOpenChange,
  onSuccess,
}: {
  open: boolean;
  instrument: TradeTarget | null;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (message: string, target: TradeTarget) => void;
}) {
  const [action, setAction] = useState("Acheter");
  const [qty, setQty] = useState(1);
  const [orderType, setOrderType] = useState("Au marché");
  const [limit, setLimit] = useState(0);
  const [orderBusy, setOrderBusy] = useState(false);
  const [error, setError] = useState("");
  const orderRequest = useRef<{ signature: string; id: string } | null>(null);
  const total =
    (orderType === "À cours limité" && limit
      ? limit
      : (instrument?.price ?? 0)) * qty;
  const fees = total * 0.013;
  useEffect(() => {
    if (!open) return;
    setAction("Acheter");
    setQty(1);
    setOrderType("Au marché");
    setLimit(0);
    setError("");
    orderRequest.current = null;
  }, [open, instrument?.code]);
  async function submitOrder() {
    if (!instrument || orderBusy) return;
    const order = {
      code: instrument.code,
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
        body: JSON.stringify({
          action: "order",
          ...order,
          requestId: orderRequest.current.id,
        }),
      });
      if (response.status === 401) {
        window.location.assign(
          "/espace?titre=" + encodeURIComponent(instrument.code),
        );
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Ordre indisponible.");
        return;
      }
      orderRequest.current = null;
      onOpenChange(false);
      onSuccess?.(
        "Ordre enregistré. Consultez 'Mon espace' → Ordres.",
        instrument,
      );
    } catch {
      setError(
        "Impossible de confirmer l’ordre. Réessayez sans modifier les paramètres.",
      );
    } finally {
      setOrderBusy(false);
    }
  }
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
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
            {instrument?.name}
          </Dialog.Title>
          <Dialog.Description className="text-[11px] text-[#77818f]">
            {instrument?.code} ·{" "}
            <CountNumber text={fmt(instrument?.price ?? 0)} /> FCFA par titre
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
          {error && <p className="text-[10px] text-[#b42323]">{error}</p>}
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
  );
}
