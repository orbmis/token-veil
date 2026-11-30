SHELL := /bin/bash
-include .demo.local.mk
DOCKER ?= docker
export DOCKER APP_PORT
ifneq ($(DOCKER_HOST),)
export DOCKER_HOST
endif
ifneq ($(DOCKER_CONFIG),)
export DOCKER_CONFIG
endif
.PHONY: demo up test test-local reset build-circuits licences stop
up:
	$(DOCKER) compose down --volumes --remove-orphans
	$(DOCKER) compose up --build -d anvil deployer relayer app
	@bash scripts/wait-demo.sh

demo: up
	@bash scripts/wait-demo.sh --open

test: up
	$(DOCKER) compose --profile test run --build --rm tests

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
	$(DOCKER) compose down --volumes --remove-orphans
