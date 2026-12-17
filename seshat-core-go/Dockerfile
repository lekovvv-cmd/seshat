FROM golang:1.25-alpine AS build

WORKDIR /app
COPY seshat-core-go/go.mod ./seshat-core-go/go.mod
COPY seshat-core-go ./seshat-core-go
COPY examples ./examples
COPY fixtures ./fixtures
COPY configs ./configs
WORKDIR /app/seshat-core-go
RUN --mount=type=cache,target=/root/.cache/go-build go test -p 2 ./... && go build -p 2 -o /seshat-go ./cmd/seshat

FROM alpine:3.20
WORKDIR /app
COPY --from=build /seshat-go /usr/local/bin/seshat-go
COPY examples ./examples
COPY fixtures ./fixtures
COPY configs ./configs
EXPOSE 8080
CMD ["seshat-go", "serve", "--config", "./configs/seshat.docker.yaml"]
