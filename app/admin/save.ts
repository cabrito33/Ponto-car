"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/supabase/admin";
import { parseVehicle } from "@/lib/vehicle-form";
export async function save(form: FormData) {
  const db = await requireAdmin();
  let args;
  try {
    args = parseVehicle(form);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const { error } = await db.rpc("save_vehicle", args);
  if (error)
    return {
      error:
        error.code === "40001"
          ? "Outra pessoa alterou esta viatura. Abra novamente a ficha antes de guardar."
          : "Não foi possível guardar. Verifique os dados e a ligação.",
    };
  revalidatePath("/stock", "layout");
  revalidatePath("/");
  revalidatePath("/selecionadas");
  return { id: args.target };
}
