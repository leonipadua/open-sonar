# Security Policy

## Supported versions

Open Sonar is pre-1.0. Security fixes are made on the latest `main` branch and in the latest release, if one exists. Older releases are not patched.

- `main`: supported.
- Latest release: supported.
- Older releases: not supported.

## Reporting a vulnerability

Please do not report security vulnerabilities through public GitHub issues, discussions, or pull requests.

Instead, report them privately using GitHub private vulnerability reporting:

1. Go to the repository's **Security** tab.
2. Click **Report a vulnerability**.
3. Describe the issue, the steps to reproduce it, and its potential impact.

You can also open a report directly at <https://github.com/leonipadua/open-sonar/security/advisories/new>.

## What to expect

We aim to acknowledge reports and respond with an initial assessment on a best-effort basis, usually within a week. We will keep you informed while we work on a fix and will credit you in the advisory if you wish.

## Scope

Open Sonar runs on your own machine and handles personal and business data. The following areas are especially relevant:

- **Secrets in `.env`.** API keys and tokens belong in `.env`, which is gitignored. Any path that writes secrets to logs, to the database, or to version control is in scope.
- **Data in `workspace/`.** Leads, company DNA, batches, and conversation data are stored here and must never be committed or sent off the machine. Any code path that exposes this data unintentionally is in scope.
- **The WhatsApp session profile.** The stored WhatsApp session grants access to an account. Any leak of this profile is in scope.
- **The local web UI.** The UI is meant for local use only and must accept requests only from localhost. Any way to reach it from another host on the network, or to bypass that restriction, is in scope.
- **Human approval.** Any path that sends a message without explicit human approval is a security issue.

Issues that require an attacker who already has access to your machine, and social engineering attacks, are generally out of scope. Please still report them if you think they matter.
