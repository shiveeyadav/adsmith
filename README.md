# AdSmith

AI product photos for online sellers, in the spirit of Photoroom: background remover, AI scenes, instant shadows, templates and badges, resize for every marketplace, Magic Retouch, AI Expand, AI Relight (6 lighting styles), virtual model, product video, upscale, batch editing with ZIP download, brand kit, and Free / Pro / Business plans with Stripe.

Zero dependencies (Node 18+). `node server.js`

| Env | What |
|---|---|
| `FAL_KEY` | fal.ai key (BiRefNet cutouts, Bria Product Shot, Bria Eraser, Bria Expand) |
| `PUBLIC_URL` | public address, e.g. `https://adsmith.shipvolta.com` (fal downloads images from here) |
| `DATA_DIR` | where designs and images are kept (use a persistent disk) |
| `STRIPE_SECRET_KEY` | turns on paid plans; `CURRENCY` (default usd), `PRO_PRICE`, `BUSINESS_PRICE` |
| `FREE_CREDITS` / `PRO_CREDITS` / `BUSINESS_CREDITS` | AI credits a month (10 / 300 / 1200) |

Tests: `DATA_DIR=/tmp/asd PORT=3977 DEMO_AI=1 node server.js` then `python3 tools/ui-test.py`.
