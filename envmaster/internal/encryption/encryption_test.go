package encryption

import (
	"bytes"
	"testing"
)

func TestAESEncryptor_EncryptDecrypt(t *testing.T) {
	key := "test-master-key-for-encryption"
	encryptor := NewAESEncryptor(key)

	tests := []struct {
		name      string
		plaintext []byte
	}{
		{"empty", []byte{}},
		{"short", []byte("hello")},
		{"normal", []byte("Hello, World! This is a test.")},
		{"long", bytes.Repeat([]byte("Lorem ipsum dolor sit amet. "), 100)},
		{"binary", []byte{0x00, 0xFF, 0x12, 0x34, 0x56, 0x78, 0x9A, 0xBC}},
		{"special", []byte("!@#$%^&*()_+-=[]{}|;':\",./<>?")},
		{"newlines", []byte("line1\nline2\nline3")},
		{"unicode", []byte("Hello 世界 🌍")},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			encrypted, err := encryptor.Encrypt(tt.plaintext)
			if err != nil {
				t.Fatalf("Encrypt() error = %v", err)
			}

			// Encrypted should be different from plaintext
			if tt.name != "empty" && bytes.Equal(encrypted, tt.plaintext) {
				t.Error("Encrypted data should be different from plaintext")
			}

			decrypted, err := encryptor.Decrypt(encrypted)
			if err != nil {
				t.Fatalf("Decrypt() error = %v", err)
			}

			if !bytes.Equal(decrypted, tt.plaintext) {
				t.Errorf("Decrypt() = %q, want %q", decrypted, tt.plaintext)
			}
		})
	}
}

func TestAESEncryptor_EncryptDecryptString(t *testing.T) {
	key := "test-master-key"
	encryptor := NewAESEncryptor(key)

	tests := []struct {
		input string
	}{
		{"hello"},
		{"Hello, World!"},
		{"password=secret123"},
		{"multi\nline\ntext"},
		{"special chars !@#$%"},
	}

	for _, tt := range tests {
		encrypted, err := encryptor.EncryptString(tt.input)
		if err != nil {
			t.Fatalf("EncryptString() error = %v", err)
		}

		decrypted, err := encryptor.DecryptString(encrypted)
		if err != nil {
			t.Fatalf("DecryptString() error = %v", err)
		}

		if decrypted != tt.input {
			t.Errorf("DecryptString() = %q, want %q", decrypted, tt.input)
		}
	}
}

func TestAESEncryptor_DifferentCiphertexts(t *testing.T) {
	key := "test-master-key"
	encryptor := NewAESEncryptor(key)

	plaintext := []byte("same message")

	// Encrypt the same message twice
	cipher1, err := encryptor.Encrypt(plaintext)
	if err != nil {
		t.Fatalf("First Encrypt() error = %v", err)
	}

	cipher2, err := encryptor.Encrypt(plaintext)
	if err != nil {
		t.Fatalf("Second Encrypt() error = %v", err)
	}

	// Should produce different ciphertexts (due to random nonce)
	if bytes.Equal(cipher1, cipher2) {
		t.Error("Same plaintext should produce different ciphertexts")
	}

	// But both should decrypt to the same value
	decrypted1, _ := encryptor.Decrypt(cipher1)
	decrypted2, _ := encryptor.Decrypt(cipher2)

	if !bytes.Equal(decrypted1, decrypted2) {
		t.Error("Both ciphertexts should decrypt to the same plaintext")
	}
}

func TestAESEncryptor_WrongKey(t *testing.T) {
	encryptor1 := NewAESEncryptor("key1")
	encryptor2 := NewAESEncryptor("key2")

	plaintext := []byte("secret message")

	encrypted, err := encryptor1.Encrypt(plaintext)
	if err != nil {
		t.Fatalf("Encrypt() error = %v", err)
	}

	// Decrypting with wrong key should fail
	_, err = encryptor2.Decrypt(encrypted)
	if err == nil {
		t.Error("Decrypt() with wrong key should fail")
	}
}

func TestAESEncryptor_TamperedCiphertext(t *testing.T) {
	key := "test-master-key"
	encryptor := NewAESEncryptor(key)

	plaintext := []byte("secret message")
	ciphertext, _ := encryptor.Encrypt(plaintext)

	// Tamper with the ciphertext
	if len(ciphertext) > 20 {
		ciphertext[len(ciphertext)-1] ^= 0xFF
	}

	// Decrypting tampered ciphertext should fail
	_, err := encryptor.Decrypt(ciphertext)
	if err == nil {
		t.Error("Decrypt() with tampered ciphertext should fail")
	}
}

func TestAESEncryptor_ShortCiphertext(t *testing.T) {
	key := "test-master-key"
	encryptor := NewAESEncryptor(key)

	// Try to decrypt too-short ciphertext
	_, err := encryptor.Decrypt([]byte("short"))
	if err == nil {
		t.Error("Decrypt() with short ciphertext should fail")
	}
}

