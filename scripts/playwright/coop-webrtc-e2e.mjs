import { main } from './coop-webrtc/run.mjs';

main().catch((e) => {
  console.error(e);
  process.exit(1);
});