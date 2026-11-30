SHELL := /bin/bash
.PHONY: demo up test test-local reset build-circuits licences stop
up:
	docker compose down --volumes --remove-orphans
	docker compose up --build -d anvil deployer relayer app
	@bash scripts/wait-demo.sh

demo: up
	@bash scripts/wait-demo.sh --open

test: up
	docker compose --profile test run --build --rm tests

test-local:
	bash scripts/test-all.sh

reset:
	@curl --fail --silent -X POST http://localhost:$${APP_PORT:-5173}/api/admin/reset

build-circuits:
	bash scripts/install-toolchain.sh
	bash scripts/build-circuits.sh

licences:
	node scripts/licences.mjs

stop:
	docker compose down --volumes --remove-orphans
