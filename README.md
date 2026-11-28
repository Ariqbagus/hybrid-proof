# hybrid-proof

A Quantum Pass project for **Build Before Q-Day** (the QoreChain Developer
Fest), built on the Diana testnet.

**What it proves:** a smart contract deployed by an account whose authority
comes from a post-quantum hybrid signature (secp256k1 + ML-DSA-87), with the
proof checked by a small programmed gate that reads the chain's own records
and prints PASS or FAIL. No screenshots, no eyeballing: the verdict comes
from the transaction data itself.

## The proof, on chain

Account: `0x3C00eFd76cCa1829e98eCC339c23CA8C531f317c`
(`qor18sqwl4mvegvzn6vweseecg7233f37vtu3fnrtd`)

| Step | Transaction | What the chain recorded |
| --- | --- | --- |
| Register the ML-DSA-87 key | [89BA3D…B62A](https://explore.qore.network/tx/89BA3D1AFF8C034699112904CD4BCED3088DD0E2B07D7A744065E507EBC6B62A) | the account's post-quantum key registered |
| Open the EVM window | [C7BF0D…7362](https://explore.qore.network/tx/C7BF0DD5F544ABEF0967C6651A5632F8D23B8289F3593C2DAA10A1859FC77362) | a `PQCHybridSignature` extension holding a **4,627-byte ML-DSA-87 signature**, and a `pqc_hybrid_verify` event with status **verified** |
| Deploy Counter | [3F7DF8…5D1A](https://explore.qore.network/tx/3F7DF8BEA83F8E8D5D5EDBAFE0ED87F167BFA01855E13E4E88785AEB91D75D1A) | a `pqc_evm_window_used` event naming the window opened above |

Deployed contract: **Counter** at
`0xa6F02e12B3290bEE41e73846784CB7625Ee84F8d` (switch the explorer to Testnet).

Full hashes and heights are in [EVIDENCE.md](EVIDENCE.md).

## The gate

```sh
node scripts/verify-hybrid.mjs <TX_HASH>
```

For a native-lane transaction it checks three things from the public REST
endpoint: the transaction was accepted (code 0), a `PQCHybridSignature`
extension is present whose ML-DSA-87 signature is exactly 4,627 bytes, and
the events contain `pqc_hybrid_verify` with status `verified`.

An EVM-lane transaction carries no such extension; it is authorised by the
window instead. For those, the gate follows the `pqc_evm_window_used` event
to the window-opening transaction and applies the same three checks there.

The gate discriminates: run it on the classically signed registration
transaction above and it FAILs, as it should.

## How it works

QoreChain admits an EVM transaction only when the sender has a registered
ML-DSA-87 key and a live EVM authorisation window. Both are set up on the
native lane with hybrid-signed messages, so the secp256k1 key alone can
never authorise the deployment.

```sh
pnpm install
pnpm test              # 2 passing, on Hardhat's simulated network
pnpm window status     # account, PQC key, window
pnpm window register   # once per account
pnpm window open       # 600 blocks, 5 transactions
pnpm build
pnpm deploy:testnet    # Hardhat Ignition; wait ~10 s after opening the window
node scripts/verify-hybrid.mjs <deploy-or-open-tx-hash>
```

Setup details: put a throwaway key in `.env` (`PRIVATE_KEY`) and a PQC
recovery code (`QORE_PQC_RECOVERY_CODE`, create one with
`pnpm window recovery-code`); the account needs a little testnet QOR from
the faucet first. Never commit `.env`.

## Layout

```
contracts/Counter.sol          the contract
test/Counter.ts                tests (node:test + viem)
ignition/modules/Counter.ts    the deploy module
scripts/window.ts              the EVM window helper (pnpm window)
scripts/verify-hybrid.mjs      the verification gate described above
scripts/send.ts                a hybrid-signed QOR transfer helper
EVIDENCE.md                    the recorded proof
```

Built with the official `create-qorechain-dapp` Hardhat scaffold
(Hardhat 3, viem toolbox) for the QoreChain EVM (testnet chain id 9800,
RPC `https://evm-testnet.qore.host`).

## License

MIT, see [LICENSE](LICENSE).
