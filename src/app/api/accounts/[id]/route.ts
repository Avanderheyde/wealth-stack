import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json();
  const db = getDb();
  if (body.hidden !== undefined) db.prepare("UPDATE accounts SET hidden = ? WHERE id = ?").run(body.hidden ? 1 : 0, id);
  if (body.name !== undefined) db.prepare("UPDATE accounts SET name = ? WHERE id = ?").run(body.name, id);
  return NextResponse.json({ data: { success: true } });
}
