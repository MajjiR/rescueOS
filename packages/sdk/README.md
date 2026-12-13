# @voicelinkos/sdk

Open-source (MIT) client for VoiceLink OS: send field reports in, read structured operations out.

It is not on npm yet. Install it from a copy of this repository:

```bash
npm install ./voicelink-os/packages/sdk
```

```ts
import { VoiceLinkOS } from '@voicelinkos/sdk';

const vos = new VoiceLinkOS({ apiKey: process.env.VOICELINKOS_KEY!, baseUrl: 'http://localhost:3000' });
const [op] = await vos.operations();
await vos.report(op.code, 'Singh Nagar, six people trapped, one critical, need two stretchers', 'Team Two');
console.log(await vos.incidents(op.code));
```

Get a key by signing in to the VoiceLink OS console. Reports always wait for a person to approve them: the SDK cannot dispatch anything on its own.

The same tools are served over MCP at `/api/mcp`, so Claude, ChatGPT, Gemini, Grok and Cursor can connect directly.
