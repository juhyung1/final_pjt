"""GMS adapter matching the project's OpenAiChatClient contract; no dotenv."""
import json
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


class ProviderError(RuntimeError):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        # Never forward Authorization to another endpoint.
        return None


class GmsClient:
    def __init__(self, base_url, model, api_key, *, enabled=False, timeout=45, transport=None):
        parsed = urlsplit(base_url)
        if (parsed.scheme != 'https' or not parsed.hostname or parsed.username
                or parsed.password or parsed.query or parsed.fragment):
            raise ValueError('Use an HTTPS API base URL without credentials or query')
        if not model or not 1 <= timeout <= 90:
            raise ValueError('Model and timeout (1..90 seconds) required')
        self.endpoint = base_url.rstrip('/') + '/chat/completions'
        self.model, self._key = model, api_key
        self.enabled, self.timeout = enabled, timeout
        self._transport = transport or build_opener(NoRedirect()).open

    def __repr__(self):
        return 'GmsClient(credentials=REDACTED)'

    def __call__(self, system, model_input):
        if not self.enabled or not self._key:
            raise ProviderError('LIVE_DISABLED')
        payload = {'model': self.model, 'temperature': 0.2, 'max_tokens': 3000,
                   'response_format': {'type': 'json_object'},
                   'messages': [{'role': 'system', 'content': system},
                                {'role': 'user', 'content': '<data>\n' + json.dumps(model_input, ensure_ascii=False) + '\n</data>'}]}
        request = Request(self.endpoint, method='POST',
                          data=json.dumps(payload, ensure_ascii=False).encode('utf-8'),
                          headers={'Authorization': 'Bearer ' + self._key, 'Content-Type': 'application/json'})
        try:
            with self._transport(request, timeout=self.timeout) as response:
                raw = response.read(1_000_001)
            if len(raw) > 1_000_000:
                raise ProviderError('RESPONSE_TOO_LARGE')
            body = json.loads(raw)
            if body['choices'][0].get('finish_reason') != 'stop':
                raise ProviderError('INCOMPLETE_RESPONSE')
            answer = json.loads(body['choices'][0]['message']['content'])
            usage = body.get('usage') or {}
            return {'response': answer, 'model': body.get('model', self.model),
                    'input_tokens': usage.get('prompt_tokens'), 'output_tokens': usage.get('completion_tokens')}
        except HTTPError as exc:
            code = {401: 'AUTH_ERROR', 403: 'ACCESS_DENIED', 429: 'RATE_LIMITED'}.get(exc.code, 'HTTP_ERROR')
            raise ProviderError(code) from None
        except (URLError, TimeoutError):
            raise ProviderError('NETWORK_ERROR') from None
        except (KeyError, IndexError, TypeError, ValueError):
            raise ProviderError('INVALID_RESPONSE') from None
