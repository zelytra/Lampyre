FROM rust:1.100-alpine AS build
WORKDIR /build
COPY . .
RUN cargo build --release --locked -p lampyre-server

# A static binary and nothing else: no shell, no package manager, no root.
FROM scratch
COPY --from=build /build/target/release/lampyre-server /lampyre-server
USER 65532:65532
ENV LAMPYRE_ADDRESS=0.0.0.0:8080
EXPOSE 8080
ENTRYPOINT ["/lampyre-server"]
