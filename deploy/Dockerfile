# mysteries-server image (T-834a). Build from the repository root:
#   docker build -f deploy/Dockerfile -t mysteries-server .
# The Rust toolchain version comes from rust-toolchain.toml.
FROM rust:1-bookworm AS build
WORKDIR /src
COPY . .
ARG MYSTERIES_GIT_SHA=""
ARG MYSTERIES_BUILD_TIME=""
RUN MYSTERIES_GIT_SHA="$MYSTERIES_GIT_SHA" MYSTERIES_BUILD_TIME="$MYSTERIES_BUILD_TIME" \
    cargo build --release -p mysteries-server --locked

FROM debian:bookworm-slim
RUN useradd --system --uid 10001 --home-dir /nonexistent --shell /usr/sbin/nologin mysteries \
    && mkdir -p /data /app && chown mysteries /data
COPY --from=build /src/target/release/mysteries-server /app/mysteries-server
COPY data/core-content /app/data/core-content
WORKDIR /app
USER mysteries
ENV MYSTERIES_SERVER_ADDR=0.0.0.0:8080 \
    MYSTERIES_SERVER_DATA=/data \
    MYSTERIES_SERVER_CORE=/app/data/core-content
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["/app/mysteries-server", "--health"]
ENTRYPOINT ["/app/mysteries-server"]