func TestNewAESEncryptorWithKey(t *testing.T) {
	// Valid 32-byte key
	key := make([]byte, 32)
	for i := range key {
		key[i] = byte(i)
	}

	encryptor, err := NewAESEncryptorWithKey(key)
	if err != nil {
		t.Fatalf("NewAESEncryptorWithKey() error = %v", err)
	}

	// Should work
	plaintext := []byte("test message")
	encrypted, err := encryptor.Encrypt(plaintext)
	if err != nil {
		t.Fatalf("Encrypt() error = %v", err)
	}

	decrypted, err := encryptor.Decrypt(encrypted)
	if err != nil {
		t.Fatalf("Decrypt() error = %v", err)
	}

	if !bytes.Equal(decrypted, plaintext) {
		t.Errorf("Decrypted = %q, want %q", decrypted, plaintext)
	}
}

func TestNewAESEncryptorWithKey_InvalidSize(t *testing.T) {
	testKeys := [][]byte{
		{},                   // empty
		make([]byte, 16),    // 16 bytes
		make([]byte, 31),   // 31 bytes
		make([]byte, 33),   // 33 bytes
	}

	for _, key := range testKeys {
		_, err := NewAESEncryptorWithKey(key)
		if err == nil {
			t.Errorf("NewAESEncryptorWithKey() with key size %d should fail", len(key))
		}
	}
}

func TestGenerateKey(t *testing.T) {
	key1, err := GenerateKey()
	if err != nil {
		t.Fatalf("GenerateKey() error = %v", err)
	}

	if len(key1) != KeySize256 {
		t.Errorf("len(key1) = %d, want %d", len(key1), KeySize256)
	}

	// Generate another key - should be different
	key2, err := GenerateKey()
	if err != nil {
		t.Fatalf("GenerateKey() second call error = %v", err)
	}

	if bytes.Equal(key1, key2) {
		t.Error("Two generated keys should be different")
	}
}

func TestGenerateKeyString(t *testing.T) {
	keyStr, err := GenerateKeyString()
	if err != nil {
		t.Fatalf("GenerateKeyString() error = %v", err)
	}

	if keyStr == "" {
		t.Error("GenerateKeyString() returned empty string")
	}

	// Should be base64 encoded
	// Base64 encoded 32 bytes should be ~44 characters
	if len(keyStr) < 40 {
		t.Errorf("Generated key string seems too short: %d chars", len(keyStr))
	}
}

func TestHash(t *testing.T) {
	data := []byte("test data")

	hash1 := Hash(data)
	if len(hash1) != 32 { // SHA-256 produces 32 bytes
		t.Errorf("len(hash) = %d, want 32", len(hash1))
	}

	// Same input should produce same hash
	hash2 := Hash(data)
	if !bytes.Equal(hash1, hash2) {
		t.Error("Same input should produce same hash")
	}

	// Different input should produce different hash
	hash3 := Hash([]byte("different data"))
	if bytes.Equal(hash1, hash3) {
		t.Error("Different input should produce different hash")
	}
}

func TestHashString(t *testing.T) {
	hash := HashString("test data")
	if hash == "" {
		t.Error("HashString() returned empty string")
	}

	// Should be hex encoded (64 characters for SHA-256)
	if len(hash) != 64 {
		t.Errorf("len(hash) = %d, want 64", len(hash))
	}

	// Should be consistent
	hash2 := HashString("test data")
	if hash != hash2 {
		t.Error("HashString() should be consistent")
	}
}

func TestSecureCompare(t *testing.T) {
	tests := []struct {
		a, b   []byte
		result bool
	}{
		{[]byte("test"), []byte("test"), true},
		{[]byte("test1"), []byte("test2"), false},
		{[]byte(""), []byte(""), true},
		{[]byte("abc"), []byte("abcd"), false},
		{[]byte("abcd"), []byte("abc"), false},
	}

	for _, tt := range tests {
		result := SecureCompare(tt.a, tt.b)
		if result != tt.result {
			t.Errorf("SecureCompare(%q, %q) = %v, want %v", tt.a, tt.b, result, tt.result)
		}
	}
}

func TestSecureWipe(t *testing.T) {
	data := []byte("sensitive data")

	SecureWipe(data)

	// All bytes should be zero
	for i, b := range data {
		if b != 0 {
			t.Errorf("data[%d] = %d, want 0", i, b)
		}
	}
}

func TestDecryptString_BadBase64(t *testing.T) {
	encryptor := NewAESEncryptor("key")

	_, err := encryptor.DecryptString("not-valid-base64!!!")
	if err == nil {
		t.Error("DecryptString() with invalid base64 should fail")
	}
}
