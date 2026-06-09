// Shared squad data + helpers used by the club planner, the free-XI builder and 1v1.
import { supabase } from "@/integrations/supabase/client";

export type Club = {
  club_id: number;
  name: string;
  squad_size?: number;
  stadium_name?: string;
  league?: string;
};

export type Player = {
  player_id: number;
  name: string;
  club_id: number | null;
  club_name: string | null;
  position: string | null;
  sub_position?: string | null;
  date_of_birth?: string | null;
  country?: string | null;
  image_url: string | null;
  value: number | null;
  peak_value?: number | null;
  foot?: string | null;
  height_in_cm?: number | null;
  custom?: boolean;
};

export type FormationKey = "4-3-3" | "4-4-2" | "4-2-3-1" | "3-5-2" | "3-4-3" | "5-3-2";
export type Slot = "GK" | "DEF" | "MID" | "ATT";

export const FORMATION_LIST: FormationKey[] = [
  "4-3-3",
  "4-4-2",
  "4-2-3-1",
  "3-5-2",
  "3-4-3",
  "5-3-2",
];

export const FORMATION_SLOTS: Record<FormationKey, Slot[]> = {
  "4-3-3": ["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "ATT", "ATT", "ATT"],
  "4-4-2": ["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "ATT", "ATT"],
  "4-2-3-1": ["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "MID", "ATT"],
  "3-5-2": ["GK", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "MID", "ATT", "ATT"],
  "3-4-3": ["GK", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "ATT", "ATT", "ATT"],
  "5-3-2": ["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "ATT", "ATT"],
};

// 11 positions per formation as % x/y. y=92 → GK abajo, y≈20 → atacantes arriba.
export const FORMATIONS: Record<FormationKey, { x: number; y: number }[]> = {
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

export const bucketOf = (p: Player): Slot | "X" => {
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

export const SLOT_LABEL: Record<Slot, string> = {
  GK: "Portero",
  DEF: "Defensa",
  MID: "Centrocampista",
  ATT: "Delantero",
};

export const crestUrl = (id: number) => `https://tmssl.akamaized.net/images/wappen/head/${id}.png`;

export const cleanClubName = (n: string | null | undefined) =>
  (n ?? "")
    .replace(
      /\s+(Football Club|Fußball|S\.?A\.?D\.?|S\.p\.A\.|Club de Fútbol|Club Atlético de|Futbol Club|Sport Lisboa e)\b.*$/i,
      "",
    )
    .replace(/\s+S\.?A\.?D\.?$/i, "")
    .trim() ||
  (n ?? "");

export const lastName = (name: string) => {
  const parts = name.split(" ");
  return parts[parts.length - 1];
};

export const ageOf = (dob: string | null | undefined) => {
  if (!dob) return null;
  const d = new Date(dob);
  if (isNaN(d.getTime())) return null;
  return Math.floor((Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000));
};

export const fmt = (n: number) =>
  new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n || 0);

// Loads clubs + players (with admin overrides and custom players merged in).
export async function loadPool(): Promise<{ clubs: Club[]; players: Player[] }> {
  const [c, p, ov, cp] = await Promise.all([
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
  ]);
  const clubs = (c as Club[]).sort((a, b) => a.name.localeCompare(b.name));
  const plist = p as Player[];
  const overrides =
    (ov as { data: Array<Partial<Player> & { player_id: number }> | null }).data ?? [];
  const omap = new Map(overrides.map((o) => [o.player_id, o] as const));
  const merged = plist.map((pl) => {
    const o = omap.get(pl.player_id);
    if (!o) return pl;
    return {
      ...pl,
      // Override wins, including null → "liberado" (sin club).
      club_id: o.club_id ?? null,
      club_name: o.club_name ?? null,
      value: o.value ?? pl.value,
    };
  });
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
  return { clubs, players: [...merged, ...customs] };
}
