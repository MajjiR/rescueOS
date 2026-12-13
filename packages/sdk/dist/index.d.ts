export type VoiceLinkOSOptions = {
    apiKey: string;
    baseUrl?: string;
    fetch?: typeof fetch;
};
export type Incident = {
    id: string;
    priority: string;
    place: string | null;
    people: number | null;
    critical: number | null;
    needs: string[];
    blocked: string[];
};
export declare class VoiceLinkOS {
    private url;
    private key;
    private f;
    private n;
    constructor(o: VoiceLinkOSOptions);
    private rpc;
    private tool;
    /** The agent apps available on VoiceLinkOS. */
    apps(): Promise<{
        slug: string;
        name: string;
        tagline: string;
        status: string;
    }[]>;
    /** Live operations and their join codes. */
    operations(): Promise<{
        code: string;
        name: string;
        incidents: number;
        reports: number;
    }[]>;
    /** Open incidents of an operation, most urgent first. */
    incidents(code: string): Promise<Incident[]>;
    /** File a field report. It is understood and queued for a person to approve. */
    report(code: string, text: string, from?: string): Promise<{
        filed: boolean;
        understood: unknown;
    }>;
    /** The raw MCP tool list, for building your own agent. */
    tools(): Promise<{
        tools: {
            name: string;
            description: string;
        }[];
    }>;
}
export default VoiceLinkOS;
