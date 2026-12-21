package com.molebaby.ramu;

import java.security.GeneralSecurityException;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import org.junit.Test;
import static org.junit.Assert.*;

public class RamChatKeyTest {
    @Test public void credentialsAreBoundToDeviceAndProvider() throws Exception {
        KeyGenerator generator = KeyGenerator.getInstance("AES");
        generator.init(256);
        SecretKey key = generator.generateKey();
        String url = "https://example.org/v1/chat/completions";
        String value = "test-only-secret";
        String sealed = RamChatKey.encrypt(key, url, value);
        assertFalse(sealed.contains(value));
        assertNotEquals(sealed, RamChatKey.encrypt(key, url, value));
        assertEquals(value, RamChatKey.decrypt(key, url, sealed));
        assertThrows(GeneralSecurityException.class, () -> RamChatKey.decrypt(key, url+"2", sealed));
        assertThrows(GeneralSecurityException.class, () -> RamChatKey.decrypt(generator.generateKey(), url, sealed));
    }
}
