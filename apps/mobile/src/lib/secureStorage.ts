import * as SecureStore from 'expo-secure-store';

/**
 * Adaptateur de stockage pour la session Supabase, adossé au Keychain (iOS)
 * et au Keystore (Android) via expo-secure-store.
 *
 * SecureStore limite chaque valeur à ~2048 octets ; une session Supabase
 * (access token + refresh token) peut dépasser cette taille. On découpe donc
 * la valeur en fragments indexés, tous stockés dans l'enclave sécurisée.
 * Les tokens ne transitent jamais par AsyncStorage (non chiffré).
 *
 * WHEN_UNLOCKED_THIS_DEVICE_ONLY : la session reste sur l'appareil où elle a
 * été ouverte — elle n'est pas reprise depuis une sauvegarde restaurée
 * ailleurs, et n'est lisible que téléphone déverrouillé.
 */
const CHUNK_SIZE = 2000;
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

function chunkKey(key: string, index: number): string {
  return `${key}__chunk_${index}`;
}

async function readChunkCount(key: string): Promise<number> {
  const raw = await SecureStore.getItemAsync(`${key}__count`);
  return raw ? parseInt(raw, 10) : 0;
}

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const count = await readChunkCount(key);
    if (count === 0) {
      // Valeur non fragmentée (petite) ou absente
      return SecureStore.getItemAsync(key);
    }
    const parts: string[] = [];
    for (let i = 0; i < count; i++) {
      const part = await SecureStore.getItemAsync(chunkKey(key, i));
      if (part === null) return null; // fragment manquant => session invalide
      parts.push(part);
    }
    return parts.join('');
  },

  async setItem(key: string, value: string): Promise<void> {
    // Nettoie un éventuel ancien découpage
    await this.removeItem(key);

    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(key, value, OPTIONS);
      return;
    }
    const count = Math.ceil(value.length / CHUNK_SIZE);
    for (let i = 0; i < count; i++) {
      const slice = value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      await SecureStore.setItemAsync(chunkKey(key, i), slice, OPTIONS);
    }
    await SecureStore.setItemAsync(`${key}__count`, String(count), OPTIONS);
  },

  async removeItem(key: string): Promise<void> {
    const count = await readChunkCount(key);
    if (count > 0) {
      for (let i = 0; i < count; i++) {
        await SecureStore.deleteItemAsync(chunkKey(key, i));
      }
      await SecureStore.deleteItemAsync(`${key}__count`);
    }
    await SecureStore.deleteItemAsync(key);
  },
};
