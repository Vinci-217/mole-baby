package com.molebaby.ramu;

import org.junit.Test;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public class RamChatEndpointTest {
    private static final String ENDPOINT = "https://chat.example.com/v1/chat/completions";
    private static String config(String endpoint) {
        return Json.of("apiUrl", endpoint, "model", "test-model").toString();
    }

    @Test public void permitsOnlyChatAndPreflightToTheConfiguredEndpoint() {
        String settings = config(ENDPOINT);
        assertTrue(RamChatEndpoint.allows(settings, ENDPOINT, "POST", false));
        assertTrue(RamChatEndpoint.allows(settings, ENDPOINT, "OPTIONS", false));
        assertFalse(RamChatEndpoint.allows(settings, ENDPOINT, "POST", true));
        assertFalse(RamChatEndpoint.allows(settings, ENDPOINT, "GET", false));
        assertFalse(RamChatEndpoint.allows(settings, ENDPOINT.replace("v1", "v2"), "POST", false));
        assertFalse(RamChatEndpoint.allows(settings, ENDPOINT.replace("chat.example", "other.example"), "POST", false));
    }

    @Test public void rejectsMissingOrMalformedConfiguration() {
        assertFalse(RamChatEndpoint.allows("{}", ENDPOINT, "POST", false));
        assertFalse(RamChatEndpoint.allows("not a config", ENDPOINT, "POST", false));
        for (String url : new String[]{ENDPOINT.replace("https:", "http:"), ENDPOINT + "?x=1", ENDPOINT + "#fragment",
                ENDPOINT.replace("chat.example", "user@chat.example"), "https://chat.example.com", "https://chat.example.com:bad/v1/chat/completions"}) {
            assertFalse(RamChatEndpoint.allows(config(url), url, "POST", false));
        }
    }
}
