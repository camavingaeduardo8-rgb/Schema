import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Brand } from "@/components/Logo";
import { PlayerSearchModal } from "@/components/PlayerSearchModal";
import { ArrowLeftRight, Star, Save, Plus, X, RefreshCw, Library, Trophy } from "lucide-react";
import {
  loadPool,
  FORMATION_LIST,
  FORMATIONS,
  FORMATION_SLOTS,
  SLOT_LABEL,
  bucketOf,
  lastName,
  type Player,
  type FormationKey,
  type Slot,
} from "@/lib/players";
import { createPlan, getPlan, getSessionUserId, toPlanPlayer, type PlanPlayer } from "@/lib/plans";

export const Route = createFileRoute("/build")({
  head: () => ({ meta: [{ title: "Constructor de Once · Schema" }] }),
  validateSearch: (s: Record<string, unknown>) => ({
    planId: typeof s.planId === "string" ? s.planId : undefined,
  }),
  component: BuildPage,
});

const DRAFT_KEY = "schema:xi-draft";
const POS_FOR_SLOT: Record<Slot, string> = {
  GK: "Goalkeeper",
  DEF: "Defender",
  MID: "Midfield",
  ATT: "Attack",
};

type Draft = {
  formation: FormationKey;
  slots: (Player | null)[];
  starId: number | null;
  captainId: number | null;
  name: string;
};

