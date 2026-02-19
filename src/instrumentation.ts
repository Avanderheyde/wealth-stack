export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getDb } = await import("@/lib/db");
    const { startScheduler } = await import("@/lib/scheduler");
    getDb(); // ensure DB is initialized
    startScheduler();
    console.log("WealthStack: DB initialized, scheduler started");
  }
}
