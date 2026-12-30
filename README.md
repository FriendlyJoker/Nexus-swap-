# Nexus Swap

Trade wrapped NOCK against USDC on Base, inspect a transaction or follow a native Nockchain deposit through its Base mint.

**Experimental mainnet software.** A wallet confirmation can move real funds or grant spending rights. This release has not been independently audited. Testing used a disposable Base fork. No live trade or bridge deposit was made during development.

## Trade on Base

1. Enter what you want to spend. Use the arrows to reverse the pair. The displayed estimate comes from one Aerodrome pool. Expand **Exact output** to see every digit.
2. Choose your slippage tolerance. The minimum is the estimated output multiplied by the remaining fraction after tolerance and rounded down to the smallest output unit. The direct swap encodes this minimum in the transaction. Pool fees are included. You pay network fees in ETH.
3. Connect an injected Ethereum wallet in a browser or a wallet's in-app browser. Select Base when prompted. Balance shortcuts use the connected account's current token balance.
4. Select **Review transaction**. Check the full wallet, token, router, amount and action. Insufficient nonzero allowances must be reset to zero first. A new approval is limited to the input amount. Each permission change requires a separate wallet confirmation and consumes gas. An existing larger allowance remains in force until spent or revoked.
5. After any approval, request a new quote and review the swap separately. Output goes to the same connected account. Verify the minimum, contract and ETH fee in the wallet. Cancelling an unsigned swap leaves previous approvals in place.
6. Inspect the receipt. Inclusion can precede finality. If submission fails without a hash, check your wallet history before trying again.

Quotes expire 30 seconds after the request begins. A swap deadline is set three minutes from review preparation. Size impact compares your price with a trade one hundredth the size, subject to integer rounding. The external exchange link opens its own route and quote.

## Bridge native NOCK

The **Bridge** tab opens [Nockscan](https://nockscan.com/bridge) for an Iris-signed deposit from Nockchain to Base. Check the current terms there. The interface listed a 100,000 NOCK minimum, 0.30% fee and 400 confirmations at review. The bridge is operated separately. Delivery time is uncertain. Do not deposit again to restart a delayed transfer.

Return with the native transaction ID. Nexus searches up to 3,000 indexed records. It relies on Nockscan to associate the deposit with a Base transaction. When available, Nexus separately checks the successful Base receipt, token, block, transaction hash, mint recipient and exact indexed amount. A confirmed deposit can still lack a matched mint. A lookup failure says nothing about whether a payment occurred.

**Quote this NOCK amount** copies the historical mint amount into a public sell quote. It does not establish present ownership or your available balance.

This release has no native signing inside Nexus, Base-to-native withdrawal, automatic payout, private transfer or anonymity guarantee. Both ends of a bridge can be linked. See the [Nockchain roadmap](https://nockchain.org/roadmap).

## Recovery and privacy

The latest pending hash and action are stored locally when browser storage permits. Reopen the same browser and select **Check receipt**. Stopping tracking does not cancel the transaction. A dropped or replaced transaction may require checking the replacement in your wallet. Another browser or cleared storage cannot restore this record. Paste the hash into **Check Base** instead.

The public Base RPC receives quote and lookup data. The wallet provider receives connected account queries and signing requests. Bridge lookup reads pages from Nockscan and matches the native ID locally. Quote history clears on reload. Never enter a seed phrase here.

## Contracts and checks

| Base mainnet · chain 8453 | Address |
|---|---|
| USDC · 6 decimals | 0x833589fcd6edb6e08f4c7c32d4f71b54bda02913 |
| NOCK · 16 decimals | 0x9b5e262cf9bb04869ab40b19af91d2dc85761722 |
| Volatile pool | 0x85f1aa3a70fedd1c52705c15baed143e675cd626 |
| Aerodrome router | 0xcf77a3ba9a5ca399b7c97c74d54e5b1beb874e43 |
| Factory | 0x420dd381b31aef6683db6b902084cb0ffece40da |

Quotes pin contract reads to the same block. Review checks the connected wallet's network, account, balance, allowance, pool address and router output. The client simulates the call and estimates gas before review and again before the signature request. Only read requests retry automatically. Providers can return stale or inaccurate data. Wallet simulations cannot guarantee execution.

See [Aerodrome contracts](https://github.com/aerodrome-finance/contracts) for the router and factory definitions.

## Development

Serve the static application with Node 22+ available for tests. No build step or runtime dependencies.

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open http://127.0.0.1:8080. Deploy only dist, including _headers. Keep QA files outside the web root.

```sh
node --test test.cjs execution.test.cjs
npm install --no-save --ignore-scripts jsdom@26.1.0 ethers@6.18.0
node --test test.cjs wallet.test.cjs
node live.cjs
node bridge-live.cjs
```

The wallet suite includes the execution tests. The two live scripts read public chain and index data. Install Playwright for Python and Chromium to run python browser.py against simulated market data.

### Local fork

Run node qa/fork.cjs with Anvil 1.7.1 on PATH or set ANVIL to its executable. Use an isolated machine with loopback ports 19666 and 19667 free. The harness starts a fresh fork through a read-only RPC relay, checks the local fork identity and seeds a disposable account with synthetic USDC via the local storage override. It executes exact approvals and both swap directions, then checks receipts, account deltas and remaining allowances. Never supply private keys. The fixture assumes Base USDC balance storage slot 9 and fails if the seeded balance does not match.

At Base block 77292762 the fork verified both trades and zero remaining allowances. The read-only historical bridge check matched Base block 53111902. These checks do not cover production wallet extensions, bridge operator availability, real-fund settlement or privacy.
