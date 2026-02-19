"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { PlaidLinkButton } from "@/components/PlaidLink";

export default function SetupPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [passphrase, setPassphrase] = useState("");
  const [error, setError] = useState("");

  const handlePassphrase = async () => {
    if (passphrase.length < 8) {
      setError("Passphrase must be at least 8 characters");
      return;
    }
    try {
      await api.completeSetup(passphrase);
      setStep(2);
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="max-w-lg mx-auto mt-20">
      <h1 className="text-3xl font-bold mb-2">Welcome to WealthStack</h1>
      <p className="text-gray-500 dark:text-gray-400 mb-8">
        Your finances, your server, your data.
      </p>

      {step === 1 && (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">
            Step 1: Set Encryption Passphrase
          </h2>
          <p className="text-sm text-gray-500">
            This passphrase encrypts your bank credentials at rest.
          </p>
          <input
            type="password"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            placeholder="Enter a passphrase (8+ characters)"
            className="w-full px-4 py-2 border rounded-lg dark:bg-gray-900 dark:border-gray-700"
          />
          {error && <p className="text-red-500 text-sm">{error}</p>}
          <button
            onClick={handlePassphrase}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700"
          >
            Continue
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">
            Step 2: Get Your Plaid Keys
          </h2>
          <p className="text-sm text-gray-500">
            Sign up for free at{" "}
            <a
              href="https://dashboard.plaid.com/signup"
              target="_blank"
              className="text-blue-500 underline"
            >
              dashboard.plaid.com
            </a>
            . Set your PLAID_CLIENT_ID and PLAID_SECRET in SelfStack app config,
            then restart.
          </p>
          <button
            onClick={() => setStep(3)}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700"
          >
            I&apos;ve set my Plaid keys - Continue
          </button>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">
            Step 3: Link Your First Account
          </h2>
          <PlaidLinkButton onSuccess={() => router.push("/")} />
        </div>
      )}
    </div>
  );
}
