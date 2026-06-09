import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Brand, LogoMark } from "@/components/Logo";
import { Swords, LogIn, RotateCcw, ArrowRight, Trophy } from "lucide-react";
import { ageOf, cleanClubName } from "@/lib/players";
import { listPlans, getSessionUserId, type Plan, type PlanPlayer } from "@/lib/plans";

export const Route = createFileRoute("/versus")({
  head: () => ({ meta: [{ title: "1v1 · Schema" }] }),
  validateSearch: (s: Record<string, unknown>) => ({
    a: typeof s.a === "string" ? s.a : undefined,
    b: typeof s.b === "string" ? s.b : undefined,
  }),
  component: VersusPage,
});

type Side = "A" | "B";
const LINE_LABEL: Record<string, string> = {
  GK: "Portería",
  DEF: "Defensa",
  MID: "Centro del campo",
  ATT: "Ataque",
  X: "Otros",
};
const LINE_ORDER = ["GK", "DEF", "MID", "ATT", "X"] as const;

const bucket = (pos: string | null) =>
  pos === "Goalkeeper"
    ? "GK"
    : pos === "Defender"
      ? "DEF"
      : pos === "Midfield"
        ? "MID"
        : pos === "Attack"
          ? "ATT"
          : "X";

type Duel = { line: string; a: PlanPlayer | null; b: PlanPlayer | null };

function buildDuels(a: Plan, b: Plan): Duel[] {
  const aStart = (a.data.starters ?? []).filter(Boolean) as PlanPlayer[];
  const bStart = (b.data.starters ?? []).filter(Boolean) as PlanPlayer[];
  const duels: Duel[] = [];
  for (const line of LINE_ORDER) {
    const al = aStart.filter((p) => bucket(p.position) === line);
    const bl = bStart.filter((p) => bucket(p.position) === line);
    const n = Math.max(al.length, bl.length);
    for (let i = 0; i < n; i++) {
      duels.push({ line, a: al[i] ?? null, b: bl[i] ?? null });
    }
  }
  return duels;
}

