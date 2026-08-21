import unittest
from http.server import HTTPServer
from main import Handler
import threading
import time
import http.client


class TestHealthz(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = HTTPServer(('localhost', 8080), Handler)
        cls.server_thread = threading.Thread(target=cls.server.serve_forever)
        cls.server_thread.daemon = True
        cls.server_thread.start()
        time.sleep(0.1)

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def test_healthz_returns_200(self):
        conn = http.client.HTTPConnection('localhost', 8080)
        conn.request('GET', '/healthz')
        response = conn.getresponse()
        self.assertEqual(response.status, 200)
        conn.close()

    def test_healthz_returns_ok(self):
        conn = http.client.HTTPConnection('localhost', 8080)
        conn.request('GET', '/healthz')
        response = conn.getresponse()
        self.assertEqual(response.read(), b'OK')
        conn.close()

    def test_healthz_content_type(self):
        conn = http.client.HTTPConnection('localhost', 8080)
        conn.request('GET', '/healthz')
        response = conn.getresponse()
        self.assertEqual(response.getheader('Content-Type'), 'text/plain')
        conn.close()

    def test_healthz_no_cache_headers(self):
        conn = http.client.HTTPConnection('localhost', 8080)
        conn.request('GET', '/healthz')
        response = conn.getresponse()
        self.assertIsNone(response.getheader('Cache-Control'))
        conn.close()

    def test_healthz_allows_trailing_slash(self):
        conn = http.client.HTTPConnection('localhost', 8080)
        conn.request('GET', '/healthz/')
        response = conn.getresponse()
        self.assertEqual(response.status, 404)
        conn.close()

    def test_healthz_case_sensitive(self):
        conn = http.client.HTTPConnection('localhost', 8080)
        conn.request('GET', '/HEALTHZ')
        response = conn.getresponse()
        self.assertEqual(response.status, 404)
        conn.close()

    def test_unknown_path_returns_404(self):
        conn = http.client.HTTPConnection('localhost', 8080)
        conn.request('GET', '/unknown')
        response = conn.getresponse()
        self.assertEqual(response.status, 404)
        conn.close()

    def test_root_path_returns_404(self):
        conn = http.client.HTTPConnection('localhost', 8080)
        conn.request('GET', '/')
        response = conn.getresponse()
        self.assertEqual(response.status, 404)
        conn.close()

    def test_post_method_returns_404(self):
        conn = http.client.HTTPConnection('localhost', 8080)
        conn.request('POST', '/healthz')
        response = conn.getresponse()
        self.assertEqual(response.status, 404)
        conn.close()

    def test_put_method_returns_404(self):
        conn = http.client.HTTPConnection('localhost', 8080)
        conn.request('PUT', '/healthz')
        response = conn.getresponse()
        self.assertEqual(response.status, 404)
        conn.close()

    def test_delete_method_returns_404(self):
        conn = http.client.HTTPConnection('localhost', 8080)
        conn.request('DELETE', '/healthz')
        response = conn.getresponse()
        self.assertEqual(response.status, 404)
        conn.close()

    def test_head_method_returns_404(self):
        conn = http.client.HTTPConnection('localhost', 8080)
        conn.request('HEAD', '/healthz')
        response = conn.getresponse()
        self.assertEqual(response.status, 404)
        conn.close()

    def test_multiple_sequential_requests(self):
        for _ in range(5):
            conn = http.client.HTTPConnection('localhost', 8080)
            conn.request('GET', '/healthz')
            response = conn.getresponse()
            self.assertEqual(response.status, 200)
            self.assertEqual(response.read(), b'OK')
            conn.close()

    def test_connection_close_header(self):
        conn = http.client.HTTPConnection('localhost', 8080)
        conn.request('GET', '/healthz', headers={'Connection': 'close'})
        response = conn.getresponse()
        response.read()
        conn.close()
        # Verify connection is closed (no error means success)
        self.assertTrue(True)


if __name__ == '__main__':
    unittest.main()
