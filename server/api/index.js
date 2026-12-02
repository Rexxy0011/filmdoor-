import app from "../src/app.js";

// Disable Vercel's default body parser so Express handles raw Stripe webhooks cleanly
export const config = {
  api: {
    bodyParser: false,
  },
};

export default app;
