export interface ChatApiDraft { apiUrl: string; apiKey: string; model: string }
export interface ChatApiSettings extends ChatApiDraft { requiresKey: boolean }
export interface ChatApiConnection { apiUrl: string; model: string; hasKey: boolean; ready: boolean; keyStorage: 'system'|'session' }
export interface ChatApiMessage { role: 'system'|'user'; content: string }
export const MAX_CHAT_RESPONSE_BYTES: number;
export const CHAT_API_TIMEOUT_MS: number;
export const CHAT_TEST_MESSAGES: ChatApiMessage[];
export function normalizeChatSettings(input:ChatApiDraft,previous?:ChatApiSettings|null):ChatApiSettings;
export function chatConnectionInfo(settings?:ChatApiSettings|null,keyStorage?:ChatApiConnection['keyStorage']):ChatApiConnection;
export function makeChatApiRequest(settings:ChatApiSettings|null,messages:ChatApiMessage[]):{body:string;headers:Record<string,string>};
export function apiStatusMessage(status:number):string;
export function getCompletionText(json:unknown):string;
