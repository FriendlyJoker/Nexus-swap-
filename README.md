# Nexus Swap

Check how much wrapped NOCK you can get for USDC on Base, or price the reverse trade. Nexus Swap reads a single Aerodrome pool. It never asks for a wallet signature or takes custody of funds.

## Get a quote

1. Enter the amount you want to spend. The arrows reverse the pair.
2. Select **Get quote**. Compare the estimated output with the minimum at your chosen tolerance. Pool fees are included. Gas is extra.
3. Check the Base block and size impact. A large impact means your trade gets a worse rate than a smaller order. At very small amounts, rounding can dominate the comparison.
4. **Open Aerodrome** opens an external trading interface. Verify both contracts, direction, quantity, route and minimum there. The link passes token addresses only. The external exchange may select a different route.

Quotes clear when the amount changes or 30 seconds after a request begins. Expand Exact output to see every digit of the quoted amount. Recent estimates last until reload. They do not establish that any trade occurred. The RPC provider receives your IP address, requested amounts and contract calls.

## Where the route ends

Wrapped NOCK on Base and native NOCK on Nockchain have separate balances. For native funds entering Base, wait for the matching mint and check the balance before trading. For a native destination, a Base purchase still requires a separate withdrawal. Never repeat a deposit just because delivery is pending.

This release supports public Base quotes, balances and receipt inspection. Native settlement, private transfers, trade execution and recovery of funds are outside this release. There is no deposit address.

## Run and verify

Serve the static directory with `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist` and open http://127.0.0.1:8080. No build step, API key or wallet required.

- Node 22 or newer. Run `node --test test.cjs` for deterministic tests and `node live.cjs` for two read-only RPC requests in each direction. Outputs are in smallest units.
- Install Python Playwright and Chromium with `python -m pip install playwright` and `python -m playwright install chromium`. Run `python browser.py` for simulated UI tests. Set CHROME to use another Chromium binary.
- Deploy only `dist/` to a new Cloudflare Pages project named nexus-swap from main. Leave the build command empty. Check the assigned pages.dev URL before adding swap.nock.nexus through Custom domains. Stop on an existing record conflict. Roll back via the project's previous successful deployment.

## Quote calculation

The client checks chain 8453, pins all contract calls to one block, then checks token order and decimal precision. It calls getAmountOut(uint256,address) for the full amount and a smaller comparison. A public RPC can return delayed or inaccurate data. This is a single venue estimate with no independent price oracle.

| Base contract | Address | Decimals |
|---|---|---|
| USDC | 0x833589fcd6edb6e08f4c7c32d4f71b54bda02913 | 6 |
| NOCK | 0x9b5e262cf9bb04869ab40b19af91d2dc85761722 | 16 |
| Aerodrome pool | 0x85f1aa3a70fedd1c52705c15baed143e675cd626 | |

All amounts use integer arithmetic. Minimum output rounds down after multiplying the estimate by (10,000 minus tolerance in basis points) and dividing by 10,000. This number is informational. No contract enforces it here.

## Check Base

Select **Check Base** and paste a public Base address for USDC and NOCK balances at one block. Paste a Base transaction hash to inspect its receipt instead. Inputs go directly to the Base RPC. This tool has no signing access.

Receipt inspection reads Transfer events from the two listed contracts. A zero sender indicates a mint and a zero recipient indicates a burn. A missing receipt can mean a pending transaction, an unavailable record or the wrong network. The explorer link opens the full record. Compare the complete recipient address there before relying on an abbreviated label.

A successful receipt describes inclusion at the reported block. It does not establish finality, a matching native transaction, beneficial ownership or the purpose of a transfer.
