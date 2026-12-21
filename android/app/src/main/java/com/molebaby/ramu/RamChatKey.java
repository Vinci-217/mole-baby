package com.molebaby.ramu;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

/** Only the sealed value travels with the provider settings. No key in the save or bootstrap. */
final class RamChatKey {
    private static final String PROVIDER = "AndroidKeyStore";
    private static final String ALIAS = "mole.ram.chat.v1";
    private static final String CIPHER = "AES/GCM/NoPadding";

    private static SecretKey deviceKey(boolean create) throws Exception {
        KeyStore store = KeyStore.getInstance(PROVIDER);
        store.load(null);
        SecretKey key = (SecretKey) store.getKey(ALIAS, null);
        if (key != null) return key;
        if (!create) throw new GeneralSecurityException();
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVIDER);
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).build());
        return generator.generateKey();
    }

    static String seal(String endpoint, String value) throws Exception {
        if (value.isEmpty() || value.length() > 2000 || endpoint.length() > 600
                || !RamChatEndpoint.allows(Json.of("apiUrl", endpoint).toString(), endpoint, "POST", false))
            throw new GeneralSecurityException();
        return encrypt(deviceKey(true), endpoint, value);
    }

    static String restore(String settings, String endpoint) throws Exception {
        if (!endpoint.equals(Json.parse(settings).optString("apiUrl"))
                || !RamChatEndpoint.allows(settings, endpoint, "POST", false))
            throw new GeneralSecurityException();
        return decrypt(deviceKey(false), endpoint, new JSONObject(settings).getString("sealedKey"));
    }

    static String encrypt(SecretKey key, String endpoint, String value) throws GeneralSecurityException {
        Cipher cipher = Cipher.getInstance(CIPHER);
        cipher.init(Cipher.ENCRYPT_MODE, key);
        cipher.updateAAD(endpoint.getBytes(StandardCharsets.UTF_8));
        Base64.Encoder encoder = Base64.getEncoder();
        return encoder.encodeToString(cipher.getIV()) + "." +
                encoder.encodeToString(cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)));
    }

    static String decrypt(SecretKey key, String endpoint, String sealed) throws GeneralSecurityException {
        String[] parts = sealed.split("\\.", -1);
        if (parts.length != 2) throw new GeneralSecurityException();
        Base64.Decoder decoder = Base64.getDecoder();
        Cipher cipher = Cipher.getInstance(CIPHER);
        cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, decoder.decode(parts[0])));
        cipher.updateAAD(endpoint.getBytes(StandardCharsets.UTF_8));
        return new String(cipher.doFinal(decoder.decode(parts[1])), StandardCharsets.UTF_8);
    }
}
