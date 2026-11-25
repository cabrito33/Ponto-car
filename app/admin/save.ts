"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/supabase/admin";
import { parseVehicle } from "@/lib/vehicle-form";
export async function save(_: string, form: FormData) {
  const db = await requireAdmin();
  let args;
  try {
    args = parseVehicle(form);
  } catch (e) {
    return (e as Error).message;
  }
  const { error } = await db.rpc("save_vehicle", args);
  if (error)
    return error.code === "40001"
      ? "Outra pessoa alterou esta viatura. Abra novamente a ficha antes de guardar."
      : "Não foi possível guardar. Verifique os dados e a ligação.";
  revalidatePath("/admin", "layout");
  revalidatePath("/", "layout");
  redirect("/admin/viaturas/" + args.target + "/editar?guardado=1");
}
