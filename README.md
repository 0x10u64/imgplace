# imgplace

A web project with a 9x9 grid of images that anyone can view and change\
The codebase is tiny and can be read in under 10 minutes

![grid](assets/grid.png)

## Develop

### Wrangler setup

You must be logged in to Wrangler to develop

```bash
npm install
npx wrangler login
```

This will open a browser window where you authorize Wrangler with your
Cloudflare account

### `.env` file setup

```ini
S3_KEY_ID=""
S3_APPLICATION_KEY=""
S3_REGION=""
S3_ENDPOINT=""
```

This is for storing the images\
Replace with your secrets, typically acquired from a service that provides an
S3-compatible API like [Backblaze](https://www.backblaze.com/)

### Run locally

Note that you must set up the `.env` file before running locally. See above.

```bash
npm run dev
```

Press B afterwards to open the page in your browser, or just visit `localhost:8787`

### Deploy

```bash
npm run deploy
```
