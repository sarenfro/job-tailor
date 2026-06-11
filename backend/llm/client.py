"""
Single entry point for ALL model calls in the app.

Provider is selected by LLM_PROVIDER env var (default: deepseek).
No provider-specific code lives outside this file.

Prompt ordering for prefix caching (DeepSeek caches automatically):
  system  = stable instructions, same across many calls  -> cached
  user    = stable context first (e.g. base resume), then variable content (e.g. JD)
  Callers MUST put stable sections before variable sections in the user message
  so that the shared prefix is as long as possible.
"""

import os
from dotenv import load_dotenv

load_dotenv()

_PROVIDER = os.getenv("LLM_PROVIDER", "deepseek").lower()

# DeepSeek / OpenAI-compatible
_DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY", "")
_DEEPSEEK_BASE_URL = os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com")
_DEEPSEEK_FAST = os.getenv("DEEPSEEK_FAST_MODEL", "deepseek-v4-flash")
_DEEPSEEK_STRONG = os.getenv("DEEPSEEK_STRONG_MODEL", "deepseek-v4-pro")

# Anthropic
_ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")
_ANTHROPIC_FAST = os.getenv("ANTHROPIC_FAST_MODEL", "claude-haiku-4-5-20251001")
_ANTHROPIC_STRONG = os.getenv("ANTHROPIC_STRONG_MODEL", "claude-sonnet-4-6")

# Local (Ollama / vLLM)
_LOCAL_BASE_URL = os.getenv("LOCAL_BASE_URL", "http://localhost:11434/v1")
_LOCAL_MODEL = os.getenv("LOCAL_MODEL", "llama3")


def _openai_compat(
    api_key: str,
    base_url: str,
    model: str,
    system: str,
    user: str,
    json_mode: bool,
) -> str:
    from openai import OpenAI  # lazy import — not all providers need this

    client = OpenAI(api_key=api_key, base_url=base_url)
    kwargs: dict = {
        "model": model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
    }
    if json_mode:
        kwargs["response_format"] = {"type": "json_object"}
    response = client.chat.completions.create(**kwargs)
    return response.choices[0].message.content or ""


def _anthropic(
    system: str,
    user: str,
    model: str,
    json_mode: bool,
) -> str:
    import anthropic  # lazy import

    client = anthropic.Anthropic(api_key=_ANTHROPIC_API_KEY)
    sys_prompt = system
    if json_mode:
        sys_prompt += "\n\nRespond with valid JSON only. No markdown fences, no commentary outside the JSON object."
    message = client.messages.create(
        model=model,
        max_tokens=4096,
        system=sys_prompt,
        messages=[{"role": "user", "content": user}],
    )
    return message.content[0].text


def generate(
    system: str,
    user: str,
    json_mode: bool = False,
    fast: bool = False,
) -> str:
    """
    Generate a completion from the configured LLM provider.

    Args:
        system:    Stable instructions. Shared across many calls; gets prefix-cached.
        user:      Put STABLE context (base resume, etc.) FIRST, then variable
                   content (job description, etc.) LAST. This order maximises
                   DeepSeek's automatic prefix cache hits.
        json_mode: Request a valid JSON response from the model.
        fast:      True  -> cheap/fast tier (JD parsing, resume parsing).
                   False -> strong tier (bullet tailoring, cover letter writing).
    """
    if _PROVIDER == "anthropic":
        model = _ANTHROPIC_FAST if fast else _ANTHROPIC_STRONG
        return _anthropic(system, user, model, json_mode)

    if _PROVIDER == "local":
        return _openai_compat(
            api_key="local",
            base_url=_LOCAL_BASE_URL,
            model=_LOCAL_MODEL,
            system=system,
            user=user,
            json_mode=json_mode,
        )

    # Default: deepseek (OpenAI-compatible)
    model = _DEEPSEEK_FAST if fast else _DEEPSEEK_STRONG
    return _openai_compat(
        api_key=_DEEPSEEK_API_KEY,
        base_url=_DEEPSEEK_BASE_URL,
        model=model,
        system=system,
        user=user,
        json_mode=json_mode,
    )
