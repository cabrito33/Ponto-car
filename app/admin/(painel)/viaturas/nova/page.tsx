import { randomUUID } from "node:crypto";
import { Editor } from "../../../Editor";
import { requireAdmin } from "@/lib/supabase/admin";
export default async function NewVehicle() {
  const db = await requireAdmin();
  const f = await db.from("features").select("name").order("name");
  if (f.error) throw Error();
  return (
    <>
      <h1>Adicionar viatura</h1>
      <Editor
        id={randomUUID()}
        features={f.data.map((x) => x.name)}
        selected={[]}
      />
    </>
  );
}
