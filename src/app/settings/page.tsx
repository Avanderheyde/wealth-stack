"use client";
import { useEffect, useState, useCallback } from "react";
import { api } from "@/lib/api";
import { PlaidLinkButton } from "@/components/PlaidLink";

export default function SettingsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [syncStatus, setSyncStatus] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatIcon, setNewCatIcon] = useState("");
  const [newCatColor, setNewCatColor] = useState("#3b82f6");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editIcon, setEditIcon] = useState("");
  const [editColor, setEditColor] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      api.getPlaidItems().then((r) => setItems(r.data)),
      api.getSyncStatus().then((r) => setSyncStatus(r.data)),
      api.getCategories().then((r) => setCategories(r.data)),
    ])
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleUnlink = async (id: string) => {
    await api.deletePlaidItem(id);
    load();
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      await api.triggerSync();
    } catch {
      // may fail if no items linked
    }
    setSyncing(false);
    load();
  };

  const handleAddCategory = async () => {
    if (!newCatName.trim()) return;
    await api.createCategory({
      name: newCatName.trim(),
      icon: newCatIcon || "📁",
      color: newCatColor,
    });
    setNewCatName("");
    setNewCatIcon("");
    setNewCatColor("#3b82f6");
    load();
  };

  const handleEditCategory = async (id: number) => {
    await api.updateCategory(id, {
      name: editName,
      icon: editIcon,
      color: editColor,
    });
    setEditingId(null);
    load();
  };

  const handleDeleteCategory = async (id: number) => {
    await api.deleteCategory(id);
    load();
  };

  const startEdit = (cat: any) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditIcon(cat.icon);
    setEditColor(cat.color);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-500">
        Loading...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>

      {/* Linked Institutions */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-6">
        <h2 className="text-lg font-semibold mb-4">Linked Institutions</h2>
        {items.length > 0 ? (
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {items.map((item: any) => (
              <div
                key={item.id}
                className="flex items-center justify-between py-3"
              >
                <div>
                  <p className="text-sm font-medium">
                    {item.institution_name}
                  </p>
                  <p className="text-xs text-gray-500">
                    Last synced:{" "}
                    {item.last_synced_at
                      ? new Date(item.last_synced_at).toLocaleString()
                      : "Never"}
                  </p>
                </div>
                <button
                  onClick={() => handleUnlink(item.id)}
                  className="px-3 py-1.5 text-sm rounded-lg border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950 transition-colors"
                >
                  Unlink
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500 text-sm">No institutions linked.</p>
        )}
      </div>

      {/* Sync */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Sync</h2>
          <button
            onClick={handleSync}
            disabled={syncing}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {syncing ? "Syncing..." : "Sync Now"}
          </button>
        </div>
        {syncStatus.length > 0 ? (
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {syncStatus.map((s: any) => (
              <div key={s.id} className="py-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">{s.institution_name}</p>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      s.last_status === "success"
                        ? "bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300"
                        : s.last_status === "error"
                          ? "bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-300"
                          : "bg-gray-100 dark:bg-gray-800 text-gray-500"
                    }`}
                  >
                    {s.last_status ?? "No sync"}
                  </span>
                </div>
                {s.last_synced_at && (
                  <p className="text-xs text-gray-500 mt-1">
                    Last sync: {new Date(s.last_synced_at).toLocaleString()}
                    {s.txns_added != null &&
                      ` | +${s.txns_added} / ~${s.txns_modified} / -${s.txns_removed}`}
                  </p>
                )}
                {s.last_error && (
                  <p className="text-xs text-red-500 mt-1">{s.last_error}</p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500 text-sm">No sync history.</p>
        )}
      </div>

      {/* Add Account */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-6">
        <h2 className="text-lg font-semibold mb-4">Add Account</h2>
        <PlaidLinkButton onSuccess={load} />
      </div>

      {/* Categories */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-6">
        <h2 className="text-lg font-semibold mb-4">Categories</h2>

        {/* Category list */}
        <div className="divide-y divide-gray-100 dark:divide-gray-800 mb-6">
          {categories.map((cat: any) => (
            <div key={cat.id} className="py-3">
              {editingId === cat.id ? (
                <div className="flex flex-wrap gap-2 items-end">
                  <input
                    type="text"
                    value={editIcon}
                    onChange={(e) => setEditIcon(e.target.value)}
                    className="px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm w-16"
                    placeholder="Icon"
                  />
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm flex-1 min-w-[120px]"
                  />
                  <input
                    type="color"
                    value={editColor}
                    onChange={(e) => setEditColor(e.target.value)}
                    className="w-9 h-9 rounded cursor-pointer border border-gray-200 dark:border-gray-700"
                  />
                  <button
                    onClick={() => handleEditCategory(cat.id)}
                    className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => setEditingId(null)}
                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-sm hover:bg-gray-100 dark:hover:bg-gray-800"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full inline-block"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="text-sm">
                      {cat.icon} {cat.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => startEdit(cat)}
                      className="text-gray-400 hover:text-gray-100 text-sm transition-colors"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteCategory(cat.id)}
                      className="text-gray-400 hover:text-red-500 text-sm transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {categories.length === 0 && (
            <p className="text-gray-500 text-sm py-3">No categories yet.</p>
          )}
        </div>

        {/* Add category form */}
        <div className="flex flex-wrap gap-2 items-end pt-4 border-t border-gray-200 dark:border-gray-800">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Icon</label>
            <input
              type="text"
              value={newCatIcon}
              onChange={(e) => setNewCatIcon(e.target.value)}
              placeholder="📁"
              className="px-2 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm w-16"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Name</label>
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Category name"
              className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Color</label>
            <input
              type="color"
              value={newCatColor}
              onChange={(e) => setNewCatColor(e.target.value)}
              className="w-9 h-9 rounded cursor-pointer border border-gray-200 dark:border-gray-700"
            />
          </div>
          <button
            onClick={handleAddCategory}
            disabled={!newCatName.trim()}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            Add Category
          </button>
        </div>
      </div>
    </div>
  );
}
