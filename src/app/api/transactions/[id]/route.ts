import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json();
  const db = getDb();
  if (body.category_id !== undefined) db.prepare("UPDATE transactions SET category_id = ? WHERE id = ?").run(body.category_id, id);
  if (body.notes !== undefined) db.prepare("UPDATE transactions SET notes = ? WHERE id = ?").run(body.notes, id);
  return NextResponse.json({ data: { success: true } });
}
