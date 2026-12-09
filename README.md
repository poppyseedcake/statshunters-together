# SH Together

![SH Together logo](assets/sh-together-logo.png)

SH Together is an independent Firefox extension based on StatsHunters. This
development version targets BikeRouter and provides the original single-profile
tile overlay. Comparing shared profiles is the next stage of development.

## Local development

In Firefox, open `about:debugging#/runtime/this-firefox`, choose **Load Temporary
Add-on**, and select `manifest.json`. Open [BikeRouter](https://bikerouter.de/) in
that Firefox profile. Keep the official extension disabled in the test profile
so that only one overlay runs on the page.

Use a temporary profile for smoke tests. The baseline uses the original
StatsHunters API integration, which passes the API code to the page script.
Use synthetic data rather than a real account code until credential handling
moves into the extension background.

For linting and packaging, run:

```sh
npx --yes web-ext lint
npx --yes web-ext build --overwrite-dest
```

## Upstream source

This project is based on StatsHunters 3.4.5 by Stan Ansems. The upstream code
comes from the [Firefox Add-ons release](https://addons.mozilla.org/en-US/firefox/addon/statshunters/versions/)
and is licensed under the [Mozilla Public License 2.0](LICENSE).

The [source archive](https://addons.mozilla.org/firefox/downloads/file/5230176/statshunters-3.4.5.xpi)
has SHA-256 `c0c2b0bbb50a48f9230805580ddd0c5146a1661db1f5ac36ad2bae047fb2b62e`.
The import contains the original manifest, HTML, and JavaScript. The original
branding assets and Mozilla package signature were excluded.
