# Language and Framework Patterns

Use this file in step 1. Read only the sections for the languages and the frameworks that the project uses. These are the risky APIs and the mistakes that are common in each. A match is a place to look, not a finding. Apply the verification in step 7 to each one. For a language that is not listed, use the files named in step 5 of SKILL.md.

## JavaScript and TypeScript

Risky APIs:

```js
eval(x); new Function(x); setTimeout("code", 0)   // code execution
child_process.exec(x)                              // shell, command injection
fs.readFile(p); fs.createReadStream(p); fs.writeFile(p, d)   // path traversal when p is user-controlled
vm.runInNewContext(x)                              // not a security sandbox
```

Prototype pollution: look for recursive merge, clone, and set-by-path functions (not the shallow `Object.assign`) that accept the keys `__proto__`, `constructor`, and `prototype` from user data.

### Express and Node servers

```js
app.use(cors({ origin: true, credentials: true }))   // reflects any origin with credentials
app.set('trust proxy', true)                         // clients can fake their IP unless a proxy is in front
res.redirect(req.query.next)                         // open redirect
app.use(session({ secret: 'keyboard cat' }))         // hardcoded secret; also check the cookie flags
```

Missing `helmet` is a LOW finding. `express.json()` limits the body to 100 kB by default, so do not report the missing limit unless it was raised. Check that error handlers do not send `err.stack`.

### React and Next.js

```jsx
<div dangerouslySetInnerHTML={{ __html: userContent }} />   // XSS
<a href={userUrl}>link</a>                                   // javascript: URL
```

Next.js: a Server Action or a Route Handler is a public endpoint. Each one needs its own authentication and authorization check, and the input needs validation. A check in a layout or in middleware alone is not enough for Server Actions. Keep secrets out of `NEXT_PUBLIC_*` variables and out of client components. Pages Router API routes (`pages/api`) must check `req.method`. App Router route handlers are exported per method, so they do not need that check.

## Python

```python
eval(x); exec(x)                                  # code execution
subprocess.run(cmd, shell=True)                   # command injection
pickle.loads(x); yaml.unsafe_load(x)              # deserialization; use yaml.safe_load. yaml.load needs an explicit Loader since PyYAML 6, so check for Loader=yaml.Loader or UnsafeLoader
hashlib.md5(password.encode())                    # not a password hash
requests.get(url, verify=False)                   # no TLS verification
tarfile.extractall()                              # path traversal in archive entries; use filter='data' (Python 3.12+)
```

### Django

```python
User.objects.raw(f"SELECT ... {name}")       # SQL injection; also .extra() and RawSQL with input
@csrf_exempt                                  # acceptable only for APIs with token authentication
DEBUG = True; ALLOWED_HOSTS = ['*']          # in production settings
SECRET_KEY = 'django-insecure-...'            # must come from the environment
mark_safe(user_value); {{ x|safe }}           # XSS
```

### Flask and FastAPI

```python
app.run(debug=True)                           # exposes the Werkzeug debugger, which allows code execution
app.secret_key = 'dev'                        # weak or hardcoded
render_template_string(f"Hello {name}")       # template injection
send_file(os.path.join("uploads", name))      # path traversal; use send_from_directory
```

```python
@app.delete("/users/{user_id}")               # FastAPI: no Depends(get_current_user) on the route
async def delete_user(user_id: int): ...
```

For FastAPI, also check that the dependency checks authorization for this object, and not only that a user is logged in.

## Java and Spring

```java
String q = "SELECT * FROM users WHERE name = '" + name + "'";   // SQL injection; also JPQL and HQL
new ObjectInputStream(in).readObject();                          // deserialization; use a filter (JEP 290)
Runtime.getRuntime().exec(cmd);                                  // a single string is split on spaces
```

