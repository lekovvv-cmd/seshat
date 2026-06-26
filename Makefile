.PHONY: build build-cli test test-go test-frontend test-all smoke docker-up docker-down config-doctor run clean

CLI_BIN := bin/seshat

build: build-cli
	npm run build

build-cli:
	mkdir -p bin
	cd seshat-core-go && go build -o ../$(CLI_BIN) ./cmd/seshat

test:
	npm run test

test-go:
	npm run test:go

test-frontend:
	npm run build --workspace frontend

test-all:
	npm run test:all

smoke:
	npm run smoke

docker-up:
	docker compose up --build -d

docker-down:
	docker compose down

config-doctor: build-cli
	./$(CLI_BIN) config doctor ./configs/seshat.dev.yaml

run: build-cli
	./$(CLI_BIN) serve --config ./configs/seshat.dev.yaml

clean:
	rm -rf bin frontend/dist .cache/go-build .cache/go-tmp
