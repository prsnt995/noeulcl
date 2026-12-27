"""NoeulCL fixed-egress gateway. Forwards only opaque inner TLS to the two seller APIs."""
import asyncio
import base64
import contextlib
import os
import socket
import ssl
from pathlib import Path

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.serialization import load_der_public_key
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

MARKETS = {b"N": "api.commerce.naver.com", b"C": "api-gateway.coupang.com"}
MAX_SESSIONS = 48


async def copy_stream(source, target):
    while True:
        data = await source.read(32768)
        if not data:
            return
        target.write(data)
        await target.drain()


async def pump(client, remote):
    tasks = [asyncio.create_task(copy_stream(client[0], remote[1])),
             asyncio.create_task(copy_stream(remote[0], client[1]))]
    try:
        await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)


async def handle(reader, writer, public_key, slots):
    remote = None
    try:
        if slots.locked():
            return
        async with slots, asyncio.timeout(35):
            async with asyncio.timeout(5):
                nonce = os.urandom(32)
                writer.write(nonce)
                await writer.drain()
                market = await reader.readexactly(1)
                if market not in MARKETS:
                    return
                signature = await reader.readexactly(64)
                public_key.verify(signature, b"NoeulCL-v1/" + market + nonce)
            # The caller supplies no hostname, port, path or DNS resolution.
            async with asyncio.timeout(7):
                remote = await asyncio.open_connection(MARKETS[market], 443, family=socket.AF_INET)
            writer.write(b"1")
            await writer.drain()
            await pump((reader, writer), remote)
    except (InvalidSignature, OSError, EOFError, TimeoutError):
        pass
    finally:
        for stream in [writer, remote and remote[1]]:
            if stream is not None:
                stream.close()
                with contextlib.suppress(Exception):
                    await asyncio.wait_for(stream.wait_closed(), 1)


async def main():
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_3
    ctx.load_cert_chain("gateway.crt", "gateway.key")
    public_key = load_der_public_key(base64.b64decode(Path("verifier").read_text().strip(), validate=True))
    if not isinstance(public_key, Ed25519PublicKey):
        raise ValueError("Wrong verifier")
    slots = asyncio.Semaphore(MAX_SESSIONS)
    server = await asyncio.start_server(
        lambda r, w: handle(r, w, public_key, slots), "0.0.0.0", 443,
        ssl=ctx, ssl_handshake_timeout=5, ssl_shutdown_timeout=1, backlog=64,
    )
    async with server:
        await server.serve_forever()


if __name__ == "__main__":
    asyncio.run(main())
