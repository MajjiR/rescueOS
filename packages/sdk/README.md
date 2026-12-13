# @voiceos/sdk

Open-source (MIT) client for VoiceOS: send field reports in, read structured operations out.

```bash
npm install @voiceos/sdk
```

```ts
import { VoiceOS } from '@voiceos/sdk';

const vos = new VoiceOS({ apiKey: process.env.VOICEOS_KEY!, baseUrl: 'http://localhost:3000' });
const [op] = await vos.operations();
await vos.report(op.code, 'Singh Nagar, six people trapped, one critical, need two stretchers', 'Team Two');
console.log(await vos.incidents(op.code));
```

Get a key by signing in to the VoiceOS console. Reports always wait for a person to approve them: the SDK cannot dispatch anything on its own.

The same tools are served over MCP at `/api/mcp`, so Claude, ChatGPT, Gemini, Grok and Cursor can connect directly.
