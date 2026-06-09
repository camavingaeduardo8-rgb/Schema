import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Search, LogOut, Save, RotateCcw, Shield, Plus, Trash2, X } from "lucide-react";
import { Brand } from "@/components/Logo";
import { claimAdminIfNone, amIAdmin } from "@/lib/admin.functions";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin · Schema" }] }),
  component: AdminPage,
});

type Club = { club_id: number; name: string };
type Player = {
  player_id: number;
  name: string;
  club_id: number | null;
  club_name: string | null;
  position: string | null;
  image_url: string | null;
  value: number | null;
  custom?: boolean;
};
type Override = {
  player_id: number;
  club_id: number | null;
  club_name: string | null;
  value: number | null;
};

const POSITIONS = [
  { value: "Goalkeeper", label: "Portero" },
  { value: "Defender", label: "Defensa" },
  { value: "Midfield", label: "Centrocampista" },
  { value: "Attack", label: "Delantero" },
];

function AdminPage() {
  const navigate = useNavigate();
  const checkAdmin = useServerFn(amIAdmin);
  const claimAdmin = useServerFn(claimAdminIfNone);
  const [authState, setAuthState] = useState<"loading" | "anon" | "user" | "admin">("loading");
  const [email, setEmail] = useState<string>("");
  const [clubs, setClubs] = useState<Club[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [overrides, setOverrides] = useState<Record<number, Override>>({});
  const [customs, setCustoms] = useState<Player[]>([]);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Player | null>(null);
  const [editClub, setEditClub] = useState<string>("");
  const [editValue, setEditValue] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (!data.user) {
          navigate({ to: "/auth", search: { redirect: "/admin" }, replace: true });
          return;
        }
        setEmail(data.user.email ?? "");
        const { isAdmin } = await checkAdmin();
        setAuthState(isAdmin ? "admin" : "user");
      } catch (e) {
        setFatal(
          e instanceof Error ? e.message : "No se pudo verificar el acceso de administrador.",
        );
      }
    })();
  }, [navigate, checkAdmin]);

  useEffect(() => {
    if (authState !== "admin") return;
    Promise.all([
      fetch("/data/clubs.json").then((r) => r.json()),
      fetch("/data/players.json").then((r) => r.json()),
      supabase.from("player_overrides").select("*"),
      supabase
        .from("custom_players")
        .select("*")
        .then(
          (r) => r,
          () => ({ data: null }),
        ),
    ]).then(
      ([c, p, ov, cp]: [
        Club[],
        Player[],
        { data: Override[] | null },
        { data: Player[] | null },
      ]) => {
        setClubs(c.sort((a, b) => a.name.localeCompare(b.name)));
        setPlayers(p);
        const map: Record<number, Override> = {};
        (ov.data ?? []).forEach((o) => {
          map[o.player_id] = o;
        });
        setOverrides(map);
        setCustoms(((cp.data ?? []) as Player[]).map((x) => ({ ...x, custom: true })));
      },
    );
  }, [authState]);

  const merged = useMemo(() => {
    const base = players.map((p) => {
      const o = overrides[p.player_id];
      if (!o) return p;
      return {
        ...p,
        club_id: o.club_id ?? p.club_id,
        club_name: o.club_name ?? p.club_name,
        value: o.value ?? p.value,
      };
    });
    return [...customs, ...base];
  }, [players, overrides, customs]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return customs.slice(0, 30);
    return merged.filter((p) => p.name.toLowerCase().includes(term)).slice(0, 30);
  }, [merged, customs, q]);

  const openEdit = (p: Player) => {
    setEditing(p);
    setEditClub(String(p.club_id ?? ""));
    setEditValue(String(p.value ?? 0));
  };

  const saveEdit = async () => {
    if (!editing) return;
    setBusy(true);
    const clubId = editClub ? Number(editClub) : null;
    const club = clubs.find((c) => c.club_id === clubId);
    const value = editValue ? Number(editValue) : null;

    if (editing.custom) {
      const { error } = await supabase
        .from("custom_players")
        .update({
          club_id: clubId,
          club_name: club?.name ?? null,
          value,
          updated_at: new Date().toISOString(),
        })
        .eq("player_id", editing.player_id);
      setBusy(false);
      if (error) {
        alert(error.message);
        return;
      }
      setCustoms((list) =>
        list.map((c) =>
          c.player_id === editing.player_id
            ? { ...c, club_id: clubId, club_name: club?.name ?? null, value }
            : c,
        ),
      );
      setEditing(null);
      return;
    }

    const payload: Override = {
      player_id: editing.player_id,
      club_id: clubId,
      club_name: club?.name ?? null,
      value,
    };
    const { error } = await supabase.from("player_overrides").upsert(payload);
    setBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setOverrides((m) => ({ ...m, [editing.player_id]: payload }));
    setEditing(null);
  };

  const resetPlayer = async (playerId: number) => {
    setBusy(true);
    const { error } = await supabase.from("player_overrides").delete().eq("player_id", playerId);
    setBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setOverrides((m) => {
      const n = { ...m };
      delete n[playerId];
      return n;
    });
    setEditing(null);
  };

  const deleteCustom = async (playerId: number) => {
    if (!confirm("¿Eliminar este jugador añadido?")) return;
    setBusy(true);
    const { error } = await supabase.from("custom_players").delete().eq("player_id", playerId);
    setBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setCustoms((list) => list.filter((c) => c.player_id !== playerId));
    setEditing(null);
  };

  // Free a player from their club (set club to none) and persist it.
  const releasePlayer = async (p: Player) => {
    if (!confirm(`¿Dejar a ${p.name} libre (sin club)?`)) return;
    setBusy(true);
    if (p.custom) {
      const { error } = await supabase
        .from("custom_players")
        .update({ club_id: null, club_name: null, updated_at: new Date().toISOString() })
        .eq("player_id", p.player_id);
      setBusy(false);
      if (error) {
        alert(error.message);
        return;
      }
      setCustoms((list) =>
        list.map((c) =>
          c.player_id === p.player_id ? { ...c, club_id: null, club_name: null } : c,
        ),
      );
      setEditing(null);
      return;
    }
    const payload: Override = {
      player_id: p.player_id,
      club_id: null,
      club_name: null,
      value: p.value ?? null,
    };
    const { error } = await supabase.from("player_overrides").upsert(payload);
    setBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    setOverrides((m) => ({ ...m, [p.player_id]: payload }));
    setEditing(null);
  };

  const onClaim = async () => {
    try {
      const r = await claimAdmin();
      if (r.claimed) setAuthState("admin");
      else alert("Ya existe un administrador. Pide a quien lo tenga que te promueva.");
    } catch (e) {
      alert(e instanceof Error ? e.message : "No se pudo reclamar admin.");
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/auth", search: { redirect: "/admin" }, replace: true });
  };

  if (fatal) {
    return (
      <div className="min-h-screen grid place-items-center p-4 bg-background">
        <Card className="max-w-md p-6 border-2 border-destructive/40 text-center">
          <Shield className="mx-auto size-8 mb-2 text-destructive" />
          <h1 className="text-lg font-black">No se pudo cargar el panel</h1>
          <p className="text-sm text-muted-foreground mt-2 break-words">{fatal}</p>
          <p className="text-xs text-muted-foreground mt-3">
            Suele faltar configurar <b>SUPABASE_SERVICE_ROLE_KEY</b> en el servidor, o no se han
            creado las tablas. Revisa la configuración y recarga.
          </p>
          <div className="flex gap-2 mt-4">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                supabase.auth.signOut();
                navigate({ to: "/auth", search: { redirect: "/admin" } });
              }}
            >
              Cerrar sesión
            </Button>
            <Button className="flex-1" onClick={() => location.reload()}>
              Recargar
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (authState === "loading") {
    return (
      <div className="min-h-screen grid place-items-center text-sm text-muted-foreground">
        Cargando…
      </div>
    );
  }

  if (authState === "user") {
    return (
      <div className="min-h-screen grid place-items-center p-4 bg-background">
        <Card className="max-w-sm p-6 border-2 border-foreground/15 text-center">
          <Shield className="mx-auto size-8 mb-2 text-brand-green" />
          <h1 className="text-xl font-black">Acceso admin</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Sesión: <b>{email}</b>
          </p>
          <p className="text-xs text-muted-foreground mt-3">
            Si nadie ha reclamado todavía el rol admin, puedes hacerlo ahora. Solo se permite a la
            primera persona.
          </p>
          <Button
            onClick={onClaim}
            className="mt-4 w-full bg-foreground text-background hover:bg-foreground/90"
          >
            Reclamar admin
          </Button>
          <button onClick={signOut} className="mt-3 text-xs text-muted-foreground hover:underline">
            Cerrar sesión
          </button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b-2 border-foreground/10 bg-background/90 backdrop-blur sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Brand small />
            <span className="hidden sm:inline rounded-full bg-cream px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand-green">
              admin
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground hidden md:inline">
              {Object.keys(overrides).length} editados · {customs.length} añadidos
            </span>
            <Button
              size="sm"
              className="bg-brand-green text-white hover:bg-brand-green-strong"
              onClick={() => setAdding(true)}
            >
              <Plus className="size-4" /> Añadir
            </Button>
            <Button variant="outline" size="sm" onClick={signOut}>
              <LogOut className="size-3.5" /> Salir
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 space-y-4">
        <Card className="p-4 border-2 border-foreground/10">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar jugador por nombre…"
              className="pl-9 h-11 rounded-full border-2"
              autoFocus
            />
          </div>
          {!q && (
            <p className="mt-2 text-xs text-muted-foreground">
              Mostrando jugadores añadidos. Escribe para buscar entre todos.
            </p>
          )}
        </Card>

        <div className="grid gap-2">
          {filtered.map((p) => {
            const edited = !!overrides[p.player_id];
            return (
              <Card
                key={p.player_id}
                className={`p-3 flex items-center gap-3 border-2 ${p.custom ? "border-brand-green/50" : edited ? "border-brand/40" : "border-transparent"}`}
              >
                {p.image_url ? (
                  <img
                    src={p.image_url}
                    referrerPolicy="no-referrer"
                    alt={p.name}
                    className="size-12 rounded-full object-cover ring-2 ring-foreground/15 bg-muted"
                  />
                ) : (
                  <div className="size-12 rounded-full bg-muted ring-2 ring-foreground/15" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="font-bold truncate flex items-center gap-1.5">
                    {p.name}
                    {p.custom && (
                      <span className="text-[10px] uppercase tracking-wider bg-brand-green text-white px-1.5 py-0.5 rounded">
                        añadido
                      </span>
                    )}
                    {edited && !p.custom && (
                      <span className="text-[10px] uppercase tracking-wider bg-brand text-white px-1.5 py-0.5 rounded">
                        editado
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {p.club_name ?? "Sin club"} ·{" "}
                    {POSITIONS.find((x) => x.value === p.position)?.label ?? p.position ?? "—"} ·{" "}
                    {(p.value ?? 0).toLocaleString("es-ES")} €
                  </div>
                </div>
                {p.club_id != null && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => releasePlayer(p)}
                    title="Dejar libre (sin club)"
                  >
                    <LogOut className="size-4" />{" "}
                    <span className="hidden sm:inline ml-1">Liberar</span>
                  </Button>
                )}
                {p.custom && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => deleteCustom(p.player_id)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
                <Button
                  size="sm"
                  onClick={() => openEdit(p)}
                  className="bg-foreground text-background hover:bg-foreground/90"
                >
                  Editar
                </Button>
              </Card>
            );
          })}
          {q && filtered.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-8">Sin resultados</p>
          )}
          {!q && customs.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-8">
              No hay jugadores añadidos todavía. Pulsa “Añadir” o busca un jugador para editarlo.
            </p>
          )}
        </div>
      </main>

      {editing && (
        <div
          className="fixed inset-0 bg-black/60 grid place-items-center z-50 p-4"
          onClick={() => setEditing(null)}
        >
          <Card
            className="w-full max-w-md p-5 border-2 border-foreground/15"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-3">
              {editing.image_url && (
                <img
                  src={editing.image_url}
                  referrerPolicy="no-referrer"
                  alt=""
                  className="size-14 rounded-full ring-2 ring-foreground/15 object-cover"
                />
              )}
              <div>
                <div className="font-black">{editing.name}</div>
                <div className="text-xs text-muted-foreground">
                  {POSITIONS.find((x) => x.value === editing.position)?.label ?? editing.position}
                </div>
              </div>
            </div>
            <div className="space-y-3">
              <div>
                <Label>Club</Label>
                <select
                  value={editClub}
                  onChange={(e) => setEditClub(e.target.value)}
                  className="w-full h-10 rounded-md border-2 border-input bg-background px-3 text-sm"
                >
                  <option value="">— sin club —</option>
                  {clubs.map((c) => (
                    <option key={c.club_id} value={c.club_id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Valor de mercado (€)</Label>
                <Input
                  type="number"
                  min={0}
                  step={100000}
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                />
              </div>
            </div>
            {editing.club_id != null && (
              <Button
                variant="outline"
                className="w-full mt-4"
                onClick={() => releasePlayer(editing)}
                disabled={busy}
              >
                <LogOut className="size-4 mr-1" /> Liberar (dejar sin club)
              </Button>
            )}
            <div className="flex gap-2 mt-3">
              <Button
                onClick={saveEdit}
                disabled={busy}
                className="flex-1 bg-foreground text-background hover:bg-foreground/90"
              >
                <Save className="size-4" /> Guardar
              </Button>
              {editing.custom ? (
                <Button
                  variant="outline"
                  className="text-destructive"
                  onClick={() => deleteCustom(editing.player_id)}
                  disabled={busy}
                >
                  <Trash2 className="size-4" /> Eliminar
                </Button>
              ) : overrides[editing.player_id] ? (
                <Button
                  variant="outline"
                  onClick={() => resetPlayer(editing.player_id)}
                  disabled={busy}
                >
                  <RotateCcw className="size-4" /> Resetear
                </Button>
              ) : null}
              <Button variant="ghost" onClick={() => setEditing(null)}>
                Cancelar
              </Button>
            </div>
          </Card>
        </div>
      )}

      {adding && (
        <AddPlayerDialog
          clubs={clubs}
          onClose={() => setAdding(false)}
          onCreated={(p) => {
            setCustoms((list) => [p, ...list]);
            setAdding(false);
          }}
        />
      )}
    </div>
  );
}

function AddPlayerDialog({
  clubs,
  onClose,
  onCreated,
}: {
  clubs: Club[];
  onClose: () => void;
  onCreated: (p: Player) => void;
}) {
  const [name, setName] = useState("");
  const [club, setClub] = useState("");
  const [position, setPosition] = useState("Midfield");
  const [value, setValue] = useState("1000000");
  const [image, setImage] = useState("");
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (!name.trim()) {
      alert("Pon un nombre.");
      return;
    }
    setBusy(true);
    const clubId = club ? Number(club) : null;
    const clubName = clubs.find((c) => c.club_id === clubId)?.name ?? null;
    const { data, error } = await supabase
      .from("custom_players")
      .insert({
        name: name.trim(),
        club_id: clubId,
        club_name: clubName,
        position,
        value: value ? Number(value) : null,
        image_url: image.trim() || null,
      })
      .select()
      .single();
    setBusy(false);
    if (error) {
      alert(error.message);
      return;
    }
    onCreated({ ...(data as Player), custom: true });
  };

  return (
    <div className="fixed inset-0 bg-black/60 grid place-items-center z-50 p-4" onClick={onClose}>
      <Card
        className="w-full max-w-md p-5 border-2 border-foreground/15"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-black text-lg">Añadir jugador</h2>
          <button onClick={onClose}>
            <X className="size-5 text-muted-foreground" />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <Label>Nombre</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre del jugador"
              autoFocus
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Posición</Label>
              <select
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                className="w-full h-10 rounded-md border-2 border-input bg-background px-3 text-sm"
              >
                {POSITIONS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Valor (€)</Label>
              <Input
                type="number"
                min={0}
                step={100000}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </div>
          </div>
          <div>
            <Label>Club</Label>
            <select
              value={club}
              onChange={(e) => setClub(e.target.value)}
              className="w-full h-10 rounded-md border-2 border-input bg-background px-3 text-sm"
            >
              <option value="">— sin club —</option>
              {clubs.map((c) => (
                <option key={c.club_id} value={c.club_id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label>URL de foto (opcional)</Label>
            <Input
              value={image}
              onChange={(e) => setImage(e.target.value)}
              placeholder="https://…"
            />
          </div>
        </div>
        <div className="flex gap-2 mt-5">
          <Button
            onClick={create}
            disabled={busy}
            className="flex-1 bg-brand-green text-white hover:bg-brand-green-strong"
          >
            <Plus className="size-4" /> Crear jugador
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </Card>
    </div>
  );
}
