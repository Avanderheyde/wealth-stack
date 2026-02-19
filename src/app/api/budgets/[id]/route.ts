import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  getDb().prepare("DELETE FROM budgets WHERE id = ?").run(id);
  return NextResponse.json({ data: { success: true } });
}
