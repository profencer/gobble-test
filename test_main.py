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
        time.sleep(0.1)  # Give server time to start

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

    def test_unknown_path_returns_404(self):
        conn = http.client.HTTPConnection('localhost', 8080)
        conn.request('GET', '/unknown')
        response = conn.getresponse()
        self.assertEqual(response.status, 404)
        conn.close()


if __name__ == '__main__':
    unittest.main()
