import cron, { type ScheduledTask } from "node-cron";
import { syncAll } from "./sync";

let task: ScheduledTask | null = null;

export function startScheduler() {
  const intervalMinutes = parseInt(process.env.SYNC_INTERVAL_MINUTES ?? "60", 10);
  const cronExpr = `*/${intervalMinutes} * * * *`;
  if (task) task.stop();

  task = cron.schedule(cronExpr, async () => {
    console.log("[WealthStack] Running scheduled sync...");
    try {
      const result = await syncAll();
      console.log("[WealthStack] Sync complete:", result);
    } catch (error) {
      console.error("[WealthStack] Sync failed:", error);
    }
  });

  console.log("[WealthStack] Scheduler started: syncing every " + intervalMinutes + " minutes");
}

export function stopScheduler() {
  if (task) { task.stop(); task = null; }
}
