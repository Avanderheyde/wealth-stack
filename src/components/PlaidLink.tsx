"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

declare global {
  interface Window {
    Plaid: any;
  }
}

export function PlaidLinkButton({ onSuccess }: { onSuccess: () => void }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://cdn.plaid.com/link/v2/stable/link-initialize.js";
    script.onload = () => setReady(true);
    document.body.appendChild(script);
    return () => {
      document.body.removeChild(script);
    };
  }, []);

  const handleClick = useCallback(async () => {
    const { data } = await api.createLinkToken();
    const handler = window.Plaid.create({
      token: data.link_token,
      onSuccess: async (public_token: string) => {
        await api.exchangeToken(public_token);
        onSuccess();
      },
    });
    handler.open();
  }, [onSuccess]);

  return (
    <button
      onClick={handleClick}
      disabled={!ready}
      className="px-6 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50"
    >
      Link Bank Account
    </button>
  );
}
