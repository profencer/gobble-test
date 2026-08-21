# API Reference

## Health Check Endpoint

### GET /healthz

Health check endpoint for monitoring service availability.

**Request:**
```
GET /healthz HTTP/1.1
Host: localhost:8080
```

**Success Response (200 OK):**
```
HTTP/1.1 200 OK
Content-Type: text/plain

OK
```

**Error Responses:**

| Status | Description |
|--------|-------------|
| 404 | Path not found (any path other than `/healthz`) |
| 501 | Unsupported HTTP method (POST, PUT, DELETE, HEAD on any path) |

## Example Usage

### curl
```bash
curl http://localhost:8080/healthz
```

### Python
```python
import http.client

conn = http.client.HTTPConnection('localhost', 8080)
conn.request('GET', '/healthz')
response = conn.getresponse()
print(response.status, response.read())
conn.close()
```

### JavaScript (fetch)
```javascript
fetch('http://localhost:8080/healthz')
  .then(res => res.text())
  .then(body => console.log(body));
```
