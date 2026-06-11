"""
LLM provider smoke test.
Usage (from backend/):
    source .venv/bin/activate
    python smoke_test.py
"""

import os
import sys

# Run from backend/ directory; add it to path so imports resolve.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from llm.client import generate, _PROVIDER, _DEEPSEEK_FAST


def main() -> None:
    print(f"Provider : {_PROVIDER}")
    if _PROVIDER == "deepseek":
        print(f"Model    : {_DEEPSEEK_FAST} (fast tier)")

    result = generate(
        system="You are a test harness. Follow instructions exactly.",
        user="Reply with exactly the string: SMOKE_TEST_OK — nothing else.",
        fast=True,
    )

    print(f"Response : {result!r}")

    if "SMOKE_TEST_OK" in result:
        print("\n✓ Smoke test passed.")
    else:
        print("\n✗ Unexpected response — check API key and model name.")
        sys.exit(1)


if __name__ == "__main__":
    main()
