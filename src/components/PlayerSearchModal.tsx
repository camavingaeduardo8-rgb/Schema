import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, X } from "lucide-react";
import { ageOf, fmt, type Player } from "@/lib/players";

const POSITIONS = [
  { value: "all", label: "Todas" },
  { value: "Goalkeeper", label: "Porteros" },
  { value: "Defender", label: "Defensas" },
  { value: "Midfield", label: "Centrocampistas" },
  { value: "Attack", label: "Delanteros" },
];

// Same filters as the transfer market: name, position, max price.
export function PlayerSearchModal({
  pool,
  title = "Buscar jugador",
  presetPosition = "all",
  excludeIds,
  onPick,
  onClose,
}: {
  pool: Player[];
  title?: string;
  presetPosition?: string;
  excludeIds?: Set<number>;
  onPick: (p: Player) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [position, setPosition] = useState(presetPosition);
  const [maxPrice, setMaxPrice] = useState<number | "">("");

  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q.trim().toLowerCase()), 150);
    return () => clearTimeout(t);
  }, [q]);

  // Pre-sorted by value (desc) once, so filtering can stop at 60 matches without re-sorting.
  const indexed = useMemo(() => {
    const arr = pool.map((p) => ({ p, nl: p.name.toLowerCase() }));
    arr.sort((a, b) => (b.p.value ?? 0) - (a.p.value ?? 0));
    return arr;
  }, [pool]);

  const filtered = useMemo(() => {
    const term = qDebounced;
    const priceLimit = maxPrice === "" ? null : maxPrice;
    const out: Player[] = [];
    for (const it of indexed) {
      const p = it.p;
      if (excludeIds && excludeIds.has(p.player_id)) continue;
      if (position !== "all" && p.position !== position) continue;
      if (priceLimit !== null && (p.value ?? 0) > priceLimit) continue;
      if (term && !it.nl.includes(term)) continue;
      out.push(p);
      if (out.length >= 60) break;
    }
    return out;
  }, [indexed, qDebounced, position, maxPrice, excludeIds]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 grid place-items-end sm:place-items-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-background shadow-2xl ring-1 ring-black/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 pb-2">
          <h2 className="font-black text-lg">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-full p-1.5 hover:bg-muted"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="px-4 pb-3 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Nombre del jugador…"
              className="pl-9 h-10 rounded-full"
            />
          </div>
          <select
            value={position}
            onChange={(e) => setPosition(e.target.value)}
            className="h-10 rounded-full border-2 border-input bg-background px-3 text-sm"
          >
            {POSITIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          <Input
            type="number"
            placeholder="Precio máx (€)"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value === "" ? "" : Number(e.target.value))}
            className="h-10 w-full sm:w-36 rounded-full"
          />
        </div>
        <div className="flex-1 overflow-auto px-4 pb-4 space-y-2">
          <p className="text-xs text-muted-foreground">{filtered.length} resultados</p>
          {filtered.map((p) => {
            const age = ageOf(p.date_of_birth);
            return (
              <button
                key={p.player_id}
                onClick={() => onPick(p)}
                className="w-full flex items-center gap-3 rounded-xl border p-2 text-left hover:border-brand-green hover:bg-accent transition-colors"
              >
                {p.image_url ? (
                  <img
                    src={p.image_url}
                    alt={p.name}
                    referrerPolicy="no-referrer"
                    className="size-11 rounded-full object-cover bg-muted ring-1 ring-border"
                  />
                ) : (
                  <div className="size-11 rounded-full bg-muted ring-1 ring-border" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{p.name}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {p.club_name ?? "Sin club"} · {p.sub_position || p.position}
                    {age != null && ` · ${age}a`}
                  </div>
                </div>
                <span className="text-sm font-medium shrink-0">{fmt(p.value ?? 0)}</span>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-8">Sin resultados</p>
          )}
        </div>
      </div>
    </div>
  );
}
