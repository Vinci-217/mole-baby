package com.molebaby.ramu;

import java.net.URI;
import java.net.URISyntaxException;

/** The renderer may contact the user-configured chat endpoint without opening WebView navigation. */
final class RamChatEndpoint {
    static final String SETTINGS_KEY = "ramu-chat-api-provider-v1";

    static boolean allows(String settings, String url, String method, boolean mainFrame) {
        if (mainFrame || !("POST".equals(method) || "OPTIONS".equals(method))) return false;
        String configured = Json.parse(settings).optString("apiUrl");
        if (configured.isEmpty() || !configured.equals(url)) return false;
        try {
            URI endpoint = new URI(configured);
            return "https".equals(endpoint.getScheme()) && endpoint.getHost() != null
                    && endpoint.getRawPath().endsWith("/chat/completions")
                    && endpoint.getRawUserInfo() == null && endpoint.getRawQuery() == null
                    && endpoint.getRawFragment() == null;
        } catch (URISyntaxException error) {
            return false;
        }
    }
}
