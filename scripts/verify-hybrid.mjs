// verify-hybrid.mjs — a programmed gate for the Quantum Pass proof.
//
// Usage: node scripts/verify-hybrid.mjs <TX_HASH> [rest-base-url]
//
// Fetches the transaction from the public QoreChain testnet REST endpoint
// and issues a PASS/FAIL verdict from the chain's own records:
//
// Native lane (e.g. the window-open transaction):
//   1. tx_response.code is 0 (the chain accepted the transaction)
//   2. a PQCHybridSignature extension is present and its ML-DSA-87
//      signature is exactly 4,627 bytes (FIPS 204, ML-DSA-87)
//   3. the events contain pqc_hybrid_verify with status "verified"
//
// EVM lane (e.g. a contract deployment): the transaction itself carries no
// PQCHybridSignature extension. Instead it must show a pqc_evm_window_used
// event, and the window it names (by opening height and account) is then
// fetched and must pass the three native-lane checks above.
//
// Exit code 0 on PASS, 1 on FAIL.

const hash = process.argv[2];
const base = process.argv[3] || "https://api-testnet.qore.host";

if (!hash) {
  console.error("usage: node scripts/verify-hybrid.mjs <TX_HASH> [rest-base-url]");
  process.exit(2);
}

function decodeAttr(v) {
  // Cosmos REST may return event attribute values plain or base64-encoded.
  if (typeof v !== "string") return v;
  if (v === "verified" || v === "status") return v;
  try {
    const d = Buffer.from(v, "base64").toString("utf8");
    if (/^[\x20-\x7e]+$/.test(d)) return d;
  } catch {}
  return v;
}

function eventAttrs(txr, type) {
  for (const ev of txr.events || []) {
    if (ev.type !== type) continue;
    const attrs = {};
    for (const a of ev.attributes || []) attrs[decodeAttr(a.key)] = decodeAttr(a.value);
    return attrs;
  }
  return null;
}

function findHybridExtensions(node, out = []) {
  if (node && typeof node === "object") {
    const t = node["@type"] || node.type_url || node.type || "";
    if (typeof t === "string" && t.includes("PQCHybridSignature")) out.push(node);
    for (const v of Object.values(node)) findHybridExtensions(v, out);
  }
  return out;
}

function longestBase64(node) {
  let best = "";
  if (typeof node === "string") {
    if (/^[A-Za-z0-9+/=]{100,}$/.test(node) && node.length > best.length) best = node;
  } else if (node && typeof node === "object") {
    for (const v of Object.values(node)) {
      const c = longestBase64(v);
      if (c.length > best.length) best = c;
    }
  }
  return best;
}

async function fetchTx(h) {
  const res = await fetch(`${base}/cosmos/tx/v1beta1/txs/${h}`);
  if (!res.ok) throw new Error(`REST endpoint answered HTTP ${res.status} for ${h}`);
  return res.json();
}

// The three native-lane checks. Returns true when all pass.
function checkNative(label, data) {
  const txr = data.tx_response || {};
  const checks = [];

  checks.push([`${label}: tx accepted (code 0)`, txr.code === 0, `code=${txr.code}`]);

  const exts = findHybridExtensions(data.tx || data);
  let sigLen = 0;
  for (const e of exts) {
    const b64 = longestBase64(e);
    if (b64) sigLen = Math.max(sigLen, Buffer.from(b64, "base64").length);
  }
  checks.push([
    `${label}: PQCHybridSignature extension present, ML-DSA-87 signature 4,627 bytes`,
    exts.length > 0 && sigLen === 4627,
    exts.length ? `extensions=${exts.length}, longest signature=${sigLen} bytes` : "extension not found",
  ]);

  const attrs = eventAttrs(txr, "pqc_hybrid_verify");
  checks.push([
    `${label}: pqc_hybrid_verify event with status verified`,
    !!attrs && attrs.status === "verified",
    "",
  ]);

  let pass = true;
  for (const [name, ok, detail] of checks) {
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` (${detail})` : ""}`);
    if (!ok) pass = false;
  }
  return pass;
}

let data;
try {
  data = await fetchTx(hash);
} catch (e) {
  console.error(`FAIL  ${e.message}`);
  process.exit(1);
}

if (checkNative("tx", data)) {
  console.log("VERDICT: PASS — hybrid signature verified on chain");
  process.exit(0);
}

// EVM lane: follow the window reference.
const txr = data.tx_response || {};
const win = eventAttrs(txr, "pqc_evm_window_used");
if (win && win.window_open_height && win.address) {
  console.log(
    `INFO  EVM-lane tx authorised by the window opened at height ${win.window_open_height} for ${win.address}; verifying that window-opening tx`,
  );
  const q = encodeURIComponent(`tx.height=${win.window_open_height} AND message.sender='${win.address}'`);
  const res = await fetch(`${base}/cosmos/tx/v1beta1/txs?query=${q}`);
  const list = await res.json();
  const openHash = list.tx_responses?.[0]?.txhash;
  if (openHash) {
    const openData = await fetchTx(openHash);
    if (checkNative(`window-open tx ${openHash.slice(0, 12)}…`, openData)) {
      console.log("VERDICT: PASS — EVM tx authorised by a hybrid-verified window");
      process.exit(0);
    }
  } else {
    console.log("FAIL  window-opening tx not found at the referenced height");
  }
}

console.log("VERDICT: FAIL");
process.exit(1);
