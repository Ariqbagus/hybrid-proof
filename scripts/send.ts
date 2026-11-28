/**
 * send.ts - send QOR from the project account to another testnet address.
 *
 * Usage: pnpm tsx --env-file=.env scripts/send.ts <qor1-address> <amount-uqor>
 *
 * Signs hybrid (the account has a registered ML-DSA-87 key) using the same
 * EthNativeSigner path as scripts/window.ts. Testnet only.
 */
import { StargateClient } from "@cosmjs/stargate";
import {
  EthNativeSigner,
  isValidRecoveryCode,
  unifiedAccountFromSeed,
  type UnifiedAccount,
} from "@qorechain/sdk";

const REST = "https://api-testnet.qore.host";
const RPC = "https://rpc-testnet.qore.host";
const CHAIN_ID = "qorechain-diana";
const FEE = { amount: [{ denom: "uqor", amount: "100000" }], gas: "800000" };

async function account(): Promise<UnifiedAccount> {
  const key = process.env.PRIVATE_KEY?.trim();
  const recoveryCode = process.env.QORE_PQC_RECOVERY_CODE?.trim();
  if (!key || !recoveryCode || !isValidRecoveryCode(recoveryCode)) {
    throw new Error("PRIVATE_KEY and a valid QORE_PQC_RECOVERY_CODE must be set in .env");
  }
  return unifiedAccountFromSeed(Uint8Array.from(Buffer.from(key.slice(2), "hex")), { recoveryCode });
}

async function accountSequence(address: string): Promise<{ accountNumber: bigint; sequence: bigint }> {
  const res = await fetch(`${REST}/cosmos/auth/v1beta1/accounts/${address}`);
  if (!res.ok) throw new Error(`account query failed: HTTP ${res.status}`);
  const body = (await res.json()) as { account?: Record<string, unknown> };
  const acc = (body.account?.base_account ?? body.account ?? {}) as Record<string, string>;
  return { accountNumber: BigInt(acc.account_number ?? "0"), sequence: BigInt(acc.sequence ?? "0") };
}

const [to, amount] = process.argv.slice(2);
if (!/^qor1[0-9a-z]+$/.test(to ?? "") || !/^[0-9]+$/.test(amount ?? "")) {
  console.error("usage: send.ts <qor1-address> <amount-uqor>");
  process.exit(2);
}

const acc = await account();
const { accountNumber, sequence } = await accountSequence(acc.cosmos);
const signer = new EthNativeSigner(acc, { signMode: "hybrid", rest: REST });
const transport = await StargateClient.connect(RPC);
try {
  const res = await signer.signAndBroadcast(transport, {
    chainId: CHAIN_ID,
    accountNumber,
    sequence,
    fee: FEE,
    messages: [
      {
        typeUrl: "/cosmos.bank.v1beta1.MsgSend",
        value: { fromAddress: acc.cosmos, toAddress: to, amount: [{ denom: "uqor", amount }] },
      },
    ],
  });
  console.log(`sent ${amount} uqor to ${to}: ${res.transactionHash} (code ${res.code})`);
  if (res.code !== 0) process.exitCode = 1;
} finally {
  transport.disconnect();
}
