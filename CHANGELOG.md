# Changelog

Notable changes to opencode-memory. Versions use CalVer (YYYY.MM.MICRO).

## 2026.12.0

- Serialize file writes and appends per path so concurrent appends do not lose
  lines.
- Use `ctx.experimental.generate.text` for checkpoint summaries.
- Add a Tear model test for concurrent memory appends.
- Verified against OpenCode 2.5.1.

## 2026.10.1

- Verified against OpenCode 2.1.4. No behavior change.

## 2026.10.0

- Use `Plugin.define` from the host `@opencode/plugin` module.
- Test against OpenCode 2.1.3.

## 2026.9.0

- Adopted CalVer. Supersedes the 0.1.2 release.

