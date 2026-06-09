import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Brand, LogoMark } from "@/components/Logo";
import { Plus, Swords, Copy, Pencil, Trash2, FolderOpen, LogIn, Trophy } from "lucide-react";
import { crestUrl, cleanClubName } from "@/lib/players";
import {
  listPlans,
  duplicatePlan,
  renamePlan,
  deletePlan,
  getSessionUserId,
  type Plan,
} from "@/lib/plans";

export const Route = createFileRoute("/library")({
  head: () => ({ meta: [{ title: "Biblioteca · Schema" }] }),
  component: LibraryPage,
});

function LibraryPage() {
  const navigate = useNavigate();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    try {
      setPlans(await listPlans());
    } catch {
      setPlans([]);
    }
    setLoading(false);
  };

  useEffect(() => {
    (async () => {
      const uid = await getSessionUserId();
      setAuthed(!!uid);
      if (uid) refresh();
      else setLoading(false);
    })();
  }, []);

  const onDuplicate = async (p: Plan) => {
    setBusy(true);
    try {
      await duplicatePlan(p);
      await refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  };

  const onRename = async (p: Plan) => {
    const name = prompt("Nuevo nombre", p.name);
    if (!name || !name.trim()) return;
    setBusy(true);
    try {
      await renamePlan(p.id, name.trim());
      await refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (p: Plan) => {
    if (!confirm(`¿Borrar "${p.name}"?`)) return;
    setBusy(true);
    try {
      await deletePlan(p.id);
      await refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  };

  if (authed === false) {
    return (
      <Shell>
        <div className="grid place-items-center py-20">
          <Card className="max-w-sm w-full p-6 text-center border-2 border-foreground/15">
            <LogoMark className="size-12 mx-auto" />
            <h1 className="mt-3 text-xl font-black">Inicia sesión</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Necesitas una cuenta para guardar y abrir tus plantillas.
            </p>
            <Link to="/auth" search={{ redirect: "/library" }}>
              <Button className="mt-4 w-full bg-foreground text-background hover:bg-foreground/90">
                <LogIn className="size-4 mr-1" /> Entrar
              </Button>
            </Link>
          </Card>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex items-end justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="text-xs uppercase tracking-widest text-brand-green font-semibold">
            Biblioteca
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">Tus plantillas</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Planes de club y onces libres guardados.
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/build" search={{ planId: undefined }}>
            <Button variant="outline" size="sm">
              <Plus className="size-4 mr-1" /> Nuevo once
            </Button>
          </Link>
          <Link to="/versus" search={{ a: undefined, b: undefined }}>
            <Button size="sm" className="bg-brand-green text-white hover:bg-brand-green-strong">
              <Trophy className="size-4 mr-1" /> 1v1
            </Button>
          </Link>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground py-12 text-center">Cargando…</p>
      ) : plans.length === 0 ? (
        <Card className="p-10 text-center border-2 border-dashed">
          <p className="text-muted-foreground">Todavía no tienes plantillas guardadas.</p>
          <Link to="/build" search={{ planId: undefined }}>
            <Button className="mt-4 bg-foreground text-background hover:bg-foreground/90">
              <Plus className="size-4 mr-1" /> Crear un once
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="grid gap-3">
          {plans.map((p) => (
            <Card
              key={p.id}
              className={`p-3 flex items-center gap-3 border-2 ${busy ? "opacity-60" : ""}`}
            >
              {p.kind === "club_plan" && p.club_id ? (
                <img
                  src={crestUrl(p.club_id)}
                  alt=""
                  className="size-12 object-contain shrink-0"
                  onError={(e) => ((e.target as HTMLImageElement).style.visibility = "hidden")}
                />
              ) : (
                <div className="size-12 grid place-items-center shrink-0">
                  <LogoMark className="size-9" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="font-bold truncate">{p.name}</div>
                <div className="text-xs text-muted-foreground truncate">
                  <span
                    className={`inline-block rounded px-1.5 py-0.5 mr-1 text-[10px] font-bold uppercase tracking-wider ${p.kind === "free_xi" ? "bg-brand-green text-white" : "bg-cream text-brand"}`}
                  >
                    {p.kind === "free_xi" ? "Once libre" : "Plan de club"}
                  </span>
                  {p.kind === "club_plan" && p.club_name ? `${cleanClubName(p.club_name)} · ` : ""}
                  {p.formation} · {new Date(p.created_at).toLocaleDateString("es-ES")}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  size="sm"
                  className="bg-brand-green text-white hover:bg-brand-green-strong"
                  onClick={() => navigate({ to: "/versus", search: { a: p.id, b: undefined } })}
                  title="Enfrentar en 1v1"
                >
                  <Swords className="size-4" />{" "}
                  <span className="hidden sm:inline ml-1">Enfrentar</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate({ to: "/build", search: { planId: p.id } })}
                  title="Abrir"
                >
                  <FolderOpen className="size-4" />{" "}
                  <span className="hidden sm:inline ml-1">Abrir</span>
                </Button>
                <Button size="icon" variant="ghost" onClick={() => onDuplicate(p)} title="Duplicar">
                  <Copy className="size-4" />
                </Button>
                <Button size="icon" variant="ghost" onClick={() => onRename(p)} title="Renombrar">
                  <Pencil className="size-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => onDelete(p)}
                  title="Borrar"
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </Shell>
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
          <span className="font-semibold text-sm">Biblioteca</span>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 mt-6">{children}</main>
    </div>
  );
}
