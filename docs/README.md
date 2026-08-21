# Healthz Server

A simple HTTP server with a `/healthz` endpoint.

## Usage

```bash
python3 main.py
```

The server starts on port 8080.

## Endpoints

### GET /healthz

Returns `200 OK` with body `OK`.

**Response:**
- Status: 200
- Content-Type: text/plain
- Body: `OK`

### Other Endpoints

All other paths and HTTP methods return `404 Not Found`.

## Testing

Run the tests:

```bash
python3 -m unittest test_main -v
```

## Files

- `main.py` - HTTP server implementation
- `test_main.py` - Test suite (14 tests)
- `docs/` - Documentation
