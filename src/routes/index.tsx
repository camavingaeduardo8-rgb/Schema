import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Search,
  X,
  UserPlus,
  RotateCcw,
  Star,
  ArrowLeft,
  Camera,
  ArrowRight,
  Share2,
  Save,
  Coins,
  LogOut,
  Repeat,
  Pencil,
  Check,
  ChevronDown,
  ArrowLeftRight,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Brand, LogoMark } from "@/components/Logo";
import { createPlan, getSessionUserId, toPlanPlayer } from "@/lib/plans";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Schema — Planifica tu plantilla y fichajes" },
      {
        name: "description",
        content:
          "Schema: planifica, organiza tu plantilla, bajas y fichajes con un diseño moderno y claro.",
      },
      { property: "og:title", content: "Schema" },
      { property: "og:description", content: "Planifica · Organiza · Tu plantilla." },
    ],
  }),
  component: Index,
});

type Club = {
  club_id: number;
  name: string;
  squad_size: number;
  stadium_name: string;
  league: string;
};
type Player = {
  player_id: number;
  name: string;
  club_id: number | null;
  club_name: string | null;
  position: string | null;
  sub_position: string | null;
  date_of_birth: string | null;
  country: string | null;
  image_url: string | null;
  value: number | null;
  peak_value: number | null;
  foot: string | null;
  height_in_cm: number | null;
  custom?: boolean;
};
type DepAction = "vendido" | "liberado" | "cedido";
type Departure = { player: Player; action: DepAction; amount: number };
type SignKind = "fichaje" | "libre" | "cesion" | "regreso";
type MarketItem = { p: Player; nl: string; age: number | null };
type Step = "club" | "squad" | "market" | "balance" | "final";
type FormationKey = "4-3-3" | "4-4-2" | "4-2-3-1" | "3-5-2" | "3-4-3" | "5-3-2";

const fmt = (n: number) =>
  new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n || 0);

const fmtM = (n: number) => `${n >= 0 ? "" : "-"}${(Math.abs(n) / 1_000_000).toFixed(0)}M€`;

const ageOf = (dob: string | null) => {
  if (!dob) return null;
  const d = new Date(dob);
  if (isNaN(d.getTime())) return null;
  return Math.floor((Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000));
};

const POS_ORDER: Record<string, number> = { Goalkeeper: 0, Defender: 1, Midfield: 2, Attack: 3 };
const SQUAD_LIMIT = 30;
const STARTERS = 11;
const BENCH = 7;
const crestUrl = (id: number) => `https://tmssl.akamaized.net/images/wappen/head/${id}.png`;

