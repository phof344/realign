# Code signing (Phase 26)

Without a signature, Windows SmartScreen shows "Windows protected your PC" when someone runs the
installer. They have to click **More info → Run anyway**. That's acceptable for a closed alpha
with people we talk to directly. It's not acceptable for a public launch.

> Prices and eligibility change often. Check the providers' pages before buying.

## Options

| | Azure Trusted Signing | OV code-signing certificate |
| --- | --- | --- |
| What it is | Microsoft-managed signing service; keys stay in Azure | Certificate from a CA (Sectigo, DigiCert, SSL.com, Certum…) |
| Cost (approx.) | Low monthly fee (Basic tier) | Roughly $200–500 per year, plus a hardware token or a paid cloud HSM |
| Key storage | Managed by Azure; nothing to lose | Since 2023 the key must live on a hardware token or cloud HSM |
| CI fit | Good: `trusted-signing-cli` with an Azure app registration (already wired in `release.yml`) | Hardware tokens don't work in hosted CI; you need the CA's cloud signing (e.g. SSL.com eSigner), at extra cost |
| SmartScreen | Microsoft-issued identity; reputation builds quickly | Reputation builds with download volume; warnings may continue for a while |
| Eligibility | **Restricted.** Organisations need verifiable business history, and individual developers have only been eligible in a few countries. A student team in the Philippines may not qualify yet | Individuals and organisations can buy; identity checks take days |

## Recommendation

1. **Closed alpha (Phase 27): ship unsigned.** Give testers a short note with a screenshot of the
   SmartScreen dialog and "More info → Run anyway". Updates are still signed with the updater
   key, so tampered updates are rejected either way.
2. **Before public beta:** apply for Azure Trusted Signing with the team's registered entity, if
   there is one by then. If that's not possible, buy an OV certificate with cloud signing so CI
   can sign.
3. Turn signing on by adding the secrets and variables below. No code change is needed.

## Turning on Azure Trusted Signing in CI

Repository **variables** (Settings › Secrets and variables › Actions › Variables):

- `AZURE_SIGNING_ENDPOINT`: the region endpoint, e.g. `https://eus.codesigning.azure.net`
- `AZURE_SIGNING_ACCOUNT`: the Trusted Signing account name
- `AZURE_CERT_PROFILE`: the certificate profile name

Repository **secrets**: `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `AZURE_TENANT_ID` from an app
registration with the "Trusted Signing Certificate Profile Signer" role.

When `AZURE_SIGNING_ACCOUNT` is set, the release workflow signs the app and installer through
`bundle.windows.signCommand`.
