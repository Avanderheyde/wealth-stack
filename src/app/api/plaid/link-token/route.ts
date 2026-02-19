import { NextResponse } from "next/server";
import { getPlaidClient, Products, CountryCode } from "@/lib/plaid";

export async function POST() {
  try {
    const client = getPlaidClient();
    const response = await client.linkTokenCreate({
      user: { client_user_id: "wealthstack-user" },
      client_name: "WealthStack",
      products: [Products.Transactions],
      country_codes: [CountryCode.Us],
      language: "en",
    });
    return NextResponse.json({ data: { link_token: response.data.link_token } });
  } catch (error: any) {
    return NextResponse.json({ error: error.response?.data?.error_message ?? error.message }, { status: 500 });
  }
}
