# On-chain evidence — hybrid-proof (QoreChain Diana testnet)

Account: 0x3C00eFd76cCa1829e98eCC339c23CA8C531f317c (qor18sqwl4mvegvzn6vweseecg7233f37vtu3fnrtd)

| Step | Tx hash | Height | Proof |
| --- | --- | --- | --- |
| Register ML-DSA-87 key | 89BA3D1AFF8C034699112904CD4BCED3088DD0E2B07D7A744065E507EBC6B62A | 10902439 | key registered (classically signed, the one message the chain accepts that way) |
| Open EVM window | C7BF0DD5F544ABEF0967C6651A5632F8D23B8289F3593C2DAA10A1859FC77362 | 10902462 | PQCHybridSignature extension, ML-DSA-87 signature 4,627 bytes, pqc_hybrid_verify = verified |
| Deploy Counter | 3F7DF8BEA83F8E8D5D5EDBAFE0ED87F167BFA01855E13E4E88785AEB91D75D1A | 10902487 | MsgEthereumTx, event pqc_evm_window_used with window_open_height 10902462 |

Contract: Counter at 0xa6F02e12B3290bEE41e73846784CB7625Ee84F8d (EVM tx 0x6be494f34d4b3f2df207f886ffd4af2dcbfbcd1c425bd63e98e53e81bcc2e854)

Gate: `node scripts/verify-hybrid.mjs <hash>` PASSes the window-open tx
(native lane) and the deploy tx (via its window), and FAILs the classically
signed register tx, as it should.