function BuildPage() {
  const navigate = useNavigate();
  const { planId } = Route.useSearch();
  const [pool, setPool] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);

  const [formation, setFormation] = useState<FormationKey>("4-3-3");
  const [slots, setSlots] = useState<(Player | null)[]>(Array(11).fill(null));
  const [starId, setStarId] = useState<number | null>(null);
  const [captainId, setCaptainId] = useState<number | null>(null);
  const [name, setName] = useState("");

  const [searchSlot, setSearchSlot] = useState<number | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [dragSlot, setDragSlot] = useState<number | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Load player pool, then either an existing plan (edit) or the local draft.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { players } = await loadPool();
      if (cancelled) return;
      setPool(players);

      if (planId) {
        try {
          const plan = await getPlan(planId);
          if (plan && !cancelled) {
            const byId = new Map(players.map((p) => [p.player_id, p] as const));
            const f = plan.formation as FormationKey;
            const next = (plan.data.starters ?? []).map((sp) =>
              sp ? (byId.get(sp.player_id) ?? planPlayerToPlayer(sp)) : null,
            );
            setFormation(f);
            setSlots(padSlots(next));
            setStarId(plan.data.starId ?? null);
            setCaptainId(plan.data.captainId ?? null);
            setName(plan.name);
            setLoading(false);
            return;
          }
        } catch {
          /* fall through to draft */
        }
      }

      const raw = typeof window !== "undefined" ? localStorage.getItem(DRAFT_KEY) : null;
      if (raw) {
        try {
          const d = JSON.parse(raw) as Draft;
          setFormation(d.formation);
          setSlots(padSlots(d.slots));
          setStarId(d.starId ?? null);
          setCaptainId(d.captainId ?? null);
          setName(d.name ?? "");
        } catch {
          /* ignore */
        }
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [planId]);

  // Autosave draft so a login round-trip (to save) never loses the XI.
  useEffect(() => {
    if (loading || planId) return;
    const d: Draft = { formation, slots, starId, captainId, name };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  }, [formation, slots, starId, captainId, name, loading, planId]);

  const usedIds = useMemo(
    () => new Set(slots.filter(Boolean).map((p) => (p as Player).player_id)),
    [slots],
  );
  const filledCount = usedIds.size;
  const coords = FORMATIONS[formation];
  const slotKinds = FORMATION_SLOTS[formation];

  const placeInSlot = (i: number, p: Player) => {
    setSlots((s) => {
      const next = s.slice();
      // if already placed elsewhere, clear that slot
      const prev = next.findIndex((x) => x?.player_id === p.player_id);
      if (prev >= 0) next[prev] = null;
      next[i] = p;
      return next;
    });
    setSearchSlot(null);
  };

  const clearSlot = (i: number) => {
    setSlots((s) => {
      const next = s.slice();
      const removed = next[i];
      next[i] = null;
      if (removed) {
        if (starId === removed.player_id) setStarId(null);
        if (captainId === removed.player_id) setCaptainId(null);
      }
      return next;
    });
  };

  const swapSlots = (a: number, b: number) => {
    if (a === b) return;
    setSlots((s) => {
      const next = s.slice();
      [next[a], next[b]] = [next[b], next[a]];
      return next;
    });
  };

  const pickSlot = (i: number) => {
    if (!slots[i]) {
      setSearchSlot(i);
      setSelectedSlot(null);
      return;
    }
    if (selectedSlot === null) {
      setSelectedSlot(i);
      return;
    }
    if (selectedSlot === i) {
      setSelectedSlot(null);
      return;
    }
    swapSlots(selectedSlot, i);
    setSelectedSlot(null);
  };

  const onSaveClick = async () => {
    const uid = await getSessionUserId();
    if (!uid) {
      navigate({ to: "/auth", search: { redirect: "/build" } });
      return;
    }
    setSaveOpen(true);
  };

  const doSave = async () => {
    if (!name.trim()) {
      alert("Ponle un nombre al once.");
      return;
    }
    setBusy(true);
    try {
      const starters: (PlanPlayer | null)[] = slots.map((p) => (p ? toPlanPlayer(p) : null));
      await createPlan({
        name: name.trim(),
        kind: "free_xi",
        formation,
        data: { formation, starters, starId, captainId },
      });
      localStorage.removeItem(DRAFT_KEY);
      navigate({ to: "/library" });
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setBusy(false);
    }
  };

  const resetAll = () => {
    if (!confirm("¿Vaciar el once?")) return;
    setSlots(Array(11).fill(null));
    setStarId(null);
    setCaptainId(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center text-sm text-muted-foreground">
        Cargando…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-16">
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto max-w-5xl px-4 py-3 flex items-center gap-3">
          <button onClick={() => navigate({ to: "/" })} title="Inicio" className="hover:opacity-80">
            <Brand small />
          </button>
          <span className="hidden sm:inline text-muted-foreground">/</span>
          <span className="font-semibold text-sm">Constructor de Once</span>
          <div className="ml-auto flex items-center gap-2">
            <Link to="/library">
              <Button variant="outline" size="sm">
                <Library className="size-4 mr-1" /> Biblioteca
              </Button>
            </Link>
            <Link to="/versus" search={{ a: undefined, b: undefined }}>
              <Button variant="outline" size="sm">
                <Trophy className="size-4 mr-1" /> 1v1
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 mt-6 space-y-5">
        <div className="flex items-end justify-between flex-wrap gap-3">
          <div>
            <div className="text-xs uppercase tracking-widest text-brand-green font-semibold">
              Once libre
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight">Crea tu once</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Pulsa un hueco para buscar un jugador. Toca dos jugadores (o arrástralos) para
              intercambiarlos. {filledCount}/11 colocados.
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
            <Button variant="outline" size="sm" onClick={resetAll}>
              <RefreshCw className="size-4 mr-1" /> Vaciar
            </Button>
            <Button
              size="sm"
              className="bg-foreground text-background hover:bg-foreground/90"
              onClick={onSaveClick}
            >
              <Save className="size-4 mr-1" /> Guardar once
            </Button>
          </div>
        </div>

        {selectedSlot !== null && slots[selectedSlot] && (
          <div className="flex items-center gap-3 rounded-xl border-2 border-brand-green/40 bg-accent px-4 py-2.5 text-sm">
            <ArrowLeftRight className="size-4 text-brand-green shrink-0" />
            <span className="flex-1">
              <b>{slots[selectedSlot]!.name}</b> seleccionado · toca otro hueco para
              mover/intercambiar.
            </span>
            <button
              onClick={() => setSelectedSlot(null)}
              className="text-xs font-semibold text-brand-green hover:underline"
            >
              Cancelar
            </button>
          </div>
        )}

        <div
          className="relative w-full aspect-[3/4] md:aspect-[16/10] rounded-2xl overflow-hidden ring-2 ring-black/80 shadow-[0_10px_40px_-12px_rgba(20,60,40,0.5)]"
          style={{
            background:
              "repeating-linear-gradient(0deg, #1d8a3a 0 8%, #1a7d34 8% 16%), linear-gradient(180deg, #1d8a3a, #135927)",
            backgroundBlendMode: "overlay",
          }}
        >
          <div className="absolute inset-3 border-2 border-white rounded-md pointer-events-none" />
          <div
            className="absolute left-1/2 top-3 bottom-3 w-px bg-white/80 pointer-events-none"
            style={{ transform: "translateX(-0.5px)" }}
          />
          <div className="absolute left-1/2 top-1/2 size-20 md:size-28 border-2 border-white rounded-full -translate-x-1/2 -translate-y-1/2 pointer-events-none" />
          <div className="absolute left-1/2 top-3 -translate-x-1/2 w-2/5 h-[18%] border-2 border-t-0 border-white/80 pointer-events-none" />
          <div className="absolute left-1/2 bottom-3 -translate-x-1/2 w-2/5 h-[18%] border-2 border-b-0 border-white/80 pointer-events-none" />

          {coords.map((pos, i) => {
            const p = slots[i];
            const kind = slotKinds[i];
            return (
              <div
                key={i}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragSlot !== null) swapSlots(dragSlot, i);
                  setDragSlot(null);
                }}
              >
                {p ? (
                  <FilledSlot
                    player={p}
                    kind={kind}
                    selected={selectedSlot === i}
                    isStar={starId === p.player_id}
                    isCaptain={captainId === p.player_id}
                    onPick={() => pickSlot(i)}
                    onReplace={() => setSearchSlot(i)}
                    onRemove={() => clearSlot(i)}
                    onStar={() => setStarId((v) => (v === p.player_id ? null : p.player_id))}
                    onCaptain={() => setCaptainId((v) => (v === p.player_id ? null : p.player_id))}
                    onDragStart={() => setDragSlot(i)}
                  />
                ) : (
                  <EmptySlot kind={kind} onClick={() => setSearchSlot(i)} />
                )}
              </div>
            );
          })}
        </div>
      </main>

      {searchSlot !== null && (
        <PlayerSearchModal
          pool={pool}
          title={`Elegir ${SLOT_LABEL[slotKinds[searchSlot]]}`}
          presetPosition={POS_FOR_SLOT[slotKinds[searchSlot]]}
          excludeIds={usedIds}
          onPick={(p) => placeInSlot(searchSlot, p)}
          onClose={() => setSearchSlot(null)}
        />
      )}

      {saveOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 grid place-items-center p-4"
          onClick={() => setSaveOpen(false)}
        >
          <Card
            className="w-full max-w-sm p-5 border-2 border-foreground/15"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-black text-lg mb-3">Guardar once</h2>
            <Label>Nombre</Label>
            <Input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Mi once ideal"
              onKeyDown={(e) => e.key === "Enter" && doSave()}
            />
            <p className="mt-2 text-xs text-muted-foreground">
              {filledCount}/11 jugadores · {formation}
            </p>
            <div className="flex gap-2 mt-4">
              <Button
                onClick={doSave}
                disabled={busy}
                className="flex-1 bg-foreground text-background hover:bg-foreground/90"
              >
                <Save className="size-4 mr-1" /> Guardar
              </Button>
              <Button variant="ghost" onClick={() => setSaveOpen(false)}>
                Cancelar
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function EmptySlot({ kind, onClick }: { kind: Slot; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center w-[78px] group"
      title={`Añadir ${SLOT_LABEL[kind]}`}
    >
      <div className="size-14 rounded-full border-2 border-dashed border-white/80 bg-white/10 grid place-items-center text-white group-hover:bg-white/25 transition-colors">
        <Plus className="size-6" />
      </div>
      <div className="mt-1 text-[10px] font-semibold text-white/90 drop-shadow">{kind}</div>
    </button>
  );
}

function FilledSlot({
  player,
  kind,
  selected,
  isStar,
  isCaptain,
  onPick,
  onReplace,
  onRemove,
  onStar,
  onCaptain,
  onDragStart,
}: {
  player: Player;
  kind: Slot;
  selected: boolean;
  isStar: boolean;
  isCaptain: boolean;
  onPick: () => void;
  onReplace: () => void;
  onRemove: () => void;
  onStar: () => void;
  onCaptain: () => void;
  onDragStart: () => void;
}) {
  const initials = player.name
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("");
  const offPos = bucketOf(player) !== kind && bucketOf(player) !== "X";
  return (
    <div
      className={`flex flex-col items-center w-[78px] transition-transform ${selected ? "scale-105" : ""}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
    >
      <div className="relative">
        <button
          onClick={onPick}
          title="Tocar para mover/intercambiar"
          className="block rounded-full active:scale-95 transition-transform"
        >
          {player.image_url ? (
            <img
              src={player.image_url}
              alt={player.name}
              referrerPolicy="no-referrer"
              draggable={false}
              className={`size-14 rounded-full object-cover bg-white shadow-md ${selected ? "ring-4 ring-brand-green" : "ring-2 ring-white"}`}
            />
          ) : (
            <div
              className={`size-14 rounded-full bg-white text-foreground grid place-items-center font-bold shadow-md ${selected ? "ring-4 ring-brand-green" : "ring-2 ring-white"}`}
            >
              {initials}
            </div>
          )}
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onStar();
          }}
          title="Jugador franquicia"
          className={`absolute -top-1 -left-1 size-5 rounded-full grid place-items-center shadow z-10 ${isStar ? "bg-yellow-400" : "bg-white/90 hover:bg-white"}`}
        >
          <Star
            className={`size-3 ${isStar ? "text-black fill-black" : "text-muted-foreground"}`}
          />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onCaptain();
          }}
          title="Capitán"
          className={`absolute -top-1 -right-1 size-5 rounded-full grid place-items-center shadow text-[10px] font-extrabold z-10 ${isCaptain ? "bg-brand text-white" : "bg-white/90 hover:bg-white text-muted-foreground"}`}
        >
          C
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          title="Quitar"
          className="absolute -bottom-1 -right-1 size-5 rounded-full grid place-items-center shadow bg-rose-600 text-white z-10"
        >
          <X className="size-3" />
        </button>
      </div>
      <div className="mt-1 text-[10px] font-semibold text-center leading-tight truncate w-full text-white drop-shadow">
        {lastName(player.name)}
        {offPos && <span className="text-yellow-300"> ⚠</span>}
      </div>
      <button
        onClick={onReplace}
        className="mt-0.5 text-[9px] font-bold uppercase tracking-wide rounded-full px-2 py-[2px] bg-white/90 text-brand hover:bg-white"
      >
        Cambiar
      </button>
    </div>
  );
}

function padSlots(arr: (Player | null)[]): (Player | null)[] {
  const next = arr.slice(0, 11);
  while (next.length < 11) next.push(null);
  return next;
}

function planPlayerToPlayer(sp: PlanPlayer): Player {
  return {
    player_id: sp.player_id,
    name: sp.name,
    club_id: null,
    club_name: sp.club_name,
    position: sp.position,
    sub_position: null,
    date_of_birth: sp.date_of_birth,
    country: null,
    image_url: sp.image_url,
    value: sp.value,
    peak_value: sp.value,
    foot: null,
    height_in_cm: null,
  };
}
