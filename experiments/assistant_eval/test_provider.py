import io
import json
import unittest
from urllib.error import HTTPError
from provider import GmsClient, ProviderError


class ProviderTests(unittest.TestCase):
    def test_disabled_never_uses_transport(self):
        calls = []
        client = GmsClient('https://example.invalid/v1', 'fixture-model', 'not-a-real-key', transport=lambda *a, **k: calls.append(a))
        with self.assertRaisesRegex(ProviderError, 'LIVE_DISABLED'):
            client('system', {})
        self.assertEqual(calls, [])

    def test_contract_and_usage(self):
        captured = []
        def transport(request, **kwargs):
            captured.append(json.loads(request.data))
            return io.BytesIO(json.dumps({'model': 'fixture-model', 'choices': [
                {'finish_reason': 'stop', 'message': {'content': '{"status":"OUT_OF_SCOPE","claims":[]}'}}],
                'usage': {'prompt_tokens': 10, 'completion_tokens': 5}}).encode())
        client = GmsClient('https://example.invalid/v1', 'fixture-model', 'not-a-real-key', enabled=True, transport=transport)
        result = client('system', {'question': '질문', 'sources': []})
        self.assertEqual(result['input_tokens'], 10)
        self.assertEqual(result['output_tokens'], 5)
        self.assertEqual(captured[0]['temperature'], 0.2)
        self.assertEqual(captured[0]['response_format'], {'type': 'json_object'})
        self.assertNotIn('not-a-real-key', repr(client))

    def test_auth_and_rate_errors_no_retry(self):
        for status, code in [(401, 'AUTH_ERROR'), (429, 'RATE_LIMITED')]:
            calls = []
            def transport(*args, **kwargs):
                calls.append(1)
                raise HTTPError('https://example.invalid', status, 'private provider details', {}, None)
            client = GmsClient('https://example.invalid', 'fixture', 'not-a-real-key', enabled=True, transport=transport)
            with self.assertRaisesRegex(ProviderError, code):
                client('system', {})
            self.assertEqual(calls, [1])

    def test_invalid_base(self):
        for url in ['http://example.invalid', 'https://user:secret@example.invalid', 'https://example.invalid?key=x']:
            with self.assertRaises(ValueError):
                GmsClient(url, 'fixture', '')
