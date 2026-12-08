# Installs the dependencies *inside* the image, so a local run is byte-for-byte the same as CI.
# release-tooling/gate.mjs builds and tests in it, then runs that build on the other runtimes.
ARG BASE_IMAGE=node:26.14.0-bookworm-slim
FROM ${BASE_IMAGE}

# The gate runs the browser suite in Playwright's own image; never let the npm install download browsers.
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
ENV HOME=/app

WORKDIR /app

# Stryker (`npm run test-mutation`) ends each test run's process tree with `ps`, which the slim
# Node images lack.
RUN command -v ps >/dev/null || (apt-get update && apt-get install -y --no-install-recommends procps && rm -rf /var/lib/apt/lists/*)

# Install and test as an unprivileged user, not root.
RUN groupadd -r app && useradd -r -g app -d /app app && chown app:app /app
USER app

# Install deps first so this layer is cached unless the manifests change.
COPY --chown=app:app .npmrc package.json package-lock.json ./
RUN npm ci

COPY --chown=app:app . .

# The actual command, such as `npm run ci`, is passed by `docker run`.
