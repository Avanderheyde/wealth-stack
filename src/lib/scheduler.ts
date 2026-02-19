import cron, { type ScheduledTask } from "node-cron";
import { syncAll } from "./sync";

let task: ScheduledTask | null = null;

export function startScheduler() {
  const intervalMinutes = Math.max(1, Math.min(parseInt(process.env.SYNC_INTERVAL_MINUTES ?? "60", 10), 1440));
  if (task) task.stop();

  let cronExpr: string;
  if (intervalMinutes <= 59) {
    cronExpr = `*/${intervalMinutes} * * * *`;
  } else {
    // For intervals >= 60 minutes, convert to hours
    const hours = Math.max(1, Math.round(intervalMinutes / 60));
    cronExpr = `0 */${hours} * * *`;
  }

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
