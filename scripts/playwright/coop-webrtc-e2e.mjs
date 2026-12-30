import { main } from './playwright/coop-webrtc/run.mjs';

main().catch((e) => {
  console.error(e);
  process.exit(1);
});