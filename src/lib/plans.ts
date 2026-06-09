// Saved squads (club plans + free XIs) stored in Supabase, owned per user (RLS).
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import type { FormationKey, Player } from "@/lib/players";

export type PlanKind = "club_plan" | "free_xi";

// Minimal player snapshot stored inside a plan so it can be displayed without re-fetching.
export type PlanPlayer = {
  player_id: number;
  name: string;
  club_name: string | null;
  position: string | null;
  image_url: string | null;
  value: number | null;
  date_of_birth: string | null;
};

export type PlanData = {
  formation: FormationKey;
  starters: (PlanPlayer | null)[];
  bench?: PlanPlayer[];
  starId?: number | null;
  captainId?: number | null;
};

export type Plan = {
  id: string;
  user_id: string;
  name: string;
  kind: PlanKind;
  club_id: number | null;
  club_name: string | null;
  formation: string;
  data: PlanData;
  created_at: string;
  updated_at: string;
};

export const toPlanPlayer = (p: Player): PlanPlayer => ({
  player_id: p.player_id,
  name: p.name,
  club_name: p.club_name,
  position: p.position,
  image_url: p.image_url,
  value: p.value ?? null,
  date_of_birth: p.date_of_birth ?? null,
});

export async function getSessionUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

export async function listPlans(): Promise<Plan[]> {
  const { data, error } = await supabase
    .from("plans")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Plan[];
}

export async function getPlan(id: string): Promise<Plan | null> {
  const { data, error } = await supabase.from("plans").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as unknown as Plan) ?? null;
}

export async function createPlan(input: {
  name: string;
  kind: PlanKind;
  club_id?: number | null;
  club_name?: string | null;
  formation: FormationKey;
  data: PlanData;
}): Promise<Plan> {
  const userId = await getSessionUserId();
  if (!userId) throw new Error("No hay sesión");
  const { data, error } = await supabase
    .from("plans")
    .insert({
      user_id: userId,
      name: input.name,
      kind: input.kind,
      club_id: input.club_id ?? null,
      club_name: input.club_name ?? null,
      formation: input.formation,
      data: input.data as unknown as Json,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as unknown as Plan;
}

export async function renamePlan(id: string, name: string): Promise<void> {
  const { error } = await supabase
    .from("plans")
    .update({ name, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deletePlan(id: string): Promise<void> {
  const { error } = await supabase.from("plans").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function duplicatePlan(plan: Plan): Promise<Plan> {
  return createPlan({
    name: `${plan.name} (copia)`,
    kind: plan.kind,
    club_id: plan.club_id,
    club_name: plan.club_name,
    formation: plan.formation as FormationKey,
    data: plan.data,
  });
}
