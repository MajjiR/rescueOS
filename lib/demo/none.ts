// Stands in for server-only packages (Postgres, files) when the engine runs in the browser.
export const readFileSync = () => '';
export class Pool {}
const none = { join: (...p: string[]) => p.join('/'), networkInterfaces: () => ({}) };
export const { join, networkInterfaces } = none;
export default none;