type Slot = "GK" | "DEF" | "MID" | "ATT";
const FORMATION_SLOTS: Record<FormationKey, Slot[]> = {
  "4-3-3": ["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "ATT", "ATT", "ATT"],
  "4-4-2": ["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "ATT", "ATT"],
  "4-2-3-1": ["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "MID", "ATT"],
  "3-5-2": ["GK", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "MID", "ATT", "ATT"],
  "3-4-3": ["GK", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "ATT", "ATT", "ATT"],
  "5-3-2": ["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "ATT", "ATT"],
};
const bucketOf = (p: Player): Slot | "X" => {
  switch (p.position) {
    case "Goalkeeper":
      return "GK";
    case "Defender":
      return "DEF";
    case "Midfield":
      return "MID";
    case "Attack":
      return "ATT";
    default:
      return "X";
  }
};
const arrangeByFormation = (players: Player[], f: FormationKey): Player[] => {
  const slots = FORMATION_SLOTS[f];
  const pool = [...players].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const used = new Set<number>();
  const starters: Player[] = [];
  for (const slot of slots) {
    let pick = pool.find((p) => !used.has(p.player_id) && bucketOf(p) === slot);
    if (!pick) pick = pool.find((p) => !used.has(p.player_id));
    if (pick) {
      starters.push(pick);
      used.add(pick.player_id);
    }
  }
  const rest = players
    .filter((p) => !used.has(p.player_id))
    .sort(
      (a, b) =>
        (POS_ORDER[a.position || ""] ?? 9) - (POS_ORDER[b.position || ""] ?? 9) ||
        (b.value ?? 0) - (a.value ?? 0),
    );
  return [...starters, ...rest];
};

// Nombres oficiales completos -> nombre corto habitual (la limpieza por regex no
// cubre los casos en los que el sufijo legal va al principio, p.ej. "Futbol Club Barcelona").
const CLUB_SHORT_NAMES: Record<string, string> = {
  "Olympique Lyonnais": "Lyon",
  "Arsenal Football Club": "Arsenal",
  "Club Atlético de Madrid S.A.D.": "Atlético de Madrid",
  "Futbol Club Barcelona": "Barcelona",
  "Tottenham Hotspur Football Club": "Tottenham Hotspur",
  "Bayer 04 Leverkusen Fußball": "Bayer Leverkusen",
  "Borussia Dortmund": "Borussia Dortmund",
  "RasenBallsport Leipzig": "RB Leipzig",
  "Olympique de Marseille": "Marsella",
  "FC Bayern München": "Bayern Múnich",
  "Manchester City Football Club": "Manchester City",
  "Sport Lisboa e Benfica": "Benfica",
  "Liverpool Football Club": "Liverpool",
  "Aston Villa Football Club": "Aston Villa",
  "Real Madrid Club de Fútbol": "Real Madrid",
  "Football Club Internazionale Milano S.p.A.": "Inter de Milán",
  "Associazione Calcio Milan": "AC Milan",
  "Juventus Football Club": "Juventus",
  "Paris Saint-Germain Football Club": "Paris Saint-Germain",
  "AFC Ajax Amsterdam": "Ajax",
  "Società Sportiva Calcio Napoli": "Nápoles",
  "Chelsea Football Club": "Chelsea",
  "Futebol Clube do Porto": "Oporto",
  "Newcastle United Football Club": "Newcastle United",
  "Manchester United Football Club": "Manchester United",
};

const cleanClubName = (n: string) =>
  CLUB_SHORT_NAMES[n] ??
  (n
    .replace(
      /\s+(Football Club|Fußball|S\.?A\.?D\.?|S\.p\.A\.|Club de Fútbol|Club Atlético de|Futbol Club|Sport Lisboa e)\b.*$/i,
      "",
    )
    .replace(/\s+S\.?A\.?D\.?$/i, "")
    .trim() ||
    n);

const lastName = (name: string) => {
  const parts = name.split(" ");
  return parts[parts.length - 1];
};

function Index() {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [allPlayers, setAllPlayers] = useState<Player[]>([]);
  const [selectedClubId, setSelectedClubId] = useState<number | null>(null);
  const [step, setStep] = useState<Step>("club");
  const [squad, setSquad] = useState<Player[]>([]);
  const [departures, setDepartures] = useState<Departure[]>([]);
  const [signings, setSignings] = useState<Player[]>([]);
  const [signingKinds, setSigningKinds] = useState<Record<number, SignKind>>({});
  const [budget, setBudget] = useState<number>(0);
  const [editPrices, setEditPrices] = useState<Record<number, number>>({});
  const [starPlayerId, setStarPlayerId] = useState<number | null>(null);
  const [captainId, setCaptainId] = useState<number | null>(null);
  const [formation, setFormation] = useState<FormationKey>("4-3-3");
  const [loading, setLoading] = useState(true);

  // Built once: a search index pre-sorted by value (desc) so the market filter is instant.
  const marketIndex = useMemo<MarketItem[]>(() => {
    const arr = allPlayers.map((p) => ({
      p,
      nl: p.name.toLowerCase(),
      age: ageOf(p.date_of_birth),
    }));
    arr.sort((a, b) => (b.p.value ?? 0) - (a.p.value ?? 0));
    return arr;
  }, [allPlayers]);
  const clubNames = useMemo(
    () =>
      Array.from(new Set(allPlayers.map((p) => p.club_name).filter(Boolean))).sort() as string[],
    [allPlayers],
  );
  const squadIds = useMemo(() => new Set(squad.map((s) => s.player_id)), [squad]);

  const changeFormation = (f: FormationKey) => {
    setFormation(f);
  };

  useEffect(() => {
    Promise.all([
      fetch("/data/clubs.json").then((r) => r.json()),
      fetch("/data/players.json").then((r) => r.json()),
      supabase
        .from("player_overrides")
        .select("*")
        .then(
          (r) => r,
          () => ({ data: null }),
        ),
      supabase
        .from("custom_players")
        .select("*")
        .then(
          (r) => r,
          () => ({ data: null }),
        ),
    ]).then(([c, p, ov, cp]) => {
      const clist = c as Club[];
      const plist = p as Player[];
      const overrides =
        (
          ov as {
            data: Array<{
              player_id: number;
              club_id: number | null;
              club_name: string | null;
              value: number | null;
            }> | null;
          }
        ).data ?? [];
      const omap = new Map(overrides.map((o) => [o.player_id, o] as const));
      const merged = plist.map((pl) => {
        const o = omap.get(pl.player_id);
        if (!o) return pl;
        return {
          ...pl,
          // Override wins, including null → "liberado" (sin club).
          club_id: o.club_id,
          club_name: o.club_name,
          value: o.value ?? pl.value,
        };
      });
      // Admin-added players (saved in Supabase) merged into the pool.
      const customs = ((cp as { data: Array<Partial<Player>> | null }).data ?? []).map(
        (c2) =>
          ({
            player_id: c2.player_id as number,
            name: c2.name as string,
            club_id: c2.club_id ?? null,
            club_name: c2.club_name ?? null,
            position: c2.position ?? null,
            sub_position: null,
            date_of_birth: null,
            country: null,
            image_url: c2.image_url ?? null,
            value: c2.value ?? null,
            peak_value: c2.value ?? null,
            foot: null,
            height_in_cm: null,
            custom: true,
          }) as Player,
      );
      setClubs(clist.sort((a, b) => a.name.localeCompare(b.name)));
      setAllPlayers([...merged, ...customs]);
      setLoading(false);
    });
  }, []);

  const selectClub = (id: number) => {
    const clubPlayers = allPlayers.filter((p) => p.club_id === id);
    const initial = arrangeByFormation(clubPlayers, "4-3-3");
    setSelectedClubId(id);
    setSquad(initial);
    setDepartures([]);
    setSignings([]);
    setEditPrices({});
    setStarPlayerId(null);
    setCaptainId(null);
    setFormation("4-3-3");
    setStep("squad");
  };

  const kindOf = (id: number): SignKind => signingKinds[id] ?? "fichaje";
  const priceOf = (p: Player) => {
    if (editPrices[p.player_id] != null) return editPrices[p.player_id];
    const k = signingKinds[p.player_id];
    if (k === "cesion" || k === "regreso" || k === "libre") return 0;
    return p.value ?? 0;
  };
  const setPriceOverride = (id: number, v: number) => setEditPrices((m) => ({ ...m, [id]: v }));
  const setDepartureAmount = (idx: number, v: number) =>
    setDepartures((d) => d.map((x, i) => (i === idx ? { ...x, amount: v } : x)));

  const ingresado = departures.reduce((s, d) => s + d.amount, 0);
  const gastado = signings.reduce((s, p) => s + priceOf(p), 0);
  const balance = ingresado - gastado;
  const restante = budget + balance;
  const huecos = Math.max(0, SQUAD_LIMIT - squad.length);
  const selectedClub = clubs.find((c) => c.club_id === selectedClubId) || null;

  const removePlayer = (p: Player, action: DepAction) => {
    const amount = action === "vendido" ? priceOf(p) : 0;
    setSquad((s) => s.filter((x) => x.player_id !== p.player_id));
    setDepartures((d) => [...d, { player: p, action, amount }]);
    if (starPlayerId === p.player_id) setStarPlayerId(null);
    if (captainId === p.player_id) setCaptainId(null);
  };
  const swapPlayers = (idA: number, idB: number) => {
    if (idA === idB) return;
    setSquad((s) => {
      const a = s.findIndex((p) => p.player_id === idA);
      const b = s.findIndex((p) => p.player_id === idB);
      if (a < 0 || b < 0) return s;
      const next = s.slice();
      [next[a], next[b]] = [next[b], next[a]];
      return next;
    });
  };

  const undoDeparture = (idx: number) => {
    const dep = departures[idx];
    setDepartures((d) => d.filter((_, i) => i !== idx));
    setSquad((s) => [...s, dep.player]);
  };

  const signPlayer = (p: Player, kind: SignKind = "fichaje") => {
    setSquad((s) => [...s, p]);
    setSignings((sg) => [...sg, p]);
    setSigningKinds((m) => ({ ...m, [p.player_id]: kind }));
  };

  const removeSigning = (p: Player) => {
    setSignings((sg) => sg.filter((x) => x.player_id !== p.player_id));
    setSquad((s) => s.filter((x) => x.player_id !== p.player_id));
    setSigningKinds((m) => {
      const n = { ...m };
      delete n[p.player_id];
      return n;
    });
  };

  const addCustomPlayer = (name: string, position: string, value: number) => {
    const p: Player = {
      player_id: -Date.now(),
      name: name || "Canterano",
      club_id: selectedClubId,
      club_name: clubs.find((c) => c.club_id === selectedClubId)?.name ?? null,
      position,
      sub_position: null,
      date_of_birth: null,
      country: null,
      image_url: null,
      value,
      peak_value: value,
      foot: null,
      height_in_cm: null,
      custom: true,
    };
    setSquad((s) => [...s, p]);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        Cargando…
      </div>
    );
  }

  if (step === "club") {
    return <ClubPicker clubs={clubs} onPick={selectClub} />;
  }

  const budgetPanel = (
    <BudgetPanel
      budget={budget}
      setBudget={setBudget}
      ingresado={ingresado}
      gastado={gastado}
      balance={balance}
      restante={restante}
      huecos={huecos}
    />
  );

  return (
    <div className="min-h-screen bg-background pb-16">
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 py-3 flex items-center gap-2 sm:gap-3">
          <button
            onClick={() => setStep("club")}
            title="Ir al inicio"
            className="hover:opacity-80 transition-opacity"
          >
            <Brand small />
          </button>
          <span className="hidden sm:inline text-muted-foreground">/</span>
          {selectedClub && (
            <button
              onClick={() => setStep("club")}
              className="flex min-w-0 items-center gap-2 text-sm hover:opacity-80"
            >
              <img
                src={crestUrl(selectedClub.club_id)}
                alt={selectedClub.name}
                className="size-6 object-contain shrink-0"
                onError={(e) => ((e.target as HTMLImageElement).style.visibility = "hidden")}
              />
              <span className="font-medium truncate">{cleanClubName(selectedClub.name)}</span>
            </button>
          )}
          <div className="ml-auto shrink-0">
            <StepNav step={step} setStep={setStep} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 mt-8 space-y-8">
        {step === "squad" && (
          <>
            <SquadView
              squad={squad}
              priceOf={priceOf}
              starPlayerId={starPlayerId}
              setStar={setStarPlayerId}
              captainId={captainId}
              setCaptain={setCaptainId}
              formation={formation}
              setFormation={changeFormation}
              onSwap={swapPlayers}
              signings={signings}
              departures={departures}
              onSell={(p) => removePlayer(p, "vendido")}
              onRelease={(p) => removePlayer(p, "liberado")}
              onLoan={(p) => removePlayer(p, "cedido")}
              onUndoDeparture={undoDeparture}
              onAddCustom={addCustomPlayer}
              onNext={() => setStep("market")}
              club={selectedClub}
              mode="initial"
            />
            {budgetPanel}
          </>
        )}
        {step === "market" && (
          <>
            <SearchPanel
              marketIndex={marketIndex}
              clubNames={clubNames}
              onSign={signPlayer}
              squadIds={squadIds}
              onBack={() => setStep("squad")}
              onNext={() => setStep("balance")}
              departures={departures}
              signings={signings}
              kindOf={kindOf}
              priceOf={priceOf}
              onRemoveSigning={removeSigning}
              huecos={huecos}
            />
            {budgetPanel}
          </>
        )}
        {step === "balance" && (
          <>
            <BalanceCard
              club={selectedClub}
              departures={departures}
              signings={signings}
              kindOf={kindOf}
              balance={balance}
              priceOf={priceOf}
              onEditSigning={setPriceOverride}
              onEditDeparture={setDepartureAmount}
              onBack={() => setStep("market")}
              onNext={() => setStep("final")}
            />
            {budgetPanel}
          </>
        )}
        {step === "final" && (
          <>
            <SquadView
              squad={squad}
              priceOf={priceOf}
              starPlayerId={starPlayerId}
              setStar={setStarPlayerId}
              captainId={captainId}
              setCaptain={setCaptainId}
              formation={formation}
              setFormation={changeFormation}
              onSwap={swapPlayers}
              signings={signings}
              departures={departures}
              onSell={() => {}}
              onRelease={() => {}}
              onLoan={() => {}}
              onUndoDeparture={() => {}}
              onAddCustom={() => {}}
              onNext={() => setStep("balance")}
              club={selectedClub}
              mode="final"
            />
            {budgetPanel}
          </>
        )}
      </main>
    </div>
  );
}

function StepNav({ step, setStep }: { step: Step; setStep: (s: Step) => void }) {
  const steps: { id: Step; label: string }[] = [
    { id: "squad", label: "Plantilla" },
    { id: "market", label: "Fichajes" },
    { id: "balance", label: "Balance" },
    { id: "final", label: "Final" },
  ];
  return (
    <div className="flex items-center gap-0.5 sm:gap-1 rounded-full border bg-card p-1">
      {steps.map((s, i) => (
        <button
          key={s.id}
          onClick={() => setStep(s.id)}
          className={`px-2 sm:px-3 py-1 text-xs rounded-full transition-colors ${
            step === s.id
              ? "bg-foreground text-background"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span className="hidden sm:inline">{i + 1}. </span>
          {s.label}
        </button>
      ))}
    </div>
  );
}

function BudgetPanel({
  budget,
  setBudget,
  ingresado,
  gastado,
  balance,
  restante,
  huecos,
}: {
  budget: number;
  setBudget: (n: number) => void;
  ingresado: number;
  gastado: number;
  balance: number;
  restante: number;
  huecos: number;
}) {
  return (
    <section className="rounded-2xl border bg-card p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
          Presupuesto
        </h3>
        <div className="flex items-center gap-2">
          <Label htmlFor="budget" className="text-xs text-muted-foreground">
            Disponible
          </Label>
          <Input
            id="budget"
            type="number"
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value) || 0)}
            className="h-8 w-36 text-sm"
            placeholder="0"
          />
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Stat label="Presupuesto" value={fmt(budget)} />
        <Stat label="Ingresado" value={fmt(ingresado)} tone="up" />
        <Stat label="Gastado" value={fmt(gastado)} tone="down" />
        <Stat label="Balance" value={fmt(balance)} tone={balance >= 0 ? "up" : "down"} />
        <Stat
          label={`Restante · ${huecos} huecos`}
          value={fmt(restante)}
          tone={restante < 0 ? "down" : "neutral"}
        />
      </div>
    </section>
  );
}

function Stat({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "up" | "down" | "neutral";
}) {
  const color =
    tone === "up" ? "text-emerald-600" : tone === "down" ? "text-destructive" : "text-foreground";
  return (
    <div className="rounded-xl border bg-background px-3 py-2.5">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`text-base font-bold mt-0.5 ${color}`}>{value}</div>
    </div>
  );
}

function ClubPicker({ clubs, onPick }: { clubs: Club[]; onPick: (id: number) => void }) {
  const [q, setQ] = useState("");
  const filtered = clubs.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="flex justify-center mb-6">
          <Brand tagline />
        </div>
        <div className="flex flex-wrap justify-center gap-2 mb-10">
          <Link to="/build" search={{ planId: undefined }}>
            <Button variant="outline" size="sm">
              <UserPlus className="size-4 mr-1" /> Constructor de Once
            </Button>
          </Link>
          <Link to="/versus" search={{ a: undefined, b: undefined }}>
            <Button variant="outline" size="sm">
              <Repeat className="size-4 mr-1" /> 1v1
            </Button>
          </Link>
          <Link to="/library">
            <Button variant="outline" size="sm">
              <Save className="size-4 mr-1" /> Biblioteca
            </Button>
          </Link>
        </div>
        <div className="text-center mb-10">
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight">Elige tu equipo</h1>
          <p className="text-muted-foreground mt-3">
            Selecciona un club para empezar a planificar plantilla y fichajes, o crea un once libre
          </p>
          <div className="max-w-md mx-auto mt-6 relative">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar club…"
              className="pl-9 h-11 rounded-full"
            />
          </div>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4">
          {filtered.map((c) => (
            <button
              key={c.club_id}
              onClick={() => onPick(c.club_id)}
              className="group rounded-2xl border bg-card p-4 flex flex-col items-center gap-3 hover:border-foreground hover:shadow-md transition-all"
            >
              <img
                src={crestUrl(c.club_id)}
                alt={c.name}
                className="size-20 object-contain group-hover:scale-110 transition-transform"
                onError={(e) => {
                  const t = e.target as HTMLImageElement;
                  t.src = `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'><rect width='80' height='80' rx='12' fill='%23e5e7eb'/><text x='40' y='50' font-size='28' text-anchor='middle' fill='%23475569' font-family='sans-serif' font-weight='700'>${cleanClubName(c.name).slice(0, 2).toUpperCase()}</text></svg>`;
                }}
              />
              <div className="text-center">
                <div className="font-semibold text-sm leading-tight">{cleanClubName(c.name)}</div>
                <div className="text-[10px] text-muted-foreground mt-1">{c.league}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// Full-screen "capture frame": shows the content large with Schema branding so the
// user can take a screenshot themselves (no image is generated automatically).
function PosterOverlay({
  subtitle,
  onClose,
  children,
}: {
  subtitle: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 overflow-auto p-3 md:p-6" onClick={onClose}>
      <div
        className="mx-auto my-auto w-full max-w-3xl rounded-3xl bg-white shadow-2xl ring-1 ring-black/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pt-4">
          <Brand small />
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-muted-foreground hover:bg-muted"
            aria-label="Cerrar"
          >
            <X className="size-5" />
          </button>
        </div>
        <p className="px-5 text-[11px] uppercase tracking-[0.2em] text-brand-green font-semibold">
          {subtitle}
        </p>
        <div className="p-5 pt-3">{children}</div>
        <p className="pb-4 text-center text-xs text-muted-foreground">
          📸 Haz una captura de pantalla para guardarla o compartirla · schema
        </p>
      </div>
    </div>
  );
}

// Share to WhatsApp / X (Twitter). Opens the native compose window — nothing is posted
// automatically; the user confirms in the target app.
function ShareMenu({ text }: { text: string }) {
  const url = typeof window !== "undefined" ? window.location.origin : "https://schema.app";
  const full = `${text} ${url}`;
  const open = (href: string) => window.open(href, "_blank", "noopener,noreferrer");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm">
          <Share2 className="size-4 mr-1" /> RRSS <ChevronDown className="size-3 ml-0.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuItem
          onClick={() => open(`https://wa.me/?text=${encodeURIComponent(full)}`)}
          className="font-medium"
        >
          <span className="mr-2 text-green-600 font-bold">WA</span> WhatsApp
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() =>
            open(
              `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
            )
          }
          className="font-medium"
        >
          <span className="mr-2 font-bold">X</span> Twitter / X
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Formations: 11 positions (% x/y). y=92 → GK abajo, y=20 → atacantes arriba.
const FORMATIONS: Record<FormationKey, { x: number; y: number }[]> = {
  "4-3-3": [
    { x: 50, y: 96 },
    { x: 15, y: 73 },
    { x: 37, y: 77 },
    { x: 63, y: 77 },
    { x: 85, y: 73 },
    { x: 28, y: 54 },
    { x: 50, y: 58 },
    { x: 72, y: 54 },
    { x: 18, y: 28 },
    { x: 50, y: 20 },
    { x: 82, y: 28 },
  ],
  "4-4-2": [
    { x: 50, y: 96 },
    { x: 15, y: 73 },
    { x: 37, y: 77 },
    { x: 63, y: 77 },
    { x: 85, y: 73 },
    { x: 15, y: 50 },
    { x: 38, y: 54 },
    { x: 62, y: 54 },
    { x: 85, y: 50 },
    { x: 35, y: 22 },
    { x: 65, y: 22 },
  ],
  "4-2-3-1": [
    { x: 50, y: 96 },
    { x: 15, y: 73 },
    { x: 37, y: 77 },
    { x: 63, y: 77 },
    { x: 85, y: 73 },
    { x: 35, y: 58 },
    { x: 65, y: 58 },
    { x: 18, y: 38 },
    { x: 50, y: 42 },
    { x: 82, y: 38 },
    { x: 50, y: 20 },
  ],
  "3-5-2": [
    { x: 50, y: 96 },
    { x: 28, y: 75 },
    { x: 50, y: 77 },
    { x: 72, y: 75 },
    { x: 12, y: 54 },
    { x: 35, y: 57 },
    { x: 50, y: 60 },
    { x: 65, y: 57 },
    { x: 88, y: 54 },
    { x: 38, y: 22 },
    { x: 62, y: 22 },
  ],
  "3-4-3": [
    { x: 50, y: 96 },
    { x: 28, y: 75 },
    { x: 50, y: 77 },
    { x: 72, y: 75 },
    { x: 15, y: 55 },
    { x: 38, y: 58 },
    { x: 62, y: 58 },
    { x: 85, y: 55 },
    { x: 22, y: 28 },
    { x: 50, y: 22 },
    { x: 78, y: 28 },
  ],
  "5-3-2": [
    { x: 50, y: 96 },
    { x: 12, y: 71 },
    { x: 32, y: 75 },
    { x: 50, y: 77 },
    { x: 68, y: 75 },
    { x: 88, y: 71 },
    { x: 30, y: 55 },
    { x: 50, y: 58 },
    { x: 70, y: 55 },
    { x: 38, y: 24 },
    { x: 62, y: 24 },
  ],
};
const FORMATION_LIST: FormationKey[] = ["4-3-3", "4-4-2", "4-2-3-1", "3-5-2", "3-4-3", "5-3-2"];

// Three clear action buttons shown under each player in the initial squad.
function ActionButtons({
  onSell,
  onLoan,
  onRelease,
  dark,
}: {
  onSell?: () => void;
  onLoan?: () => void;
  onRelease?: () => void;
  dark?: boolean;
}) {
  const base =
    "size-[22px] grid place-items-center rounded-md shadow-sm transition-colors text-white";
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <div className="mt-1 flex gap-1">
      <button
        onClick={(e) => {
          stop(e);
          onSell?.();
        }}
        onPointerDown={stop}
        title="Vender"
        className={`${base} bg-rose-600 hover:bg-rose-700`}
      >
        <Coins className="size-3.5" />
      </button>
      <button
        onClick={(e) => {
          stop(e);
          onLoan?.();
        }}
        onPointerDown={stop}
        title="Ceder"
        className={`${base} bg-amber-500 hover:bg-amber-600`}
      >
        <Repeat className="size-3.5" />
      </button>
      <button
        onClick={(e) => {
          stop(e);
          onRelease?.();
        }}
        onPointerDown={stop}
        title="Liberar"
        className={`${base} bg-black hover:bg-neutral-800`}
      >
        <LogOut className="size-3.5" />
      </button>
    </div>
  );
}

// Shared player chip used on the pitch and bench.
// - initial: tap to swap (or drag), plus Vender/Ceder/Liberar buttons.
// - final: tap to swap, plus a substitute selector under the name.
// - poster: static, shows the chosen substitute name (for screenshots).
function PlayerChip({
  player,
  isStar,
  isCaptain,
  isSigning,
  selected,
  dark,
  mode = "initial",
  onToggleStar,
  onToggleCaptain,
  onSell,
  onRelease,
  onLoan,
  onPick,
  onDragStart,
  onDrop,
  dragging,
  belowName,
}: {
  player: Player;
  isStar: boolean;
  isCaptain: boolean;
  isSigning: boolean;
  selected?: boolean;
  dark?: boolean;
  mode?: "initial" | "final" | "poster";
  onToggleStar?: () => void;
  onToggleCaptain?: () => void;
  onSell?: () => void;
  onRelease?: () => void;
  onLoan?: () => void;
  onPick?: (id: number) => void;
  onDragStart?: (id: number) => void;
  onDrop?: (id: number) => void;
  dragging?: boolean;
  belowName?: ReactNode;
}) {
  const interactive = mode !== "poster";
  const showActions = mode === "initial";
  const initials = player.name
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("");
  const ringBase = dark ? "ring-white" : "ring-foreground/15";
  const ring = selected ? "ring-brand-green ring-4" : `ring-2 ${ringBase}`;
  return (
    <div
      className={`flex flex-col items-center w-[78px] transition-transform ${dragging ? "opacity-50" : ""} ${selected ? "scale-105" : ""}`}
      draggable={interactive}
      onDragStart={(e) => {
        if (!interactive) return;
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(player.player_id));
        onDragStart?.(player.player_id);
      }}
      onDragOver={(e) => {
        if (!interactive) return;
        e.preventDefault();
      }}
      onDrop={(e) => {
        if (!interactive) return;
        e.preventDefault();
        const id = Number(e.dataTransfer.getData("text/plain"));
        if (id) onDrop?.(id);
      }}
    >
      <div className="relative">
        <button
          type="button"
          disabled={!interactive}
          onClick={() => onPick?.(player.player_id)}
          title={interactive ? "Tocar para intercambiar" : player.name}
          className={`block rounded-full ${interactive ? "cursor-pointer active:scale-95" : "cursor-default"} transition-transform`}
        >
          {player.image_url ? (
            <img
              src={player.image_url}
              alt={player.name}
              referrerPolicy="no-referrer"
              draggable={false}
              className={`size-14 rounded-full object-cover ${dark ? "bg-white" : "bg-muted"} ${ring} ${dark ? "shadow-md" : ""}`}
              loading="lazy"
            />
          ) : (
            <div
              className={`size-14 rounded-full ${dark ? "bg-white" : "bg-muted"} text-foreground grid place-items-center font-bold ${ring} ${dark ? "shadow-md" : ""}`}
            >
              {initials}
            </div>
          )}
        </button>
        {selected && (
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 z-10 rounded-full bg-brand-green text-white p-1 shadow ring-2 ring-white">
            <ArrowLeftRight className="size-3" />
          </span>
        )}
        {interactive && onToggleStar ? (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleStar();
            }}
            title="Jugador franquicia"
            className={`absolute -top-1 -left-1 size-5 rounded-full grid place-items-center shadow z-10 ${
              isStar
                ? "bg-yellow-400"
                : dark
                  ? "bg-white/90 hover:bg-white"
                  : "bg-background border"
            }`}
          >
            <Star
              className={`size-3 ${isStar ? "text-black fill-black" : "text-muted-foreground"}`}
            />
          </button>
        ) : (
          isStar && (
            <div className="absolute -top-1 -left-1 size-5 rounded-full grid place-items-center shadow bg-yellow-400 z-10">
              <Star className="size-3 text-black fill-black" />
            </div>
          )
        )}
        {interactive && onToggleCaptain ? (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleCaptain();
            }}
            title="Capitán"
            className={`absolute -top-1 -right-1 size-5 rounded-full grid place-items-center shadow text-[10px] font-extrabold z-10 ${
              isCaptain
                ? "bg-brand text-white"
                : dark
                  ? "bg-white/90 hover:bg-white text-muted-foreground"
                  : "bg-background border text-muted-foreground"
            }`}
          >
            C
          </button>
        ) : (
          isCaptain && (
            <div className="absolute -top-1 -right-1 size-5 rounded-full grid place-items-center shadow bg-brand text-white text-[10px] font-extrabold z-10">
              C
            </div>
          )
        )}
        {isSigning && (
          <span className="absolute -top-1 left-1/2 -translate-x-1/2 -mt-2.5 text-[8px] px-1.5 py-0.5 rounded-full bg-brand-green text-white font-bold z-10">
            NEW
          </span>
        )}
      </div>
      <div
        className={`mt-1 text-[10px] font-semibold text-center leading-tight truncate w-full ${dark ? "text-white drop-shadow" : ""}`}
      >
        {lastName(player.name)}
      </div>
      {showActions && (
        <ActionButtons onSell={onSell} onLoan={onLoan} onRelease={onRelease} dark={dark} />
      )}
      {belowName}
    </div>
  );
}

function Pitch({
  starters,
  starPlayerId,
  captainId,
  signingIds,
  selectedId,
  onPick,
  onToggleStar,
  onToggleCaptain,
  onSell,
  onRelease,
  onLoan,
  mode = "initial",
  formation,
  onSwap,
  renderBelow,
}: {
  starters: Player[];
  starPlayerId: number | null;
  captainId: number | null;
  signingIds: Set<number>;
  selectedId: number | null;
  onPick: (id: number) => void;
  onToggleStar: (id: number) => void;
  onToggleCaptain: (id: number) => void;
  onSell: (p: Player) => void;
  onRelease: (p: Player) => void;
  onLoan: (p: Player) => void;
  mode?: "initial" | "final" | "poster";
  formation: FormationKey;
  onSwap: (a: number, b: number) => void;
  renderBelow?: (p: Player) => ReactNode;
}) {
  const [dragId, setDragId] = useState<number | null>(null);
  const coords = FORMATIONS[formation];
  return (
    <div
      className="relative w-full aspect-[3/4] md:aspect-[16/10] rounded-2xl overflow-hidden ring-2 ring-black/80 shadow-[0_10px_40px_-12px_rgba(20,60,40,0.5)]"
      style={{
        background:
          "repeating-linear-gradient(0deg, #1d8a3a 0 8%, #1a7d34 8% 16%), linear-gradient(180deg, #1d8a3a, #135927)",
        backgroundBlendMode: "overlay",
      }}
    >
      {/* pitch lines */}
      <div className="absolute inset-3 border-2 border-white rounded-md pointer-events-none" />
      {mode === "poster" && (
        <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 shadow">
          <LogoMark className="size-4" />
          <span
            className="text-[11px] font-black tracking-[0.15em] text-brand"
            style={{ fontVariant: "small-caps" }}
          >
            schema
          </span>
        </div>
      )}
      <div
        className="absolute left-1/2 top-3 bottom-3 w-px bg-white/80 pointer-events-none"
        style={{ transform: "translateX(-0.5px)" }}
      />
      <div className="absolute left-1/2 top-1/2 size-20 md:size-28 border-2 border-white rounded-full -translate-x-1/2 -translate-y-1/2 pointer-events-none" />
      <div className="absolute left-1/2 top-3 -translate-x-1/2 w-2/5 h-[18%] border-2 border-t-0 border-white/80 pointer-events-none" />
      <div className="absolute left-1/2 bottom-3 -translate-x-1/2 w-2/5 h-[18%] border-2 border-b-0 border-white/80 pointer-events-none" />

      {starters.map((p, i) => {
        const pos = coords[i] || { x: 50, y: 50 };
        return (
          <div
            key={p.player_id}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
          >
            <PlayerChip
              dark
              player={p}
              isStar={starPlayerId === p.player_id}
              isCaptain={captainId === p.player_id}
              isSigning={signingIds.has(p.player_id)}
              selected={selectedId === p.player_id}
              onPick={onPick}
              onToggleStar={() => onToggleStar(p.player_id)}
              onToggleCaptain={() => onToggleCaptain(p.player_id)}
              onSell={() => onSell(p)}
              onRelease={() => onRelease(p)}
              onLoan={() => onLoan(p)}
              mode={mode}
              dragging={dragId === p.player_id}
              onDragStart={(id) => setDragId(id)}
              onDrop={(id) => {
                onSwap(id, p.player_id);
                setDragId(null);
              }}
              belowName={renderBelow?.(p)}
            />
          </div>
        );
      })}
    </div>
  );
}

function BenchRow({
  players,
  label,
  starPlayerId,
  captainId,
  signingIds,
  selectedId,
  onPick,
  onToggleStar,
  onToggleCaptain,
  onSell,
  onRelease,
  onLoan,
  mode = "initial",
  onSwap,
}: {
  players: Player[];
  label: string;
  starPlayerId: number | null;
  captainId: number | null;
  signingIds: Set<number>;
  selectedId: number | null;
  onPick: (id: number) => void;
  onToggleStar: (id: number) => void;
  onToggleCaptain: (id: number) => void;
  onSell: (p: Player) => void;
  onRelease: (p: Player) => void;
  onLoan: (p: Player) => void;
  mode?: "initial" | "final" | "poster";
  onSwap: (a: number, b: number) => void;
}) {
  const [dragId, setDragId] = useState<number | null>(null);
  if (players.length === 0) return null;
  return (
    <div className="rounded-2xl border-2 border-foreground/10 bg-card p-4">
      <div className="text-[11px] uppercase tracking-widest text-muted-foreground mb-3">
        {label}
      </div>
      <div className="flex flex-wrap gap-3">
        {players.map((p) => (
          <PlayerChip
            key={p.player_id}
            player={p}
            isStar={starPlayerId === p.player_id}
            isCaptain={captainId === p.player_id}
            isSigning={signingIds.has(p.player_id)}
            selected={selectedId === p.player_id}
            onPick={onPick}
            onToggleStar={() => onToggleStar(p.player_id)}
            onToggleCaptain={() => onToggleCaptain(p.player_id)}
            onSell={() => onSell(p)}
            onRelease={() => onRelease(p)}
            onLoan={() => onLoan(p)}
            mode={mode}
            dragging={dragId === p.player_id}
            onDragStart={(id) => setDragId(id)}
            onDrop={(id) => {
              onSwap(id, p.player_id);
              setDragId(null);
            }}
          />
        ))}
      </div>
    </div>
  );
}

function SquadView({
  squad,
  priceOf,
  starPlayerId,
  setStar,
  captainId,
  setCaptain,
  formation,
  setFormation,
  onSwap,
  signings,
  departures,
  onSell,
  onRelease,
  onLoan,
  onUndoDeparture,
  onAddCustom,
  onNext,
  club,
  mode,
}: {
  squad: Player[];
  priceOf: (p: Player) => number;
  starPlayerId: number | null;
  setStar: (id: number | null) => void;
  captainId: number | null;
  setCaptain: (id: number | null) => void;
  formation: FormationKey;
  setFormation: (f: FormationKey) => void;
  onSwap: (a: number, b: number) => void;
  signings: Player[];
  departures: Departure[];
  onSell: (p: Player) => void;
  onRelease: (p: Player) => void;
  onLoan: (p: Player) => void;
  onUndoDeparture: (i: number) => void;
  onAddCustom: (name: string, position: string, value: number) => void;
  onNext: () => void;
  club: Club | null;
  mode: "initial" | "final";
}) {
  const starters = squad.slice(0, STARTERS);
  const bench = squad.slice(STARTERS, STARTERS + BENCH);
  const reserves = squad.slice(STARTERS + BENCH);
  const nonStarters = squad.slice(STARTERS);
  const signingIds = new Set(signings.map((s) => s.player_id));
  const isFinal = mode === "final";
  const title = isFinal ? "Plantilla final" : "Mi plantilla";
  const clubLabel = club ? cleanClubName(club.name) : "Equipo";

  const toggleStar = (id: number) => setStar(starPlayerId === id ? null : id);
  const toggleCaptain = (id: number) => setCaptain(captainId === id ? null : id);

  // Tap-to-swap: tap a player, then tap another to swap them (works on touch + mouse).
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const handlePick = (id: number) => {
    if (selectedId === null) {
      setSelectedId(id);
      return;
    }
    if (selectedId === id) {
      setSelectedId(null);
      return;
    }
    onSwap(selectedId, id);
    setSelectedId(null);
  };
  const selectedPlayer = squad.find((p) => p.player_id === selectedId) || null;

  // Save the current club squad as a plan in the library.
  const navigate = useNavigate();
  const [savePlanOpen, setSavePlanOpen] = useState(false);
  const [planName, setPlanName] = useState("");
  const [savingPlan, setSavingPlan] = useState(false);
  const onSavePlanClick = async () => {
    const uid = await getSessionUserId();
    if (!uid) {
      navigate({ to: "/auth", search: { redirect: "/library" } });
      return;
    }
    setPlanName(club ? `${clubLabel} 26/27` : "Mi plan");
    setSavePlanOpen(true);
  };
  const doSavePlan = async () => {
    if (!planName.trim()) {
      alert("Ponle un nombre al plan.");
      return;
    }
    setSavingPlan(true);
    try {
      await createPlan({
        name: planName.trim(),
        kind: "club_plan",
        club_id: club?.club_id ?? null,
        club_name: club?.name ?? null,
        formation,
        data: {
          formation,
          starters: starters.map((p) => toPlanPlayer(p)),
          bench: bench.concat(reserves).map((p) => toPlanPlayer(p)),
          starId: starPlayerId,
          captainId,
        },
      });
      setSavePlanOpen(false);
      navigate({ to: "/library" });
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setSavingPlan(false);
    }
  };

  // Final: each starter can have a chosen substitute (shown in the capture).
  const [subFor, setSubFor] = useState<Record<number, number | null>>({});
  const [posterOpen, setPosterOpen] = useState(false);
  // Any non-starter can be a substitute (e.g. a forward covering a midfielder);
  // same-position players are listed first for convenience.
  const subOptionsFor = (starter: Player) => {
    const b = bucketOf(starter);
    const same = nonStarters.filter((p) => bucketOf(p) === b);
    const others = nonStarters.filter((p) => bucketOf(p) !== b);
    return [...same, ...others];
  };
  const subNameOf = (starterId: number) => {
    const sid = subFor[starterId];
    const p = nonStarters.find((x) => x.player_id === sid);
    return p ? lastName(p.name) : null;
  };

  const renderSubSelector = (p: Player) => (
    <div className="mt-1 w-[78px]">
      <select
        value={subFor[p.player_id] ?? ""}
        onChange={(e) =>
          setSubFor((m) => ({
            ...m,
            [p.player_id]: e.target.value ? Number(e.target.value) : null,
          }))
        }
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="w-full text-[9px] rounded bg-white/90 text-brand px-1 py-0.5 border border-white/60"
      >
        <option value="">+ suplente</option>
        {subOptionsFor(p).map((s) => {
          const b = bucketOf(s);
          return (
            <option key={s.player_id} value={s.player_id}>
              {b !== "X" ? `[${b}] ` : ""}
              {lastName(s.name)}
            </option>
          );
        })}
      </select>
      {subNameOf(p.player_id) && (
        <div className="mt-0.5 text-[10px] font-bold text-center text-yellow-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
          {subNameOf(p.player_id)}
        </div>
      )}
    </div>
  );

  const renderSubStatic = (p: Player) =>
    subNameOf(p.player_id) ? (
      <div className="mt-1 text-[10px] font-bold text-center text-yellow-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] w-[78px]">
        {subNameOf(p.player_id)}
      </div>
    ) : null;

  const pitchProps = {
    starters,
    starPlayerId,
    captainId,
    signingIds,
    selectedId,
    onPick: handlePick,
    onToggleStar: toggleStar,
    onToggleCaptain: toggleCaptain,
    onSell,
    onRelease,
    onLoan,
    formation,
    onSwap,
  };

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <div className="text-xs uppercase tracking-widest text-brand-green font-semibold">
            {clubLabel}
          </div>
          <h2 className="text-2xl md:text-3xl font-black tracking-tight">{title}</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Toca un jugador y luego otro para intercambiarlos (o arrástralos).
            {isFinal
              ? " Elige el suplente de cada titular abajo."
              : " ★ = franquicia · C = capitán."}
          </p>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          <div className="flex items-center gap-1 rounded-full border-2 border-foreground/10 bg-card p-1">
            {FORMATION_LIST.map((f) => (
              <button
                key={f}
                onClick={() => setFormation(f)}
                className={`px-2.5 py-1 text-[11px] rounded-full font-semibold transition-colors ${
                  formation === f
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          {!isFinal && <AddCustomDialog onAdd={onAddCustom} />}
          {isFinal && (
            <>
              <Button variant="outline" size="sm" onClick={() => setPosterOpen(true)}>
                <Camera className="size-4 mr-1" /> Capturar
              </Button>
              <ShareMenu text={`Mi ${clubLabel} 26/27 — hecho con Schema`} />
            </>
          )}
          <Button variant="outline" size="sm" onClick={onSavePlanClick}>
            <Save className="size-4 mr-1" /> Guardar plan
          </Button>
          {!isFinal ? (
            <Button
              size="sm"
              className="bg-foreground text-background shadow hover:bg-foreground/90"
              onClick={onNext}
            >
              Fichajes <ArrowRight className="size-4 ml-1" />
            </Button>
          ) : (
            <Button size="sm" variant="outline" onClick={onNext}>
              <ArrowLeft className="size-4 mr-1" /> Balance
            </Button>
          )}
        </div>
      </div>

      {selectedPlayer && (
        <div className="flex items-center gap-3 rounded-xl border-2 border-brand-green/40 bg-accent px-4 py-2.5 text-sm">
          <ArrowLeftRight className="size-4 text-brand-green shrink-0" />
          <span className="flex-1">
            <b>{selectedPlayer.name}</b> seleccionado · toca otro jugador para intercambiarlos.
          </span>
          <button
            onClick={() => setSelectedId(null)}
            className="text-xs font-semibold text-brand-green hover:underline"
          >
            Cancelar
          </button>
        </div>
      )}

      <div className="space-y-4">
        <Pitch
          {...pitchProps}
          mode={isFinal ? "final" : "initial"}
          renderBelow={isFinal ? renderSubSelector : undefined}
        />
        <BenchRow
          players={bench}
          label="Suplentes"
          starPlayerId={starPlayerId}
          captainId={captainId}
          signingIds={signingIds}
          selectedId={selectedId}
          onPick={handlePick}
          onToggleStar={toggleStar}
          onToggleCaptain={toggleCaptain}
          onSell={onSell}
          onRelease={onRelease}
          onLoan={onLoan}
          mode={isFinal ? "final" : "initial"}
          onSwap={onSwap}
        />
        <BenchRow
          players={reserves}
          label="Reservas"
          starPlayerId={starPlayerId}
          captainId={captainId}
          signingIds={signingIds}
          selectedId={selectedId}
          onPick={handlePick}
          onToggleStar={toggleStar}
          onToggleCaptain={toggleCaptain}
          onSell={onSell}
          onRelease={onRelease}
          onLoan={onLoan}
          mode={isFinal ? "final" : "initial"}
          onSwap={onSwap}
        />
      </div>

      {posterOpen && (
        <PosterOverlay subtitle={`${clubLabel} · 26/27`} onClose={() => setPosterOpen(false)}>
          <Pitch {...pitchProps} mode="poster" renderBelow={renderSubStatic} />
        </PosterOverlay>
      )}

      {savePlanOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 grid place-items-center p-4"
          onClick={() => setSavePlanOpen(false)}
        >
          <Card
            className="w-full max-w-sm p-5 border-2 border-foreground/15"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-black text-lg mb-3">Guardar plan en la biblioteca</h2>
            <Label>Nombre</Label>
            <Input
              autoFocus
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && doSavePlan()}
            />
            <div className="flex gap-2 mt-4">
              <Button
                onClick={doSavePlan}
                disabled={savingPlan}
                className="flex-1 bg-foreground text-background hover:bg-foreground/90"
              >
                <Save className="size-4 mr-1" /> Guardar
              </Button>
              <Button variant="ghost" onClick={() => setSavePlanOpen(false)}>
                Cancelar
              </Button>
            </div>
          </Card>
        </div>
      )}

      {!isFinal && departures.length > 0 && (
        <section className="rounded-2xl border bg-card p-4">
          <h3 className="text-xs uppercase tracking-widest text-muted-foreground mb-3">
            Bajas previstas · {departures.length}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {departures.map((d, i) => (
              <div key={i} className="flex items-center gap-3 rounded-xl border p-2 text-sm">
                <SmallAvatar src={d.player.image_url} name={d.player.name} />
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{d.player.name}</div>
                  <div className="text-xs text-muted-foreground capitalize">
                    {d.action} · {fmt(d.amount)}
                  </div>
                </div>
                <Button variant="ghost" size="icon" onClick={() => onUndoDeparture(i)}>
                  <RotateCcw className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* placeholder priceOf usage to silence unused warnings if any */}
      <span className="hidden">{priceOf(squad[0] || ({} as Player))}</span>
    </div>
  );
}

// Final view: one key substitute per position (GK/DEF/MID/ATT), name shown and
// included in the capture. The user can change each pick from the eligible bench players.
function SmallAvatar({ src, name }: { src: string | null; name: string }) {
  const initials = name
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("");
  return src ? (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      className="size-10 rounded-full object-cover bg-muted ring-1 ring-border"
      loading="lazy"
    />
  ) : (
    <div className="size-10 rounded-full bg-muted text-foreground grid place-items-center font-bold text-xs ring-1 ring-border">
      {initials}
    </div>
  );
}

function BalanceCard({
  club,
  departures,
  signings,
  kindOf,
  balance,
  priceOf,
  onEditSigning,
  onEditDeparture,
  onBack,
  onNext,
}: {
  club: Club | null;
  departures: Departure[];
  signings: Player[];
  kindOf: (id: number) => SignKind;
  balance: number;
  priceOf: (p: Player) => number;
  onEditSigning: (id: number, value: number) => void;
  onEditDeparture: (idx: number, value: number) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const [posterOpen, setPosterOpen] = useState(false);
  const clubLabel = club ? cleanClubName(club.name) : "Equipo";
  const bajasIdx = departures
    .map((d, i) => ({ d, i }))
    .filter(({ d }) => d.action === "vendido" || d.action === "liberado");
  const cesionesOutIdx = departures
    .map((d, i) => ({ d, i }))
    .filter(({ d }) => d.action === "cedido");
  const altasFichaje = signings.filter(
    (s) => kindOf(s.player_id) === "fichaje" || kindOf(s.player_id) === "libre",
  );
  const cesionesIn = signings.filter((s) => kindOf(s.player_id) === "cesion");
  const regresos = signings.filter((s) => kindOf(s.player_id) === "regreso");

  const poster = (
    <div className="rounded-2xl border bg-[#fafaf7] p-4 sm:p-8">
      <div className="flex items-center justify-center gap-3 mb-6 sm:mb-8">
        {club && (
          <img
            src={crestUrl(club.club_id)}
            alt=""
            className="size-12 sm:size-16 object-contain shrink-0"
            onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
          />
        )}
        <div className="text-left">
          <div className="text-xl sm:text-3xl font-black tracking-tight leading-none">
            {clubLabel}
          </div>
          <div className="mt-1 text-[11px] sm:text-sm font-bold uppercase tracking-[0.2em] text-brand-green">
            Temporada 26/27
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-3 mb-6 sm:mb-8">
        <div className="h-px flex-1 max-w-16 sm:max-w-24 bg-border" />
        <Brand small />
        <div className="h-px flex-1 max-w-16 sm:max-w-24 bg-border" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
        <EditableBalanceCol
          color="bg-red-600"
          title="BAJAS"
          empty="Sin bajas"
          tone="text-red-700"
          items={bajasIdx.map(({ d, i }) => ({
            key: `b-${i}`,
            name: d.player.name,
            value: d.amount,
            onEdit: (v) => onEditDeparture(i, v),
          }))}
        />
        <EditableBalanceCol
          color="bg-orange-500"
          title="CESIONES (Salen)"
          empty="Sin cesiones"
          tone="text-orange-700"
          items={cesionesOutIdx.map(({ d, i }) => ({
            key: `co-${i}`,
            name: d.player.name,
            value: d.amount,
            onEdit: (v) => onEditDeparture(i, v),
          }))}
        />
        <EditableBalanceCol
          color="bg-amber-500"
          title="CESIONES (Llegan)"
          empty="Sin cesiones"
          tone="text-amber-700"
          items={cesionesIn.map((p) => ({
            key: `ci-${p.player_id}`,
            name: p.name,
            value: priceOf(p),
            onEdit: (v) => onEditSigning(p.player_id, v),
          }))}
        />
        <EditableBalanceCol
          color="bg-emerald-600"
          title="ALTAS"
          empty="Sin altas"
          tone="text-emerald-700"
          items={altasFichaje.map((p) => ({
            key: `a-${p.player_id}`,
            name: kindOf(p.player_id) === "libre" ? `${p.name} (libre)` : p.name,
            value: priceOf(p),
            onEdit: (v) => onEditSigning(p.player_id, v),
          }))}
        />
        <EditableBalanceCol
          color="bg-blue-700"
          title="REGRESOS"
          empty="Sin regresos"
          tone="text-blue-700"
          items={regresos.map((p) => ({
            key: `r-${p.player_id}`,
            name: p.name,
            value: priceOf(p),
            onEdit: (v) => onEditSigning(p.player_id, v),
          }))}
        />
      </div>

      <div className="mt-5 sm:mt-8 flex justify-center sm:justify-end">
        <div
          className={`${balance >= 0 ? "bg-yellow-300" : "bg-red-200"} text-black font-extrabold text-lg sm:text-2xl md:text-3xl px-4 py-1.5 sm:px-5 sm:py-2 rounded`}
        >
          BALANCE ➜ {balance >= 0 ? "+" : ""}
          {fmtM(balance)}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <div className="text-xs uppercase tracking-widest text-brand-green font-semibold">
            {clubLabel}
          </div>
          <h2 className="text-2xl md:text-3xl font-black tracking-tight">Balance</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Pulsa el lápiz para ajustar el precio de cualquier movimiento.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4 mr-1" /> Atrás
          </Button>
          <Button variant="outline" size="sm" onClick={() => setPosterOpen(true)}>
            <Camera className="size-4 mr-1" /> Capturar
          </Button>
          <ShareMenu text={`Balance de fichajes de mi ${clubLabel} 26/27 — hecho con Schema`} />
          <Button
            size="sm"
            className="bg-foreground text-background shadow hover:bg-foreground/90"
            onClick={onNext}
          >
            <Save className="size-4 mr-1" /> Plantilla final <ArrowRight className="size-4 ml-1" />
          </Button>
        </div>
      </div>

      {poster}

      {posterOpen && (
        <PosterOverlay
          subtitle={`Balance · ${clubLabel} 26/27`}
          onClose={() => setPosterOpen(false)}
        >
          {poster}
        </PosterOverlay>
      )}
    </div>
  );
}

function EditableBalanceCol({
  color,
  title,
  empty,
  tone,
  items,
}: {
  color: string;
  title: string;
  empty: string;
  tone: string;
  items: { key: string; name: string; value: number; onEdit: (v: number) => void }[];
}) {
  return (
    <div>
      <div
        className={`inline-block ${color} text-white font-extrabold text-[11px] sm:text-base px-2 py-0.5 sm:px-3 sm:py-1 rounded mb-2 sm:mb-3`}
      >
        {title}
      </div>
      <ul className="space-y-0.5 sm:space-y-1 font-bold text-foreground">
        {items.length === 0 && (
          <li className="text-muted-foreground text-[11px] sm:text-sm font-normal">{empty}</li>
        )}
        {items.map((it) => (
          <EditableBalanceRow
            key={it.key}
            name={it.name}
            value={it.value}
            tone={tone}
            onEdit={it.onEdit}
          />
        ))}
      </ul>
    </div>
  );
}

function EditableBalanceRow({
  name,
  value,
  tone,
  onEdit,
}: {
  name: string;
  value: number;
  tone: string;
  onEdit: (v: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draftM, setDraftM] = useState<string>(((value || 0) / 1_000_000).toString());
  const start = () => {
    setDraftM(((value || 0) / 1_000_000).toString());
    setEditing(true);
  };
  const save = () => {
    const n = Number(draftM.replace(",", "."));
    onEdit(isFinite(n) ? Math.round(n * 1_000_000) : 0);
    setEditing(false);
  };
  return (
    <li className="flex items-center gap-1.5 text-[11px] sm:text-base">
      <span className="uppercase truncate flex-1">{name}</span>
      {editing ? (
        <>
          <Input
            autoFocus
            value={draftM}
            onChange={(e) => setDraftM(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
              if (e.key === "Escape") setEditing(false);
            }}
            className="h-7 w-20 text-right font-mono"
          />
          <span className="text-xs text-muted-foreground">M€</span>
          <button onClick={save} className="text-emerald-700 hover:opacity-70">
            <Check className="size-4" />
          </button>
        </>
      ) : (
        <>
          <span className={`font-mono ${tone}`}>{value > 0 ? fmtM(value) : "0€"}</span>
          <button onClick={start} className="text-muted-foreground hover:text-foreground">
            <Pencil className="size-3.5" />
          </button>
        </>
      )}
    </li>
  );
}

function AddCustomDialog({
  onAdd,
}: {
  onAdd: (name: string, position: string, value: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [position, setPosition] = useState("Midfield");
  const [value, setValue] = useState(0);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <UserPlus className="size-4 mr-1" /> Canterano
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Añadir jugador propio</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Nombre</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Juan Cantera"
            />
          </div>
          <div>
            <Label>Posición</Label>
            <Select value={position} onValueChange={setPosition}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Goalkeeper">Portero</SelectItem>
                <SelectItem value="Defender">Defensa</SelectItem>
                <SelectItem value="Midfield">Mediocampista</SelectItem>
                <SelectItem value="Attack">Delantero</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Valor (€)</Label>
            <Input
              type="number"
              value={value}
              onChange={(e) => setValue(Number(e.target.value) || 0)}
            />
          </div>
          <Button
            className="w-full bg-foreground text-background shadow hover:bg-foreground/90"
            onClick={() => {
              onAdd(name, position, value);
              setOpen(false);
              setName("");
              setValue(0);
            }}
          >
            Añadir a plantilla
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SearchPanel({
  marketIndex,
  clubNames,
  onSign,
  squadIds,
  onBack,
  onNext,
  departures,
  signings,
  kindOf,
  priceOf,
  onRemoveSigning,
  huecos,
}: {
  marketIndex: MarketItem[];
  clubNames: string[];
  onSign: (p: Player, kind?: SignKind) => void;
  squadIds: Set<number>;
  onBack: () => void;
  onNext: () => void;
  departures: Departure[];
  signings: Player[];
  kindOf: (id: number) => SignKind;
  priceOf: (p: Player) => number;
  onRemoveSigning: (p: Player) => void;
  huecos: number;
}) {
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [position, setPosition] = useState("all");
  const [club, setClub] = useState("all");
  const [maxAge, setMaxAge] = useState<number | "">("");
  const [maxPrice, setMaxPrice] = useState<number | "">("");

  // Debounce the text so filtering doesn't run on every keystroke (the input stays instant).
  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q.trim().toLowerCase()), 150);
    return () => clearTimeout(t);
  }, [q]);

  // marketIndex is already sorted by value (desc), so we can stop at 60 matches — no re-sort.
  const filtered = useMemo(() => {
    const ql = qDebounced;
    const ageLimit = maxAge === "" ? null : Number(maxAge);
    const priceLimit = maxPrice === "" ? null : Number(maxPrice);
    const out: Player[] = [];
    for (const it of marketIndex) {
      const p = it.p;
      if (squadIds.has(p.player_id)) continue;
      if (ql && !it.nl.includes(ql)) continue;
      if (position !== "all" && p.position !== position) continue;
      if (club !== "all" && p.club_name !== club) continue;
      if (ageLimit !== null && (it.age == null || it.age > ageLimit)) continue;
      if (priceLimit !== null && (p.value ?? 0) > priceLimit) continue;
      out.push(p);
      if (out.length >= 60) break;
    }
    return out;
  }, [marketIndex, qDebounced, position, club, maxAge, maxPrice, squadIds]);

  // Memoized so typing in the search box (which only changes `q`) doesn't re-render
  // the 625 club options or the 60 result cards — keeps the input snappy.
  const clubOptions = useMemo(
    () =>
      clubNames.map((n) => (
        <option key={n} value={n}>
          {n}
        </option>
      )),
    [clubNames],
  );

  const resultsList = useMemo(
    () => (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {filtered.map((p) => {
          const age = ageOf(p.date_of_birth);
          const price = p.value ?? 0;
          return (
            <Card key={p.player_id} className="p-3 flex gap-3 items-center">
              <SmallAvatar src={p.image_url} name={p.name} />
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{p.name}</div>
                <div className="text-xs text-muted-foreground truncate">
                  {p.club_name} · {p.sub_position || p.position}
                  {age != null && ` · ${age}a`}
                </div>
                <div className="flex items-center justify-between mt-2 gap-2">
                  <span className="font-medium text-sm">{fmt(price)}</span>
                  <div className="flex gap-1 flex-wrap justify-end">
                    <Button size="sm" onClick={() => onSign(p, "fichaje")}>
                      Fichar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-brand-green text-brand-green hover:bg-accent"
                      onClick={() => onSign(p, "libre")}
                    >
                      Libre
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => onSign(p, "cesion")}>
                      Cesión
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => onSign(p, "regreso")}>
                      Regreso
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    ),
    [filtered, onSign],
  );

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Mercado</div>
          <h2 className="text-2xl md:text-3xl font-bold tracking-tight">Fichajes</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Busca por nombre y ficha sin límite. Si te pasas, el balance quedará en negativo.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4 mr-1" /> Plantilla
          </Button>
          <Button
            size="sm"
            className="bg-foreground text-background shadow hover:bg-foreground/90"
            onClick={onNext}
          >
            <Save className="size-4 mr-1" /> Ver balance <ArrowRight className="size-4 ml-1" />
          </Button>
        </div>
      </div>

      {/* Search FIRST */}
      <div className="rounded-2xl border bg-card p-4 space-y-3">
        <div className="relative">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar jugador por nombre…"
            className="pl-9 h-11 rounded-full"
          />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <Select value={position} onValueChange={setPosition}>
            <SelectTrigger>
              <SelectValue placeholder="Posición" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas posiciones</SelectItem>
              <SelectItem value="Goalkeeper">Portero</SelectItem>
              <SelectItem value="Defender">Defensa</SelectItem>
              <SelectItem value="Midfield">Mediocampista</SelectItem>
              <SelectItem value="Attack">Delantero</SelectItem>
            </SelectContent>
          </Select>
          {/* Native select: 625 clubs render/open instantly vs a heavy Radix list. */}
          <select
            value={club}
            onChange={(e) => setClub(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-xs"
          >
            <option value="all">Todos equipos</option>
            {clubOptions}
          </select>
          <Input
            type="number"
            placeholder="Edad máx"
            value={maxAge}
            onChange={(e) => setMaxAge(e.target.value === "" ? "" : Number(e.target.value))}
          />
          <Input
            type="number"
            placeholder="Precio máx (€)"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value === "" ? "" : Number(e.target.value))}
          />
        </div>
      </div>

      {/* Player results */}
      <p className="text-xs text-muted-foreground">{filtered.length} resultados</p>
      {resultsList}

      {/* Bajas / Fichajes / Huecos UNDER players */}
      <div className="grid md:grid-cols-3 gap-3">
        <div className="rounded-2xl border bg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs uppercase tracking-widest text-muted-foreground">Bajas</h3>
            <Badge variant="secondary">{departures.length}</Badge>
          </div>
          <ul className="space-y-2 max-h-56 overflow-auto">
            {departures.length === 0 && <li className="text-sm text-muted-foreground">Ninguna</li>}
            {departures.map((d, i) => (
              <li key={i} className="flex items-center gap-2 text-sm">
                <SmallAvatar src={d.player.image_url} name={d.player.name} />
                <div className="flex-1 min-w-0">
                  <div className="truncate font-medium">{d.player.name}</div>
                  <div className="text-xs text-muted-foreground capitalize">{d.action}</div>
                </div>
                <span className="font-mono text-xs text-emerald-700">
                  {d.amount > 0 ? fmt(d.amount) : "—"}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border bg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs uppercase tracking-widest text-muted-foreground">Fichajes</h3>
            <Badge variant="secondary">{signings.length}</Badge>
          </div>
          <ul className="space-y-2 max-h-56 overflow-auto">
            {signings.length === 0 && <li className="text-sm text-muted-foreground">Ninguno</li>}
            {signings.map((p) => (
              <li key={p.player_id} className="flex items-center gap-2 text-sm">
                <SmallAvatar src={p.image_url} name={p.name} />
                <div className="flex-1 min-w-0">
                  <div className="truncate font-medium">{p.name}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {p.club_name} ·{" "}
                    {kindOf(p.player_id) === "fichaje"
                      ? "Fichaje"
                      : kindOf(p.player_id) === "libre"
                        ? "Libre"
                        : kindOf(p.player_id) === "cesion"
                          ? "Cesión"
                          : "Regreso"}
                  </div>
                </div>
                <span className="font-mono text-xs text-rose-700">{fmt(priceOf(p))}</span>
                <button
                  onClick={() => onRemoveSigning(p)}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border bg-card p-4 flex flex-col justify-center items-center text-center">
          <div className="text-xs uppercase tracking-widest text-muted-foreground">
            Huecos libres
          </div>
          <div className="text-5xl font-extrabold mt-2">{huecos}</div>
          <div className="text-xs text-muted-foreground mt-1">de {SQUAD_LIMIT} máx</div>
        </div>
      </div>
    </div>
  );
}
