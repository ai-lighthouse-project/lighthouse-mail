"""Mail's providers: where the mail is. One interface (base.Provider), so another provider (IMAP, Outlook) can be added
later. Two now: `google` (Gmail's REST API, the user's own OAuth client) and `sample` (a made-up mailbox with "now"-
relative dates, for trying the app on a scratch platform and for its tests: LIGHTHOUSE_MAIL_PROVIDER=sample)."""

import os

from lighthouse_mail.providers.base import (AuthExpired, HistoryGone, Offline, Provider, ProviderError,  # noqa: F401
                                         SYSTEM_LABELS)

PROVIDER_ENV = "LIGHTHOUSE_MAIL_PROVIDER"


def chosen() -> str:
    """The provider the environment names: "sample" or "google" (the default)."""
    return "sample" if os.environ.get(PROVIDER_ENV, "").strip().lower() == "sample" else "google"
