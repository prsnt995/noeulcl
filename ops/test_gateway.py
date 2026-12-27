import asyncio
import unittest
from unittest.mock import AsyncMock, patch
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from gateway import handle, MARKETS


class Writer:
    def __init__(self):
        self.buf = bytearray()
        self.closed = False

    def write(self, b):
        self.buf.extend(b)

    async def drain(self):
        pass

    def close(self):
        self.closed = True

    async def wait_closed(self):
        pass


class TestGateway(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.k = Ed25519PrivateKey.generate()

    async def run_case(self, market, key=None, replay=None):
        r = asyncio.StreamReader()
        w = Writer()
        async def read(n):
            if n == 1:
                return market
            return replay or (key or self.k).sign(b"NoeulCL-v1/" + market + bytes(w.buf))
        r.readexactly = read
        r.feed_eof()
        other = Writer()
        with patch("asyncio.open_connection", AsyncMock(return_value=(r, other))) as dial:
            await handle(r, w, self.k.public_key(), asyncio.Semaphore(2))
        self.assertTrue(w.closed)
        return dial, w

    async def test_destinations(self):
        for tag in MARKETS:
            dial, w = await self.run_case(tag)
            self.assertEqual(dial.call_args.args, (MARKETS[tag], 443))
            self.assertEqual(w.buf[32:], b"1")

    async def test_no_unauthorized_egress(self):
        for tag, opts in [(b"X", {}), (b"N", {"key": Ed25519PrivateKey.generate()}),
                          (b"C", {"replay": self.k.sign(b"NoeulCL-v1/C" + bytes(32))})]:
            dial, w = await self.run_case(tag, **opts)
            dial.assert_not_called()
            self.assertEqual(len(w.buf), 32)


if __name__ == "__main__":
    unittest.main()
