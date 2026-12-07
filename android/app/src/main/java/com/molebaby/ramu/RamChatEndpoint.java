package com.molebaby.ramu;

import java.net.URI;
import java.net.URISyntaxException;

/** The renderer may contact the user-configured chat endpoint without opening WebView navigation. */
final class RamChatEndpoint {
    static final String SETTINGS_KEY = "ramu-chat-api-provider-v1";
    private static final String DEEPSEEK_SEARCH = "https://api.deepseek.com/v1/tools/search";

    static boolean allows(String settings, String url, String method, boolean mainFrame) {
        if (mainFrame || !("POST".equals(method) || "OPTIONS".equals(method))) return false;
        org.json.JSONObject provider = Json.parse(settings);
        String configured = provider.optString("apiUrl");
        if (configured.isEmpty()) return false;
        try {
            URI endpoint = new URI(configured);
            boolean valid = "https".equals(endpoint.getScheme()) && endpoint.getHost() != null
                    && endpoint.getRawPath().endsWith("/chat/completions")
                    && endpoint.getRawUserInfo() == null && endpoint.getRawQuery() == null
                    && endpoint.getRawFragment() == null;
            return valid && (configured.equals(url) || (DEEPSEEK_SEARCH.equals(url)
                    && provider.optBoolean("webSearch") && "api.deepseek.com".equals(endpoint.getHost())
                    && (endpoint.getPort() == -1 || endpoint.getPort() == 443)));
        } catch (URISyntaxException error) {
            return false;
        }
    }
}
