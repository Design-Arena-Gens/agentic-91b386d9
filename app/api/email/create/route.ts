import { NextRequest } from 'next/server';
import { createAccount } from '../../../../lib/mailtm';

export const dynamic = 'force-dynamic';

export async function POST(_req: NextRequest) {
  try {
    const { account, token } = await createAccount();
    return new Response(JSON.stringify({ address: account.address, token, accountId: account.id }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: 'Failed to create address' }), { status: 500 });
  }
}
