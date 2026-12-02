# Data Handling and Cryptography

Each section lists what to look for, how to tell a real problem from a safe use, and what to check next. The code samples show the shape of a problem. They are not search strings.

## Data handling

### Sensitive data in logs, errors, and responses

Look for passwords, tokens, and personal data in log calls. Look for stack traces and internal paths in responses. Look for a serializer that returns a whole database object, including `password_hash`, internal flags, or other users' data.

### Path traversal

```python
# VULNERABLE: ../../etc/passwd
open(f"/var/uploads/{request.args['file']}")

# SAFE: resolve the path, then check where it is
base = os.path.realpath("/var/uploads")
path = os.path.realpath(os.path.join(base, name))
if os.path.commonpath([base, path]) != base:
    abort(400)
```

Also check archive extraction (zip slip: an entry named `../../x`), file uploads (the name, the type, and where the file is stored and served from), and symlinks.

### Insecure deserialization

Flag deserialization of untrusted data with a format that can create arbitrary objects: Java `ObjectInputStream`, Python `pickle` and `yaml.load` without `SafeLoader`, PHP `unserialize`, Ruby `Marshal.load` and `YAML.load`, .NET `BinaryFormatter`, and Jackson with default typing. Plain JSON into a fixed type is safe in most cases.

### XML external entities (XXE)

Flag an XML parser that has DTDs or external entities enabled and reads untrusted input. In Java, check the `DocumentBuilderFactory`, `SAXParserFactory`, and `XMLInputFactory` settings (`disallow-doctype-decl`). Python's `lxml` with `resolve_entities=True` and Ruby's Nokogiri with `NOENT` are also risks.

### File and resource handling

- Unlimited upload sizes, request body sizes, or page sizes that let one request use all the memory.
- Temporary files with predictable names or loose permissions.

## Cryptography

| Problem | Why it matters | Use instead |
| ------- | -------------- | ----------- |
| MD5 or SHA-1 where an attacker can choose the input or the hash is a security boundary: a signature, a token, an integrity check | Collisions are practical | SHA-256 or SHA-3. A cache key or an ETag is not a finding. |
| Any fast hash for a password (MD5, SHA-1, SHA-256) | Passwords are guessed quickly | Argon2id, scrypt, or bcrypt |
| DES, 3DES, RC4 | Broken or weak | AES-GCM or ChaCha20-Poly1305 |
| ECB mode, or CBC without a MAC | Leaks patterns, and allows padding attacks | An authenticated mode (GCM, ChaCha20-Poly1305) |
| A fixed or reused IV or nonce | Breaks the confidentiality of CTR and GCM | A fresh random nonce for each message |
| A hardcoded key or salt | Anyone with the code has the key | A key from a secret store or KMS |
| `Math.random`, `random.random`, `rand()`, `Date.now()` for a token, ID, or reset code | Predictable | `crypto.randomBytes`, `secrets.token_urlsafe`, `SecureRandom` |
| Disabled TLS verification (`rejectUnauthorized: false`, `verify=False`, `InsecureSkipVerify`) | Allows a man-in-the-middle attack | Fix the trust store. Do not disable the check. |
| Comparing secrets with `==` | Timing leak | A constant-time comparison |
| An algorithm or a key size that the code home-made | Usually has flaws | A maintained library |
