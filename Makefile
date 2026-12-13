export PYTHONPATH := $(CURDIR)/backend
.PHONY: install prepare seed serve build demo test check benchmark

install:
	python -m pip install -r backend/requirements-dev.txt
	npm --prefix web ci

prepare:
	python -m airwise.prepare

seed:
	python -m airwise.db

build:
	npm --prefix web run build

serve: seed build
	python -m uvicorn airwise.main:app --host 127.0.0.1 --port 8134

demo: seed build
	python -m airwise.snapshot

test: seed
	python -m pytest -q

check: demo test
	ruff check backend
	ruff format --check backend
	npm --prefix web run check
	npm --prefix web test

benchmark: seed
	python -m airwise.benchmark --runs 100 --explain