function VersusPage() {
  const navigate = useNavigate();
  const { a: presetA, b: presetB } = Route.useSearch();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [aId, setAId] = useState<string>(presetA ?? "");
  const [bId, setBId] = useState<string>(presetB ?? "");

  const [duels, setDuels] = useState<Duel[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [scoreA, setScoreA] = useState(0);
  const [scoreB, setScoreB] = useState(0);

  useEffect(() => {
    (async () => {
      const uid = await getSessionUserId();
      setAuthed(!!uid);
      if (uid) {
        try {
          setPlans(await listPlans());
        } catch {
          setPlans([]);
        }
      }
    })();
  }, []);

  const planA = useMemo(() => plans.find((p) => p.id === aId) ?? null, [plans, aId]);
  const planB = useMemo(() => plans.find((p) => p.id === bId) ?? null, [plans, bId]);

  const start = () => {
    if (!planA || !planB) return;
    setDuels(buildDuels(planA, planB));
    setIdx(0);
    setScoreA(0);
    setScoreB(0);
  };

  const award = (side: Side | null) => {
    if (side === "A") setScoreA((s) => s + 1);
    if (side === "B") setScoreB((s) => s + 1);
    setIdx((i) => i + 1);
  };

  const restart = () => {
    setDuels(null);
    setIdx(0);
    setScoreA(0);
    setScoreB(0);
  };

  if (authed === false) {
    return (
      <Shell>
        <div className="grid place-items-center py-20">
          <Card className="max-w-sm w-full p-6 text-center border-2 border-foreground/15">
            <LogoMark className="size-12 mx-auto" />
            <h1 className="mt-3 text-xl font-black">Inicia sesión</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Necesitas tus plantillas guardadas para jugar al 1v1.
            </p>
            <Link to="/auth" search={{ redirect: "/versus" }}>
              <Button className="mt-4 w-full bg-foreground text-background hover:bg-foreground/90">
                <LogIn className="size-4 mr-1" /> Entrar
              </Button>
            </Link>
          </Card>
        </div>
      </Shell>
    );
  }

  // ----- Duels in progress -----
  if (duels && planA && planB) {
    const done = idx >= duels.length;
    if (done) {
      const winner = scoreA === scoreB ? null : scoreA > scoreB ? planA : planB;
      return (
        <Shell>
          <div className="max-w-xl mx-auto text-center py-8">
            <div className="text-xs uppercase tracking-widest text-brand-green font-semibold">
              Resultado final
            </div>
            <div className="mt-4 flex items-center justify-center gap-4 text-4xl md:text-5xl font-black">
              <span className={scoreA >= scoreB ? "" : "text-muted-foreground"}>{scoreA}</span>
              <span className="text-muted-foreground text-2xl">—</span>
              <span className={scoreB >= scoreA ? "" : "text-muted-foreground"}>{scoreB}</span>
            </div>
            <div className="mt-1 flex items-center justify-center gap-6 text-sm font-semibold">
              <span className="truncate max-w-[40%]">{planA.name}</span>
              <span className="truncate max-w-[40%]">{planB.name}</span>
            </div>

            <div
              className={`mt-8 rounded-2xl p-6 text-white ${winner ? "bg-brand-green" : "bg-foreground"}`}
            >
              <Trophy className="size-10 mx-auto" />
              <div className="mt-2 text-2xl font-black">
                {winner ? `¡Gana ${winner.name}!` : "¡Empate!"}
              </div>
              <div className="text-sm opacity-90 mt-1">
                {scoreA} duelos para {planA.name} · {scoreB} para {planB.name}
              </div>
            </div>

            <div className="mt-6 flex justify-center gap-2">
              <Button variant="outline" onClick={restart}>
                <RotateCcw className="size-4 mr-1" /> Otro duelo
              </Button>
              <Link to="/library">
                <Button className="bg-foreground text-background hover:bg-foreground/90">
                  Biblioteca
                </Button>
              </Link>
            </div>
          </div>
        </Shell>
      );
    }

    const d = duels[idx];
    return (
      <Shell>
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold truncate max-w-[30%]">{planA.name}</span>
            <span className="rounded-full bg-foreground text-background font-black px-3 py-1">
              {scoreA} — {scoreB}
            </span>
            <span className="font-semibold truncate max-w-[30%] text-right">{planB.name}</span>
          </div>
          <div className="mt-2 text-center text-xs uppercase tracking-widest text-brand-green font-semibold">
            {LINE_LABEL[d.line]} · Duelo {idx + 1}/{duels.length}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 items-stretch">
            <DuelCard player={d.a} onPick={() => award("A")} disabled={!d.a} side="A" />
            <DuelCard player={d.b} onPick={() => award("B")} disabled={!d.b} side="B" />
          </div>

          <div className="mt-4 flex items-center justify-center gap-2">
            {d.a && d.b ? (
              <Button variant="outline" onClick={() => award(null)}>
                Empate / saltar <ArrowRight className="size-4 ml-1" />
              </Button>
            ) : (
              <>
                <Button
                  className="bg-brand-green text-white hover:bg-brand-green-strong"
                  onClick={() => award(d.a ? "A" : "B")}
                >
                  Cuenta (+1)
                </Button>
                <Button variant="outline" onClick={() => award(null)}>
                  No cuenta
                </Button>
              </>
            )}
          </div>
          <p className="mt-3 text-center text-xs text-muted-foreground">
            Tú decides quién gana cada duelo. La app no puntúa nada por su cuenta.
          </p>
        </div>
      </Shell>
    );
  }

  // ----- Setup -----
  return (
    <Shell>
      <div className="max-w-2xl mx-auto">
        <div className="text-xs uppercase tracking-widest text-brand-green font-semibold">
          1 vs 1
        </div>
        <h1 className="text-2xl md:text-3xl font-black tracking-tight">Enfrenta dos plantillas</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Elige dos plantillas guardadas y decidid a mano, duelo a duelo, cuál es mejor.
        </p>

        {plans.length < 2 ? (
          <Card className="mt-6 p-8 text-center border-2 border-dashed">
            <p className="text-muted-foreground">
              Necesitas al menos dos plantillas guardadas. Crea onces o guarda planes de club.
            </p>
            <Link to="/build" search={{ planId: undefined }}>
              <Button className="mt-4 bg-foreground text-background hover:bg-foreground/90">
                Crear un once
              </Button>
            </Link>
          </Card>
        ) : (
          <>
            <div className="mt-6 grid sm:grid-cols-2 gap-4">
              <PlanPicker
                label="Plantilla A"
                plans={plans}
                value={aId}
                onChange={setAId}
                other={bId}
              />
              <PlanPicker
                label="Plantilla B"
                plans={plans}
                value={bId}
                onChange={setBId}
                other={aId}
              />
            </div>
            <div className="mt-6 flex justify-center">
              <Button
                size="lg"
                disabled={!planA || !planB || aId === bId}
                onClick={start}
                className="bg-brand-green text-white hover:bg-brand-green-strong"
              >
                <Swords className="size-5 mr-2" /> Empezar duelos
              </Button>
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}

function PlanPicker({
  label,
  plans,
  value,
  onChange,
  other,
}: {
  label: string;
  plans: Plan[];
  value: string;
  onChange: (v: string) => void;
  other: string;
}) {
  return (
    <Card className="p-4 border-2">
      <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">{label}</div>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-11 rounded-lg border-2 border-input bg-background px-3 text-sm"
      >
        <option value="">— elegir —</option>
        {plans.map((p) => (
          <option key={p.id} value={p.id} disabled={p.id === other}>
            {p.name} ({p.kind === "free_xi" ? "once" : "club"} · {p.formation})
          </option>
        ))}
      </select>
    </Card>
  );
}

function DuelCard({
  player,
  onPick,
  disabled,
  side,
}: {
  player: PlanPlayer | null;
  onPick: () => void;
  disabled: boolean;
  side: Side;
}) {
  if (!player) {
    return (
      <div className="rounded-2xl border-2 border-dashed grid place-items-center p-6 text-center text-muted-foreground">
        <div>
          <div className="text-sm font-semibold">Sin rival</div>
          <div className="text-xs mt-1">
            Plantilla {side === "A" ? "B" : "A"} no tiene jugador aquí
          </div>
        </div>
      </div>
    );
  }
  const age = ageOf(player.date_of_birth);
  const posLabel =
    bucket(player.position) === "GK"
      ? "Portero"
      : bucket(player.position) === "DEF"
        ? "Defensa"
        : bucket(player.position) === "MID"
          ? "Centrocampista"
          : bucket(player.position) === "ATT"
            ? "Delantero"
            : (player.position ?? "—");
  return (
    <button
      onClick={onPick}
      disabled={disabled}
      className="rounded-2xl border-2 p-4 flex flex-col items-center text-center hover:border-brand-green hover:bg-accent transition-colors active:scale-[0.98]"
    >
      {player.image_url ? (
        <img
          src={player.image_url}
          alt={player.name}
          referrerPolicy="no-referrer"
          className="size-24 rounded-full object-cover bg-muted ring-2 ring-foreground/15"
        />
      ) : (
        <div className="size-24 rounded-full bg-muted ring-2 ring-foreground/15" />
      )}
      <div className="mt-3 font-black leading-tight">{player.name}</div>
      <div className="text-xs text-muted-foreground mt-1">
        {player.club_name ? cleanClubName(player.club_name) : "—"}
      </div>
      <div className="mt-2 text-[11px] font-semibold text-brand-green uppercase tracking-wide">
        {posLabel}
        {age != null ? ` · ${age} años` : ""}
      </div>
      <span className="mt-3 text-xs font-bold rounded-full bg-foreground text-background px-3 py-1">
        Elegir
      </span>
    </button>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background pb-16">
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto max-w-5xl px-4 py-3 flex items-center gap-3">
          <button onClick={() => navigate({ to: "/" })} title="Inicio" className="hover:opacity-80">
            <Brand small />
          </button>
          <span className="hidden sm:inline text-muted-foreground">/</span>
          <span className="font-semibold text-sm">1v1</span>
          <div className="ml-auto">
            <Link to="/library">
              <Button variant="outline" size="sm">
                Biblioteca
              </Button>
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 mt-6">{children}</main>
    </div>
  );
}
