# OpenShift Pipelines Console Plugin

This dynamic plugin adds Pipelines, PipelineRuns, TaskRuns, topology, and logs to the OpenShift Web Console. See README.md, CONTRIBUTING.md, and docs/architecture.md for setup and architecture.

## Communication

- Be clear and concise. Skip routine end-of-task recaps unless requested. Still report blockers, failed or skipped checks, and anything the user needs to do next.
- Read-only investigation is allowed without approval. Before editing files, running commands that modify the checkout, or changing an external system, state the proposed scope and wait for explicit approval. Ask again if the scope changes.

## Working rules

- Read nearby code and tests and reuse existing hooks, helpers, types, and components. Keep changes scoped; preserve local edits. Show a short plan before editing more than three files.
- Ask before adding a dependency or useEffect. Prefer derived values, event handlers, and existing SDK hooks. Do not hand-edit yarn.lock or generated files.
- Do not push, publish, open a PR, or change a cluster unless asked. Never push directly to master or a release branch; backport only when asked.

## Console SDK and data

- Look in src/components/hooks/, src/components/utils/, src/utils/, and src/models.ts before adding code. Prefer public @openshift-console/dynamic-plugin-sdk exports; verify them in the installed SDK and in openshift/console at the matching release ref, not main. Check the target branch's package.json SDK pins, @console/pluginAPI requirement, and product compatibility guidance.
- Reuse Kubernetes SDK watches for live data and existing Tekton Results helpers for history. Preserve merge precedence and deduplication, normalize at the hook/helper layer, and keep usable data visible if one source fails.
- Keep console-extensions.json and package.json exposedModules aligned for new extensions; verify each $codeRef resolves to its intended export.

## Shared-module CVEs

- Before bumping a dependency, check yarn why, yarn.lock, webpack.config.ts, and the matching Console host's federation config. Use build output or shipped-artifact evidence to distinguish host-provided, plugin-bundled/fallback, and build/test or container OS copies.
- A plugin lockfile change cannot fix a host-only runtime copy. Record the affected artifact, resolved version, evidence, and owner; say unverified when evidence is missing. For plugin fixes, use the branch's lockfile workflow and see .cursor/skills/fix-cves/SKILL.md.
- When a transitive CVE has no direct or parent upgrade and the fixed version is published only in a newer major, apply a cross-major Yarn resolution. Preserve the existing dependency verification, clean reinstall, build, and test checks. The generated PR must require manual PR-image verification; do not stop solely because the resolution crosses a major version or prescribe package-specific manual steps.

## UI and validation

- Follow the touched component's PatternFly major version, use theme tokens, and translate user-facing text in plugin\_\_pipelines-console-plugin. Use accessible labels and keyboard controls; handle loading, error, and empty states. Never log or render secrets.
- Add behavior tests for features and regression tests for fixes. For run-data changes, cover Kubernetes only, Results only, overlap, and failure of either source.
- Use the branch-pinned Node and Yarn. Dev: yarn install, then yarn start. Validate code with yarn lint (auto-fixes), yarn tsc --noEmit, and yarn test; use yarn build and ./test-frontend.sh where applicable. Run yarn i18n for string changes and yarn generate-types for OpenAPI changes.
- In the handoff, list what changed, what was reused, tests added, and checks run or skipped.