- **XXE**: the XML factories need DTDs disabled. See [vuln-data-and-crypto.md](vuln-data-and-crypto.md).
- **Spring Security**: `permitAll()` on a sensitive path (the matchers are `antMatchers` in older versions and `requestMatchers` in newer ones). `csrf().disable()` on an application that uses sessions. The rule order matters: the first matching rule wins.
- **Spring Boot**: `management.endpoints.web.exposure.include=*` exposes Actuator endpoints such as `/env` and `/heapdump`. Check whether they need authentication.
- **Spring Data and Jackson**: binding a request body to an entity (mass assignment), and `enableDefaultTyping` (deserialization).
- **Expression languages**: user input that reaches `ExpressionParser.parseExpression` (SpEL), OGNL, or a template engine. Annotation values such as `@Value` and `@PreAuthorize` are constants, so they are not a risk by themselves.
- **Logging**: user input in a log message is a concern for log injection (newlines) and for sensitive data. On Log4j 2.0 to 2.14.1 it is remote code execution (Log4Shell), so check the version in the dependency audit.

## PHP

```php
$r = mysqli_query($c, "SELECT * FROM users WHERE id = " . $_GET['id']);   // SQL injection; use prepared statements
include($_GET['page'] . ".php");        // file inclusion
eval($_POST['code']);                    // code execution
extract($_POST);                         // overwrites variables, including security flags
unserialize($_COOKIE['data']);           // object injection
if ($token == $expected) {}              // loose comparison; use hash_equals
move_uploaded_file($f['tmp_name'], "uploads/" . $f['name']);   // check the name, the type, and the location
```

## Go

```go
exec.Command("sh", "-c", userInput)                              // command injection
db.Query("SELECT * FROM users WHERE name = '" + name + "'")      // SQL injection
filepath.Join("/uploads", userInput)                             // does not stop "../"; check with filepath.IsLocal (Go 1.20) or use os.Root (Go 1.24)
&tls.Config{InsecureSkipVerify: true}                            // no TLS verification
template.HTML(userInput)                                         // disables the escaping of html/template
```

- `math/rand` used for a token or a key. Use `crypto/rand`.
- `http.ListenAndServe` and `http.Server` without timeouts allow slow-client attacks. Set `ReadHeaderTimeout` at least.
- `text/template` used to produce HTML.
- Goroutines that write to a shared map without a lock, when the data is security-relevant. This is a race condition.
- `govulncheck` finds vulnerable dependencies.

## Ruby on Rails

```ruby
User.where("name = '#{params[:name]}'")        # SQL injection; use User.where(name: params[:name])
params.require(:user).permit!                   # mass assignment; also to_unsafe_h, and permit lists that include role or admin
send(params[:method]); constantize(params[:c])  # arbitrary method or class
redirect_to params[:url]                         # open redirect
Marshal.load(input); YAML.unsafe_load(input)    # deserialization. YAML.load is safe by default since Psych 4 (Ruby 3.1), but not before it; use YAML.safe_load
render inline: params[:t]; raw(x); x.html_safe   # template injection and XSS
skip_before_action :verify_authenticity_token    # CSRF
```

Check for `before_action :authenticate_user!` on each controller, and for `find(params[:id])` on an unscoped model where it should be `current_user.records.find(...)`.

## Rust

```rust
unsafe { ... }                     // review each block: the invariants, and whether the safe wrapper upholds them
Command::new("sh").arg("-c").arg(input)   // command injection
let n = a + b;                     // wraps in release builds; use checked_add for money, sizes, and indexes
x.unwrap()                         // a panic that user input can trigger is a denial of service
std::mem::transmute, from_raw_parts, get_unchecked   // memory safety depends on the surrounding checks
```

- **Deserialization**: serde into fixed types is safe in terms of code execution. Check for unbounded sizes: a length field that the code uses to allocate memory.
- **Web frameworks** (Axum, Actix, Rocket): check for handlers without the authentication extractor, `CorsLayer::permissive()`, and `tower_http` file serving of user-controlled paths.
- **Dependencies**: run `cargo audit`. Check `Cargo.toml` for `git` dependencies and for `build.rs` scripts that fetch code.
