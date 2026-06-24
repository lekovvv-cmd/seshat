FROM golang:1.22-alpine AS build

WORKDIR /app
COPY seshat-core-go/go.mod ./seshat-core-go/go.mod
COPY seshat-core-go ./seshat-core-go
COPY examples ./examples
COPY fixtures ./fixtures
WORKDIR /app/seshat-core-go
RUN go test ./... && go build -o /seshat-go ./cmd/seshat

FROM alpine:3.20
WORKDIR /app
COPY --from=build /seshat-go /usr/local/bin/seshat-go
COPY examples ./examples
COPY fixtures ./fixtures
EXPOSE 8080
CMD ["seshat-go", "serve"]
