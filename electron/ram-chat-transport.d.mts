export interface ChatApiDraft { apiUrl: string; apiKey: string; model: string; webSearch?:boolean }
export interface ChatApiSettings extends ChatApiDraft { requiresKey: boolean; webSearch:boolean }
export interface ChatApiConnection { apiUrl: string; model: string; hasKey: boolean; keyError?:string; ready: boolean; keyStorage: 'system'|'session'; webSearch:boolean }
export interface ChatApiMessage { role: 'system'|'user'; content: string }
export interface ChatApiRequest {body:string;headers:Record<string,string>}
export interface ChatSource {title:string;url:string}
export interface ChatApiCompletion {content:string;sources?:ChatSource[];searchUnavailable?:boolean}
export const MAX_CHAT_RESPONSE_BYTES: number;
export const CHAT_API_TIMEOUT_MS: number;
export const CHAT_SEARCH_TIMEOUT_MS:number;
export const CHAT_TEST_MESSAGES: ChatApiMessage[];
export function normalizeChatSettings(input:ChatApiDraft,previous?:ChatApiSettings|null):ChatApiSettings;
export function chatConnectionInfo(settings?:ChatApiSettings|null,keyStorage?:ChatApiConnection['keyStorage']):ChatApiConnection;
export function makeChatApiRequest(settings:ChatApiSettings|null,messages:ChatApiMessage[],jsonReply?:boolean):ChatApiRequest;
export function supportsChatWebSearch(apiUrl:string):boolean;
export function requestsChatWebSearch(text:unknown):boolean;
export function apiStatusMessage(status:number):string;
export function parseChatObject(content:unknown):Record<string,unknown>|undefined;
export function completeChatApi(settings:ChatApiSettings|null,messages:ChatApiMessage[],
 request:(url:string,packet:ChatApiRequest)=>Promise<unknown>,
 options?:{jsonReply?:boolean;signal?:AbortSignal;searchText?:string}):Promise<ChatApiCompletion>;
